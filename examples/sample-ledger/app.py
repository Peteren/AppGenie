from __future__ import annotations

import json
import os
import threading
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
STORE_PATH = DATA_DIR / "store.json"
INDEX_PATH = BASE_DIR / "static" / "index.html"

CATEGORIES = ("餐饮", "交通", "购物", "其他")
CategoryType = Literal["餐饮", "交通", "购物", "其他"]

_lock = threading.Lock()

app = FastAPI(title="随手记账", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RecordCreate(BaseModel):
    amount: float = Field(..., gt=0, le=9999999.99)
    category: CategoryType = "餐饮"
    note: str = Field(default="", max_length=120)
    date: Optional[str] = Field(default=None, description="YYYY-MM-DD")


class RecordUpdate(BaseModel):
    amount: Optional[float] = Field(default=None, gt=0, le=9999999.99)
    category: Optional[CategoryType] = None
    note: Optional[str] = Field(default=None, max_length=120)
    date: Optional[str] = None


class BudgetUpdate(BaseModel):
    budget: Optional[float] = Field(default=None, ge=0, le=99999999.99)


def _validate_date(date_str: Optional[str]) -> str:
    if not date_str:
        return datetime.now().strftime("%Y-%m-%d")
    try:
        parsed = datetime.strptime(date_str.strip(), "%Y-%m-%d")
        return parsed.strftime("%Y-%m-%d")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="日期格式须为 YYYY-MM-DD") from exc


def _default_seed_data() -> dict[str, Any]:
    now = datetime.now()
    today = now.date()
    month_start = today.replace(day=1)

    def safe_day(days_ago: int) -> str:
        d = today - timedelta(days=days_ago)
        if d < month_start:
            d = month_start
        return d.strftime("%Y-%m-%d")

    samples = [
        ("餐饮", 28.5, "午餐鸡腿饭", 0, "12:20:00"),
        ("交通", 6.0, "地铁通勤", 0, "08:45:00"),
        ("餐饮", 16.0, "美式咖啡", 1, "14:10:00"),
        ("购物", 89.0, "日用品补货", 2, "19:30:00"),
        ("其他", 35.0, "理发", 3, "17:05:00"),
    ]
    records = []
    for cat, amt, note, ago, t_str in samples:
        d_str = safe_day(ago)
        records.append(
            {
                "id": uuid.uuid4().hex[:12],
                "amount": round(float(amt), 2),
                "category": cat,
                "note": note,
                "date": d_str,
                "created_at": f"{d_str}T{t_str}",
            }
        )
    return {"budget": 2000.0, "records": records}


def _load_store() -> dict[str, Any]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not STORE_PATH.exists():
        data = _default_seed_data()
        _save_store(data)
        return data
    try:
        raw = json.loads(STORE_PATH.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            raise ValueError("Invalid store root")
        records = raw.get("records")
        if not isinstance(records, list):
            records = []
        budget = raw.get("budget", 2000.0)
        return {"budget": budget, "records": records}
    except Exception:
        data = _default_seed_data()
        _save_store(data)
        return data


def _save_store(data: dict[str, Any]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp_path = STORE_PATH.with_suffix(".json.tmp")
    tmp_path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    os.replace(tmp_path, STORE_PATH)


def _compute_summary(store: dict[str, Any], month: str) -> dict[str, Any]:
    today_str = datetime.now().strftime("%Y-%m-%d")
    month_records = [
        r for r in store.get("records", []) if str(r.get("date", "")).startswith(month)
    ]
    month_records.sort(
        key=lambda r: (str(r.get("date", "")), str(r.get("created_at", ""))),
        reverse=True,
    )

    total = round(sum(float(r.get("amount", 0) or 0) for r in month_records), 2)
    today_total = round(
        sum(
            float(r.get("amount", 0) or 0)
            for r in store.get("records", [])
            if r.get("date") == today_str
        ),
        2,
    )

    cat_map: dict[str, dict[str, Any]] = {
        c: {"name": c, "amount": 0.0, "count": 0, "percent": 0.0} for c in CATEGORIES
    }
    for r in month_records:
        c = r.get("category") if r.get("category") in cat_map else "其他"
        cat_map[c]["amount"] = round(cat_map[c]["amount"] + float(r.get("amount", 0) or 0), 2)
        cat_map[c]["count"] += 1

    categories = []
    for c in CATEGORIES:
        item = cat_map[c]
        item["percent"] = round((item["amount"] / total) * 100, 1) if total > 0 else 0.0
        categories.append(item)

    budget = store.get("budget")
    return {
        "month": month,
        "total": total,
        "count": len(month_records),
        "today_total": today_total,
        "budget": budget,
        "categories": categories,
        "records": month_records,
    }


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "wish-5714"}


@app.get("/", response_class=HTMLResponse)
def index() -> HTMLResponse:
    if not INDEX_PATH.exists():
        raise HTTPException(status_code=404, detail="index.html not found")
    html = INDEX_PATH.read_text(encoding="utf-8")
    return HTMLResponse(content=html, headers={"Cache-Control": "no-cache"})


@app.get("/api/summary")
def get_summary(
    month: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
) -> dict[str, Any]:
    target_month = month or datetime.now().strftime("%Y-%m")
    with _lock:
        store = _load_store()
    return _compute_summary(store, target_month)


@app.get("/api/records")
def list_records(
    month: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    category: Optional[str] = Query(default=None),
) -> dict[str, Any]:
    with _lock:
        store = _load_store()
    records = list(store.get("records", []))
    if month:
        records = [r for r in records if str(r.get("date", "")).startswith(month)]
    if category and category in CATEGORIES:
        records = [r for r in records if r.get("category") == category]
    records.sort(
        key=lambda r: (str(r.get("date", "")), str(r.get("created_at", ""))),
        reverse=True,
    )
    return {"records": records, "count": len(records)}


@app.post("/api/records")
def create_record(payload: RecordCreate) -> dict[str, Any]:
    date_str = _validate_date(payload.date)
    now_time = datetime.now().strftime("%H:%M:%S")
    record = {
        "id": uuid.uuid4().hex[:12],
        "amount": round(float(payload.amount), 2),
        "category": payload.category,
        "note": payload.note.strip(),
        "date": date_str,
        "created_at": f"{date_str}T{now_time}",
    }
    with _lock:
        store = _load_store()
        store["records"].append(record)
        _save_store(store)
    return {"record": record}


@app.put("/api/records/{record_id}")
def update_record(record_id: str, payload: RecordUpdate) -> dict[str, Any]:
    with _lock:
        store = _load_store()
        target = next((r for r in store["records"] if r.get("id") == record_id), None)
        if not target:
            raise HTTPException(status_code=404, detail="记录不存在")
        if payload.amount is not None:
            target["amount"] = round(float(payload.amount), 2)
        if payload.category is not None:
            target["category"] = payload.category
        if payload.note is not None:
            target["note"] = payload.note.strip()
        if payload.date is not None:
            new_date = _validate_date(payload.date)
            old_time = str(target.get("created_at", "")).split("T")[-1] or "12:00:00"
            target["date"] = new_date
            target["created_at"] = f"{new_date}T{old_time}"
        _save_store(store)
    return {"record": target}


@app.delete("/api/records/{record_id}")
def delete_record(record_id: str) -> dict[str, Any]:
    with _lock:
        store = _load_store()
        before = len(store["records"])
        store["records"] = [r for r in store["records"] if r.get("id") != record_id]
        if len(store["records"]) == before:
            raise HTTPException(status_code=404, detail="记录不存在")
        _save_store(store)
    return {"deleted": record_id}


@app.put("/api/budget")
def update_budget(payload: BudgetUpdate) -> dict[str, Any]:
    val = round(float(payload.budget), 2) if payload.budget and payload.budget > 0 else None
    with _lock:
        store = _load_store()
        store["budget"] = val
        _save_store(store)
    return {"budget": val}


@app.get("/api/widget")
def get_widget() -> dict[str, Any]:
    current_month = datetime.now().strftime("%Y-%m")
    with _lock:
        store = _load_store()
    summary = _compute_summary(store, current_month)
    total = summary["total"]
    today_total = summary["today_total"]
    budget = summary["budget"]

    progress: Optional[int] = None
    if budget and budget > 0:
        progress = min(100, int(round((total / budget) * 100)))

    return {
        "title": "随手记账",
        "value": f"¥{total:.2f}",
        "subtitle": f"本月 {summary['count']} 笔 · 今日 ¥{today_total:.0f}",
        "progress": progress,
        "accent": "#2E8B57",
        "actions": [
            {
                "label": "餐饮 ¥25",
                "method": "POST",
                "path": "/api/records",
                "body": {"amount": 25, "category": "餐饮", "note": "快捷餐饮"},
            },
            {
                "label": "交通 ¥5",
                "method": "POST",
                "path": "/api/records",
                "body": {"amount": 5, "category": "交通", "note": "快捷交通"},
            },
        ],
    }
