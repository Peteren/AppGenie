from __future__ import annotations

import asyncio
import os
import subprocess
import sys
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Deque, Dict, List, Optional

import httpx
import psutil

from .models import PluginConfig


@dataclass
class ManagedProcess:
    plugin_id: str
    proc: subprocess.Popen
    port: int
    host: str
    started_at: float = field(default_factory=time.time)
    logs: Deque[str] = field(default_factory=lambda: deque(maxlen=400))


class ProcessManager:
    def __init__(self) -> None:
        self._procs: Dict[str, ManagedProcess] = {}
        self._logs: Dict[str, Deque[str]] = {}
        self._lock = threading.Lock()
        self._probe_client: Optional[httpx.AsyncClient] = None
        self._health_cache: Dict[str, tuple[float, bool]] = {}

    def _get_probe_client(self) -> httpx.AsyncClient:
        if self._probe_client is None or self._probe_client.is_closed:
            self._probe_client = httpx.AsyncClient(
                timeout=httpx.Timeout(connect=0.35, read=0.8, write=0.5, pool=0.5)
            )
        return self._probe_client

    def _get_log_buffer(self, plugin_id: str) -> Deque[str]:
        if plugin_id not in self._logs:
            self._logs[plugin_id] = deque(maxlen=400)
        return self._logs[plugin_id]

    def _append_log(self, plugin_id: str, line: str) -> None:
        ts = datetime.now().strftime("%H:%M:%S")
        self._get_log_buffer(plugin_id).append(f"[{ts}] {line.rstrip()}")

    def _reader_thread(self, plugin_id: str, pipe) -> None:
        try:
            for line in iter(pipe.readline, ""):
                if not line:
                    break
                self._append_log(plugin_id, line)
        except Exception:
            pass
        finally:
            try:
                pipe.close()
            except Exception:
                pass

    def is_managed_running(self, plugin_id: str) -> bool:
        with self._lock:
            mp = self._procs.get(plugin_id)
            if not mp:
                return False
            if mp.proc.poll() is not None:
                self._procs.pop(plugin_id, None)
                return False
            return True

    async def probe_health(self, plugin: PluginConfig, force: bool = False) -> bool:
        now = time.monotonic()
        if not force:
            cached = self._health_cache.get(plugin.id)
            if cached and (now - cached[0]) < 2.5:
                return cached[1]

        client = self._get_probe_client()
        url = f"http://127.0.0.1:{plugin.server.port}{plugin.server.health_path}"
        ok = False
        try:
            r = await client.get(url)
            ok = r.status_code < 500
        except Exception:
            ok = False

        self._health_cache[plugin.id] = (time.monotonic(), ok)
        return ok

    async def get_status(self, plugin: PluginConfig, force_probe: bool = False) -> Dict:
        managed = self.is_managed_running(plugin.id)
        healthy = await self.probe_health(plugin, force=force_probe)
        mp = self._procs.get(plugin.id)
        if managed and healthy:
            state = "running"
        elif managed and not healthy:
            state = "starting"
        elif not managed and healthy:
            state = "external"  # Started outside toolbox
        else:
            state = "stopped"

        return {
            "state": state,
            "running": healthy or managed,
            "healthy": healthy,
            "managed": managed,
            "pid": mp.proc.pid if (managed and mp) else None,
            "uptime_sec": int(time.time() - mp.started_at) if (managed and mp) else 0,
        }

    async def start(self, plugin: PluginConfig) -> Dict:
        if not plugin.enabled:
            raise ValueError(f"工具「{plugin.name}」当前已禁用，请先启用。")

        # If already running externally or managed
        if self.is_managed_running(plugin.id):
            return await self.get_status(plugin)
        if await self.probe_health(plugin):
            self._append_log(plugin.id, f"检测到端口 {plugin.server.port} 已有服务在运行（外部启动）。")
            return await self.get_status(plugin)

        cmd = plugin.server.command
        if not Path(cmd).is_file() and cmd not in ("python", "python3", "node", "npm"):
            raise FileNotFoundError(f"启动程序不存在：{cmd}")

        port_str = str(plugin.server.port)
        host_str = plugin.server.host or "0.0.0.0"

        args = [
            a.replace("{port}", port_str).replace("{host}", host_str)
            for a in plugin.server.args
        ]
        cwd = plugin.server.cwd or plugin.project_dir
        if not Path(cwd).is_dir():
            raise FileNotFoundError(f"工作目录不存在：{cwd}")

        env = os.environ.copy()
        env["PYTHONUNBUFFERED"] = "1"
        env["PYTHONIOENCODING"] = "utf-8"
        for k, v in plugin.server.env.items():
            env[k] = v.replace("{port}", port_str).replace("{host}", host_str)

        creationflags = 0
        if sys.platform == "win32":
            creationflags = subprocess.CREATE_NO_WINDOW

        self._append_log(plugin.id, f"正在启动 {plugin.name} ({host_str}:{port_str})...")
        proc = subprocess.Popen(
            [cmd, *args],
            cwd=cwd,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=creationflags,
        )

        mp = ManagedProcess(
            plugin_id=plugin.id,
            proc=proc,
            port=plugin.server.port,
            host=host_str,
            logs=self._get_log_buffer(plugin.id),
        )
        with self._lock:
            self._procs[plugin.id] = mp

        if proc.stdout is not None:
            t = threading.Thread(
                target=self._reader_thread, args=(plugin.id, proc.stdout), daemon=True
            )
            t.start()

        # Wait briefly (up to 6s) for service to become healthy
        for _ in range(20):
            if proc.poll() is not None:
                self._append_log(plugin.id, f"进程异常退出，返回码：{proc.returncode}")
                break
            if await self.probe_health(plugin, force=True):
                self._append_log(plugin.id, f"{plugin.name} 已就绪！")
                break
            await asyncio.sleep(0.3)

        return await self.get_status(plugin, force_probe=True)

    def _terminate_tree(self, pid: int) -> None:
        try:
            parent = psutil.Process(pid)
            children = parent.children(recursive=True)
            for child in children:
                try:
                    child.terminate()
                except psutil.Error:
                    pass
            parent.terminate()
            gone, alive = psutil.wait_procs([*children, parent], timeout=3.0)
            for p in alive:
                try:
                    p.kill()
                except psutil.Error:
                    pass
        except psutil.NoSuchProcess:
            pass
        except Exception:
            pass

    def _find_pids_by_port(self, port: int) -> List[int]:
        pids: List[int] = []
        try:
            for conn in psutil.net_connections(kind="inet"):
                if conn.status == psutil.CONN_LISTEN and conn.laddr and conn.laddr.port == port and conn.pid:
                    if conn.pid not in pids and conn.pid != os.getpid():
                        pids.append(conn.pid)
        except Exception:
            pass
        return pids

    async def stop(self, plugin: PluginConfig) -> Dict:
        with self._lock:
            mp = self._procs.pop(plugin.id, None)

        if mp and mp.proc.poll() is None:
            self._append_log(plugin.id, f"正在停止 {plugin.name} (PID {mp.proc.pid})...")
            await asyncio.to_thread(self._terminate_tree, mp.proc.pid)
            self._append_log(plugin.id, f"{plugin.name} 已停止。")
        else:
            # Also gracefully stop externally started process listening on this plugin's port
            ext_pids = await asyncio.to_thread(self._find_pids_by_port, plugin.server.port)
            if ext_pids:
                for pid in ext_pids:
                    self._append_log(plugin.id, f"检测到端口 {plugin.server.port} 外部进程 (PID {pid})，正在停止...")
                    await asyncio.to_thread(self._terminate_tree, pid)
                self._append_log(plugin.id, f"{plugin.name} 已停止。")
            else:
                self._append_log(plugin.id, f"{plugin.name} 当前未在运行。")

        await asyncio.sleep(0.3)
        self._health_cache.pop(plugin.id, None)
        return await self.get_status(plugin, force_probe=True)

    def stop_all_sync(self) -> None:
        with self._lock:
            items = list(self._procs.items())
            self._procs.clear()
        for plugin_id, mp in items:
            if mp.proc.poll() is None:
                self._append_log(plugin_id, "工具箱正在退出，停止托管服务...")
                self._terminate_tree(mp.proc.pid)

    def get_logs(self, plugin_id: str, limit: int = 120) -> List[str]:
        buf = self._get_log_buffer(plugin_id)
        items = list(buf)
        return items[-limit:]
