from __future__ import annotations

import asyncio
import base64
import io
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import psutil
from PIL import Image, ImageDraw

from .config import DATA_DIR, ROOT_DIR
from .models import PluginConfig
from .validator import validate_manifest_dir
from .wish_icons import ICON_STYLE_OPTIONS, generate_smart_icon

WISHES_FILE = DATA_DIR / "wishes.json"
WISH_LOGS_DIR = DATA_DIR / "wish_logs"
WISH_LOGS_DIR.mkdir(parents=True, exist_ok=True)
WISH_APPS_DIR = Path(os.environ.get("MYAPPMG_WISH_APPS_DIR", Path.home() / "Desktop" / "MyAppMG" / "wish_apps"))
WISH_APPS_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EFFORTS = ("low", "medium", "high", "xhigh", "max")

_USAGE_CACHE: tuple[float, Dict[str, Any]] = (0.0, {})
_MODELS_CACHE: tuple[float, List[Dict[str, str]]] = (0.0, [])


def get_agy_usage(force_refresh: bool = False) -> Dict[str, Any]:
    """Query `agy usage` for account quota remaining (cached 60s)."""
    global _USAGE_CACHE
    now = time.monotonic()
    if not force_refresh and _USAGE_CACHE[1] and (now - _USAGE_CACHE[0]) < 60.0:
        return _USAGE_CACHE[1]

    agy_exe = find_agy_cli()
    if not agy_exe:
        return {"available": False, "groups": [], "error": "未找到 agy.exe"}

    creationflags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
    try:
        res = subprocess.run(
            [agy_exe, "usage"],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=12,
            creationflags=creationflags,
        )
        raw = (res.stdout or "") + "\n" + (res.stderr or "")
        groups_map: Dict[str, Dict[str, Any]] = {}
        for line in raw.splitlines():
            line = line.strip()
            if not line or "\t" not in line:
                continue
            parts = [p.strip() for p in line.split("\t")]
            if len(parts) < 3:
                continue
            gname, label, pct_str = parts[0], parts[1], parts[2]
            reset_at = parts[3] if len(parts) >= 4 else ""
            m = re.search(r"(\d+(?:\.\d+)?)\s*%", pct_str)
            if not m:
                continue
            pct = float(m.group(1))
            g = groups_map.setdefault(gname, {"name": gname, "weekly": None, "five_hour": None})
            entry = {"remaining_pct": int(round(pct)), "reset_at": reset_at, "label": label}
            ll = label.lower()
            if "weekly" in ll or "week" in ll:
                g["weekly"] = entry
            elif "five" in ll or "5" in ll or "hour" in ll:
                g["five_hour"] = entry
        result = {
            "available": True,
            "groups": list(groups_map.values()),
            "updated_at": datetime.now().strftime("%H:%M:%S"),
            "error": "",
        }
        _USAGE_CACHE = (now, result)
        return result
    except Exception as e:
        return {"available": False, "groups": [], "error": str(e)}


def get_agy_models(force_refresh: bool = False) -> List[Dict[str, str]]:
    """Query `agy models` for selectable model list (cached 10 min)."""
    global _MODELS_CACHE
    now = time.monotonic()
    if not force_refresh and _MODELS_CACHE[1] and (now - _MODELS_CACHE[0]) < 600.0:
        return _MODELS_CACHE[1]

    agy_exe = find_agy_cli()
    if not agy_exe:
        return []
    creationflags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
    try:
        res = subprocess.run(
            [agy_exe, "models"],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
            creationflags=creationflags,
        )
        items: List[Dict[str, str]] = []
        for line in (res.stdout or "").splitlines():
            line = line.strip()
            if not line or "\t" not in line:
                continue
            parts = line.split("\t", 1)
            if len(parts) == 2 and parts[0].strip():
                items.append({"id": parts[0].strip(), "label": parts[1].strip()})
        if items:
            _MODELS_CACHE = (now, items)
        return items
    except Exception:
        return []


def _model_has_effort_suffix(model_id: str) -> bool:
    """Return True if a model ID already encodes an effort suffix (e.g. gemini-4-neon-high)."""
    m = (model_id or "").strip().lower()
    return bool(re.search(r"-(none|low|medium|high|xhigh|max)$", m))


def _extract_app_description(lines: List[str]) -> str:
    """Extract a crisp 1-2 sentence app plaza description from agy stdout."""
    text = "\n".join(lines).strip()
    if not text:
        return ""
    m = re.search(r"【本版应用简介】\s*\n(.*)", text, flags=re.DOTALL)
    if not m:
        return ""
    parts: List[str] = []
    for ln in m.group(1).splitlines():
        s = ln.strip().lstrip("-•*").strip()
        if not s:
            if parts:
                break
            continue
        if s.startswith("【"):
            break
        parts.append(s)
        if len(" ".join(parts)) >= 90:
            break
    return " ".join(parts)[:120]


def _extract_changelog(lines: List[str]) -> str:
    """Extract a clean App Store-style changelog summary from agy stdout lines."""
    text = "\n".join(lines).strip()
    if not text:
        return ""
    # Priority 1: Explicit 【本版更新日志】 marker requested in our prompt
    m = re.search(r"【本版更新日志】\s*\n(.*)", text, flags=re.DOTALL)
    if m:
        block = m.group(1).strip()
        # Keep bullet/short summary lines, trim overly long trailing chatter
        kept: List[str] = []
        for ln in block.splitlines():
            s = ln.strip()
            if not s:
                if kept:
                    break
                continue
            if s.startswith("【"):
                break
            kept.append(s)
            if len(kept) >= 8:
                break
        if kept:
            return "\n".join(kept)[:600]
    # Fallback: last clean non-technical summary lines
    cleaned = [
        ln.strip()
        for ln in lines
        if ln.strip()
        and not ln.startswith("[")
        and not ln.startswith("Antigravity 执行结束")
        and not ln.startswith("调用 Antigravity")
        and not ln.startswith("已预创建")
        and not ln.startswith("校验通过")
        and not ln.startswith("部署完成")
        and not ln.startswith("app.py 与")
    ]
    if cleaned:
        tail = cleaned[-6:]
        return "\n".join(tail)[:500]
    return ""


def _build_habits_context(habits_text: str) -> str:
    txt = (habits_text or "").strip()
    if not txt:
        return ""
    return f"""
【用户个人使用习惯与全局偏好（请严格遵循，避免反复返工！）】
{txt}"""


def find_agy_cli() -> Optional[str]:
    candidates = [
        Path.home() / "AppData" / "Local" / "agy" / "bin" / "agy.exe",
        Path(os.environ.get("LOCALAPPDATA", "")) / "agy" / "bin" / "agy.exe",
    ]
    for c in candidates:
        if c.is_file():
            return str(c)
    return shutil.which("agy")


def find_shared_python() -> str:
    candidates = [
        Path.home() / "Desktop" / "MyAppMG" / ".venv" / "Scripts" / "python.exe",
        ROOT_DIR / ".venv" / "Scripts" / "python.exe",
    ]
    for c in candidates:
        if c.is_file():
            return str(c)
    return sys.executable


def _slugify(text: str) -> str:
    ascii_part = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    if len(ascii_part) >= 3:
        return f"wish-{ascii_part[:16]}-{int(time.time()) % 10000}"
    return f"wish-{int(time.time()) % 1000000}"


def _pick_free_port(used_ports: set[int]) -> int:
    for port in range(8800, 8990):
        if port not in used_ports:
            return port
    return 8899


def _generate_app_icon(
    out_png: Path,
    accent_hex: str = "#8B5CF6",
    title: str = "",
    prompt: str = "",
    icon_style: str = "auto",
) -> str:
    return generate_smart_icon(out_png, accent_hex=accent_hex, title=title, prompt=prompt, icon_style=icon_style)


def _scaffold_demo_app(app_dir: Path, app_id: str, title: str, wish_text: str, port: int, accent: str) -> None:
    app_dir.mkdir(parents=True, exist_ok=True)
    (app_dir / "static").mkdir(exist_ok=True)
    (app_dir / "data").mkdir(exist_ok=True)
    _generate_app_icon(app_dir / "assets" / f"{app_id}.png", accent)

    py_cmd = find_shared_python()
    manifest = {
        "id": app_id,
        "name": title,
        "short_name": title[:5],
        "description": wish_text[:80] or "由我的工具箱许愿池自动生成的小工具",
        "version": "1.0.0",
        "icon": "sparkles",
        "accent_color": accent,
        "category": "wish",
        "data_dir": "data",
        "enabled": True,
        "auto_start": False,
        "capabilities": ["mobile-web", "lan-access", "theme-sync"],
        **({"widget": existing["widget"]} if isinstance(existing.get("widget"), dict) else {}),
        "server": {
            "command": py_cmd,
            "args": ["-m", "uvicorn", "app:app", "--host", "{host}", "--port", "{port}"],
            "cwd": ".",
            "env": {},
            "port": port,
            "host": "0.0.0.0",
            "health_path": "/api/health",
            "desktop_path": "/",
            "mobile_path": "/",
            "extra_links": [],
        },
    }
    (app_dir / "toolbox.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    app_py = f'''import json
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse

app = FastAPI(title={title!r})
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
STORE = ROOT / "data" / "store.json"
STORE.parent.mkdir(parents=True, exist_ok=True)

def _read_store():
    if STORE.is_file():
        try:
            return json.loads(STORE.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {{"count": 0}}

@app.get("/api/health")
def health():
    return {{"status": "ok", "service": {app_id!r}, "version": "1.0.0"}}

@app.get("/api/state")
def get_state():
    return _read_store()

@app.post("/api/state")
def save_state(payload: dict):
    STORE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return payload

@app.get("/", response_class=HTMLResponse)
def index():
    return HTMLResponse((STATIC / "index.html").read_text(encoding="utf-8"), headers={{"Cache-Control": "no-cache"}})
'''
    (app_dir / "app.py").write_text(app_py, encoding="utf-8")

    safe_title = title.replace("<", "&lt;").replace(">", "&gt;")
    safe_wish = wish_text.replace("<", "&lt;").replace(">", "&gt;")
    html = f'''<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>{safe_title}</title>
  <style>
    :root {{ --canvas:#F5F2EB; --surface:#FCFAF6; --subtle:#EFECE4; --border:#E5DEC9; --ink:#1F1D1A; --muted:#6B655C; --accent:{accent}; }}
    html.theme-dark {{ --canvas:#0F1117; --surface:#181B24; --subtle:#202431; --border:#2A2F3D; --ink:#F3F4F6; --muted:#9CA3AF; }}
    * {{ box-sizing:border-box; }}
    html,body {{ margin:0; min-height:100dvh; background:var(--canvas); color:var(--ink); font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei UI",sans-serif; }}
    header {{ position:sticky; top:0; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 14px; background:var(--surface); border-bottom:1px solid var(--border); }}
    .back-pill {{ display:none; align-items:center; gap:4px; height:30px; padding:0 10px; border-radius:9999px; font-size:12px; font-weight:600; text-decoration:none; background:rgba(79,70,229,0.12); color:#4F46E5; border:1px solid rgba(79,70,229,0.28); }}
    main {{ max-width:520px; margin:0 auto; padding:18px 16px 84px; display:flex; flex-direction:column; gap:14px; }}
    .card {{ background:var(--surface); border:1px solid var(--border); border-radius:18px; padding:18px; }}
    .btn {{ border:none; border-radius:12px; padding:13px 18px; font-size:14px; font-weight:600; background:var(--accent); color:#fff; cursor:pointer; width:100%; }}
    .count {{ font-size:48px; font-weight:800; text-align:center; margin:12px 0; color:var(--accent); }}
  </style>
</head>
<body>
  <header>
    <div style="display:flex;align-items:center;gap:8px;">
      <a id="backBtn" class="back-pill" href="/tb-home">← 工具箱</a>
      <strong>✨ {safe_title}</strong>
    </div>
    <button id="themeBtn" style="border:1px solid var(--border);background:var(--subtle);color:var(--ink);border-radius:10px;padding:6px 10px;font-size:12px;">主题</button>
  </header>
  <main>
    <div class="card">
      <div style="font-size:12px;color:var(--muted);">🎉 许愿池自动生成并部署成功的测试小工具</div>
      <h2 style="margin:6px 0 8px;font-size:18px;">{safe_title}</h2>
      <p style="margin:0;font-size:13px;line-height:1.6;color:var(--muted);">你的愿望：{safe_wish}</p>
    </div>
    <div class="card">
      <div style="font-size:12px;color:var(--muted);text-align:center;">持久化计数测试（刷新不丢）</div>
      <div class="count" id="cnt">0</div>
      <button class="btn" id="addBtn">✨ 点我 +1</button>
    </div>
  </main>
  <script>
    const qs = new URLSearchParams(location.search);
    const t = qs.get("theme") || localStorage.getItem("wish_theme") || "light";
    if (t === "dark") document.documentElement.classList.add("theme-dark");
    const tb = qs.get("toolbox") || sessionStorage.getItem("myappmg_toolbox_url") || (window.parent !== window && window.parent.__MYAPPMG_SHELL__ ? "/tb-home" : "");
    if (tb) {{
      sessionStorage.setItem("myappmg_toolbox_url", tb);
      const b = document.getElementById("backBtn");
      b.href = tb;
      b.style.display = "inline-flex";
    }}
    document.getElementById("themeBtn").onclick = () => {{
      const dark = document.documentElement.classList.toggle("theme-dark");
      localStorage.setItem("wish_theme", dark ? "dark" : "light");
    }};
    let n = 0;
    fetch("/api/state").then(r=>r.json()).then(d=>{{ n = d.count || 0; document.getElementById("cnt").textContent = String(n); }}).catch(()=>{{}});
    document.getElementById("addBtn").onclick = () => {{
      n += 1;
      document.getElementById("cnt").textContent = String(n);
      fetch("/api/state", {{ method:"POST", headers:{{"Content-Type":"application/json"}}, body:JSON.stringify({{count:n}}) }}).catch(()=>{{}});
    }};
  </script>
</body>
</html>
'''
    (app_dir / "static" / "index.html").write_text(html, encoding="utf-8")


def _ensure_boilerplate(
    app_dir: Path,
    app_id: str,
    title: str,
    wish_text: str,
    port: int,
    accent: str,
    preserve_existing_desc: bool = True,
    icon_style: str = "auto",
    include_widget: Optional[bool] = None,
) -> None:
    """Guarantee valid directories, smart icon, and toolbox.json before & after AI generation."""
    app_dir.mkdir(parents=True, exist_ok=True)
    (app_dir / "static").mkdir(exist_ok=True)
    (app_dir / "data").mkdir(exist_ok=True)

    icon_path = app_dir / "assets" / f"{app_id}.png"
    if not icon_path.is_file():
        _generate_app_icon(icon_path, accent, title=title, prompt=wish_text, icon_style=icon_style)

    py_cmd = find_shared_python()
    manifest_file = app_dir / "toolbox.json"
    existing: Dict[str, Any] = {}
    if preserve_existing_desc and manifest_file.is_file():
        try:
            parsed = json.loads(manifest_file.read_text(encoding="utf-8"))
            if isinstance(parsed, dict):
                existing = parsed
        except Exception:
            existing = {}

    desc = str(existing.get("description") or "").strip() or (wish_text[:80] if wish_text else "由我的工具箱许愿池自动生成的小工具")
    short_name = str(existing.get("short_name") or "").strip() or title[:5]

    keep_widget = False
    if include_widget is False:
        keep_widget = False
    elif isinstance(existing.get("widget"), dict):
        keep_widget = True

    manifest = {
        "id": app_id,
        "name": title,
        "short_name": short_name,
        "description": desc,
        "version": str(existing.get("version") or "1.0.0"),
        "icon": str(existing.get("icon") or "sparkles"),
        "accent_color": accent,
        "category": "wish",
        "data_dir": "data",
        "enabled": True,
        "auto_start": False,
        "capabilities": ["mobile-web", "lan-access", "theme-sync"],
        **({"widget": existing["widget"]} if keep_widget else {}),
        "server": {
            "command": py_cmd,
            "args": ["-m", "uvicorn", "app:app", "--host", "{host}", "--port", "{port}"],
            "cwd": ".",
            "env": {},
            "port": port,
            "host": "0.0.0.0",
            "health_path": "/api/health",
            "desktop_path": "/",
            "mobile_path": "/",
            "extra_links": [],
        },
    }
    manifest_file.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


MOBILE_GUARD_STYLE = """<style id="myappmg-mobile-guard">
html, body { overflow-x: hidden !important; -webkit-text-size-adjust: 100%; touch-action: manipulation; overscroll-behavior-x: none; }
@media (max-width: 767px) { input, textarea, select { font-size: 16px !important; } }
</style>"""


def _enforce_mobile_html_guards(app_dir: Path) -> None:
    """Ensure generated static/index.html strictly disables iOS auto-zoom and horizontal overflow."""
    index_html = app_dir / "static" / "index.html"
    if not index_html.is_file():
        return
    try:
        html = index_html.read_text(encoding="utf-8")
        # 1. Enforce strict no-zoom viewport meta
        vp_tag = '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />'
        if re.search(r'<meta[^>]+name=["\']viewport["\'][^>]*>', html, flags=re.IGNORECASE):
            html = re.sub(r'<meta[^>]+name=["\']viewport["\'][^>]*>', vp_tag, html, count=1, flags=re.IGNORECASE)
        elif "</head>" in html:
            html = html.replace("</head>", f"  {vp_tag}\n</head>", 1)

        # 2. Inject mobile anti-zoom & anti-overflow style guard if not present
        if 'id="myappmg-mobile-guard"' not in html and "</head>" in html:
            html = html.replace("</head>", f"{MOBILE_GUARD_STYLE}\n</head>", 1)

        index_html.write_text(html, encoding="utf-8")
    except Exception:
        pass


def _verify_app_artifacts(app_dir: Path, py_cmd: str) -> tuple[bool, str]:
    """Verify app.py imports cleanly as a FastAPI app and static/index.html exists."""
    app_py = app_dir / "app.py"
    if not app_py.is_file():
        return False, "缺少 app.py 文件"
    index_html = app_dir / "static" / "index.html"
    if not index_html.is_file() or index_html.stat().st_size < 120:
        return False, "缺少有效的 static/index.html 页面"
    creationflags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
    try:
        res = subprocess.run(
            [py_cmd, "-c", "import app; assert hasattr(app, 'app'), 'missing FastAPI app'; print('IMPORT_OK')"],
            cwd=str(app_dir),
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=20,
            creationflags=creationflags,
        )
        if res.returncode != 0:
            err = (res.stderr or res.stdout or "").strip()
            return False, f"app.py 导入失败：{err[-600:]}"
        return True, "app.py 与 static/index.html 静态检查通过"
    except Exception as e:
        return False, f"语法检查异常：{e}"


def _save_ref_images(app_dir: Path, data_urls: List[str], ver: int) -> List[Path]:
    saved: List[Path] = []
    if not data_urls:
        return saved
    ref_dir = app_dir / ".refs"
    ref_dir.mkdir(parents=True, exist_ok=True)
    ts = int(time.time())
    for idx, data_url in enumerate(data_urls[:6]):
        raw_url = (data_url or "").strip()
        if not raw_url or "," not in raw_url:
            continue
        header, b64 = raw_url.split(",", 1)
        ext = "png"
        hl = header.lower()
        if "jpeg" in hl or "jpg" in hl:
            ext = "jpg"
        elif "webp" in hl:
            ext = "webp"
        try:
            raw = base64.b64decode(b64)
        except Exception:
            continue
        if not raw or len(raw) > 10 * 1024 * 1024:
            continue
        out = ref_dir / f"ref_v{ver}_{idx + 1}_{ts}.{ext}"
        out.write_bytes(raw)
        saved.append(out)
    return saved


def _build_apps_catalog_context(registry, exclude_app_id: str = "") -> str:
    """List installed sibling apps so AI can reference their code/UI or call their APIs."""
    if registry is None:
        return ""
    lines: List[str] = []
    try:
        for p in registry.list_plugins():
            if p.id == exclude_app_id:
                continue
            lines.append(
                f"- 「{p.name}」 ID=`{p.id}` 端口=`:{p.server.port}` 目录=`{p.project_dir}`"
                f"{f' 简介：{p.description[:50]}' if p.description else ''}"
            )
    except Exception:
        return ""
    if not lines:
        return ""
    joined = "\n".join(lines[:24])
    return f"""
【工具箱内已安装的其他小程序（支持参考设计 & 跨应用数据交互！）】
{joined}

如用户需求中提到**参考某某小程序**或**与其进行数据交互**：
1. **参考设计/代码**：你可以只读查阅上方对应目录中的 `app.py`、`static/index.html`、`toolbox.json`，复用其布局、配色、组件结构或业务逻辑（**严禁修改或删除其他小程序的任何文件和数据！**）。
2. **跨应用实时数据交互（推荐通过工具箱统一代理，局域网/Tailscale/隧道均零跨域可用）**：
   - 前端可直接请求：`fetch('/tb-api/plugin-api/{{目标ID}}/api/...')`（GET/POST/PUT/PATCH/DELETE 均自动转发到目标小程序）。
   - 后端也可直接访问本机：`http://127.0.0.1:{{目标端口}}/api/...`。
   - 调用前请先查看目标小程序源码确认其真实 API 路径与返回格式，并做好目标未启动时的友好降级提示（`try/catch`）。"""


def _build_agy_prompt(
    app_dir: Path,
    app_id: str,
    title: str,
    wish_text: str,
    port: int,
    accent: str,
    ref_images: Optional[List[Path]] = None,
    include_widget: bool = False,
    widget_desc: str = "",
    apps_context: str = "",
    habits_context: str = "",
) -> str:
    py_cmd = find_shared_python()
    valid_refs = [p for p in (ref_images or []) if p and p.is_file()]
    if valid_refs:
        ref_lines = "\n".join(f"- 参考图 {i + 1}：{p}" for i, p in enumerate(valid_refs))
        ref_section = (
            f"\n【用户附带的参考图 / 手绘草图（共 {len(valid_refs)} 张）】\n{ref_lines}\n"
            "- 请务必**逐张**调用 `read_file` 读取并仔细观察全部参考图，综合还原图中的布局比例、配色质感、核心控件排布与交互意图。\n"
        )
    else:
        ref_section = ""
    if include_widget:
        widget_rule = (
            f"   - **【必须实现】桌面小组件协议**：用户已明确勾选生成桌面小组件！"
            f"{f'小组件需求：{widget_desc}。' if widget_desc.strip() else ''}"
            f"请在 `app.py` 增加 `GET /api/widget` 返回 `{{\"title\": \"{title}\", \"value\": \"主数值\", \"subtitle\": \"辅助说明\", \"progress\": 0到100整数或null, \"accent\": \"{accent}\", \"actions\": [{{\"label\": \"操作\", \"method\": \"POST\", \"path\": \"/api/...\", \"body\": {{}}}}]}}`，"
            f"并在 `toolbox.json` 中保留/写入 `\"widget\": {{\"title\": \"{title}\", \"endpoint\": \"/api/widget\", \"default_size\": \"2x2\"}}`。"
        )
    else:
        widget_rule = (
            "   - **桌面小组件**：用户本次**未勾选**桌面小组件，**不要**编写 `/api/widget`，也**不要**在 `toolbox.json` 中添加 `\"widget\"` 字段。"
        )
    return f"""你正在作为「我的工具箱（AppGenie）许愿池」的自动化开发引擎工作。请根据用户愿望，在指定目录开发一个**真正完整可用、逻辑扎实、手机端竖屏体验极佳**的实用小工具。

【基本信息】
- 目标项目目录：{app_dir}
- 工具 ID：{app_id}（端口：{port}，品牌主色：{accent}）
- 显示名称：{title}
- 说明：`toolbox.json`、`data/`、`static/` 和已智能匹配主题的图标 `assets/{app_id}.png` 已预先生成好且校验合法，请**不要修改 `toolbox.json` 中的 id / port / server.command**，把全部精力放在写好 `app.py` 与 `static/index.html`（如果你能用 Python Pillow 绘制出更贴合主题的 512x512 高精度圆角 PNG 图标，也欢迎直接覆盖 `assets/{app_id}.png`，四周留 24px 透明边距）。
- 复用 Python 解释器（已预装 fastapi, uvicorn, pydantic, pillow，不要新建 venv，不要运行 npm install）：{py_cmd}

【用户愿望需求（请实现完整真实业务逻辑，绝不做空壳占位）】
{wish_text}{ref_section}{habits_context}{apps_context}

【联网调研与本地素材获取指南（重要！）】
- 如果用户需求中**提供了网页链接**，或要求**复刻经典软件/网站/老手机（如 QQ / 人人网 / 飞信 / 索尼爱立信等）**：
  - 你**可以**使用 `search_web` 检索资料，并用终端/Python（`urllib`/`httpx`/`curl`）访问公开网页快照或下载**真实静态素材图片/图标/音频**保存到 `{app_dir}\\static\\assets\\` 目录中，然后通过相对路径 `/static/assets/...` 或挂载路由离线加载！
  - 注意：**运行时页面仍禁止外链 CDN**（所有素材必须提前下载到本地 `static/` 目录下，这样局域网和离线也能秒开）。
  - 对于复杂 3D 外观或复古 UI，请先仔细规划几何结构/图层比例/材质光影/配色再编码，若确实无法获取某个受限/失效的原始安装包，请诚实在最后更新日志中说明，不要编造虚假声明。

【必须严格遵守的技术与手机 UI 规范】
1. `app.py`（FastAPI 后端）：
   - 暴露 FastAPI 实例名为 `app`，开启 CORS（`allow_origins=["*"]`）。
   - 必须提供 `GET /api/health` 返回 `{{"status": "ok", "service": "{app_id}"}}`。
   - 必须提供 `GET /` 返回 `static/index.html`（`HTMLResponse`，响应头带 `Cache-Control: no-cache`）。
   - 若 `static/` 下有额外本地资源，可用 `app.mount("/assets-local", StaticFiles(...))` 或类似路由暴露（避免与 `/tb-api` 冲突）。
   - 所有业务数据持久化保存在 `data/store.json`（或 `data/app.db`），首次运行自动初始化贴合场景的中文示例数据，并提供完整的增删改查 REST API（路径统一用 `/api/...`）。
{widget_rule}
2. `static/index.html`（单文件移动优先 Web UI）：
   - 内联全部 CSS 与 JS，**禁止引用任何外网 CDN / 外部字体 / 外部图标库**（纯内联 SVG 或本地 `static/` 资源），确保纯局域网离线秒开。
   - 双主题令牌（默认暖纸亮色 + `html.theme-dark` 深邃暗色）：
     - 亮色：`--canvas:#F5F2EB; --surface:#FCFAF6; --subtle:#EFECE4; --border:#E5DEC9; --ink:#1F1D1A; --muted:#6B655C; --accent:{accent};`
     - 暗色：`--canvas:#0F1117; --surface:#181B24; --subtle:#202431; --border:#2A2F3D; --ink:#F3F4F6; --muted:#9CA3AF;`
   - 启动时读取 `?theme=light|dark` 同步主题，顶部提供亮暗切换按钮。
   - 顶部导航栏最左上角放置返回胶囊按钮 `← 工具箱`（默认隐藏，当 URL 含 `?toolbox=` 或处于 `window.parent.__MYAPPMG_SHELL__` 壳层内时显示）：
     点击时优先执行 `if (window.parent && window.parent !== window && window.parent.__MYAPPMG_SHELL__) {{ window.parent.__MYAPPMG_SHELL__.closeApp(); return false; }}`，否则跳转 `/tb-home`。
   - 移动优先排版与防放大红线：`<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />`、所有 `input/textarea/select` 字体必须 `>= 16px`、弹窗内禁止 `autoFocus`、底部留出安全区 `padding-bottom: calc(28px + env(safe-area-inset-bottom))`、核心操作按钮高度 >= 44px、绝对禁止横向滚动溢出（`overflow-x: hidden`），所有 `fetch` 必须有 `try/catch` 兜底。
3. 写完后在 `{app_dir}` 执行 `{py_cmd} -c "import app; assert hasattr(app, 'app'); print('OK')"` 验证通过即可结束，**不要启动常驻 uvicorn 占用端口**（工具箱会自动拉起服务）。
4. **【强制收尾格式】** 在你最终回复的末尾，必须用简明易懂的中文附上：
【本版应用简介】
（用 1~2 句、60 字以内的纯中文概括这个应用当前能做什么，将直接显示在电脑端应用广场卡片上）
【本版更新日志】
- 完成了……
- 加入了……
"""


def _build_iterate_prompt(
    app_dir: Path,
    app_id: str,
    title: str,
    change_request: str,
    port: int,
    ref_images: Optional[List[Path]] = None,
    apps_context: str = "",
    habits_context: str = "",
) -> str:
    py_cmd = find_shared_python()
    valid_refs = [p for p in (ref_images or []) if p and p.is_file()]
    if valid_refs:
        ref_lines = "\n".join(f"- 参考图 {i + 1}：{p}" for i, p in enumerate(valid_refs))
        ref_section = (
            f"\n【用户附带的修改参考图 / 截图（共 {len(valid_refs)} 张）】\n{ref_lines}\n"
            "- 请先**逐张**调用 `read_file` 查看所有图片，逐项比对并精准修复图中展示的问题或还原图中设计。\n"
        )
    else:
        ref_section = ""
    return f"""你正在对「我的工具箱（AppGenie）」中已部署的小工具「{title}」（ID: {app_id}，端口 {port}）进行增量优化修改。

【项目目录】
{app_dir}

【用户本次修改/新增需求】
{change_request}{ref_section}{habits_context}{apps_context}

【要求】
1. 先仔细阅读 {app_dir} 下现有的 `app.py`、`toolbox.json` 与 `static/index.html`，在**保留已有功能与 `data/` 数据、`toolbox.json` 端口配置、左上角 `← 工具箱` 返回壳层按钮与亮暗主题同步**的前提下，精准彻底完成用户的新需求。
2. 如需求中包含链接、需要查询资料或获取真实复古素材图片/图标，请积极使用 `search_web` 与 Python HTTP 请求下载到本地 `static/` 目录中使用（运行时禁止外链 CDN）；若某资源受限或不可达，请在更新日志中如实说明。
3. 保持单文件零外网 CDN、手机端单手操作友好、无横向溢出。
4. 修改完成后用 `{py_cmd} -c "import app; assert hasattr(app, 'app'); print('OK')"` 验证无语法错误即可结束，不要启动常驻服务器（工具箱会自动重启该工具服务）。
5. **【强制收尾格式】** 在你最终回复的末尾，必须用简明易懂的中文附上：
【本版应用简介】
（结合本次迭代幅度，用 1~2 句、60 字以内的纯中文概括这个应用当前的完整功能，将显示在电脑端应用广场卡片上；若只是小修 bug 可保持概括不变）
【本版更新日志】
- 优化/新增了……
- 修复了……"""


def _build_widget_prompt(
    app_dir: Path,
    app_id: str,
    title: str,
    accent: str,
    widget_desc: str,
    port: int,
) -> str:
    py_cmd = find_shared_python()
    desc_text = widget_desc.strip() or f"请根据「{title}」最核心的数据和快捷操作，设计一个真正实用、一眼能看懂状态的手机桌面小组件。"
    return f"""你正在为「我的工具箱（AppGenie）」中已部署的小工具「{title}」（ID: {app_id}，端口 {port}）**新增或重新设计桌面小组件**。

【项目目录】
{app_dir}

【用户的小组件需求】
{desc_text}

【必须严格遵守】
1. 先阅读 `app.py`、`toolbox.json` 与 `data/` 中现有数据结构，**不要破坏主应用页面和已有数据**。
2. 在 `app.py` 中实现（或重写）`GET /api/widget`，返回 JSON：
   `{{"title": "{title}", "value": "醒目主数值或当前状态", "subtitle": "有价值的辅助信息", "progress": 0到100整数或null, "accent": "{accent}", "actions": [{{"label": "快捷按钮文案", "method": "POST", "path": "/api/...", "body": {{}}}}]}}`
   - 若包含 `actions`，确保对应的后端 POST 接口真实存在且修改 `data/` 持久化数据！
3. 在 `toolbox.json` 中写入（保留其他所有字段不变）：
   `"widget": {{"title": "{title}", "endpoint": "/api/widget", "default_size": "2x2"}}`
4. 完成后执行 `{py_cmd} -c "import app; assert hasattr(app, 'app'); print('OK')"` 验证通过即可，不要启动常驻服务器。
5. **【强制收尾格式】** 最终回复末尾附上：
【本版更新日志】
- 新增/重做了桌面小组件……"""


class WishPoolManager:
    def __init__(self) -> None:
        self._wishes: List[Dict[str, Any]] = []
        self._active_procs: Dict[str, subprocess.Popen] = {}
        self._lock = threading.Lock()
        self._agy_queue_lock: Optional[asyncio.Lock] = None
        self._load()

    def _get_queue_lock(self) -> asyncio.Lock:
        if self._agy_queue_lock is None:
            self._agy_queue_lock = asyncio.Lock()
        return self._agy_queue_lock

    def _load(self) -> None:
        if WISHES_FILE.is_file():
            try:
                self._wishes = json.loads(WISHES_FILE.read_text(encoding="utf-8"))
                # Recover any stale "generating" wishes from before a restart
                changed = False
                for w in self._wishes:
                    if w.get("status") in ("generating", "validating", "deploying"):
                        w["status"] = "failed"
                        w["status_text"] = "上次运行中断"
                        w["error"] = "工具箱或虚拟机重启导致任务中断。点击「确认并恢复可用」即可继续正常迭代或打开使用，也可点击「重试上次任务」。"
                        changed = True
                if changed:
                    self._save()
            except Exception:
                self._wishes = []

    def _save(self) -> None:
        tmp = WISHES_FILE.with_suffix(WISHES_FILE.suffix + ".tmp")
        tmp.write_text(json.dumps(self._wishes, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, WISHES_FILE)

    def ensure_wish_for_plugin(self, plugin: PluginConfig) -> Dict[str, Any]:
        """Find or create a wish record bound to a wish-category plugin so Plugins tab always has full controls."""
        with self._lock:
            for w in self._wishes:
                if w.get("app_id") == plugin.id:
                    return dict(w)
        app_dir = Path(plugin.project_dir)
        snaps = self._list_snapshots(app_dir) if app_dir.is_dir() else []
        now_s = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        wish_id = f"w_relink_{plugin.id}"
        wish = {
            "id": wish_id,
            "app_id": plugin.id,
            "title": plugin.name,
            "prompt": plugin.description or f"已关联的小程序「{plugin.name}」",
            "mode": "agy",
            "accent": plugin.accent_color or "#8B5CF6",
            "icon_style": "auto",
            "effort": "medium",
            "model": "",
            "include_widget": bool(plugin.widget),
            "widget_desc": "",
            "port": plugin.server.port,
            "version": max(snaps) if snaps else 1,
            "has_ref_image": False,
            "ref_image_count": 0,
            "has_snapshot": bool(snaps),
            "project_dir": str(app_dir),
            "status": "done",
            "status_text": f"已上线运行（端口 {plugin.server.port}）",
            "error": "",
            "changelog": "",
            "version_logs": {},
            "log_count": 0,
            "created_at": now_s,
            "updated_at": now_s,
            "logs": [f"[{datetime.now().strftime('%H:%M:%S')}] 已从插件目录自动恢复许愿池关联。"],
        }
        with self._lock:
            self._wishes.insert(0, wish)
            self._save()
        return dict(wish)

    def recover_wish(self, wish_id: str, registry) -> Dict[str, Any]:
        """Acknowledge an interrupted/failed task and restore the wish record back to usable 'done' state."""
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        if w.get("status") in ("generating", "validating", "deploying"):
            raise ValueError("当前任务正在执行中，如需中止请先点击「取消任务」")
        app_dir = Path(w.get("project_dir", ""))
        snaps = self._list_snapshots(app_dir) if app_dir.is_dir() else []
        plugin = registry.get_plugin(w.get("app_id", ""))
        # If the failed attempt bumped version without a completed snapshot, keep current or last good version info
        port = plugin.server.port if plugin else int(w.get("port", 0))
        self._log(wish_id, "用户已确认上次失败/中断状态，记录已恢复为可用状态（保留现有代码与快照）。")
        self._update(
            wish_id,
            status="done",
            status_text=f"已恢复可用（端口 {port}）",
            error="",
            has_snapshot=bool(snaps),
        )
        return self.get_wish(wish_id) or w

    async def retry_last_wish(self, wish_id: str, registry, pm) -> Dict[str, Any]:
        """Retry the last failed/interrupted wish or iteration request on the SAME app."""
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        if w.get("status") in ("generating", "validating", "deploying"):
            raise ValueError("当前任务正在执行中，请勿重复提交")
        last_req = w.get("last_request") or {}
        req_prompt = str(last_req.get("prompt") or w.get("prompt") or "").strip()
        req_effort = str(last_req.get("effort") or w.get("effort") or "medium").strip()
        req_model = str(last_req.get("model") or w.get("model") or "").strip()
        is_widget = bool(last_req.get("widget_mode", False))
        w_desc = str(last_req.get("widget_desc") or w.get("widget_desc") or "").strip()
        app_dir = Path(w["project_dir"])
        if not app_dir.is_dir() or not (app_dir / "app.py").is_file():
            # Initial generation failed before app.py existed -> re-run initial pipeline
            self._update(wish_id, status="generating", status_text="正在重试初始生成...", error="", started_ts=time.time())
            self._log(wish_id, "⚡ AI大人重新发力！重试上次未完成的生成任务。")
            asyncio.create_task(
                self._execute_pipeline(
                    wish_id, app_dir, w["app_id"], w["title"], req_prompt,
                    int(w["port"]), w.get("accent", "#8B5CF6"), req_effort, "agy", False,
                    registry, pm, model=req_model,
                    include_widget=bool(w.get("include_widget", False)),
                    widget_desc=w_desc, icon_style=str(w.get("icon_style") or "auto"),
                    target_version=int(w.get("version", 1)),
                )
            )
            return self.get_wish(wish_id) or w
        # Re-run as iteration on the existing app (preserving current code & snapshots!)
        return await self.iterate_wish(
            wish_id,
            req_prompt,
            req_effort,
            registry=registry,
            pm=pm,
            display_note=f"重试：{req_prompt[:60]}",
            model=req_model,
            widget_mode=is_widget,
            widget_desc=w_desc,
        )

    def analyze_personal_habits(self, use_ai: bool = True) -> Dict[str, Any]:
        """Distill recurring user preferences from all past wish prompts & iteration requests."""
        with self._lock:
            wishes = [dict(w) for w in self._wishes]
        if not wishes:
            return {"habits": "", "source": "empty", "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")}

        # Build concise digest of user instructions across all wish apps
        corpus_parts: List[str] = []
        for w in wishes[:20]:
            p = (w.get("prompt") or "").strip()
            if p:
                corpus_parts.append(f"【{w.get('title', '未命名')}】\n{p[:1800]}")
        corpus = "\n\n".join(corpus_parts)[:10000]

        agy_exe = find_agy_cli() if use_ai else None
        if agy_exe:
            prompt_txt = (
                "请仔细阅读以下用户向 AI 许愿池提交过的全部小程序需求与迭代指令，"
                "提炼出 **6~10 条简洁、可执行、跨项目通用的「用户个人使用习惯与偏好规则」**。\n"
                "要求：\n"
                "- 只总结真正反复出现的共性偏好（如视觉还原度要求、素材来源要求、去多余提示、交互手感、多版本逻辑等），不要列某个单一 App 的专属剧情。\n"
                "- 直接输出纯中文要点列表（每条 `- ` 开头，简明扼要），不要寒暄。\n\n"
                f"历史指令如下：\n{corpus}"
            )
            creationflags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
            try:
                res = subprocess.run(
                    [agy_exe, "--print", prompt_txt, "--mode", "auto", "--effort", "low", "--disable-slash-commands", "--print-timeout", "90s"],
                    stdin=subprocess.DEVNULL,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=100,
                    creationflags=creationflags,
                )
                out = (res.stdout or "").strip()
                lines = [ln.strip() for ln in out.splitlines() if ln.strip()]
                bullets = [ln for ln in lines if ln.startswith(("-", "•", "*"))]
                cleaned = "\n".join(bullets) if bullets else "\n".join(lines[:10])
                if res.returncode == 0 and len(cleaned) >= 20:
                    return {
                        "habits": cleaned[:1600],
                        "source": "agy",
                        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                    }
            except Exception:
                pass

        # Fast local heuristic fallback (guarantees button always gives a smart draft!)
        lower = corpus.lower()
        found: List[str] = []
        if any(k in lower for k in ("复刻", "还原", "像素级", "原版")):
            found.append("- 极致还原优先：复刻经典软件/手机/网站时，必须严格还原真实历史界面、配色、子菜单、弹窗与操作逻辑，禁止只改配色敷衍。")
        if any(k in lower for k in ("不要自己生成", "不要ai美术", "真实素材", "安装包", "快照", "下载")):
            found.append("- 禁止假素材/臆造图：优先通过联网检索历史网页快照、百科与多地区公开资源（不限大陆，含日版等）并下载到本地 `static/`，切勿自行生成廉价假图。")
        if any(k in lower for k in ("各个版本", "版本选择", "版本切换", "历代", "2006", "2009")):
            found.append("- 多版本独立体验：涉及历史版本切换时，每个版本都要体现真实不同的 UI 与交互逻辑，尽量与已有复刻项目保持一致的版本切换体验。")
        if any(k in lower for k in ("提示不要了", "不需要提示", "顶部", "多余", "浮窗", "弹窗")):
            found.append("- 克制清爽 UI：避免多余的顶部瞬时提示条或风格违和的现代弹窗；二级窗口与弹窗应与当前主题/年代风格保持高度一致。")
        if any(k in lower for k in ("3d", "建模", "穿模", "弧度", "高度", "按键", "对齐")):
            found.append("- 注重细节与手感：按钮要有按压反馈动画，文字图标严格对齐，3D 外观注意倒角弧度、凸起层次与防穿模。")
        if any(k in lower for k in ("参考", "交互", "不需要真实通信", "前端")):
            found.append("- 前端完整可玩：无需真实后端联网通信，但前端交互与内置示例数据必须充实扎实、零占位空壳。")
        if not found:
            found.append("- 手机竖屏单手友好，零外网 CDN 离线秒开，保留暖纸亮色与深邃暗色双主题以及左上角返回工具箱按钮。")
        return {
            "habits": "\n".join(found),
            "source": "heuristic",
            "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        }

    def list_wishes(self) -> List[Dict[str, Any]]:
        with self._lock:
            items = [dict(w) for w in self._wishes]
        # Always sort by most recently updated/created descending!
        items.sort(key=lambda w: (w.get("updated_at") or w.get("created_at") or "", w.get("created_at") or ""), reverse=True)
        return items

    def get_wish(self, wish_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            for w in self._wishes:
                if w["id"] == wish_id:
                    return dict(w)
        return None

    def _log_file(self, wish_id: str) -> Path:
        WISH_LOGS_DIR.mkdir(parents=True, exist_ok=True)
        return WISH_LOGS_DIR / f"{wish_id}.log"

    def get_full_logs(self, wish_id: str) -> Dict[str, Any]:
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        lf = self._log_file(wish_id)
        if lf.is_file():
            try:
                lines = lf.read_text(encoding="utf-8", errors="replace").splitlines()
                return {"wish_id": wish_id, "title": w.get("title", ""), "lines": lines, "total": len(lines), "from_file": True}
            except Exception:
                pass
        fallback = list(w.get("logs") or [])
        return {"wish_id": wish_id, "title": w.get("title", ""), "lines": fallback, "total": len(fallback), "from_file": False}

    def _update(self, wish_id: str, **fields) -> None:
        with self._lock:
            for w in self._wishes:
                if w["id"] == wish_id:
                    w.update(fields)
                    w["updated_at"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                    break
            self._save()

    def _log(self, wish_id: str, line: str) -> None:
        ts = datetime.now().strftime("%H:%M:%S")
        entry = f"[{ts}] {line.rstrip()}"
        # Append FULL untruncated log to disk file
        try:
            lf = self._log_file(wish_id)
            with lf.open("a", encoding="utf-8") as fp:
                fp.write(entry + "\n")
        except Exception:
            pass
        with self._lock:
            for w in self._wishes:
                if w["id"] == wish_id:
                    logs = w.setdefault("logs", [])
                    logs.append(entry)
                    w["log_count"] = int(w.get("log_count") or (len(logs) - 1)) + 1
                    # Keep recent preview tail in wishes.json for fast polling
                    if len(logs) > 200:
                        del logs[:-200]
                    break
            self._save()

    def _kill_proc_tree(self, pid: int) -> None:
        try:
            p = psutil.Process(pid)
            for c in p.children(recursive=True):
                try:
                    c.terminate()
                except psutil.Error:
                    pass
            p.terminate()
            psutil.wait_procs([p], timeout=2.0)
        except Exception:
            pass

    async def cancel_wish(self, wish_id: str) -> bool:
        with self._lock:
            proc = self._active_procs.pop(wish_id, None)
        if proc and proc.poll() is None:
            await asyncio.to_thread(self._kill_proc_tree, proc.pid)
        self._log(wish_id, "用户手动取消了当前任务。")
        self._update(wish_id, status="failed", status_text="已取消", error="任务已被手动取消")
        return True

    def delete_wish(self, wish_id: str) -> bool:
        try:
            lf = self._log_file(wish_id)
            if lf.is_file():
                lf.unlink(missing_ok=True)
        except Exception:
            pass
        with self._lock:
            before = len(self._wishes)
            self._wishes = [w for w in self._wishes if w["id"] != wish_id]
            if len(self._wishes) != before:
                self._save()
                return True
        return False

    async def purge_wish_and_app(self, wish_id: str, registry, pm) -> bool:
        """Stop service, uninstall from Toolbox, delete wish record, and delete wish_apps/<app_id> folder."""
        w = self.get_wish(wish_id)
        if not w:
            return False
        await self.cancel_wish(wish_id)
        app_id = w.get("app_id", "")
        if app_id:
            plugin = registry.get_plugin(app_id)
            if plugin:
                await pm.stop(plugin)
                registry.remove_plugin(app_id)
        proj_dir = Path(w.get("project_dir", ""))
        # Safety check: only delete inside WISH_APPS_DIR
        try:
            if proj_dir.exists() and WISH_APPS_DIR.resolve() in proj_dir.resolve().parents:
                await asyncio.to_thread(shutil.rmtree, proj_dir, True)
        except Exception:
            pass
        return self.delete_wish(wish_id)

    async def create_and_run_wish(
        self,
        title: str,
        prompt: str,
        mode: str,
        accent: str,
        effort: str,
        registry,
        pm,
        image_data_url: str = "",
        image_data_urls: Optional[List[str]] = None,
        model: str = "",
        include_widget: bool = False,
        widget_desc: str = "",
        icon_style: str = "auto",
    ) -> Dict[str, Any]:
        clean_prompt = prompt.strip()
        clean_title = (title.strip() or clean_prompt[:10] or "许愿小工具").strip()
        with self._lock:
            wish_ports = {int(w.get("port", 0)) for w in self._wishes if w.get("port")}
        used_ports = {p.server.port for p in registry.list_plugins()} | wish_ports | {9000}
        port = _pick_free_port(used_ports)
        app_id = _slugify(clean_title)
        app_dir = (WISH_APPS_DIR / app_id).resolve()
        use_accent = accent if re.match(r"^#[0-9a-fA-F]{6}$", accent or "") else "#8B5CF6"
        use_effort = effort if effort in ALLOWED_EFFORTS else "medium"
        use_model = (model or "").strip()
        use_icon_style = (icon_style or "auto").strip()
        all_imgs = list(image_data_urls or [])
        if image_data_url and image_data_url not in all_imgs:
            all_imgs.insert(0, image_data_url)
        ref_images = await asyncio.to_thread(_save_ref_images, app_dir, all_imgs, 1) if all_imgs else []

        wish_id = f"w_{int(time.time() * 1000)}"
        first_log = f"[{datetime.now().strftime('%H:%M:%S')}] ⚡ AI大人开始正在发力！"
        try:
            self._log_file(wish_id).write_text(first_log + "\n", encoding="utf-8")
        except Exception:
            pass

        wish = {
            "id": wish_id,
            "app_id": app_id,
            "title": clean_title,
            "prompt": clean_prompt,
            "mode": mode,
            "accent": use_accent,
            "icon_style": use_icon_style,
            "effort": use_effort,
            "model": use_model,
            "include_widget": bool(include_widget),
            "widget_desc": (widget_desc or "").strip(),
            "port": port,
            "version": 1,
            "has_ref_image": bool(ref_images),
            "ref_image_count": len(ref_images),
            "project_dir": str(app_dir),
            "status": "generating",
            "status_text": "正在启动生成任务...",
            "error": "",
            "changelog": "",
            "version_logs": {},
            "log_count": 1,
            "started_ts": time.time(),
            "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "logs": [first_log],
            "last_request": {
                "prompt": clean_prompt,
                "effort": use_effort,
                "model": use_model,
                "widget_mode": False,
                "widget_desc": (widget_desc or "").strip(),
            },
        }

        with self._lock:
            self._wishes.insert(0, wish)
            self._save()

        asyncio.create_task(
            self._execute_pipeline(
                wish["id"],
                app_dir,
                app_id,
                clean_title,
                clean_prompt,
                port,
                use_accent,
                use_effort,
                mode,
                False,
                registry,
                pm,
                ref_images=ref_images,
                model=use_model,
                include_widget=bool(include_widget),
                widget_desc=(widget_desc or "").strip(),
                icon_style=use_icon_style,
                target_version=1,
            )
        )
        return wish

    def _snapshot_app(self, app_dir: Path, ver: int, note: str = "", changelog: str = "") -> None:
        snap_dir = app_dir / ".snapshots" / f"v{ver}"
        snap_dir.mkdir(parents=True, exist_ok=True)
        for rel in ("app.py", "toolbox.json"):
            src = app_dir / rel
            if src.is_file():
                shutil.copy2(src, snap_dir / rel)
        static_src = app_dir / "static"
        if static_src.is_dir():
            static_dst = snap_dir / "static"
            if static_dst.exists():
                shutil.rmtree(static_dst, ignore_errors=True)
            shutil.copytree(static_src, static_dst)
        meta_file = snap_dir / "meta.json"
        existing_meta: Dict[str, Any] = {}
        if meta_file.is_file():
            try:
                existing_meta = json.loads(meta_file.read_text(encoding="utf-8"))
            except Exception:
                existing_meta = {}
        meta = {
            "version": ver,
            "saved_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "note": (note or existing_meta.get("note") or "")[:200],
            "changelog": (changelog or existing_meta.get("changelog") or "")[:800],
        }
        meta_file.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    def _list_snapshots(self, app_dir: Path) -> List[int]:
        snap_root = app_dir / ".snapshots"
        if not snap_root.is_dir():
            return []
        vers = []
        for p in snap_root.iterdir():
            if p.is_dir() and p.name.startswith("v") and p.name[1:].isdigit():
                vers.append(int(p.name[1:]))
        return sorted(vers, reverse=True)

    def list_wish_versions(self, wish_id: str) -> Dict[str, Any]:
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        app_dir = Path(w["project_dir"])
        cur_ver = int(w.get("version", 1))
        version_logs = w.get("version_logs") or {}
        items: List[Dict[str, Any]] = []
        for v in self._list_snapshots(app_dir):
            meta_file = app_dir / ".snapshots" / f"v{v}" / "meta.json"
            meta: Dict[str, Any] = {"version": v, "saved_at": "", "note": "历史迭代快照", "changelog": ""}
            if meta_file.is_file():
                try:
                    meta.update(json.loads(meta_file.read_text(encoding="utf-8")))
                except Exception:
                    pass
            if not meta.get("changelog") and str(v) in version_logs:
                meta["changelog"] = version_logs[str(v)]
            meta["is_current"] = v == cur_ver
            items.append(meta)
        return {"current_version": cur_ver, "versions": items}

    async def rollback_wish(
        self,
        wish_id: str,
        registry,
        pm,
        target_version: Optional[int] = None,
    ) -> Dict[str, Any]:
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        if w.get("status") in ("generating", "validating", "deploying"):
            raise ValueError("当前任务正在执行中，请等待完成或取消后再切换版本")
        app_dir = Path(w["project_dir"])
        cur_ver = int(w.get("version", 1))
        snaps = self._list_snapshots(app_dir)
        if not snaps:
            raise ValueError("暂无可回滚的历史快照版本")

        if target_version is not None:
            if int(target_version) not in snaps:
                raise ValueError(f"未找到 v{target_version} 快照版本")
            chosen_ver = int(target_version)
        else:
            # Default to latest snapshot different from current version if possible
            others = [v for v in snaps if v != cur_ver]
            chosen_ver = others[0] if others else snaps[0]

        # Preserve current version as a snapshot before switching so user can switch back anytime!
        if cur_ver not in snaps and (app_dir / "app.py").is_file():
            await asyncio.to_thread(self._snapshot_app, app_dir, cur_ver, f"切换至 v{chosen_ver} 前自动保存")

        snap_dir = app_dir / ".snapshots" / f"v{chosen_ver}"
        for rel in ("app.py", "toolbox.json"):
            src = snap_dir / rel
            if src.is_file():
                shutil.copy2(src, app_dir / rel)
        static_src = snap_dir / "static"
        if static_src.is_dir():
            static_dst = app_dir / "static"
            if static_dst.exists():
                shutil.rmtree(static_dst, ignore_errors=True)
            shutil.copytree(static_src, static_dst)

        plugin = registry.get_plugin(w["app_id"])
        # Sync registry metadata (description, widget, name, accent) with the restored toolbox.json
        mf = app_dir / "toolbox.json"
        if plugin and mf.is_file():
            try:
                raw_mf = json.loads(mf.read_text(encoding="utf-8"))
                pdata = plugin.model_dump()
                for f in ("name", "short_name", "description", "accent_color"):
                    if raw_mf.get(f):
                        pdata[f] = raw_mf[f]
                pdata["widget"] = raw_mf.get("widget")
                plugin = PluginConfig.model_validate(pdata)
                registry.upsert_plugin(plugin)
            except Exception:
                pass
        if plugin:
            await pm.stop(plugin)
            await pm.start(plugin)

        self._log(wish_id, f"已切换至 v{chosen_ver} 快照并重启服务。")
        self._update(
            wish_id,
            status="done",
            version=chosen_ver,
            status_text=f"已切换至 v{chosen_ver} 并重启上线",
            error="",
            has_snapshot=bool(self._list_snapshots(app_dir)),
        )
        return self.get_wish(wish_id) or w

    def export_wish_data_zip_bytes(self, wish_id: str) -> tuple[str, bytes]:
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        data_dir = Path(w["project_dir"]) / "data"
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
            if data_dir.is_dir():
                for root, _, files in os.walk(data_dir):
                    for fname in files:
                        fpath = Path(root) / fname
                        rel = fpath.relative_to(data_dir)
                        zf.write(fpath, f"data/{rel.as_posix()}")
        return f"{w['app_id']}_data.zip", buf.getvalue()

    async def reset_wish_data(self, wish_id: str, registry, pm) -> Dict[str, Any]:
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        if w.get("status") in ("generating", "validating", "deploying"):
            raise ValueError("当前任务正在执行中，请等待完成或取消后再重置数据")
        app_dir = Path(w["project_dir"])
        data_dir = app_dir / "data"
        plugin = registry.get_plugin(w["app_id"])
        was_running = False
        if plugin:
            st = await pm.get_status(plugin)
            was_running = bool(st.get("running"))
            if was_running:
                await pm.stop(plugin)

        if data_dir.is_dir() and WISH_APPS_DIR.resolve() in data_dir.resolve().parents:
            await asyncio.to_thread(shutil.rmtree, data_dir, True)
        data_dir.mkdir(parents=True, exist_ok=True)

        if plugin and was_running:
            await pm.start(plugin)

        self._log(wish_id, "已清空该小工具的本地 data/ 数据并恢复初始状态。")
        return self.get_wish(wish_id) or w

    def export_wish_zip_bytes(self, wish_id: str) -> tuple[str, bytes]:
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        app_dir = Path(w["project_dir"])
        if not app_dir.is_dir():
            raise FileNotFoundError("项目目录不存在")
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
            for root, dirs, files in os.walk(app_dir):
                dirs[:] = [d for d in dirs if d not in ("__pycache__", ".snapshots", ".venv", ".refs")]
                for fname in files:
                    fpath = Path(root) / fname
                    rel = fpath.relative_to(app_dir)
                    zf.write(fpath, f"{w['app_id']}/{rel.as_posix()}")
        return f"{w['app_id']}.zip", buf.getvalue()

    async def iterate_wish(
        self,
        wish_id: str,
        change_request: str,
        effort: str,
        registry,
        pm,
        image_data_url: str = "",
        image_data_urls: Optional[List[str]] = None,
        display_note: str = "",
        model: str = "",
        widget_mode: bool = False,
        widget_desc: str = "",
    ) -> Dict[str, Any]:
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        if w.get("status") in ("generating", "validating", "deploying"):
            raise ValueError("当前任务正在执行中，请等待完成或取消后再发起新迭代")
        app_dir = Path(w["project_dir"])
        if not app_dir.is_dir():
            raise FileNotFoundError(f"工具目录不存在：{app_dir}")

        cur_ver = int(w.get("version", 1))
        short_note = (display_note or change_request).strip()
        prev_changelog = str(w.get("changelog") or "")
        prev_note = f"迭代前稳定版（接下来修改：{short_note[:60]}）"
        await asyncio.to_thread(self._snapshot_app, app_dir, cur_ver, prev_note, prev_changelog)

        # Ensure next version is always strictly greater than all existing snapshots
        existing_snaps = self._list_snapshots(app_dir)
        next_ver = max([cur_ver] + existing_snaps) + 1
        all_imgs = list(image_data_urls or [])
        if image_data_url and image_data_url not in all_imgs:
            all_imgs.insert(0, image_data_url)
        ref_images = await asyncio.to_thread(_save_ref_images, app_dir, all_imgs, next_ver) if all_imgs else []
        use_effort = effort if effort in ALLOWED_EFFORTS else (w.get("effort") if w.get("effort") in ALLOWED_EFFORTS else "medium")
        use_model = (model if model is not None else w.get("model") or "").strip()
        updates: Dict[str, Any] = {
            "status": "generating",
            "status_text": f"正在调用 Antigravity {'重做小组件' if widget_mode else '迭代'} v{next_ver}...",
            "error": "",
            "version": next_ver,
            "effort": use_effort,
            "model": use_model,
            "has_snapshot": True,
            "has_ref_image": bool(ref_images) or bool(w.get("has_ref_image")),
            "ref_image_count": len(ref_images),
            "started_ts": time.time(),
            "prompt": f"{w['prompt']}\n[v{next_ver} {'小组件' if widget_mode else '修改'}] {short_note}",
            "last_request": {
                "prompt": change_request.strip(),
                "effort": use_effort,
                "model": use_model,
                "widget_mode": widget_mode,
                "widget_desc": widget_desc.strip(),
            },
        }
        if widget_mode:
            updates["include_widget"] = True
            updates["widget_desc"] = widget_desc.strip()
        self._update(wish_id, **updates)
        self._log(wish_id, "⚡ AI大人开始正在发力！")
        self._log(wish_id, f"已自动备份 v{cur_ver} 快照，开始 v{next_ver}（思考深度：{use_effort}{f' · 模型：{use_model}' if use_model else ''}）：{short_note}")

        asyncio.create_task(
            self._execute_pipeline(
                wish_id,
                app_dir,
                w["app_id"],
                w["title"],
                change_request.strip(),
                int(w["port"]),
                w.get("accent", "#8B5CF6"),
                use_effort,
                "agy",
                True,
                registry,
                pm,
                ref_images=ref_images,
                model=use_model,
                include_widget=True if widget_mode else bool(w.get("include_widget", False)),
                widget_desc=widget_desc.strip() if widget_mode else str(w.get("widget_desc") or ""),
                icon_style=str(w.get("icon_style") or "auto"),
                widget_mode=widget_mode,
                target_version=next_ver,
            )
        )
        return self.get_wish(wish_id) or w

    async def remove_widget(self, wish_id: str, registry, pm) -> Dict[str, Any]:
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        if w.get("status") in ("generating", "validating", "deploying"):
            raise ValueError("当前任务正在执行中，请等待完成或取消后再移除小组件")
        app_dir = Path(w["project_dir"])
        mf = app_dir / "toolbox.json"
        if mf.is_file():
            raw = json.loads(mf.read_text(encoding="utf-8"))
            raw.pop("widget", None)
            mf.write_text(json.dumps(raw, ensure_ascii=False, indent=2), encoding="utf-8")
        plugin = registry.get_plugin(w["app_id"])
        if plugin:
            data = plugin.model_dump()
            data["widget"] = None
            updated = PluginConfig.model_validate(data)
            registry.upsert_plugin(updated)
        self._log(wish_id, "已移除桌面小组件声明（toolbox.json widget）。")
        self._update(wish_id, include_widget=False, widget_desc="")
        return self.get_wish(wish_id) or w

    async def _execute_pipeline(
        self,
        wish_id: str,
        app_dir: Path,
        app_id: str,
        title: str,
        wish_text: str,
        port: int,
        accent: str,
        effort: str,
        mode: str,
        is_iterate: bool,
        registry,
        pm,
        ref_images: Optional[List[Path]] = None,
        model: str = "",
        include_widget: bool = False,
        widget_desc: str = "",
        icon_style: str = "auto",
        widget_mode: bool = False,
        target_version: int = 1,
    ) -> None:
        try:
            if mode == "demo" and not is_iterate:
                self._update(wish_id, status="generating", status_text="正在按工具箱规范快速生成 Demo 小工具...")
                self._log(wish_id, f"创建目标目录：{app_dir}（端口 {port}）")
                await asyncio.to_thread(_scaffold_demo_app, app_dir, app_id, title, wish_text, port, accent)
                self._log(wish_id, "已生成 app.py、static/index.html、toolbox.json 与专属图标。")
            else:
                agy_exe = find_agy_cli()
                if not agy_exe:
                    raise FileNotFoundError("未找到本机 Antigravity CLI (agy.exe)。")

                queue_lock = self._get_queue_lock()
                if queue_lock.locked():
                    self._update(wish_id, status="generating", status_text="排队中，等待前一个 AI 开发任务完成...")
                    self._log(wish_id, "已有 AI 开发任务正在执行，当前任务自动进入排队...")

                async with queue_lock:
                    cur = self.get_wish(wish_id)
                    if cur and cur.get("status_text") == "已取消":
                        return

                    # Pre-scaffold guaranteed valid boilerplate & smart icon before calling AI
                    if not is_iterate:
                        await asyncio.to_thread(
                            _ensure_boilerplate, app_dir, app_id, title, wish_text, port, accent, False, icon_style, include_widget
                        )
                        self._log(wish_id, f"已预创建标准骨架、智能图标与 toolbox.json：{app_dir}（端口 {port}）")
                    else:
                        app_dir.mkdir(parents=True, exist_ok=True)

                    self._update(
                        wish_id,
                        status="generating",
                        status_text="正在调用 Antigravity 生成小组件..." if widget_mode else ("正在调用 Antigravity 修改小工具..." if is_iterate else "正在调用 Antigravity 开发小工具..."),
                    )
                    self._log(wish_id, f"调用 Antigravity CLI：{agy_exe}（effort={effort or 'default'}{f', model={model}' if model else ''}）")

                    apps_ctx = _build_apps_catalog_context(registry, exclude_app_id=app_id)
                    cfg = registry.get_settings()
                    habits_ctx = _build_habits_context(cfg.personal_habits) if getattr(cfg, "auto_apply_habits", True) else ""
                    if widget_mode:
                        full_prompt = _build_widget_prompt(app_dir, app_id, title, accent, widget_desc or wish_text, port)
                    elif is_iterate:
                        full_prompt = _build_iterate_prompt(
                            app_dir, app_id, title, wish_text, port,
                            ref_images=ref_images, apps_context=apps_ctx, habits_context=habits_ctx
                        )
                    else:
                        full_prompt = _build_agy_prompt(
                            app_dir, app_id, title, wish_text, port, accent,
                            ref_images=ref_images, include_widget=include_widget,
                            widget_desc=widget_desc, apps_context=apps_ctx, habits_context=habits_ctx
                        )
                    if ref_images:
                        self._log(wish_id, f"已附带 {len(ref_images)} 张参考图：" + ", ".join(p.name for p in ref_images))

                    captured_lines: List[str] = []

                    def _invoke_agy(prompt_text: str) -> int:
                        timeout_s = "1500s" if effort in ("high", "xhigh", "max") else "900s"
                        cmd = [
                            agy_exe,
                            "--print",
                            prompt_text,
                            "--mode",
                            "auto",
                            "--dangerously-skip-permissions",
                            "--disable-slash-commands",
                            "--print-timeout",
                            timeout_s,
                            "--add-dir",
                            str(Path.home() / "Desktop" / "MyAppMG"),
                        ]
                        # CRITICAL: Never pass --effort when --model already encodes an effort suffix (e.g. gemini-4-neon-high)
                        if model:
                            cmd.extend(["--model", model])
                            if effort in ALLOWED_EFFORTS and not _model_has_effort_suffix(model):
                                cmd.extend(["--effort", effort])
                        elif effort in ALLOWED_EFFORTS:
                            cmd.extend(["--effort", effort])
                        creationflags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
                        proc = subprocess.Popen(
                            cmd,
                            cwd=str(app_dir),
                            stdin=subprocess.DEVNULL,
                            stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT,
                            text=True,
                            encoding="utf-8",
                            errors="replace",
                            creationflags=creationflags,
                        )
                        with self._lock:
                            self._active_procs[wish_id] = proc
                        try:
                            if proc.stdout:
                                for line in iter(proc.stdout.readline, ""):
                                    if not line:
                                        break
                                    captured_lines.append(line.rstrip())
                                    self._log(wish_id, line)
                            return proc.wait()
                        finally:
                            with self._lock:
                                self._active_procs.pop(wish_id, None)

                    rc = await asyncio.to_thread(_invoke_agy, full_prompt)
                    cur = self.get_wish(wish_id)
                    if cur and cur.get("status_text") == "已取消":
                        return
                    self._log(wish_id, f"Antigravity 执行结束，退出码：{rc}")

                    # Always heal manifest, icon & strict mobile anti-zoom HTML guards after AI finishes
                    enforce_widget = False if (not is_iterate and not include_widget) else None
                    await asyncio.to_thread(
                        _ensure_boilerplate, app_dir, app_id, title, wish_text, port, accent, True, icon_style, enforce_widget
                    )
                    await asyncio.to_thread(_enforce_mobile_html_guards, app_dir)

                    # Static syntax & artifact check with 1 automatic AI self-repair pass
                    py_cmd = find_shared_python()
                    ok_art, art_msg = await asyncio.to_thread(_verify_app_artifacts, app_dir, py_cmd)
                    self._log(wish_id, art_msg)
                    if not ok_art:
                        self._update(wish_id, status="generating", status_text="检测到代码小问题，AI 正在自动修复...")
                        self._log(wish_id, "触发一次自动修复...")
                        fix_prompt = (
                            f"目录 {app_dir} 中的小工具「{title}」静态检查未通过，错误信息如下：\n{art_msg}\n\n"
                            f"请立刻修复 app.py 与 static/index.html 的问题，并用 `{py_cmd} -c \"import app; assert hasattr(app, 'app'); print('OK')\"` 验证通过，不要启动常驻服务器。"
                        )
                        rc2 = await asyncio.to_thread(_invoke_agy, fix_prompt)
                        self._log(wish_id, f"自动修复结束，退出码：{rc2}")
                        await asyncio.to_thread(
                            _ensure_boilerplate, app_dir, app_id, title, wish_text, port, accent, True, icon_style, enforce_widget
                        )
                        await asyncio.to_thread(_enforce_mobile_html_guards, app_dir)
                        ok_art2, art_msg2 = await asyncio.to_thread(_verify_app_artifacts, app_dir, py_cmd)
                        self._log(wish_id, art_msg2)
                        if not ok_art2:
                            raise RuntimeError(art_msg2)

            # Extract App Store-style changelog AND fresh PC plaza description!
            changelog = _extract_changelog(captured_lines) if mode != "demo" else "已生成基础 Demo 模板。"
            new_app_desc = _extract_app_description(captured_lines) if mode != "demo" else ""
            if new_app_desc:
                mf = app_dir / "toolbox.json"
                if mf.is_file():
                    try:
                        raw_mf = json.loads(mf.read_text(encoding="utf-8"))
                        raw_mf["description"] = new_app_desc
                        mf.write_text(json.dumps(raw_mf, ensure_ascii=False, indent=2), encoding="utf-8")
                        self._log(wish_id, f"已自动更新应用广场简介：{new_app_desc}")
                    except Exception:
                        pass
            # Save current snapshot with changelog so every version carries its release notes
            if not (mode == "demo" and not is_iterate):
                await asyncio.to_thread(
                    self._snapshot_app, app_dir, target_version,
                    f"{'重做小组件' if widget_mode else ('迭代需求' if is_iterate else '初始许愿')}：{wish_text[:60]}",
                    changelog,
                )

            # Step 2: Validate
            self._update(wish_id, status="validating", status_text="正在执行工具箱 8 项可用性校验...")
            report = validate_manifest_dir(str(app_dir), registry.list_plugins())
            if not report["valid"] or not report.get("plugin"):
                fails = [c["message"] for c in report["checks"] if c["status"] == "fail"]
                raise RuntimeError("自动生成产物未通过可用性校验：" + "；".join(fails))
            self._log(wish_id, f"校验通过：{report['summary']}")

            # Step 3: Register & Restart/Start
            self._update(wish_id, status="deploying", status_text="校验通过，正在自动部署并重启服务...")
            plugin = PluginConfig.model_validate(report["plugin"])
            registry.upsert_plugin(plugin)
            if is_iterate:
                await pm.stop(plugin)
            st = await pm.start(plugin)
            if not st.get("running"):
                raise RuntimeError("工具已装入，但服务启动未就绪，请检查服务日志。")

            cur_w = self.get_wish(wish_id) or {}
            vlogs = dict(cur_w.get("version_logs") or {})
            if changelog:
                vlogs[str(target_version)] = changelog

            self._log(wish_id, f"部署完成！{plugin.name} 已在端口 {plugin.server.port} 上线运行。")
            self._update(
                wish_id,
                status="done",
                status_text=f"已上线运行（端口 {plugin.server.port}）",
                error="",
                changelog=changelog,
                version_logs=vlogs,
                has_snapshot=bool(self._list_snapshots(app_dir)),
            )
        except Exception as e:
            cur = self.get_wish(wish_id)
            if cur and cur.get("status_text") == "已取消":
                return
            self._log(wish_id, f"任务失败：{e}")
            self._update(wish_id, status="failed", status_text="生成或部署失败", error=str(e))
