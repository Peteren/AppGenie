from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

from .config import SERVER_PORT
from .models import PluginConfig

ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,31}$")


def validate_manifest_dir(
    manifest_dir: str,
    existing_plugins: List[PluginConfig],
    allow_overwrite_id: bool = True,
) -> Dict[str, Any]:
    """
    Validate whether a directory can be imported as a MyAppMG tool plugin.
    Returns:
      {
        "valid": bool,
        "summary": str,
        "checks": [{ "key", "label", "status": "pass"|"warn"|"fail", "message" }],
        "plugin": dict | None
      }
    """
    checks: List[Dict[str, str]] = []
    p = Path(manifest_dir.strip()).expanduser()

    # 1. Directory exists
    if not manifest_dir.strip() or not p.exists() or not p.is_dir():
        checks.append({
            "key": "dir_exists",
            "label": "项目目录检查",
            "status": "fail",
            "message": f"目录不存在：{manifest_dir}",
        })
        return {"valid": False, "summary": "项目目录不存在", "checks": checks, "plugin": None}

    p = p.resolve()
    checks.append({
        "key": "dir_exists",
        "label": "项目目录检查",
        "status": "pass",
        "message": f"目录有效：{p}",
    })

    # 2. toolbox.json exists & valid JSON
    manifest_file = p / "toolbox.json"
    if not manifest_file.is_file():
        checks.append({
            "key": "manifest_file",
            "label": "插件清单 toolbox.json",
            "status": "fail",
            "message": "项目根目录缺少必备的 toolbox.json 清单文件",
        })
        return {"valid": False, "summary": "缺少 toolbox.json 清单文件", "checks": checks, "plugin": None}

    try:
        raw = json.loads(manifest_file.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            raise ValueError("根结构必须是 JSON 对象")
        checks.append({
            "key": "manifest_file",
            "label": "插件清单 toolbox.json",
            "status": "pass",
            "message": "toolbox.json 存在且 JSON 格式合法",
        })
    except Exception as e:
        checks.append({
            "key": "manifest_file",
            "label": "插件清单 toolbox.json",
            "status": "fail",
            "message": f"toolbox.json 解析失败：{e}",
        })
        return {"valid": False, "summary": "toolbox.json 格式错误", "checks": checks, "plugin": None}

    # Resolve relative paths into a copy before schema validation
    raw_resolved = json.loads(json.dumps(raw))
    raw_resolved.setdefault("project_dir", str(p))
    if raw_resolved.get("data_dir") and not os.path.isabs(raw_resolved["data_dir"]):
        raw_resolved["data_dir"] = str((p / raw_resolved["data_dir"]).resolve())
    srv = raw_resolved.get("server") or {}
    if isinstance(srv, dict):
        if srv.get("cwd") and not os.path.isabs(srv["cwd"]):
            srv["cwd"] = str((p / srv["cwd"]).resolve())
        elif not srv.get("cwd"):
            srv["cwd"] = str(p)
        if srv.get("command") and not os.path.isabs(srv["command"]) and ("/" in srv["command"] or "\\" in srv["command"]):
            srv["command"] = str((p / srv["command"]).resolve())
        raw_resolved["server"] = srv

    try:
        plugin = PluginConfig.model_validate(raw_resolved)
    except Exception as e:
        checks.append({
            "key": "schema",
            "label": "必填字段与结构校验",
            "status": "fail",
            "message": f"清单字段不符合规范：{e}",
        })
        return {"valid": False, "summary": "清单缺少必填字段或类型不合法", "checks": checks, "plugin": None}

    return validate_plugin_config(plugin, existing_plugins, pre_checks=checks, allow_overwrite_id=allow_overwrite_id)


def validate_plugin_config(
    plugin: PluginConfig,
    existing_plugins: List[PluginConfig],
    pre_checks: Optional[List[Dict[str, str]]] = None,
    allow_overwrite_id: bool = True,
) -> Dict[str, Any]:
    checks: List[Dict[str, str]] = list(pre_checks or [])

    # 3. ID & Name check
    if not ID_RE.match(plugin.id):
        checks.append({
            "key": "id_format",
            "label": "工具 ID 规范",
            "status": "fail",
            "message": f"ID '{plugin.id}' 不合法（需 2~32 位小写字母、数字、- 或 _）",
        })
    else:
        same_id = next((x for x in existing_plugins if x.id == plugin.id), None)
        if same_id and not allow_overwrite_id:
            checks.append({
                "key": "id_format",
                "label": "工具 ID 规范",
                "status": "fail",
                "message": f"ID '{plugin.id}' 已被「{same_id.name}」占用",
            })
        elif same_id:
            checks.append({
                "key": "id_format",
                "label": "工具 ID 规范",
                "status": "warn",
                "message": f"ID '{plugin.id}' 已存在，导入将更新「{same_id.name}」的配置",
            })
        else:
            checks.append({
                "key": "id_format",
                "label": "工具 ID 规范",
                "status": "pass",
                "message": f"ID '{plugin.id}' 合法且唯一",
            })

    if not plugin.name.strip():
        checks.append({
            "key": "name",
            "label": "显示名称",
            "status": "fail",
            "message": "工具名称不能为空",
        })

    # 4. Project dir & cwd check
    proj_path = Path(plugin.project_dir)
    if not proj_path.is_dir():
        checks.append({
            "key": "project_dir",
            "label": "项目根目录",
            "status": "fail",
            "message": f"项目目录不存在：{plugin.project_dir}",
        })

    cwd_path = Path(plugin.server.cwd or plugin.project_dir)
    if not cwd_path.is_dir():
        checks.append({
            "key": "cwd",
            "label": "服务工作目录 (cwd)",
            "status": "fail",
            "message": f"工作目录不存在：{cwd_path}",
        })
    else:
        checks.append({
            "key": "cwd",
            "label": "服务工作目录 (cwd)",
            "status": "pass",
            "message": f"工作目录存在：{cwd_path}",
        })

    # 5. Executable command check
    cmd = plugin.server.command.strip()
    if not cmd:
        checks.append({
            "key": "command",
            "label": "启动程序可执行性",
            "status": "fail",
            "message": "未配置 server.command 启动程序",
        })
    elif cmd in ("python", "python3", "node", "npm"):
        checks.append({
            "key": "command",
            "label": "启动程序可执行性",
            "status": "warn",
            "message": f"使用系统全局命令 '{cmd}'（推荐使用项目独立虚拟环境路径）",
        })
    elif Path(cmd).is_file():
        checks.append({
            "key": "command",
            "label": "启动程序可执行性",
            "status": "pass",
            "message": f"启动程序存在：{cmd}",
        })
    else:
        checks.append({
            "key": "command",
            "label": "启动程序可执行性",
            "status": "fail",
            "message": f"启动程序不存在：{cmd}（请确认虚拟环境已创建）",
        })

    # 6. Port range & conflict check
    port = plugin.server.port
    if not (1024 <= port <= 65535):
        checks.append({
            "key": "port",
            "label": "端口合法性与冲突检测",
            "status": "fail",
            "message": f"端口 {port} 超出推荐范围（1024~65535）",
        })
    elif port == SERVER_PORT:
        checks.append({
            "key": "port",
            "label": "端口合法性与冲突检测",
            "status": "fail",
            "message": f"端口 {port} 与工具箱主服务冲突，请更换端口",
        })
    else:
        conflict = next(
            (x for x in existing_plugins if x.server.port == port and x.id != plugin.id),
            None,
        )
        if conflict:
            checks.append({
                "key": "port",
                "label": "端口合法性与冲突检测",
                "status": "fail",
                "message": f"端口 {port} 与已安装工具「{conflict.name}」冲突，请更换其他端口",
            })
        else:
            checks.append({
                "key": "port",
                "label": "端口合法性与冲突检测",
                "status": "pass",
                "message": f"端口 {port} 可用，无冲突",
            })

    # 7. Health endpoint & LAN host recommendation
    if plugin.server.health_path and plugin.server.health_path.startswith("/"):
        checks.append({
            "key": "health_path",
            "label": "健康检查接口",
            "status": "pass",
            "message": f"已声明健康探测路径：{plugin.server.health_path}",
        })
    else:
        checks.append({
            "key": "health_path",
            "label": "健康检查接口",
            "status": "warn",
            "message": "建议在后端提供 /api/health 接口以便工具箱精准探测运行状态",
        })

    # 8. Data dir check
    if plugin.data_dir:
        if Path(plugin.data_dir).exists():
            checks.append({
                "key": "data_dir",
                "label": "数据目录",
                "status": "pass",
                "message": f"数据目录已就绪：{plugin.data_dir}",
            })
        else:
            checks.append({
                "key": "data_dir",
                "label": "数据目录",
                "status": "warn",
                "message": f"数据目录尚不存在（首次启动后自动创建）：{plugin.data_dir}",
            })

    has_fail = any(c["status"] == "fail" for c in checks)
    has_warn = any(c["status"] == "warn" for c in checks)
    if has_fail:
        summary = "校验未通过：存在阻断项，请修复后再导入"
    elif has_warn:
        summary = "校验通过（含少量提醒项），可以导入工具箱"
    else:
        summary = "全部校验通过，完全符合 MyAppMG 工具插件规范！"

    return {
        "valid": not has_fail,
        "summary": summary,
        "checks": checks,
        "plugin": plugin.model_dump(),
    }
