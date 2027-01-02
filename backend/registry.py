from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from .config import BUNDLE_DIR, PLUGINS_FILE, ROOT_DIR, SETTINGS_FILE
from .models import GlobalSettings, PluginConfig, PluginServerConfig

# Cache for directory size calculations: {path_str: (timestamp, bytes)}
_SIZE_CACHE: Dict[str, Tuple[float, int]] = {}
_SIZE_TTL_SEC = 60.0


def calc_dir_size_bytes(path_str: str) -> int:
    if not path_str:
        return 0
    now = time.time()
    cached = _SIZE_CACHE.get(path_str)
    if cached and (now - cached[0]) < _SIZE_TTL_SEC:
        return cached[1]
    p = Path(path_str)
    if not p.exists():
        return 0
    total = 0
    try:
        for root, _dirs, files in os.walk(p):
            for fname in files:
                try:
                    total += os.path.getsize(os.path.join(root, fname))
                except OSError:
                    pass
    except OSError:
        pass
    _SIZE_CACHE[path_str] = (now, total)
    return total


def _resolve_python_cmd() -> str:
    for c in (
        ROOT_DIR / ".venv" / "Scripts" / "python.exe",
        ROOT_DIR / ".venv" / "bin" / "python",
    ):
        if c.is_file():
            return str(c)
    return sys.executable


def load_manifest_from_dir(project_dir: str) -> PluginConfig:
    p = Path(project_dir).resolve()
    manifest_file = p / "toolbox.json"
    if not manifest_file.is_file():
        raise FileNotFoundError(f"未在目录中找到 toolbox.json：{p}")
    raw = json.loads(manifest_file.read_text(encoding="utf-8"))
    raw.setdefault("project_dir", str(p))
    if raw.get("data_dir") and not os.path.isabs(raw["data_dir"]):
        raw["data_dir"] = str((p / raw["data_dir"]).resolve())
    srv = raw.get("server") or {}
    if srv.get("cwd") and not os.path.isabs(srv["cwd"]):
        srv["cwd"] = str((p / srv["cwd"]).resolve())
    cmd = srv.get("command") or ""
    if cmd in ("{python}", "python", "python3"):
        srv["command"] = _resolve_python_cmd()
    elif cmd and not os.path.isabs(cmd) and ("/" in cmd or "\\" in cmd):
        srv["command"] = str((p / cmd).resolve())
    raw["server"] = srv
    return PluginConfig.model_validate(raw)


def _default_plugins() -> List[PluginConfig]:
    """Seed built-in sample micro-apps from ./examples on first launch."""
    plugins: List[PluginConfig] = []
    for base in (ROOT_DIR / "examples", BUNDLE_DIR / "examples"):
        if not base.is_dir():
            continue
        for child in sorted(base.iterdir()):
            if child.is_dir() and (child / "toolbox.json").is_file():
                try:
                    p = load_manifest_from_dir(str(child))
                    if not any(x.id == p.id for x in plugins):
                        plugins.append(p)
                except Exception:
                    pass
        if plugins:
            break
    return plugins


class PluginRegistry:
    def __init__(self) -> None:
        self._plugins: List[PluginConfig] = []
        self._settings: GlobalSettings = GlobalSettings()
        self.load()

    def load(self) -> None:
        if SETTINGS_FILE.is_file():
            try:
                self._settings = GlobalSettings.model_validate(
                    json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
                )
            except Exception:
                self._settings = GlobalSettings()
        else:
            self.save_settings()

        if PLUGINS_FILE.is_file():
            try:
                raw = json.loads(PLUGINS_FILE.read_text(encoding="utf-8"))
                self._plugins = [PluginConfig.model_validate(item) for item in raw]
            except Exception:
                self._plugins = _default_plugins()
                self.save_plugins()
        else:
            self._plugins = _default_plugins()
            self.save_plugins()

    def _atomic_write(self, target: Path, text: str) -> None:
        tmp = target.with_suffix(target.suffix + ".tmp")
        tmp.write_text(text, encoding="utf-8")
        os.replace(tmp, target)

    def save_plugins(self) -> None:
        self._atomic_write(
            PLUGINS_FILE,
            json.dumps([p.model_dump() for p in self._plugins], ensure_ascii=False, indent=2),
        )

    def save_settings(self) -> None:
        self._atomic_write(
            SETTINGS_FILE,
            json.dumps(self._settings.model_dump(), ensure_ascii=False, indent=2),
        )

    def list_plugins(self) -> List[PluginConfig]:
        return list(self._plugins)

    def get_plugin(self, plugin_id: str) -> Optional[PluginConfig]:
        for p in self._plugins:
            if p.id == plugin_id:
                return p
        return None

    def upsert_plugin(self, plugin: PluginConfig) -> PluginConfig:
        for idx, existing in enumerate(self._plugins):
            if existing.id == plugin.id:
                self._plugins[idx] = plugin
                self.save_plugins()
                return plugin
        self._plugins.append(plugin)
        self.save_plugins()
        return plugin

    def remove_plugin(self, plugin_id: str) -> bool:
        before = len(self._plugins)
        self._plugins = [p for p in self._plugins if p.id != plugin_id]
        if len(self._plugins) != before:
            self.save_plugins()
            return True
        return False

    def get_settings(self) -> GlobalSettings:
        return self._settings

    def update_settings(self, **kwargs) -> GlobalSettings:
        data = self._settings.model_dump()
        for k, v in kwargs.items():
            if v is not None and k in data:
                data[k] = v
        self._settings = GlobalSettings.model_validate(data)
        self.save_settings()
        return self._settings
