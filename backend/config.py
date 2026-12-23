from __future__ import annotations

import os
import sys
from pathlib import Path

if getattr(sys, "frozen", False):
    ROOT_DIR = Path(sys.executable).resolve().parent
    BUNDLE_DIR = Path(getattr(sys, "_MEIPASS", ROOT_DIR))
else:
    ROOT_DIR = Path(__file__).resolve().parent.parent
    BUNDLE_DIR = ROOT_DIR

DATA_DIR = Path(os.environ.get("MYAPPMG_DATA_DIR", ROOT_DIR / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)

PLUGINS_FILE = DATA_DIR / "plugins.json"
SETTINGS_FILE = DATA_DIR / "settings.json"
FRONTEND_DIST = (
    (BUNDLE_DIR / "frontend" / "dist")
    if (BUNDLE_DIR / "frontend" / "dist").is_dir()
    else (ROOT_DIR / "frontend" / "dist")
)

SERVER_HOST = os.environ.get("MYAPPMG_HOST", "0.0.0.0")
SERVER_PORT = int(os.environ.get("MYAPPMG_PORT", "9000"))
