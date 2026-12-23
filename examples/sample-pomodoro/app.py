from __future__ import annotations

import json
import threading
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
STORE_PATH = DATA_DIR / "store.json"
INDEX_PATH = BASE_DIR / "static" / "index.html"

_LOCK = threading.Lock()

app = FastAPI(title="番茄钟", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SettingsUpdate(BaseModel):
    focus_minutes: int = Field(default=25, ge=1, le=120)
    short_break_minutes: int = Field(default=5, ge=1, le=60)
    long_break_minutes: int = Field(default=15, ge=1, le=60)
    daily_goal: int = Field(default=8, ge=1, le=30)
    sound_enabled: bool = True
    auto_start_break: bool = False


class SessionCreate(BaseModel):
    mode: Literal["focus", "short_break", "long_break"] = "focus"
    duration_minutes: int = Field(default=25, ge=1, le=180)
    task_name: str = Field(default="深度专注", max_length=60)
    completed_at: str | None = None


class QuickCompleteRequest(BaseModel):
    task_name: str = Field(default="快捷打卡", max_length=60)


def _today_str() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def _default_store() -> dict[str, Any]:
    now = datetime.now()
    today = now.strftime("%Y-%m-%d")
    yesterday = (now - timedelta(days=1)).strftime("%Y-%m-%d")
    t1 = (now - timedelta(hours=2, minutes=15)).isoformat(timespec="seconds")
    t2 = (now - timedelta(hours=1, minutes=10)).isoformat(timespec="seconds")
    y1 = f"{yesterday}T10:30:00"
    y2 = f"{yesterday}T15:00:00"
    y3 = f"{yesterday}T16:00:00"
    return {
        "settings": {
            "focus_minutes": 25,
            "short_break_minutes": 5,
            "long_break_minutes": 15,
            "daily_goal": 8,
            "sound_enabled": True,
            "auto_start_break": False,
        },
        "sessions": [
            {
                "id": uuid.uuid4().hex[:10],
                "mode": "focus",
                "duration_minutes": 25,
                "task_name": "整理今日待办与计划",
                "date": today,
                "completed_at": t1,
            },
            {
                "id": uuid.uuid4().hex[:10],
                "mode": "focus",
                "duration_minutes": 25,
                "task_name": "专注推进核心任务",
                "date": today,
                "completed_at": t2,
            },
            {
                "id": uuid.uuid4().hex[:10],
                "mode": "focus",
                "duration_minutes": 25,
                "task_name": "阅读技术文档",
                "date": yesterday,
                "completed_at": y1,
            },
            {
                "id": uuid.uuid4().hex[:10],
                "mode": "focus",
                "duration_minutes": 25,
                "task_name": "撰写项目总结",
                "date": yesterday,
                "completed_at": y2,
            },
            {
                "id": uuid.uuid4().hex[:10],
                "mode": "focus",
                "duration_minutes": 25,
                "task_name": "复盘与代码优化",
                "date": yesterday,
                "completed_at": y3,
            },
        ],
    }


def _load_store() -> dict[str, Any]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not STORE_PATH.exists():
        data = _default_store()
        _save_store(data)
        return data
    try:
        raw = json.loads(STORE_PATH.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            raise ValueError("Invalid store format")
        if "settings" not in raw or not isinstance(raw["settings"], dict):
            raw["settings"] = _default_store()["settings"]
        if "sessions" not in raw or not isinstance(raw["sessions"], list):
            raw["sessions"] = []
        return raw
    except Exception:
        data = _default_store()
        _save_store(data)
        return data


def _save_store(data: dict[str, Any]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp_path = STORE_PATH.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp_path.replace(STORE_PATH)


def _compute_stats(store: dict[str, Any]) -> dict[str, Any]:
    today = _today_str()
    sessions = store.get("sessions", [])
    settings = store.get("settings", {})
    daily_goal = max(1, int(settings.get("daily_goal", 8)))

    focus_sessions = [s for s in sessions if s.get("mode") == "focus"]
    today_focus = [s for s in focus_sessions if s.get("date") == today]
    today_count = len(today_focus)
    today_minutes = sum(int(s.get("duration_minutes", 0)) for s in today_focus)
    total_count = len(focus_sessions)
    total_minutes = sum(int(s.get("duration_minutes", 0)) for s in focus_sessions)

    # Last 7 days trend
    now = datetime.now()
    weekly: list[dict[str, Any]] = []
    for offset in range(6, -1, -1):
        d = (now - timedelta(days=offset)).strftime("%Y-%m-%d")
        day_items = [s for s in focus_sessions if s.get("date") == d]
        weekly.append(
            {
                "date": d,
                "label": d[5:],
                "count": len(day_items),
                "minutes": sum(int(s.get("duration_minutes", 0)) for s in day_items),
            }
        )

    progress = min(100, round(today_count * 100 / daily_goal))
    return {
        "today": today,
        "today_count": today_count,
        "today_minutes": today_minutes,
        "daily_goal": daily_goal,
        "progress": progress,
        "total_count": total_count,
        "total_minutes": total_minutes,
        "weekly": weekly,
    }


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "wish-6721"}


@app.get("/", response_class=HTMLResponse)
def index() -> HTMLResponse:
    if not INDEX_PATH.exists():
        raise HTTPException(status_code=404, detail="index.html not found")
    html = INDEX_PATH.read_text(encoding="utf-8")
    return HTMLResponse(content=html, headers={"Cache-Control": "no-cache"})


@app.get("/api/state")
def get_state() -> dict[str, Any]:
    with _LOCK:
        store = _load_store()
        stats = _compute_stats(store)
        today = stats["today"]
        today_sessions = [
            s for s in reversed(store["sessions"]) if s.get("date") == today
        ]
        recent_sessions = list(reversed(store["sessions"]))[:30]
        return {
            "settings": store["settings"],
            "stats": stats,
            "today_sessions": today_sessions,
            "recent_sessions": recent_sessions,
        }


@app.get("/api/sessions")
def list_sessions(date: str | None = None) -> dict[str, Any]:
    with _LOCK:
        store = _load_store()
        items = list(reversed(store["sessions"]))
        if date:
            items = [s for s in items if s.get("date") == date]
        return {"sessions": items}


@app.post("/api/sessions")
def create_session(payload: SessionCreate) -> dict[str, Any]:
    with _LOCK:
        store = _load_store()
        completed_at = payload.completed_at or datetime.now().isoformat(timespec="seconds")
        date_str = completed_at[:10] if len(completed_at) >= 10 else _today_str()
        task_name = payload.task_name.strip() or ("深度专注" if payload.mode == "focus" else "短暂休息")
        item = {
            "id": uuid.uuid4().hex[:10],
            "mode": payload.mode,
            "duration_minutes": payload.duration_minutes,
            "task_name": task_name,
            "date": date_str,
            "completed_at": completed_at,
        }
        store["sessions"].append(item)
        _save_store(store)
        stats = _compute_stats(store)
        return {"session": item, "stats": stats}


@app.post("/api/quick-complete")
def quick_complete(payload: QuickCompleteRequest | None = None) -> dict[str, Any]:
    with _LOCK:
        store = _load_store()
        focus_minutes = int(store["settings"].get("focus_minutes", 25))
        now_iso = datetime.now().isoformat(timespec="seconds")
        task_name = (payload.task_name.strip() if payload and payload.task_name else "") or "快捷打卡"
        item = {
            "id": uuid.uuid4().hex[:10],
            "mode": "focus",
            "duration_minutes": focus_minutes,
            "task_name": task_name,
            "date": now_iso[:10],
            "completed_at": now_iso,
        }
        store["sessions"].append(item)
        _save_store(store)
        stats = _compute_stats(store)
        return {"session": item, "stats": stats}


@app.delete("/api/sessions/{session_id}")
def delete_session(session_id: str) -> dict[str, Any]:
    with _LOCK:
        store = _load_store()
        before = len(store["sessions"])
        store["sessions"] = [s for s in store["sessions"] if s.get("id") != session_id]
        if len(store["sessions"]) == before:
            raise HTTPException(status_code=404, detail="记录不存在")
        _save_store(store)
        stats = _compute_stats(store)
        return {"deleted": session_id, "stats": stats}


@app.put("/api/settings")
def update_settings(payload: SettingsUpdate) -> dict[str, Any]:
    with _LOCK:
        store = _load_store()
        store["settings"] = payload.model_dump()
        _save_store(store)
        stats = _compute_stats(store)
        return {"settings": store["settings"], "stats": stats}


@app.get("/api/widget")
def get_widget() -> dict[str, Any]:
    with _LOCK:
        store = _load_store()
        stats = _compute_stats(store)
        return {
            "title": "番茄钟",
            "value": f"{stats['today_count']} 个",
            "subtitle": f"今日已专注 {stats['today_minutes']} 分钟 · 目标 {stats['daily_goal']} 个",
            "progress": stats["progress"],
            "accent": "#E11D48",
            "actions": [
                {
                    "label": "+1 番茄",
                    "method": "POST",
                    "path": "/api/quick-complete",
                    "body": {"task_name": "桌面小组件打卡"},
                }
            ],
        }
