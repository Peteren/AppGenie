from __future__ import annotations

import asyncio
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, Optional

import psutil

from .config import ROOT_DIR

URL_RE = re.compile(r"https://([a-z0-9-]+)\.trycloudflare\.com")
RESERVED_SUBDOMAINS = {"api", "www", "developers", "docs", "dash"}


def find_cloudflared() -> Optional[str]:
    candidates = [
        ROOT_DIR / "tools" / "cloudflared.exe",
        ROOT_DIR / "tools" / "cloudflared",
    ]
    for c in candidates:
        if c.is_file():
            return str(c)
    found = shutil.which("cloudflared")
    return found


@dataclass
class ManagedTunnel:
    key: str
    port: int
    proc: subprocess.Popen
    public_url: str = ""
    registered: bool = False
    error: str = ""
    logs: list[str] = field(default_factory=list)
    started_at: float = field(default_factory=time.time)


class TunnelManager:
    def __init__(self) -> None:
        self._tunnels: Dict[str, ManagedTunnel] = {}
        self._lock = threading.Lock()
        self.enabled: bool = False

    def available(self) -> bool:
        return find_cloudflared() is not None

    def get_url(self, key: str) -> str:
        with self._lock:
            t = self._tunnels.get(key)
            if not t:
                return ""
            if t.proc.poll() is not None:
                self._tunnels.pop(key, None)
                return ""
            return t.public_url

    def is_registered(self, key: str) -> bool:
        with self._lock:
            t = self._tunnels.get(key)
            return bool(t and t.proc.poll() is None and t.registered)

    def get_status(self, key: str) -> dict:
        with self._lock:
            t = self._tunnels.get(key)
            if not t or t.proc.poll() is not None:
                if t:
                    self._tunnels.pop(key, None)
                return {"running": False, "url": "", "error": ""}
            return {
                "running": True,
                "url": t.public_url,
                "error": t.error,
            }

    def _reader(self, mt: ManagedTunnel, pipe) -> None:
        try:
            for line in iter(pipe.readline, ""):
                if not line:
                    break
                text = line.strip()
                if text:
                    mt.logs.append(text)
                    if len(mt.logs) > 40:
                        mt.logs = mt.logs[-40:]
                if not mt.public_url:
                    for m in URL_RE.finditer(text):
                        sub = m.group(1).lower()
                        if sub not in RESERVED_SUBDOMAINS and len(sub) >= 6:
                            mt.public_url = m.group(0)
                            break
                if "Registered tunnel connection" in text:
                    mt.registered = True
        except Exception:
            pass
        finally:
            try:
                pipe.close()
            except Exception:
                pass

    async def ensure_tunnel(self, key: str, port: int, timeout_sec: float = 15.0) -> str:
        existing = self.get_url(key)
        if existing:
            return existing

        exe = find_cloudflared()
        if not exe:
            raise FileNotFoundError("未找到 cloudflared.exe，无法建立 HTTPS 穿透隧道")

        # Stop stale tunnel if any
        await self.stop_tunnel(key)

        creationflags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
        proc = subprocess.Popen(
            [exe, "tunnel", "--url", f"http://127.0.0.1:{port}", "--protocol", "http2", "--no-autoupdate"],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=creationflags,
        )
        mt = ManagedTunnel(key=key, port=port, proc=proc)
        with self._lock:
            self._tunnels[key] = mt

        if proc.stdout is not None:
            threading.Thread(target=self._reader, args=(mt, proc.stdout), daemon=True).start()

        deadline = time.time() + timeout_sec
        while time.time() < deadline:
            if mt.public_url and mt.registered:
                # Brief settle so Cloudflare edge publishes the DNS record before first lookup
                # (prevents Windows DNS from caching a premature NXDOMAIN!)
                await asyncio.sleep(2.0)
                return mt.public_url
            if proc.poll() is not None:
                tail = mt.logs[-1] if mt.logs else ""
                mt.error = f"cloudflared 异常退出 ({proc.returncode}){': ' + tail if tail else ''}"
                raise RuntimeError(mt.error)
            await asyncio.sleep(0.25)

        if mt.public_url:
            return mt.public_url
        mt.error = "获取 Cloudflare 隧道地址超时，请检查网络连接"
        raise TimeoutError(mt.error)

    def _kill_proc(self, pid: int) -> None:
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

    async def stop_tunnel(self, key: str) -> None:
        with self._lock:
            mt = self._tunnels.pop(key, None)
        if mt and mt.proc.poll() is None:
            await asyncio.to_thread(self._kill_proc, mt.proc.pid)

    def stop_all_sync(self) -> None:
        with self._lock:
            items = list(self._tunnels.values())
            self._tunnels.clear()
        self.enabled = False
        for mt in items:
            if mt.proc.poll() is None:
                self._kill_proc(mt.proc.pid)
