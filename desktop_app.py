"""
MyAppMG Standalone Native Windows Desktop App (Edge WebView2 + System Tray).
- Runs FastAPI/Uvicorn backend in-process on 0.0.0.0:9000
- Embeds the full MyAppMG Web UI in a native desktop window (fallback to browser if WebView2 missing)
- Minimizes to the Windows system tray when closed so managed tools & mobile access keep running
"""
from __future__ import annotations

import os
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

# Fix sys.stdout / sys.stderr being None in PyInstaller console=False builds
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w", encoding="utf-8")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w", encoding="utf-8")

import uvicorn

if not getattr(sys, "frozen", False):
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from backend.config import BUNDLE_DIR, DATA_DIR, ROOT_DIR, SERVER_HOST, SERVER_PORT
from backend.main import app as fastapi_app, pm, tm

LOCAL_URL = f"http://127.0.0.1:{SERVER_PORT}"


def _is_already_running() -> bool:
    try:
        with urllib.request.urlopen(f"{LOCAL_URL}/api/health", timeout=0.8) as resp:
            return resp.status == 200
    except Exception:
        return False


def _load_tray_image():
    from PIL import Image

    for candidate in (
        BUNDLE_DIR / "assets" / "myappmg.png",
        ROOT_DIR / "assets" / "myappmg.png",
        BUNDLE_DIR / "assets" / "myappmg.ico",
        ROOT_DIR / "assets" / "myappmg.ico",
    ):
        if candidate.is_file():
            return Image.open(candidate)
    return Image.new("RGBA", (64, 64), (79, 70, 229, 255))


class DesktopShell:
    def __init__(self) -> None:
        self._uvicorn_server: uvicorn.Server | None = None
        self._window = None
        self._tray = None
        self._quitting = False

    def start_backend(self) -> None:
        cfg = uvicorn.Config(
            fastapi_app,
            host=SERVER_HOST,
            port=SERVER_PORT,
            log_level="warning",
            log_config=None,
            access_log=False,
        )
        self._uvicorn_server = uvicorn.Server(cfg)
        t = threading.Thread(target=self._uvicorn_server.run, daemon=True)
        t.start()

        for _ in range(50):
            if _is_already_running():
                break
            time.sleep(0.15)

    def show_window(self) -> None:
        if self._window is not None:
            try:
                self._window.show()
                self._window.restore()
                return
            except Exception:
                pass
        webbrowser.open(LOCAL_URL)

    def open_in_browser(self) -> None:
        webbrowser.open(LOCAL_URL)

    def open_data_dir(self) -> None:
        try:
            os.startfile(str(DATA_DIR))
        except Exception:
            pass

    def stop_all_tools(self) -> None:
        try:
            req = urllib.request.Request(f"{LOCAL_URL}/api/plugins/stop-all", method="POST")
            urllib.request.urlopen(req, timeout=8)
        except Exception:
            pm.stop_all_sync()

    def quit_app(self) -> None:
        if self._quitting:
            return
        self._quitting = True
        try:
            tm.stop_all_sync()
        except Exception:
            pass
        try:
            pm.stop_all_sync()
        except Exception:
            pass
        if self._uvicorn_server is not None:
            self._uvicorn_server.should_exit = True
        if self._tray is not None:
            try:
                self._tray.stop()
            except Exception:
                pass
        if self._window is not None:
            try:
                self._window.destroy()
            except Exception:
                pass
        os._exit(0)

    def start_tray(self) -> None:
        try:
            import pystray

            menu = pystray.Menu(
                pystray.MenuItem("打开 AppGenie · App 许愿池", lambda _icon, _item: self.show_window(), default=True),
                pystray.MenuItem("在浏览器中打开", lambda _icon, _item: self.open_in_browser()),
                pystray.MenuItem("打开数据目录", lambda _icon, _item: self.open_data_dir()),
                pystray.Menu.SEPARATOR,
                pystray.MenuItem("停止全部子工具", lambda _icon, _item: threading.Thread(target=self.stop_all_tools, daemon=True).start()),
                pystray.MenuItem("彻底退出工具箱", lambda _icon, _item: threading.Thread(target=self.quit_app, daemon=True).start()),
            )
            self._tray = pystray.Icon("AppGenie", _load_tray_image(), "AppGenie · App 许愿池", menu)
            threading.Thread(target=self._tray.run, daemon=True).start()
        except Exception:
            pass

    def run(self) -> None:
        start_minimized = "--minimized" in sys.argv
        if _is_already_running():
            if not start_minimized:
                webbrowser.open(LOCAL_URL)
            return

        from backend import main as _tb_main
        _tb_main._on_focus_main_window = self.show_window
        self.start_backend()
        self.start_tray()

        try:
            import webview

            self._window = webview.create_window(
                "AppGenie · App 许愿池",
                LOCAL_URL,
                width=1220,
                height=820,
                min_size=(860, 580),
                background_color="#F5F2EB",
                hidden=start_minimized,
            )

            def _on_closing():
                if self._quitting:
                    return True
                try:
                    self._window.hide()
                    return False  # Minimize to system tray
                except Exception:
                    return True

            self._window.events.closing += _on_closing
            webview.start(gui="edgechromium")
        except Exception:
            # Fallback to browser + keep tray alive
            webbrowser.open(LOCAL_URL)
            while not self._quitting:
                time.sleep(0.5)


if __name__ == "__main__":
    DesktopShell().run()
