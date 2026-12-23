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

WISHES_FILE = DATA_DIR / "wishes.json"
WISH_APPS_DIR = Path(os.environ.get("MYAPPMG_WISH_APPS_DIR", Path.home() / "Desktop" / "MyAppMG" / "wish_apps"))
WISH_APPS_DIR.mkdir(parents=True, exist_ok=True)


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


def _generate_app_icon(out_png: Path, accent_hex: str = "#8B5CF6") -> None:
    out_png.parent.mkdir(parents=True, exist_ok=True)
    clean = accent_hex.lstrip("#")
    try:
        r, g, b = int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16)
    except Exception:
        r, g, b = 139, 92, 246

    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([24, 24, size - 24, size - 24], radius=112, fill=(r, g, b, 255))
    draw.rounded_rectangle([32, 32, size - 32, size - 32], radius=104, outline=(255, 255, 255, 95), width=6)
    pts = [
        (256, 112), (294, 218), (400, 256), (294, 294),
        (256, 400), (218, 294), (112, 256), (218, 218),
    ]
    draw.polygon(pts, fill=(252, 250, 246, 255))
    img.save(out_png, format="PNG")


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
) -> None:
    """Guarantee valid directories, icon, and toolbox.json before & after AI generation."""
    app_dir.mkdir(parents=True, exist_ok=True)
    (app_dir / "static").mkdir(exist_ok=True)
    (app_dir / "data").mkdir(exist_ok=True)

    icon_path = app_dir / "assets" / f"{app_id}.png"
    if not icon_path.is_file():
        _generate_app_icon(icon_path, accent)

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


def _save_ref_image(app_dir: Path, data_url: str, ver: int) -> Optional[Path]:
    raw_url = (data_url or "").strip()
    if not raw_url or "," not in raw_url:
        return None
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
        return None
    if not raw or len(raw) > 10 * 1024 * 1024:
        return None
    ref_dir = app_dir / ".refs"
    ref_dir.mkdir(parents=True, exist_ok=True)
    out = ref_dir / f"ref_v{ver}_{int(time.time())}.{ext}"
    out.write_bytes(raw)
    return out


def _build_agy_prompt(
    app_dir: Path,
    app_id: str,
    title: str,
    wish_text: str,
    port: int,
    accent: str,
    ref_image: Optional[Path] = None,
) -> str:
    py_cmd = find_shared_python()
    ref_section = (
        f"\n【用户附带的参考图 / 手绘草图】\n- 图片绝对路径：{ref_image}\n- 请务必先读取并仔细观察这张参考图，尽量还原图中的页面布局、核心控件排布与交互意图。\n"
        if ref_image and ref_image.is_file()
        else ""
    )
    return f"""你正在作为「我的工具箱（MyAppMG）许愿池」的自动化开发引擎工作。请根据用户愿望，在指定目录开发一个**真正完整可用、逻辑扎实、手机端竖屏体验极佳**的实用小工具。

【基本信息】
- 目标项目目录：{app_dir}
- 工具 ID：{app_id}（端口：{port}，品牌主色：{accent}）
- 显示名称：{title}
- 说明：`toolbox.json`、`data/`、`static/` 和默认图标 `assets/{app_id}.png` 已预先生成好且校验合法，请**不要修改 `toolbox.json` 中的 id / port / server.command**，把全部精力放在写好 `app.py` 与 `static/index.html`（若想画一个更贴合主题的 512x512 圆角 PNG 图标也可覆盖 `assets/{app_id}.png`，四周留 24px 透明边距）。
- 复用 Python 解释器（已预装 fastapi, uvicorn, pydantic, pillow，不要新建 venv，不要运行 npm install）：{py_cmd}

【用户愿望需求（请实现完整真实业务逻辑，绝不做空壳占位）】
{wish_text}{ref_section}

【必须严格遵守的技术与手机 UI 规范】
1. `app.py`（FastAPI 后端）：
   - 暴露 FastAPI 实例名为 `app`，开启 CORS（`allow_origins=["*"]`）。
   - 必须提供 `GET /api/health` 返回 `{{"status": "ok", "service": "{app_id}"}}`。
   - 必须提供 `GET /` 返回 `static/index.html`（`HTMLResponse`，响应头带 `Cache-Control: no-cache`）。
   - 所有业务数据持久化保存在 `data/store.json`（或 `data/app.db`），首次运行自动初始化贴合场景的中文示例数据，并提供完整的增删改查 REST API（路径统一用 `/api/...`）。
   - **【推荐】桌面小组件协议**：若本工具适合在手机桌面直接看状态或快捷操作（如打卡/计数/倒计时/记账），请在 `app.py` 增加 `GET /api/widget` 返回 `{{"title": "{title}", "value": "主数值", "subtitle": "辅助说明", "progress": 0到100整数或null, "accent": "{accent}", "actions": [{{"label": "+1", "method": "POST", "path": "/api/...", "body": {{}}}}]}}`，并在 `toolbox.json` 增加 `"widget": {{"title": "{title}", "endpoint": "/api/widget", "default_size": "2x2"}}`，这样用户在工具箱「+ 小组件」库里就能直接把本工具添加到桌面。
2. `static/index.html`（单文件移动优先 Web UI）：
   - 内联全部 CSS 与 JS，**禁止引用任何外网 CDN / 外部字体 / 外部图标库**（纯内联 SVG 即可），确保纯局域网离线秒开。
   - 双主题令牌（默认暖纸亮色 + `html.theme-dark` 深邃暗色）：
     - 亮色：`--canvas:#F5F2EB; --surface:#FCFAF6; --subtle:#EFECE4; --border:#E5DEC9; --ink:#1F1D1A; --muted:#6B655C; --accent:{accent};`
     - 暗色：`--canvas:#0F1117; --surface:#181B24; --subtle:#202431; --border:#2A2F3D; --ink:#F3F4F6; --muted:#9CA3AF;`
   - 启动时读取 `?theme=light|dark` 同步主题，顶部提供亮暗切换按钮。
   - 顶部导航栏最左上角放置返回胶囊按钮 `← 工具箱`（默认隐藏，当 URL 含 `?toolbox=` 或处于 `window.parent.__MYAPPMG_SHELL__` 壳层内时显示）：
     点击时优先执行 `if (window.parent && window.parent !== window && window.parent.__MYAPPMG_SHELL__) {{ window.parent.__MYAPPMG_SHELL__.closeApp(); return false; }}`，否则跳转 `/tb-home`。
   - 移动优先排版与防放大红线：`<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />`、所有 `input/textarea/select` 字体必须 `>= 16px`（防止 iOS 聚焦自动放大导致画面跳动空白）、弹窗内禁止 `autoFocus`、底部留出安全区 `padding-bottom: calc(28px + env(safe-area-inset-bottom))`、核心操作按钮高度 >= 44px、绝对禁止横向滚动溢出（`overflow-x: hidden`），所有 `fetch` 必须有 `try/catch` 兜底防止页面崩溃。
3. 写完后在 `{app_dir}` 执行 `{py_cmd} -c "import app; assert hasattr(app, 'app'); print('OK')"` 验证通过即可结束，**不要启动常驻 uvicorn 占用端口**（工具箱会自动拉起服务）。
"""


def _build_iterate_prompt(
    app_dir: Path,
    app_id: str,
    title: str,
    change_request: str,
    port: int,
    ref_image: Optional[Path] = None,
) -> str:
    py_cmd = find_shared_python()
    ref_section = (
        f"\n【用户附带的修改参考图 / 截图】\n- 图片绝对路径：{ref_image}\n- 请先查看这张图片，结合文字需求精准调整界面布局或修复图中展示的问题。\n"
        if ref_image and ref_image.is_file()
        else ""
    )
    return f"""你正在对「我的工具箱（MyAppMG）」中已部署的小工具「{title}」（ID: {app_id}，端口 {port}）进行增量优化修改。

【项目目录】
{app_dir}

【用户本次修改/新增需求】
{change_request}{ref_section}

【要求】
1. 先阅读 {app_dir} 下现有的 `app.py` 与 `static/index.html`，在**保留已有功能与 `data/` 数据、`toolbox.json` 端口配置、左上角 `← 工具箱` 返回壳层按钮与亮暗主题同步**的前提下，精准完成用户的新需求。
2. 保持单文件零外网 CDN、手机端单手操作友好、无横向溢出。
3. 修改完成后用 `{py_cmd} -c "import app; assert hasattr(app, 'app'); print('OK')"` 验证无语法错误即可结束，不要启动常驻服务器（工具箱会自动重启该工具服务）。
"""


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
                        w["error"] = "工具箱重启导致任务中断，可重新许愿或删除该记录"
                        changed = True
                if changed:
                    self._save()
            except Exception:
                self._wishes = []

    def _save(self) -> None:
        WISHES_FILE.write_text(json.dumps(self._wishes, ensure_ascii=False, indent=2), encoding="utf-8")

    def list_wishes(self) -> List[Dict[str, Any]]:
        with self._lock:
            return list(self._wishes)

    def get_wish(self, wish_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            for w in self._wishes:
                if w["id"] == wish_id:
                    return dict(w)
        return None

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
        with self._lock:
            for w in self._wishes:
                if w["id"] == wish_id:
                    logs = w.setdefault("logs", [])
                    logs.append(f"[{ts}] {line.rstrip()}")
                    if len(logs) > 250:
                        del logs[:-250]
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
        use_effort = effort if effort in ("low", "medium", "high") else ""
        ref_image = await asyncio.to_thread(_save_ref_image, app_dir, image_data_url, 1) if image_data_url else None

        wish = {
            "id": f"w_{int(time.time() * 1000)}",
            "app_id": app_id,
            "title": clean_title,
            "prompt": clean_prompt,
            "mode": mode,
            "accent": use_accent,
            "effort": use_effort,
            "port": port,
            "version": 1,
            "has_ref_image": bool(ref_image),
            "project_dir": str(app_dir),
            "status": "generating",
            "status_text": "正在启动生成任务...",
            "error": "",
            "started_ts": time.time(),
            "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "logs": [f"[{datetime.now().strftime('%H:%M:%S')}] ⚡ AI大人开始正在发力！"],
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
                ref_image=ref_image,
            )
        )
        return wish

    def _snapshot_app(self, app_dir: Path, ver: int, note: str = "") -> None:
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
        meta = {
            "version": ver,
            "saved_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "note": note[:160],
        }
        (snap_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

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
        items: List[Dict[str, Any]] = []
        for v in self._list_snapshots(app_dir):
            meta_file = app_dir / ".snapshots" / f"v{v}" / "meta.json"
            meta = {"version": v, "saved_at": "", "note": "历史迭代快照"}
            if meta_file.is_file():
                try:
                    meta.update(json.loads(meta_file.read_text(encoding="utf-8")))
                except Exception:
                    pass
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
        display_note: str = "",
    ) -> Dict[str, Any]:
        w = self.get_wish(wish_id)
        if not w:
            raise ValueError("未找到该许愿记录")
        app_dir = Path(w["project_dir"])
        if not app_dir.is_dir():
            raise FileNotFoundError(f"工具目录不存在：{app_dir}")

        cur_ver = int(w.get("version", 1))
        short_note = (display_note or change_request).strip()
        prev_note = f"迭代前稳定版（接下来修改：{short_note[:60]}）"
        await asyncio.to_thread(self._snapshot_app, app_dir, cur_ver, prev_note)

        # Ensure next version is always strictly greater than all existing snapshots
        existing_snaps = self._list_snapshots(app_dir)
        next_ver = max([cur_ver] + existing_snaps) + 1
        ref_image = await asyncio.to_thread(_save_ref_image, app_dir, image_data_url, next_ver) if image_data_url else None
        use_effort = effort if effort in ("low", "medium", "high") else w.get("effort", "")
        self._update(
            wish_id,
            status="generating",
            status_text=f"正在调用 Antigravity 迭代 v{next_ver}...",
            error="",
            version=next_ver,
            has_snapshot=True,
            started_ts=time.time(),
            prompt=f"{w['prompt']}\n[v{next_ver} 修改] {short_note}",
        )
        self._log(wish_id, "⚡ AI大人开始正在发力！")
        self._log(wish_id, f"已自动备份 v{cur_ver} 快照，开始 v{next_ver} 迭代：{short_note}")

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
                ref_image=ref_image,
            )
        )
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
        ref_image: Optional[Path] = None,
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

                    # Pre-scaffold guaranteed valid boilerplate & manifest before calling AI
                    if not is_iterate:
                        await asyncio.to_thread(
                            _ensure_boilerplate, app_dir, app_id, title, wish_text, port, accent, False
                        )
                        self._log(wish_id, f"已预创建标准骨架目录与 toolbox.json：{app_dir}（端口 {port}）")
                    else:
                        app_dir.mkdir(parents=True, exist_ok=True)

                    self._update(
                        wish_id,
                        status="generating",
                        status_text="正在调用 Antigravity 修改小工具..." if is_iterate else "正在调用 Antigravity 开发小工具...",
                    )
                    self._log(wish_id, f"调用 Antigravity CLI：{agy_exe}")

                    full_prompt = (
                        _build_iterate_prompt(app_dir, app_id, title, wish_text, port, ref_image=ref_image)
                        if is_iterate
                        else _build_agy_prompt(app_dir, app_id, title, wish_text, port, accent, ref_image=ref_image)
                    )
                    if ref_image:
                        self._log(wish_id, f"已附带参考图：{ref_image.name}")

                    def _invoke_agy(prompt_text: str) -> int:
                        cmd = [
                            agy_exe,
                            "--print",
                            prompt_text,
                            "--mode",
                            "auto",
                            "--dangerously-skip-permissions",
                            "--disable-slash-commands",
                            "--print-timeout",
                            "600s",
                            "--add-dir",
                            str(Path.home() / "Desktop" / "MyAppMG"),
                        ]
                        if effort:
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
                    await asyncio.to_thread(
                        _ensure_boilerplate, app_dir, app_id, title, wish_text, port, accent, True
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
                            _ensure_boilerplate, app_dir, app_id, title, wish_text, port, accent, True
                        )
                        await asyncio.to_thread(_enforce_mobile_html_guards, app_dir)
                        ok_art2, art_msg2 = await asyncio.to_thread(_verify_app_artifacts, app_dir, py_cmd)
                        self._log(wish_id, art_msg2)
                        if not ok_art2:
                            raise RuntimeError(art_msg2)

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

            self._log(wish_id, f"部署完成！{plugin.name} 已在端口 {plugin.server.port} 上线运行。")
            self._update(
                wish_id,
                status="done",
                status_text=f"已上线运行（端口 {plugin.server.port}）",
                error="",
            )
        except Exception as e:
            cur = self.get_wish(wish_id)
            if cur and cur.get("status_text") == "已取消":
                return
            self._log(wish_id, f"任务失败：{e}")
            self._update(wish_id, status="failed", status_text="生成或部署失败", error=str(e))
