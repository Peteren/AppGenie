from __future__ import annotations

import json
import os
import threading
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
STATIC_DIR = BASE_DIR / "static"
STORE_PATH = DATA_DIR / "store.json"

DATA_DIR.mkdir(parents=True, exist_ok=True)
STATIC_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="电子木鱼", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_lock = threading.Lock()

MERIT_LEVELS = [
    (0, "初入赛博", "心静自然凉"),
    (100, "敲击学徒", "日行一善"),
    (500, "清心行者", "烦恼渐消"),
    (1500, "功德居士", "波澜不惊"),
    (5000, "赛博禅师", "万物皆空"),
    (15000, "电子菩萨", "功德无量"),
    (50000, "赛博活佛", "超脱三界"),
]


def get_level_info(total_merits: int) -> Dict[str, Any]:
    current = MERIT_LEVELS[0]
    next_level = None
    for idx, lvl in enumerate(MERIT_LEVELS):
        if total_merits >= lvl[0]:
            current = lvl
            next_level = MERIT_LEVELS[idx + 1] if idx + 1 < len(MERIT_LEVELS) else None
        else:
            break

    if next_level:
        span = max(1, next_level[0] - current[0])
        progress = min(100, max(0, int((total_merits - current[0]) * 100 / span)))
        next_threshold = next_level[0]
        next_title = next_level[1]
    else:
        progress = 100
        next_threshold = current[0]
        next_title = "已达巅峰"

    return {
        "title": current[1],
        "motto": current[2],
        "progress": progress,
        "next_threshold": next_threshold,
        "next_title": next_title,
    }


def _today_str() -> str:
    return date.today().isoformat()


def _now_str() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def _default_store() -> Dict[str, Any]:
    today = date.today()
    history: Dict[str, int] = {}
    sample_counts = [66, 108, 88, 120, 95, 136, 18]
    for i, cnt in enumerate(sample_counts):
        d = (today - timedelta(days=len(sample_counts) - 1 - i)).isoformat()
        history[d] = cnt

    today_str = today.isoformat()
    now_str = _now_str()
    user_id = "self-user"
    return {
        "total_merits": 1288,
        "today_merits": 18,
        "last_date": today_str,
        "daily_goal": 108,
        "user_id": user_id,
        "settings": {
            "floating_text": "功德 +1",
            "preset_texts": [
                "功德 +1",
                "烦恼 -1",
                "暴富 +1",
                "Bug -1",
                "好运 +1",
                "头发 +1",
            ],
            "sound_type": "classic",
            "sound_enabled": True,
            "vibrate_enabled": True,
            "auto_tap_bpm": 90,
            "current_nickname": "赛博居士",
        },
        "daily_history": history,
        "leaderboard": [
            {
                "id": "seed-1",
                "nickname": "无Bug禅师",
                "merits": 3688,
                "updated_at": now_str,
                "is_self": False,
            },
            {
                "id": "seed-2",
                "nickname": "早睡早起僧",
                "merits": 2160,
                "updated_at": now_str,
                "is_self": False,
            },
            {
                "id": user_id,
                "nickname": "赛博居士",
                "merits": 1288,
                "updated_at": now_str,
                "is_self": True,
            },
            {
                "id": "seed-3",
                "nickname": "摸鱼达人",
                "merits": 888,
                "updated_at": now_str,
                "is_self": False,
            },
            {
                "id": "seed-4",
                "nickname": "咖啡续命师",
                "merits": 520,
                "updated_at": now_str,
                "is_self": False,
            },
        ],
    }


def _save_store_unlocked(data: Dict[str, Any]) -> None:
    tmp_path = STORE_PATH.with_suffix(".tmp")
    with tmp_path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp_path, STORE_PATH)


def _ensure_today_unlocked(data: Dict[str, Any]) -> bool:
    today_str = _today_str()
    changed = False
    if data.get("last_date") != today_str:
        data["last_date"] = today_str
        data["today_merits"] = data.get("daily_history", {}).get(today_str, 0)
        changed = True
    if "daily_history" not in data or not isinstance(data["daily_history"], dict):
        data["daily_history"] = {today_str: data.get("today_merits", 0)}
        changed = True
    return changed


def _load_store_unlocked() -> Dict[str, Any]:
    if not STORE_PATH.exists():
        data = _default_store()
        _save_store_unlocked(data)
        return data
    try:
        with STORE_PATH.open("r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            raise ValueError("Invalid store format")
    except Exception:
        data = _default_store()
        _save_store_unlocked(data)
        return data

    if _ensure_today_unlocked(data):
        _save_store_unlocked(data)
    return data


def _sync_self_leaderboard_unlocked(data: Dict[str, Any]) -> None:
    user_id = data.get("user_id", "self-user")
    nickname = data.get("settings", {}).get("current_nickname", "赛博居士")
    total = int(data.get("total_merits", 0))
    now_str = _now_str()
    board: List[Dict[str, Any]] = data.setdefault("leaderboard", [])
    found = False
    for entry in board:
        if entry.get("id") == user_id or entry.get("is_self"):
            entry["id"] = user_id
            entry["nickname"] = nickname
            entry["merits"] = total
            entry["updated_at"] = now_str
            entry["is_self"] = True
            found = True
            break
    if not found:
        board.append(
            {
                "id": user_id,
                "nickname": nickname,
                "merits": total,
                "updated_at": now_str,
                "is_self": True,
            }
        )


def _build_state_response(data: Dict[str, Any]) -> Dict[str, Any]:
    total = int(data.get("total_merits", 0))
    today_cnt = int(data.get("today_merits", 0))
    daily_goal = max(1, int(data.get("daily_goal", 108)))
    board = sorted(
        data.get("leaderboard", []),
        key=lambda x: (-int(x.get("merits", 0)), str(x.get("nickname", ""))),
    )
    enriched_board = []
    for idx, item in enumerate(board, start=1):
        lvl = get_level_info(int(item.get("merits", 0)))
        enriched_board.append(
            {
                "rank": idx,
                "id": item.get("id"),
                "nickname": item.get("nickname", "无名居士"),
                "merits": int(item.get("merits", 0)),
                "title": lvl["title"],
                "updated_at": item.get("updated_at", ""),
                "is_self": bool(item.get("is_self", False)),
            }
        )

    today = date.today()
    history_map = data.get("daily_history", {})
    recent_history = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        d_str = d.isoformat()
        recent_history.append(
            {
                "date": d_str,
                "label": "今天" if i == 0 else d.strftime("%m/%d"),
                "count": int(history_map.get(d_str, 0)),
            }
        )

    return {
        "total_merits": total,
        "today_merits": today_cnt,
        "daily_goal": daily_goal,
        "daily_progress": min(100, int(today_cnt * 100 / daily_goal)),
        "level": get_level_info(total),
        "settings": data.get("settings", {}),
        "leaderboard": enriched_board,
        "recent_history": recent_history,
    }


class TapRequest(BaseModel):
    count: int = Field(default=1, ge=1, le=500)
    text: Optional[str] = Field(default=None, max_length=24)


class SettingsUpdate(BaseModel):
    floating_text: Optional[str] = Field(default=None, min_length=1, max_length=20)
    sound_type: Optional[str] = Field(default=None)
    sound_enabled: Optional[bool] = None
    vibrate_enabled: Optional[bool] = None
    auto_tap_bpm: Optional[int] = Field(default=None, ge=30, le=240)
    daily_goal: Optional[int] = Field(default=None, ge=10, le=99999)
    current_nickname: Optional[str] = Field(default=None, min_length=1, max_length=16)


class PresetCreate(BaseModel):
    text: str = Field(..., min_length=1, max_length=20)


class LeaderboardCreate(BaseModel):
    nickname: str = Field(..., min_length=1, max_length=16)
    merits: int = Field(default=0, ge=0, le=9999999)


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "service": "wish-7990"}


@app.get("/", response_class=HTMLResponse)
def index() -> HTMLResponse:
    html_path = STATIC_DIR / "index.html"
    if not html_path.exists():
        return HTMLResponse("<h1>电子木鱼加载中...</h1>", status_code=200)
    return HTMLResponse(
        content=html_path.read_text(encoding="utf-8"),
        headers={"Cache-Control": "no-cache"},
    )


@app.get("/api/state")
def get_state() -> Dict[str, Any]:
    with _lock:
        data = _load_store_unlocked()
        return _build_state_response(data)


@app.post("/api/tap")
def tap_fish(payload: TapRequest) -> Dict[str, Any]:
    with _lock:
        data = _load_store_unlocked()
        count = payload.count
        data["total_merits"] = int(data.get("total_merits", 0)) + count
        data["today_merits"] = int(data.get("today_merits", 0)) + count
        today_str = _today_str()
        data.setdefault("daily_history", {})[today_str] = data["today_merits"]
        _sync_self_leaderboard_unlocked(data)
        _save_store_unlocked(data)
        return _build_state_response(data)


@app.put("/api/settings")
def update_settings(payload: SettingsUpdate) -> Dict[str, Any]:
    with _lock:
        data = _load_store_unlocked()
        settings = data.setdefault("settings", {})
        if payload.floating_text is not None:
            cleaned = payload.floating_text.strip()
            if cleaned:
                settings["floating_text"] = cleaned
        if payload.sound_type is not None:
            if payload.sound_type in {"classic", "crisp", "deep", "cyber"}:
                settings["sound_type"] = payload.sound_type
        if payload.sound_enabled is not None:
            settings["sound_enabled"] = payload.sound_enabled
        if payload.vibrate_enabled is not None:
            settings["vibrate_enabled"] = payload.vibrate_enabled
        if payload.auto_tap_bpm is not None:
            settings["auto_tap_bpm"] = payload.auto_tap_bpm
        if payload.daily_goal is not None:
            data["daily_goal"] = payload.daily_goal
        if payload.current_nickname is not None:
            nick = payload.current_nickname.strip()
            if nick:
                settings["current_nickname"] = nick
                _sync_self_leaderboard_unlocked(data)
        _save_store_unlocked(data)
        return _build_state_response(data)


@app.post("/api/presets")
def add_preset(payload: PresetCreate) -> Dict[str, Any]:
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="文案不能为空")
    with _lock:
        data = _load_store_unlocked()
        presets: List[str] = data.setdefault("settings", {}).setdefault("preset_texts", [])
        if text not in presets:
            presets.append(text)
        data["settings"]["floating_text"] = text
        _save_store_unlocked(data)
        return _build_state_response(data)


@app.delete("/api/presets/{index}")
def delete_preset(index: int) -> Dict[str, Any]:
    with _lock:
        data = _load_store_unlocked()
        presets: List[str] = data.setdefault("settings", {}).setdefault("preset_texts", [])
        if index < 0 or index >= len(presets):
            raise HTTPException(status_code=404, detail="预设不存在")
        if len(presets) <= 1:
            raise HTTPException(status_code=400, detail="至少保留一条悬浮文案")
        removed = presets.pop(index)
        if data["settings"].get("floating_text") == removed:
            data["settings"]["floating_text"] = presets[0]
        _save_store_unlocked(data)
        return _build_state_response(data)


@app.post("/api/leaderboard")
def add_leaderboard_entry(payload: LeaderboardCreate) -> Dict[str, Any]:
    nick = payload.nickname.strip()
    if not nick:
        raise HTTPException(status_code=400, detail="昵称不能为空")
    with _lock:
        data = _load_store_unlocked()
        board: List[Dict[str, Any]] = data.setdefault("leaderboard", [])
        board.append(
            {
                "id": f"custom-{uuid.uuid4().hex[:8]}",
                "nickname": nick,
                "merits": payload.merits,
                "updated_at": _now_str(),
                "is_self": False,
            }
        )
        _save_store_unlocked(data)
        return _build_state_response(data)


@app.delete("/api/leaderboard/{entry_id}")
def delete_leaderboard_entry(entry_id: str) -> Dict[str, Any]:
    with _lock:
        data = _load_store_unlocked()
        board: List[Dict[str, Any]] = data.setdefault("leaderboard", [])
        target = next((x for x in board if x.get("id") == entry_id), None)
        if not target:
            raise HTTPException(status_code=404, detail="榜单记录不存在")
        if target.get("is_self"):
            raise HTTPException(status_code=400, detail="不能删除自己的功德记录")
        data["leaderboard"] = [x for x in board if x.get("id") != entry_id]
        _save_store_unlocked(data)
        return _build_state_response(data)


@app.post("/api/reset-today")
def reset_today() -> Dict[str, Any]:
    with _lock:
        data = _load_store_unlocked()
        data["today_merits"] = 0
        data.setdefault("daily_history", {})[_today_str()] = 0
        _save_store_unlocked(data)
        return _build_state_response(data)


@app.get("/api/widget")
def get_widget() -> Dict[str, Any]:
    with _lock:
        data = _load_store_unlocked()
        total = int(data.get("total_merits", 0))
        today_cnt = int(data.get("today_merits", 0))
        goal = max(1, int(data.get("daily_goal", 108)))
        progress = min(100, int(today_cnt * 100 / goal))
        lvl = get_level_info(total)
        return {
            "title": "电子木鱼",
            "value": f"今日 {today_cnt}",
            "subtitle": f"总功德 {total:,} · {lvl['title']}",
            "progress": progress,
            "accent": "#EA580C",
            "actions": [
                {
                    "label": "敲一下 +1",
                    "method": "POST",
                    "path": "/api/tap",
                    "body": {"count": 1},
                },
                {
                    "label": "十连敲 +10",
                    "method": "POST",
                    "path": "/api/tap",
                    "body": {"count": 10},
                },
            ],
        }
