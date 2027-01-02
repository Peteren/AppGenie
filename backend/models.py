from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class PluginServerConfig(BaseModel):
    command: str
    args: List[str] = Field(default_factory=list)
    cwd: str = ""
    env: Dict[str, str] = Field(default_factory=dict)
    port: int = 8000
    host: str = "0.0.0.0"
    health_path: str = "/api/health"
    desktop_path: str = "/"
    mobile_path: str = "/"
    extra_links: List[Dict[str, str]] = Field(default_factory=list)


class PluginConfig(BaseModel):
    id: str
    name: str
    short_name: str = ""
    description: str = ""
    version: str = "1.0.0"
    icon: str = "box"
    accent_color: str = "#4F46E5"
    category: str = "tool"
    project_dir: str
    data_dir: str = ""
    enabled: bool = True
    auto_start: bool = False
    capabilities: List[str] = Field(default_factory=list)
    widget: Optional[Dict[str, Any]] = None
    server: PluginServerConfig


class GlobalSettings(BaseModel):
    toolbox_name: str = "AppGenie · App 许愿池"
    theme: str = "light"  # light | dark | system
    preferred_ip: str = ""
    auto_open_browser: bool = True
    show_offline_tools_on_mobile: bool = True
    auto_tunnel: bool = False
    wallpaper_ver: str = ""
    wallpaper_desktop_ver: str = ""
    wallpaper_mobile_ver: str = ""
    mobile_layout: List[Dict] = Field(default_factory=list)
    desktop_widgets: List[Dict] = Field(default_factory=list)
    desktop_page_count: int = 2
    tunnel_pin: str = ""
    mobile_icon_size: int = 54
    personal_habits: str = ""
    personal_habits_updated_at: str = ""
    auto_apply_habits: bool = True


class InstallPluginRequest(BaseModel):
    manifest_dir: Optional[str] = None
    plugin: Optional[PluginConfig] = None


class UpdatePluginRequest(BaseModel):
    name: Optional[str] = None
    short_name: Optional[str] = None
    description: Optional[str] = None
    icon: Optional[str] = None
    accent_color: Optional[str] = None
    enabled: Optional[bool] = None
    auto_start: Optional[bool] = None
    port: Optional[int] = None
    host: Optional[str] = None
    mobile_path: Optional[str] = None
    desktop_path: Optional[str] = None
    data_dir: Optional[str] = None


class UpdateSettingsRequest(BaseModel):
    toolbox_name: Optional[str] = None
    theme: Optional[str] = None
    preferred_ip: Optional[str] = None
    auto_open_browser: Optional[bool] = None
    show_offline_tools_on_mobile: Optional[bool] = None
    auto_tunnel: Optional[bool] = None
    wallpaper_ver: Optional[str] = None
    wallpaper_desktop_ver: Optional[str] = None
    wallpaper_mobile_ver: Optional[str] = None
    mobile_layout: Optional[List[Dict]] = None
    desktop_widgets: Optional[List[Dict]] = None
    desktop_page_count: Optional[int] = None
    tunnel_pin: Optional[str] = None
    mobile_icon_size: Optional[int] = None
    personal_habits: Optional[str] = None
    personal_habits_updated_at: Optional[str] = None
    auto_apply_habits: Optional[bool] = None
