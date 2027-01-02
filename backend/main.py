from __future__ import annotations

import asyncio
import base64
import hashlib
import io
import json
import os
import shutil
import socket
import subprocess
import sys
import time
import zipfile
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlencode

from PIL import Image
from fastapi import APIRouter, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from .config import BUNDLE_DIR, DATA_DIR, FRONTEND_DIST, ROOT_DIR, SERVER_PORT
from .models import (
    InstallPluginRequest,
    PluginConfig,
    UpdatePluginRequest,
    UpdateSettingsRequest,
)
from .network import generate_qr_png, get_lan_ips, get_preferred_ip, get_tailscale_serve_url, is_hyperv_nat_ip
from .process_manager import ProcessManager
from .proxy import close_proxy_client, proxy_http_request
from .registry import PluginRegistry, calc_dir_size_bytes
from .tunnel import TunnelManager
from .validator import validate_manifest_dir, validate_plugin_config
from .wish_pool import (
    ICON_STYLE_OPTIONS,
    WISH_APPS_DIR,
    WishPoolManager,
    find_agy_cli,
    get_agy_models,
    get_agy_usage,
)

registry = PluginRegistry()
pm = ProcessManager()
tm = TunnelManager()
wpm = WishPoolManager()
_on_focus_main_window = None

ACTIVE_APP_COOKIE = "myappmg_active_app"
TOOLBOX_RESERVED_PREFIXES = ("/tb-api", "/tb-assets", "/tb-home", "/tb-favicon.png", "/go/")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    for plugin in registry.list_plugins():
        if plugin.enabled and plugin.auto_start:
            try:
                asyncio.create_task(pm.start(plugin))
            except Exception:
                pass

    # Start ONE single Cloudflare HTTPS tunnel for port 9000 (all sub-tools route through it!)
    async def _boot_tunnel():
        try:
            settings = registry.get_settings()
            if settings.auto_tunnel and tm.available():
                await asyncio.sleep(0.4)
                await tm.ensure_tunnel("toolbox", SERVER_PORT, timeout_sec=18.0)
                tm.enabled = True
        except Exception:
            pass

    asyncio.create_task(_boot_tunnel())
    yield
    await close_proxy_client()
    tm.stop_all_sync()
    pm.stop_all_sync()


app = FastAPI(title="MyAppMG · 我的工具箱", version="1.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


PIN_COOKIE = "myappmg_pin_ok"


def _pin_token(pin: str) -> str:
    return hashlib.sha256(f"myappmg-pin-v1:{pin}".encode("utf-8")).hexdigest()[:32]


def _is_public_tunnel_request(request: Request) -> bool:
    if request.headers.get("cf-connecting-ip"):
        return True
    host = (request.headers.get("host") or "").split(":")[0].lower()
    return host.endswith(".trycloudflare.com")


def _render_pin_gate_html(toolbox_name: str = "我的工具箱") -> str:
    safe_name = toolbox_name.replace("<", "&lt;").replace(">", "&gt;")
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <title>{safe_name} · 安全验证</title>
  <style>
    * {{ box-sizing: border-box; }}
    body {{ margin:0; min-height:100dvh; display:flex; align-items:center; justify-content:center; padding:20px; background:#0F1117; color:#F3F4F6; font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei UI",sans-serif; }}
    .card {{ width:100%; max-width:340px; background:#181B24; border:1px solid #2A2F3D; border-radius:22px; padding:26px 22px; text-align:center; box-shadow:0 16px 40px rgba(0,0,0,0.45); }}
    h1 {{ margin:0 0 6px; font-size:18px; }}
    p {{ margin:0 0 18px; font-size:12px; color:#9CA3AF; line-height:1.5; }}
    input {{ width:100%; padding:13px 14px; border-radius:14px; border:1px solid #3B4254; background:#202431; color:#F3F4F6; font-size:20px; text-align:center; letter-spacing:0.35em; outline:none; }}
    input:focus {{ border-color:#6366F1; }}
    button {{ margin-top:14px; width:100%; padding:12px; border:none; border-radius:14px; background:#6366F1; color:#fff; font-size:14px; font-weight:600; cursor:pointer; }}
    .err {{ margin-top:10px; font-size:12px; color:#EF4444; min-height:18px; }}
  </style>
</head>
<body>
  <form class="card" id="f">
    <h1>🔒 {safe_name}</h1>
    <p>当前正通过公网 HTTPS 隧道访问，请输入访问 PIN 码解锁（30 天内免重复输入）</p>
    <input id="pin" type="password" inputmode="numeric" autocomplete="one-time-code" maxlength="16" placeholder="••••" autofocus />
    <button type="submit">解锁进入</button>
    <div class="err" id="err"></div>
  </form>
  <script>
    document.getElementById('f').onsubmit = async (e) => {{
      e.preventDefault();
      const err = document.getElementById('err');
      err.textContent = '';
      const pin = document.getElementById('pin').value.trim();
      if (!pin) {{ err.textContent = '请输入 PIN 码'; return; }}
      try {{
        const r = await fetch('/tb-api/auth/pin', {{
          method: 'POST',
          headers: {{ 'Content-Type': 'application/json' }},
          body: JSON.stringify({{ pin }})
        }});
        if (!r.ok) {{ err.textContent = 'PIN 码不正确，请重试'; return; }}
        location.reload();
      }} catch {{
        err.textContent = '网络请求失败，请重试';
      }}
    }};
  </script>
</body>
</html>"""


@app.middleware("http")
async def active_app_proxy_middleware(request: Request, call_next):
    path = request.url.path

    # Optional Public Tunnel PIN Gate (localhost & home LAN are 100% exempt!)
    if path not in ("/tb-api/auth/pin", "/tb-favicon.png", "/manifest.json"):
        cfg = registry.get_settings()
        pin = (cfg.tunnel_pin or "").strip()
        if pin and _is_public_tunnel_request(request):
            if request.cookies.get(PIN_COOKIE) != _pin_token(pin):
                if path.startswith("/tb-api/") or path.startswith("/api/"):
                    return Response(content='{"detail":"需要 PIN 码验证"}', status_code=401, media_type="application/json")
                return HTMLResponse(
                    _render_pin_gate_html(cfg.toolbox_name),
                    status_code=200,
                    headers={"Cache-Control": "no-store"},
                )

    # Never intercept Toolbox's own reserved routes
    if any(path == p or path.startswith(p) for p in TOOLBOX_RESERVED_PREFIXES) or path == "/manifest.json":
        return await call_next(request)

    # Always allow persistent background MusicMG iframe to stream/advance tracks even when another app is open
    if path.startswith("/api/tracks"):
        music = registry.get_plugin("musicmg")
        if music and music.enabled:
            return await proxy_http_request(request, music.server.port)

    active_id = request.cookies.get(ACTIVE_APP_COOKIE)
    if active_id:
        # If user freshly reopened the Home Screen icon / top-level '/' (not inside iframe and not via /go/?toolbox=...),
        # clear the stale active_app cookie and always land cleanly on Toolbox Home!
        fetch_dest = (request.headers.get("sec-fetch-dest") or "").lower()
        if path == "/" and fetch_dest == "document" and "toolbox" not in request.query_params:
            resp = await call_next(request)
            resp.delete_cookie(ACTIVE_APP_COOKIE, path="/")
            return resp

        plugin = registry.get_plugin(active_id)
        if plugin and plugin.enabled:
            return await proxy_http_request(request, plugin.server.port)

    return await call_next(request)


def _format_bytes(size: int) -> str:
    if size <= 0:
        return "0 B"
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if size < 1024.0:
            return f"{size:.1f} {unit}" if unit != "B" else f"{size} B"
        size /= 1024.0
    return f"{size:.1f} PB"


def _build_tool_urls(plugin: PluginConfig, lan_ip: str, theme: str) -> dict:
    port = plugin.server.port
    toolbox_lan = f"http://{lan_ip}:{SERVER_PORT}"
    toolbox_local = f"http://127.0.0.1:{SERVER_PORT}"
    toolbox_tunnel = tm.get_url("toolbox")
    toolbox_tailscale = get_tailscale_serve_url()
    d_path = plugin.server.desktop_path or "/"
    m_path = plugin.server.mobile_path or "/"
    q_local = urlencode({"toolbox": f"{toolbox_local}/tb-home?win=1", "theme": theme})

    def _join(base: str, path: str, query: str) -> str:
        sep = "&" if "?" in path else "?"
        return f"{base}{path}{sep}{query}"

    # Mobile & HTTPS URLs route through Toolbox's single-port /go/{id} reverse proxy!
    # Priority: permanent Tailscale HTTPS > temporary Cloudflare tunnel > LAN HTTP
    proxy_base = toolbox_tailscale or toolbox_tunnel or toolbox_lan
    proxy_q = urlencode({"theme": theme, "path": m_path})
    mobile_proxy_url = f"{proxy_base}/go/{plugin.id}?{proxy_q}"

    extra_links = []
    for item in plugin.server.extra_links:
        p = item.get("path", "/")
        eq = urlencode({"theme": theme, "path": p})
        extra_links.append(
            {
                "label": item.get("label", p),
                "path": p,
                "lan_url": f"{proxy_base}/go/{plugin.id}?{eq}",
                "local_url": f"http://127.0.0.1:{port}{p}",
            }
        )

    return {
        "local_url": _join(f"http://127.0.0.1:{port}", d_path, q_local),
        "lan_url": mobile_proxy_url,
        "raw_lan_url": f"{toolbox_lan}/go/{plugin.id}",
        "raw_local_url": f"http://127.0.0.1:{port}{d_path}",
        "tunnel_url": f"{toolbox_tunnel}/go/{plugin.id}?{proxy_q}" if toolbox_tunnel else "",
        "raw_tunnel_url": f"{toolbox_tunnel}/go/{plugin.id}" if toolbox_tunnel else "",
        "mobile_url": mobile_proxy_url,
        "extra_links": extra_links,
    }


@app.get("/tb-favicon.png")
async def favicon():
    for c in (BUNDLE_DIR / "assets" / "myappmg.png", ROOT_DIR / "assets" / "myappmg.png"):
        if c.is_file():
            return FileResponse(str(c), media_type="image/png")
    return Response(status_code=404)


def _close_window_by_title_token(token: str, retries: int = 8) -> bool:
    """Close a standalone Edge/Chrome --app= child window cleanly using Win32 WM_CLOSE."""
    if sys.platform != "win32" or not token:
        return False
    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    WM_CLOSE = 0x0010
    EnumWindowsProc = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    for _ in range(retries):
        matched: list[int] = []

        def _cb(hwnd, _lparam):
            if user32.IsWindowVisible(hwnd):
                length = user32.GetWindowTextLengthW(hwnd)
                if length > 0:
                    buf = ctypes.create_unicode_buffer(length + 1)
                    user32.GetWindowTextW(hwnd, buf, length + 1)
                    if token in buf.value:
                        matched.append(hwnd)
            return True

        user32.EnumWindows(EnumWindowsProc(_cb), 0)
        if matched:
            for hwnd in matched:
                user32.PostMessageW(hwnd, WM_CLOSE, 0, 0)
            return True
        time.sleep(0.12)
    return False


@app.get("/tb-home")
async def toolbox_home(win: int = Query(0)):
    if win == 1:
        tok = f"__MYAPPMG_CLOSE_{int(time.time() * 1000)}_{os.getpid()}__"

        def _close_and_focus():
            time.sleep(0.18)
            _close_window_by_title_token(tok)
            if callable(_on_focus_main_window):
                try:
                    _on_focus_main_window()
                except Exception:
                    pass

        import threading
        threading.Thread(target=_close_and_focus, daemon=True).start()

        html = (
            "<!doctype html><html lang='zh-CN'><head><meta charset='utf-8'>"
            "<meta name='viewport' content='width=device-width,initial-scale=1'>"
            f"<title>{tok}</title>"
            "<style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;"
            "background:#F5F2EB;color:#1F1D1A;font-family:-apple-system,'Microsoft YaHei UI',sans-serif;text-align:center;}"
            "button{margin-top:12px;padding:8px 18px;border:none;border-radius:10px;background:#4F46E5;color:#fff;cursor:pointer;font-size:13px;}</style>"
            "</head><body><div><p style='margin:0;font-size:14px;font-weight:600;'>已返回我的工具箱</p>"
            "<p style='margin:6px 0 0;font-size:12px;color:#6B655C;'>正在关闭当前窗口...</p>"
            f"<button onclick=\"fetch('/tb-api/close-window?tok={tok}',{{method:'POST'}});try{{window.close();}}catch(e){{}}\">关闭此窗口</button></div>"
            "<script>try{window.close();}catch(e){}</script></body></html>"
        )
        return HTMLResponse(content=html, headers={"Cache-Control": "no-store"})

    html = (
        "<!doctype html><html><head><meta charset='utf-8'></head><body><script>"
        "try{if(window.parent&&window.parent!==window&&window.parent.__MYAPPMG_SHELL__){"
        "window.parent.__MYAPPMG_SHELL__.closeApp();}else{window.location.replace('/');}}"
        "catch(e){window.location.replace('/');}"
        "</script></body></html>"
    )
    resp = HTMLResponse(content=html, headers={"Cache-Control": "no-store"})
    resp.delete_cookie(ACTIVE_APP_COOKIE, path="/")
    return resp


@app.get("/go/{plugin_id}")
async def go_to_plugin(
    plugin_id: str,
    request: Request,
    path: str = Query("/"),
    theme: str = Query(""),
    embed: int = Query(0),
    autoplay_track: str = Query(""),
    seek: str = Query(""),
    autoplay: str = Query(""),
):
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    if not plugin.enabled:
        raise HTTPException(status_code=400, detail=f"工具「{plugin.name}」已禁用")

    # Auto-start plugin if not currently running
    st = await pm.get_status(plugin)
    if not st.get("running"):
        await pm.start(plugin)

    settings = registry.get_settings()
    use_theme = theme if theme in ("light", "dark") else settings.theme
    target_path = path if path.startswith("/") else f"/{path}"

    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "http"
    is_https = proto.lower() == "https"

    # For embedded Toolbox iframe sessions (ALL plugins: BookMG, MusicMG, Douban, Wish Apps):
    # Serve the proxied 200 HTML directly on /go/{id} with no-store caching!
    # Eliminates 302-to-'/' same-URL iframe races on Cloudflare HTTPS Tunnel & iOS WebKit
    # that caused the App Plaza to reload inside the iframe.
    if embed == 1:
        resp = await proxy_http_request(request, plugin.server.port, override_path=target_path)
        resp.headers["Cache-Control"] = "no-store"
        resp.set_cookie(ACTIVE_APP_COOKIE, plugin.id, path="/", samesite="lax", secure=is_https)
        return resp

    # Determine public origin (respect X-Forwarded-Proto from Cloudflare tunnel)
    host = request.headers.get("host") or f"127.0.0.1:{SERVER_PORT}"
    origin = f"{proto}://{host}"

    qs_params = {"toolbox": f"{origin}/tb-home", "theme": use_theme}
    if autoplay_track:
        qs_params["autoplay_track"] = autoplay_track
    if seek:
        qs_params["seek"] = seek
    if autoplay:
        qs_params["autoplay"] = autoplay
    qs = urlencode(qs_params)
    sep = "&" if "?" in target_path else "?"
    redirect_url = f"{target_path}{sep}{qs}"

    resp = RedirectResponse(url=redirect_url, status_code=302)
    resp.headers["Cache-Control"] = "no-store"
    resp.set_cookie(ACTIVE_APP_COOKIE, plugin.id, path="/", samesite="lax", secure=is_https)
    return resp


# Toolbox API router (mounted at /tb-api for collision-free frontend calls, and /api for legacy scripts)
api_router = APIRouter()


@api_router.post("/close-window")
async def close_child_window(tok: str = Query("")):
    closed = await asyncio.to_thread(_close_window_by_title_token, tok, 2)
    if callable(_on_focus_main_window):
        try:
            _on_focus_main_window()
        except Exception:
            pass
    return {"closed": closed}


@api_router.post("/active-app/{plugin_id}")
async def set_active_app(plugin_id: str, request: Request):
    """Switch active reverse-proxy cookie when reusing a kept-alive iframe (e.g. MusicMG)."""
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "http"
    resp = JSONResponse({"ok": True, "active_app": plugin.id})
    resp.set_cookie(ACTIVE_APP_COOKIE, plugin.id, path="/", samesite="lax", secure=(proto.lower() == "https"))
    return resp


@api_router.api_route("/music/{subpath:path}", methods=["GET", "POST", "PATCH", "DELETE"])
async def proxy_music_api(subpath: str, request: Request):
    """Dedicated collision-free proxy to MusicMG so background vinyl playback works across all apps."""
    music = registry.get_plugin("musicmg")
    if not music:
        raise HTTPException(status_code=404, detail="未安装 MusicMG")
    return await proxy_http_request(request, music.server.port, override_path=f"/api/{subpath}")


@api_router.post("/auth/pin")
async def verify_tunnel_pin(payload: dict, request: Request):
    cfg = registry.get_settings()
    expected = (cfg.tunnel_pin or "").strip()
    given = str(payload.get("pin") or "").strip()
    if expected and given != expected:
        raise HTTPException(status_code=401, detail="PIN 码不正确")
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "http"
    resp = Response(content='{"ok":true}', media_type="application/json")
    if expected:
        resp.set_cookie(
            key=PIN_COOKIE,
            value=_pin_token(expected),
            path="/",
            max_age=30 * 24 * 3600,
            httponly=True,
            samesite="lax",
            secure=(proto.lower() == "https"),
        )
    return resp


@api_router.get("/health")
async def health():
    return {"status": "ok", "service": "myappmg", "version": "1.1.0"}


@api_router.get("/system/info")
async def system_info():
    settings = registry.get_settings()
    ips = get_lan_ips()
    lan_ip = get_preferred_ip(settings.preferred_ip)
    toolbox_lan_url = f"http://{lan_ip}:{SERVER_PORT}"
    toolbox_local_url = f"http://127.0.0.1:{SERVER_PORT}"
    toolbox_tunnel_url = tm.get_url("toolbox")
    toolbox_tailscale_url = await asyncio.to_thread(get_tailscale_serve_url)
    mobile_url = toolbox_tailscale_url or toolbox_tunnel_url or toolbox_lan_url
    return {
        "hostname": socket.gethostname(),
        "lan_ips": ips,
        "preferred_ip": lan_ip,
        "port": SERVER_PORT,
        "is_hyperv_nat": is_hyperv_nat_ip(lan_ip),
        "toolbox_lan_url": toolbox_lan_url,
        "toolbox_local_url": toolbox_local_url,
        "toolbox_tailscale_url": toolbox_tailscale_url,
        "toolbox_tunnel_url": toolbox_tunnel_url,
        "toolbox_mobile_url": mobile_url,
        "tunnel_available": tm.available(),
        "tunnel_enabled": tm.enabled and bool(toolbox_tunnel_url),
        "qr_endpoint": f"/tb-api/qr?url={mobile_url}",
    }


@api_router.post("/tunnel/enable")
async def enable_tunnel():
    if not tm.available():
        raise HTTPException(status_code=400, detail="未找到 cloudflared.exe，无法开启手机穿透隧道")
    try:
        tb_url = await tm.ensure_tunnel("toolbox", SERVER_PORT, timeout_sec=28.0)
        tm.enabled = True
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"开启工具箱隧道失败：{e}")
    return {"enabled": True, "toolbox_tunnel_url": tb_url}


@api_router.post("/tunnel/restart")
async def restart_tunnel():
    if not tm.available():
        raise HTTPException(status_code=400, detail="未找到 cloudflared.exe，无法重建手机穿透隧道")
    try:
        await tm.stop_tunnel("toolbox")
        tb_url = await tm.ensure_tunnel("toolbox", SERVER_PORT, timeout_sec=28.0)
        tm.enabled = True
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"重建工具箱隧道失败：{e}")
    return {"enabled": True, "toolbox_tunnel_url": tb_url}


@api_router.get("/tunnel/probe")
async def probe_tunnel():
    """Actively probe the public Cloudflare tunnel URL using Cloudflare DoH to avoid VM DNS relay lag."""
    tb_url = tm.get_url("toolbox")
    if not tb_url:
        return {"running": False, "ready": False, "url": "", "latency_ms": 0, "error": "隧道未开启"}
    import httpx
    from urllib.parse import urlparse
    host = urlparse(tb_url).hostname or ""
    t0 = time.monotonic()
    # 1. Ask Cloudflare's own DoH whether the random subdomain is published globally
    dns_ready = False
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(connect=3.0, read=4.0, write=3.0, pool=3.0)) as client:
            dr = await client.get(
                "https://cloudflare-dns.com/dns-query",
                params={"name": host, "type": "A"},
                headers={"accept": "application/dns-json"},
            )
            if dr.status_code == 200:
                answers = (dr.json() or {}).get("Answer") or []
                dns_ready = any(a.get("type") == 1 for a in answers)
    except Exception:
        pass

    # 2. Try direct HTTPS probe first (works when local DNS is up to date)
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(connect=3.0, read=4.0, write=3.0, pool=3.0), follow_redirects=True) as client:
            r = await client.get(f"{tb_url}/tb-api/health")
        ms = int((time.monotonic() - t0) * 1000)
        if r.status_code in (200, 401):
            return {"running": True, "ready": True, "url": tb_url, "latency_ms": ms, "error": ""}
    except Exception:
        pass

    ms = int((time.monotonic() - t0) * 1000)
    # 3. Hyper-V VM DNS relay (mshome.net) often lags 1-2 minutes behind public DNS.
    # If cloudflared has registered the edge connection AND Cloudflare DoH confirms the A record is live,
    # the tunnel IS ready for phones/external networks right away!
    if dns_ready and tm.is_registered("toolbox"):
        return {"running": True, "ready": True, "url": tb_url, "latency_ms": ms, "error": ""}

    if tm.is_registered("toolbox"):
        return {"running": True, "ready": False, "url": tb_url, "latency_ms": ms, "error": "隧道已注册，正在等待 Cloudflare 发布域名..."}
    return {"running": True, "ready": False, "url": tb_url, "latency_ms": ms, "error": "正在建立 Cloudflare 隧道连接..."}


@api_router.post("/tunnel/disable")
async def disable_tunnel():
    await asyncio.to_thread(tm.stop_all_sync)
    return {"enabled": False}


@api_router.get("/qr")
async def get_qr(url: str = Query(..., min_length=1)):
    png = generate_qr_png(url)
    return Response(content=png, media_type="image/png", headers={"Cache-Control": "public, max-age=300"})


@api_router.get("/settings")
async def get_settings():
    return registry.get_settings().model_dump()


@api_router.patch("/settings")
async def update_settings(req: UpdateSettingsRequest):
    updated = registry.update_settings(**req.model_dump())
    return updated.model_dump()


@api_router.post("/settings/wallpaper")
async def upload_wallpaper(payload: dict):
    data_url = (payload.get("data_url") or "").strip()
    scope = (payload.get("scope") or "mobile").strip().lower()
    if scope not in ("desktop", "mobile"):
        scope = "mobile"
    if not data_url or "," not in data_url:
        raise HTTPException(status_code=400, detail="无效的图片数据")
    header, b64 = data_url.split(",", 1)
    try:
        raw = base64.b64decode(b64)
    except Exception:
        raise HTTPException(status_code=400, detail="图片解码失败")
    if len(raw) > 15 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="壁纸文件不能超过 15MB")

    ext = "png" if "png" in header.lower() else ("webp" if "webp" in header.lower() else "jpg")
    for old in DATA_DIR.glob(f"wallpaper_{scope}.*"):
        try:
            old.unlink()
        except OSError:
            pass
    out = DATA_DIR / f"wallpaper_{scope}.{ext}"
    out.write_bytes(raw)
    ver = str(int(time.time()))
    if scope == "desktop":
        updated = registry.update_settings(wallpaper_desktop_ver=ver)
    else:
        updated = registry.update_settings(wallpaper_mobile_ver=ver, wallpaper_ver=ver)
    return {
        "scope": scope,
        "wallpaper_ver": ver,
        "wallpaper_desktop_ver": updated.wallpaper_desktop_ver,
        "wallpaper_mobile_ver": updated.wallpaper_mobile_ver,
    }


@api_router.delete("/settings/wallpaper")
async def clear_wallpaper(scope: str = Query("mobile")):
    scope = scope.lower()
    if scope not in ("desktop", "mobile"):
        scope = "mobile"
    for old in DATA_DIR.glob(f"wallpaper_{scope}.*"):
        try:
            old.unlink()
        except OSError:
            pass
    if scope == "mobile":
        for old in DATA_DIR.glob("wallpaper.*"):
            try:
                old.unlink()
            except OSError:
                pass
        updated = registry.update_settings(wallpaper_mobile_ver="", wallpaper_ver="")
    else:
        updated = registry.update_settings(wallpaper_desktop_ver="")
    return {
        "scope": scope,
        "wallpaper_desktop_ver": updated.wallpaper_desktop_ver,
        "wallpaper_mobile_ver": updated.wallpaper_mobile_ver,
    }


@api_router.get("/wallpaper")
async def get_wallpaper(scope: str = Query("mobile")):
    scope = scope.lower()
    patterns = [f"wallpaper_{scope}.*"]
    if scope == "mobile":
        patterns.append("wallpaper.*")
    for pat in patterns:
        for cand in sorted(DATA_DIR.glob(pat)):
            if cand.is_file():
                ext = cand.suffix.lower()
                mt = "image/png" if ext == ".png" else ("image/webp" if ext == ".webp" else "image/jpeg")
                return FileResponse(str(cand), media_type=mt, headers={"Cache-Control": "public, max-age=3600"})
    return Response(status_code=404)


def _find_plugin_icon_path(plugin: PluginConfig) -> Path | None:
    root = Path(plugin.project_dir)
    candidates = [
        root / "assets" / f"{plugin.id}.png",
        root / "assets" / f"{plugin.id}.ico",
        root / "assets" / "icon.png",
        root / "assets" / "icon.ico",
        root / "static" / "favicon.png",
    ]
    for c in candidates:
        if c.is_file():
            return c
    assets_dir = root / "assets"
    if assets_dir.is_dir():
        for ext in ("*.png", "*.ico"):
            found = sorted(assets_dir.glob(ext))
            if found:
                return found[0]
    return None


def _get_plugin_icon_ver(plugin: PluginConfig) -> str:
    icon_path = _find_plugin_icon_path(plugin)
    if not icon_path:
        return ""
    try:
        st = icon_path.stat()
        return f"{st.st_mtime_ns // 1_000_000}_{st.st_size}"
    except OSError:
        return ""


@api_router.get("/plugins/{plugin_id}/icon")
async def get_plugin_icon(plugin_id: str, request: Request):
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        return Response(status_code=404)
    icon_path = _find_plugin_icon_path(plugin)
    if not icon_path:
        return Response(status_code=404)
    try:
        st = icon_path.stat()
        etag = f'"{st.st_mtime_ns // 1_000_000}-{st.st_size}"'
    except OSError:
        etag = ""
    cache_headers = {"Cache-Control": "no-cache, must-revalidate"}
    if etag:
        cache_headers["ETag"] = etag
        inm = (request.headers.get("if-none-match") or "").strip()
        if inm and (inm == etag or inm == f"W/{etag}"):
            return Response(status_code=304, headers=cache_headers)
    if icon_path.suffix.lower() == ".png":
        return FileResponse(str(icon_path), media_type="image/png", headers=cache_headers)
    try:
        with Image.open(icon_path) as im:
            im = im.convert("RGBA")
            buf = io.BytesIO()
            im.save(buf, format="PNG")
            return Response(content=buf.getvalue(), media_type="image/png", headers=cache_headers)
    except Exception:
        return Response(status_code=404)


_dir_size_cache: dict[str, tuple[float, int]] = {}


async def _get_dir_size_cached(path_str: str) -> int:
    if not path_str:
        return 0
    now = time.monotonic()
    cached = _dir_size_cache.get(path_str)
    if cached and (now - cached[0]) < 60.0:
        return cached[1]
    size = await asyncio.to_thread(calc_dir_size_bytes, path_str)
    _dir_size_cache[path_str] = (time.monotonic(), size)
    return size


@api_router.get("/plugins")
async def list_plugins():
    settings = registry.get_settings()
    lan_ip = get_preferred_ip(settings.preferred_ip)
    plugins = registry.list_plugins()
    statuses, sizes = await asyncio.gather(
        asyncio.gather(*(pm.get_status(p) for p in plugins)),
        asyncio.gather(*(_get_dir_size_cached(p.data_dir) for p in plugins)),
    )
    result = []
    for p, st, size_bytes in zip(plugins, statuses, sizes):
        urls = _build_tool_urls(p, lan_ip, settings.theme)
        result.append(
            {
                **p.model_dump(),
                "status": st,
                "urls": urls,
                "icon_ver": _get_plugin_icon_ver(p),
                "data_size_bytes": size_bytes,
                "data_size_human": _format_bytes(size_bytes),
                "project_exists": Path(p.project_dir).is_dir(),
            }
        )
    return {"plugins": result, "lan_ip": lan_ip, "toolbox_port": SERVER_PORT}


@api_router.post("/plugins/validate")
async def validate_plugin_endpoint(req: InstallPluginRequest):
    existing = registry.list_plugins()
    if req.manifest_dir:
        return validate_manifest_dir(req.manifest_dir, existing)
    if req.plugin:
        return validate_plugin_config(req.plugin, existing)
    raise HTTPException(status_code=400, detail="请提供 manifest_dir 或 plugin 配置进行校验")


@api_router.post("/plugins/discover")
async def discover_plugin(payload: dict):
    manifest_dir = (payload.get("manifest_dir") or "").strip()
    if not manifest_dir:
        raise HTTPException(status_code=400, detail="请提供项目目录路径")
    return validate_manifest_dir(manifest_dir, registry.list_plugins())


@api_router.post("/plugins/install")
async def install_plugin(req: InstallPluginRequest):
    existing = registry.list_plugins()
    if req.manifest_dir:
        report = validate_manifest_dir(req.manifest_dir.strip(), existing)
    elif req.plugin:
        report = validate_plugin_config(req.plugin, existing)
    else:
        raise HTTPException(status_code=400, detail="请提供 manifest_dir 或完整的 plugin 配置")

    if not report["valid"] or not report.get("plugin"):
        fails = [c["message"] for c in report["checks"] if c["status"] == "fail"]
        raise HTTPException(status_code=400, detail="可用性校验未通过：" + "；".join(fails))

    plugin = PluginConfig.model_validate(report["plugin"])
    saved = registry.upsert_plugin(plugin)
    return {"plugin": saved.model_dump(), "validation": report}


@api_router.patch("/plugins/{plugin_id}")
async def update_plugin(plugin_id: str, req: UpdatePluginRequest):
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    data = plugin.model_dump()
    for field in ("name", "short_name", "description", "icon", "accent_color", "enabled", "auto_start", "data_dir"):
        val = getattr(req, field)
        if val is not None:
            data[field] = val
    for sfield in ("port", "host", "mobile_path", "desktop_path"):
        val = getattr(req, sfield)
        if val is not None:
            data["server"][sfield] = val

    updated = PluginConfig.model_validate(data)
    registry.upsert_plugin(updated)
    return {"plugin": updated.model_dump()}


@api_router.delete("/plugins/{plugin_id}")
async def uninstall_plugin(plugin_id: str):
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    await pm.stop(plugin)
    registry.remove_plugin(plugin_id)
    return {"removed": plugin_id}


@api_router.post("/plugins/{plugin_id}/start")
async def start_plugin(plugin_id: str):
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    try:
        st = await pm.start(plugin)
        return {"plugin_id": plugin_id, "status": st}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.post("/plugins/{plugin_id}/stop")
async def stop_plugin(plugin_id: str):
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    st = await pm.stop(plugin)
    return {"plugin_id": plugin_id, "status": st}


@api_router.post("/plugins/{plugin_id}/restart")
async def restart_plugin(plugin_id: str):
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    await pm.stop(plugin)
    st = await pm.start(plugin)
    return {"plugin_id": plugin_id, "status": st}


@api_router.post("/plugins/start-all")
async def start_all_plugins():
    enabled_plugins = [p for p in registry.list_plugins() if p.enabled]

    async def _start_one(p: PluginConfig):
        try:
            st = await pm.start(p)
            return p.id, st
        except Exception as e:
            return p.id, {"state": "error", "error": str(e)}

    pairs = await asyncio.gather(*(_start_one(p) for p in enabled_plugins))
    return {"results": dict(pairs)}


@api_router.post("/plugins/stop-all")
async def stop_all_plugins():
    plugins = registry.list_plugins()

    async def _stop_one(p: PluginConfig):
        st = await pm.stop(p)
        return p.id, st

    pairs = await asyncio.gather(*(_stop_one(p) for p in plugins))
    return {"results": dict(pairs)}


@api_router.get("/plugins/{plugin_id}/logs")
async def plugin_logs(plugin_id: str, limit: int = Query(120, ge=10, le=400)):
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    return {"plugin_id": plugin_id, "logs": pm.get_logs(plugin_id, limit=limit)}


def _find_app_browser() -> str | None:
    import shutil
    candidates = [
        os.path.expandvars(r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LocalAppData%\Google\Chrome\Application\chrome.exe"),
    ]
    for p in candidates:
        if p and Path(p).is_file():
            return p
    for name in ("msedge", "chrome"):
        found = shutil.which(name)
        if found:
            return found
    return None


@api_router.post("/plugins/{plugin_id}/open-window")
async def open_plugin_window(plugin_id: str):
    """Open a tool in a standalone desktop App window (Edge/Chrome --app mode) without port conflicts."""
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    if not plugin.enabled:
        raise HTTPException(status_code=400, detail=f"工具「{plugin.name}」已禁用")

    st = await pm.get_status(plugin)
    if not st.get("running"):
        await pm.start(plugin)

    settings = registry.get_settings()
    lan_ip = get_preferred_ip(settings.preferred_ip)
    urls = _build_tool_urls(plugin, lan_ip, settings.theme)
    target_url = urls["local_url"]

    browser = _find_app_browser()
    if browser:
        try:
            subprocess.Popen(
                [browser, f"--app={target_url}", "--window-size=1280,840"],
                close_fds=True,
            )
            return {"opened": target_url, "mode": "app-window"}
        except Exception:
            pass

    import webbrowser
    webbrowser.open(target_url)
    return {"opened": target_url, "mode": "browser"}


@api_router.post("/plugins/{plugin_id}/open-folder")
async def open_folder(plugin_id: str, target: str = Query("project")):
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    folder = plugin.data_dir if target == "data" and plugin.data_dir else plugin.project_dir
    if not Path(folder).exists():
        raise HTTPException(status_code=404, detail=f"目录不存在：{folder}")
    if sys.platform == "win32":
        os.startfile(folder)
    else:
        subprocess.Popen(["xdg-open", folder])
    return {"opened": folder}


@api_router.api_route("/plugin-api/{plugin_id}/{subpath:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
async def proxy_plugin_api(plugin_id: str, subpath: str, request: Request):
    """Universal collision-free API proxy for Desktop Widgets to interact with any installed app."""
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail=f"未找到插件：{plugin_id}")
    st = await pm.get_status(plugin)
    if not st.get("running"):
        raise HTTPException(status_code=503, detail=f"工具「{plugin.name}」服务未启动")
    return await proxy_http_request(request, plugin.server.port, f"/{subpath.lstrip('/')}")


@api_router.get("/wishes/usage")
async def get_wish_usage(refresh: bool = Query(False)):
    return await asyncio.to_thread(get_agy_usage, refresh)


@api_router.get("/wishes/models")
async def get_wish_models(refresh: bool = Query(False)):
    models = await asyncio.to_thread(get_agy_models, refresh)
    return {"models": models, "icon_styles": ICON_STYLE_OPTIONS}


@api_router.get("/wishes")
async def list_wishes():
    agy = find_agy_cli()
    return {
        "wishes": wpm.list_wishes(),
        "agy_available": bool(agy),
        "agy_path": agy or "",
        "icon_styles": ICON_STYLE_OPTIONS,
    }


@api_router.post("/wishes")
async def create_wish(payload: dict):
    prompt = (payload.get("prompt") or "").strip()
    title = (payload.get("title") or "").strip()
    mode = (payload.get("mode") or "agy").strip().lower()
    accent = (payload.get("accent") or "#8B5CF6").strip()
    effort = (payload.get("effort") or "medium").strip().lower()
    model = (payload.get("model") or "").strip()
    include_widget = bool(payload.get("include_widget", False))
    widget_desc = (payload.get("widget_desc") or "").strip()
    icon_style = (payload.get("icon_style") or "auto").strip()
    image_data_url = (payload.get("image_data_url") or "").strip()
    image_data_urls = payload.get("image_data_urls") if isinstance(payload.get("image_data_urls"), list) else []
    if mode not in ("agy", "demo"):
        mode = "agy"
    if not prompt:
        raise HTTPException(status_code=400, detail="请先描述你想要什么样的小工具")
    wish = await wpm.create_and_run_wish(
        title=title,
        prompt=prompt,
        mode=mode,
        accent=accent,
        effort=effort,
        registry=registry,
        pm=pm,
        image_data_url=image_data_url,
        image_data_urls=[str(x) for x in image_data_urls if x],
        model=model,
        include_widget=include_widget,
        widget_desc=widget_desc,
        icon_style=icon_style,
    )
    return {"wish": wish}


@api_router.post("/wishes/{wish_id}/iterate")
async def iterate_wish(wish_id: str, payload: dict):
    change_request = (payload.get("prompt") or "").strip()
    effort = (payload.get("effort") or "").strip().lower()
    model = payload.get("model")
    image_data_url = (payload.get("image_data_url") or "").strip()
    image_data_urls = payload.get("image_data_urls") if isinstance(payload.get("image_data_urls"), list) else []
    if not change_request:
        raise HTTPException(status_code=400, detail="请输入你希望修改或新增的内容")
    try:
        wish = await wpm.iterate_wish(
            wish_id,
            change_request,
            effort,
            registry=registry,
            pm=pm,
            image_data_url=image_data_url,
            image_data_urls=[str(x) for x in image_data_urls if x],
            model="" if model is None else str(model).strip(),
        )
        return {"wish": wish}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.post("/wishes/{wish_id}/widget")
async def generate_wish_widget(wish_id: str, payload: dict | None = None):
    data = payload or {}
    widget_desc = (data.get("widget_desc") or "").strip()
    effort = (data.get("effort") or "medium").strip().lower()
    model = str(data.get("model") or "").strip()
    note = f"生成/重做桌面小组件：{widget_desc[:50]}" if widget_desc else "生成/重做桌面小组件"
    try:
        wish = await wpm.iterate_wish(
            wish_id,
            widget_desc or "为本工具设计并实现一个实用的桌面小组件。",
            effort,
            registry=registry,
            pm=pm,
            display_note=note,
            model=model,
            widget_mode=True,
            widget_desc=widget_desc,
        )
        return {"wish": wish}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.delete("/wishes/{wish_id}/widget")
async def remove_wish_widget(wish_id: str):
    try:
        wish = await wpm.remove_widget(wish_id, registry=registry, pm=pm)
        return {"wish": wish}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.get("/wishes/{wish_id}/logs")
async def get_wish_logs(wish_id: str):
    try:
        return await asyncio.to_thread(wpm.get_full_logs, wish_id)
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))


@api_router.get("/wishes/{wish_id}/logs/download")
async def download_wish_logs(wish_id: str):
    try:
        data = await asyncio.to_thread(wpm.get_full_logs, wish_id)
        body = "\n".join(data["lines"]).encode("utf-8")
        return Response(
            content=body,
            media_type="text/plain; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{wish_id}.log"'},
        )
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))


@api_router.post("/wishes/{wish_id}/cancel")
async def cancel_wish(wish_id: str):
    await wpm.cancel_wish(wish_id)
    return {"cancelled": wish_id}


@api_router.post("/wishes/{wish_id}/recover")
async def recover_wish(wish_id: str):
    try:
        wish = wpm.recover_wish(wish_id, registry=registry)
        return {"wish": wish}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.post("/wishes/{wish_id}/retry")
async def retry_wish(wish_id: str):
    try:
        wish = await wpm.retry_last_wish(wish_id, registry=registry, pm=pm)
        return {"wish": wish}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.post("/plugins/{plugin_id}/ensure-wish")
async def ensure_wish_for_plugin(plugin_id: str):
    plugin = registry.get_plugin(plugin_id)
    if not plugin:
        raise HTTPException(status_code=404, detail="未找到该工具")
    if plugin.category != "wish":
        raise HTTPException(status_code=400, detail="仅许愿池生成的小程序支持迭代管理")
    return {"wish": wpm.ensure_wish_for_plugin(plugin)}


@api_router.post("/settings/habits/analyze")
async def analyze_personal_habits(payload: dict | None = None):
    use_ai = True if not payload else bool(payload.get("use_ai", True))
    res = await asyncio.to_thread(wpm.analyze_personal_habits, use_ai)
    if res.get("habits"):
        registry.update_settings(
            personal_habits=res["habits"],
            personal_habits_updated_at=res["updated_at"],
        )
    return {**res, "settings": registry.get_settings().model_dump()}


@api_router.get("/wishes/{wish_id}/versions")
async def list_wish_versions(wish_id: str):
    try:
        return wpm.list_wish_versions(wish_id)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.post("/wishes/{wish_id}/rollback")
async def rollback_wish(wish_id: str, payload: dict | None = None):
    target_version = payload.get("target_version") if isinstance(payload, dict) else None
    try:
        wish = await wpm.rollback_wish(wish_id, registry=registry, pm=pm, target_version=target_version)
        return {"wish": wish}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.get("/wishes/{wish_id}/export-data")
async def export_wish_data(wish_id: str):
    try:
        fname, data = wpm.export_wish_data_zip_bytes(wish_id)
        return Response(
            content=data,
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{fname}"'},
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.post("/wishes/{wish_id}/reset-data")
async def reset_wish_data(wish_id: str):
    try:
        wish = await wpm.reset_wish_data(wish_id, registry=registry, pm=pm)
        return {"wish": wish}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.post("/wishes/{wish_id}/autofix")
async def autofix_wish(wish_id: str):
    w = wpm.get_wish(wish_id)
    if not w:
        raise HTTPException(status_code=404, detail="未找到该许愿记录")
    runtime_logs = pm.get_logs(w["app_id"], limit=50)
    wish_logs = (w.get("logs") or [])[-30:]
    diag = (
        "请诊断并修复当前小工具的运行错误或页面异常。\n"
        f"上次报错：{w.get('error') or '无'}\n"
        f"服务运行日志：\n" + ("\n".join(runtime_logs[-25:]) or "（无运行日志）") + "\n"
        f"最近构建日志：\n" + ("\n".join(wish_logs[-15:]) or "（无）")
    )
    try:
        wish = await wpm.iterate_wish(
            wish_id,
            diag,
            "low",
            registry=registry,
            pm=pm,
            display_note="AI 自动诊断并修复运行问题",
        )
        return {"wish": wish}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@api_router.get("/wishes/{wish_id}/export-zip")
async def export_wish_zip(wish_id: str):
    try:
        fname, data = wpm.export_wish_zip_bytes(wish_id)
        return Response(
            content=data,
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{fname}"'},
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


def _get_autostart_command() -> str:
    exe = Path.home() / "Desktop" / "MyAppMG" / "release" / "MyAppMG" / "MyAppMG.exe"
    if getattr(sys, "frozen", False):
        exe = Path(sys.executable).resolve()
    return f'"{exe}" --minimized'


@api_router.get("/system/autostart")
async def get_autostart():
    if sys.platform != "win32":
        return {"supported": False, "enabled": False}
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run", 0, winreg.KEY_READ) as k:
            val, _ = winreg.QueryValueEx(k, "MyAppMG")
            return {"supported": True, "enabled": bool(val), "command": val}
    except Exception:
        return {"supported": True, "enabled": False, "command": ""}


@api_router.post("/system/autostart")
async def set_autostart(payload: dict):
    if sys.platform != "win32":
        raise HTTPException(status_code=400, detail="仅支持 Windows 开机自启动")
    enable = bool(payload.get("enabled"))
    import winreg
    key_path = r"Software\Microsoft\Windows\CurrentVersion\Run"
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path, 0, winreg.KEY_SET_VALUE) as k:
        if enable:
            cmd = _get_autostart_command()
            winreg.SetValueEx(k, "MyAppMG", 0, winreg.REG_SZ, cmd)
            return {"enabled": True, "command": cmd}
        else:
            try:
                winreg.DeleteValue(k, "MyAppMG")
            except FileNotFoundError:
                pass
            return {"enabled": False, "command": ""}


@api_router.post("/plugins/install-zip")
async def install_plugin_from_zip(payload: dict):
    """Install a tool plugin directly from an exported .zip package (base64 data_url)."""
    data_url = (payload.get("data_url") or "").strip()
    if not data_url or "," not in data_url:
        raise HTTPException(status_code=400, detail="请上传有效的 ZIP 压缩包")
    _, b64 = data_url.split(",", 1)
    try:
        raw = base64.b64decode(b64)
    except Exception:
        raise HTTPException(status_code=400, detail="ZIP 解码失败")
    if len(raw) > 50 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="ZIP 包不能超过 50MB")

    buf = io.BytesIO(raw)
    try:
        with zipfile.ZipFile(buf, "r") as zf:
            names = [n for n in zf.namelist() if not n.startswith("__MACOSX")]
            manifest_entry = next((n for n in names if n.endswith("toolbox.json")), None)
            if not manifest_entry:
                raise HTTPException(status_code=400, detail="ZIP 包中未找到 toolbox.json")
            manifest_raw = json.loads(zf.read(manifest_entry).decode("utf-8"))
            import re as _re
            raw_id = str(manifest_raw.get("id") or f"zip-{int(time.time()) % 100000}").strip()
            app_id = _re.sub(r"[^a-zA-Z0-9_-]+", "-", raw_id).strip("-") or f"zip-{int(time.time()) % 100000}"
            prefix = manifest_entry[:-len("toolbox.json")]
            wish_root = WISH_APPS_DIR.resolve()
            target_dir = (wish_root / app_id).resolve()
            if not target_dir.is_relative_to(wish_root):
                raise HTTPException(status_code=400, detail="非法的插件 ID 路径")
            target_dir.mkdir(parents=True, exist_ok=True)
            for member in names:
                if member.endswith("/") or not member.startswith(prefix):
                    continue
                rel = member[len(prefix):].lstrip("/\\")
                if not rel or ".." in Path(rel).parts or Path(rel).is_absolute():
                    continue
                dest = (target_dir / rel).resolve()
                if not dest.is_relative_to(target_dir):
                    continue
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(zf.read(member))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"解压 ZIP 失败：{e}")

    report = validate_manifest_dir(str(target_dir), registry.list_plugins())
    if not report["valid"] or not report.get("plugin"):
        fails = [c["message"] for c in report["checks"] if c["status"] == "fail"]
        raise HTTPException(status_code=400, detail="导入后可用性校验未通过：" + "；".join(fails))
    plugin = PluginConfig.model_validate(report["plugin"])
    saved = registry.upsert_plugin(plugin)
    return {"plugin": saved.model_dump(), "validation": report}


@api_router.post("/wishes/{wish_id}/customize")
async def customize_wish(wish_id: str, payload: dict):
    """Rename a generated wish app safely; only regenerate icon when explicitly requested."""
    w = wpm.get_wish(wish_id)
    if not w:
        raise HTTPException(status_code=404, detail="未找到该许愿记录")
    new_title = (payload.get("title") or w["title"]).strip()
    update_icon = bool(payload.get("update_icon", False))
    new_accent = (payload.get("accent") or w.get("accent") or "#8B5CF6").strip() if update_icon else (w.get("accent") or "#8B5CF6")
    new_icon_style = (payload.get("icon_style") or w.get("icon_style") or "auto").strip() if update_icon else (w.get("icon_style") or "auto")
    app_dir = Path(w["project_dir"])
    if app_dir.is_dir():
        icon_file = app_dir / "assets" / f"{w['app_id']}.png"
        has_any_icon = icon_file.is_file() or (app_dir / "assets" / "icon.png").is_file()
        if update_icon or not has_any_icon:
            if icon_file.is_file():
                try:
                    shutil.copy2(icon_file, icon_file.with_suffix(".png.bak"))
                except OSError:
                    pass
            from .wish_pool import _generate_app_icon
            _generate_app_icon(
                icon_file,
                new_accent,
                title=new_title,
                prompt=w.get("prompt", ""),
                icon_style=new_icon_style,
            )
        mf = app_dir / "toolbox.json"
        if mf.is_file():
            try:
                raw = json.loads(mf.read_text(encoding="utf-8"))
                raw["name"] = new_title
                raw["short_name"] = new_title[:5]
                if update_icon:
                    raw["accent_color"] = new_accent
                mf.write_text(json.dumps(raw, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass
    plugin = registry.get_plugin(w["app_id"])
    if plugin:
        data = plugin.model_dump()
        data["name"] = new_title
        data["short_name"] = new_title[:5]
        if update_icon:
            data["accent_color"] = new_accent
        registry.upsert_plugin(PluginConfig.model_validate(data))
    updates: dict = {"title": new_title}
    if update_icon:
        updates["accent"] = new_accent
        updates["icon_style"] = new_icon_style
    wpm._update(wish_id, **updates)
    return {"wish": wpm.get_wish(wish_id), "icon_updated": update_icon}


@api_router.post("/system/restore-zip")
async def restore_toolbox_backup(payload: dict):
    """Restore Toolbox settings, wallpapers, plugins, and wish_apps from a backup ZIP."""
    data_url = (payload.get("data_url") or "").strip()
    if not data_url or "," not in data_url:
        raise HTTPException(status_code=400, detail="请上传有效的备份 ZIP 文件")
    _, b64 = data_url.split(",", 1)
    try:
        raw = base64.b64decode(b64)
    except Exception:
        raise HTTPException(status_code=400, detail="备份文件解码失败")
    buf = io.BytesIO(raw)
    restored = 0
    try:
        with zipfile.ZipFile(buf, "r") as zf:
            for member in zf.namelist():
                if member.endswith("/") or ".." in Path(member).parts:
                    continue
                if member.startswith("data/"):
                    base_dir = DATA_DIR.resolve()
                    rel = member[len("data/"):].lstrip("/\\")
                elif member.startswith("wish_apps/"):
                    base_dir = WISH_APPS_DIR.resolve()
                    rel = member[len("wish_apps/"):].lstrip("/\\")
                else:
                    continue
                if not rel or ".." in Path(rel).parts or Path(rel).is_absolute():
                    continue
                dest = (base_dir / rel).resolve()
                if not dest.is_relative_to(base_dir):
                    continue
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(zf.read(member))
                restored += 1
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"恢复备份失败：{e}")

    registry.load()
    wpm._load()
    return {"restored_files": restored}


@api_router.get("/system/backup-zip")
async def export_toolbox_backup():
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        if DATA_DIR.is_dir():
            for root, dirs, files in os.walk(DATA_DIR):
                for fname in files:
                    fp = Path(root) / fname
                    zf.write(fp, f"data/{fp.relative_to(DATA_DIR).as_posix()}")
        if WISH_APPS_DIR.is_dir():
            for root, dirs, files in os.walk(WISH_APPS_DIR):
                dirs[:] = [d for d in dirs if d not in ("__pycache__", ".venv")]
                for fname in files:
                    fp = Path(root) / fname
                    zf.write(fp, f"wish_apps/{fp.relative_to(WISH_APPS_DIR).as_posix()}")
    ts = time.strftime("%Y%m%d_%H%M%S")
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="MyAppMG_backup_{ts}.zip"'},
    )


@api_router.get("/wishes/{wish_id}")
async def get_wish(wish_id: str):
    w = wpm.get_wish(wish_id)
    if not w:
        raise HTTPException(status_code=404, detail="未找到该许愿记录")
    return {"wish": w}


@api_router.delete("/wishes/{wish_id}")
async def delete_wish(wish_id: str, purge: bool = Query(False)):
    if purge:
        ok = await wpm.purge_wish_and_app(wish_id, registry=registry, pm=pm)
    else:
        ok = wpm.delete_wish(wish_id)
    if not ok:
        raise HTTPException(status_code=404, detail="未找到该许愿记录")
    return {"deleted": wish_id, "purged": purge}


app.include_router(api_router, prefix="/tb-api")
app.include_router(api_router, prefix="/api", include_in_schema=False)


# Serve built frontend SPA under collision-free /tb-assets
if FRONTEND_DIST.is_dir():
    tb_assets_dir = FRONTEND_DIST / "tb-assets"
    if tb_assets_dir.is_dir():
        app.mount("/tb-assets", StaticFiles(directory=str(tb_assets_dir)), name="tb-assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("tb-api/") or full_path.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"), headers={"Cache-Control": "no-store"})
