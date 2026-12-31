from __future__ import annotations

import base64
import json
import random
import re
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
STATIC_DIR = BASE_DIR / "static"
QQSHOW_DIR = STATIC_DIR / "qqshow"
QQICONS_DIR = STATIC_DIR / "qqicons"
CATALOG_PATH = QQSHOW_DIR / "catalog.json"
STORE_PATH = DATA_DIR / "store.json"

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="复刻QQ秀", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if QQSHOW_DIR.exists():
    app.mount("/qqshow", StaticFiles(directory=str(QQSHOW_DIR)), name="qqshow")
if QQICONS_DIR.exists():
    app.mount("/qqicons", StaticFiles(directory=str(QQICONS_DIR)), name="qqicons")

LAYER_SLOTS = [
    "backgrounds",
    "background-decor",
    "vehicle",
    "wings",
    "backHair",
    "bottom",
    "top",
    "outfit",
    "makeup",
    "head-set",
    "frontHair",
    "neckwear",
    "earrings",
    "face-decor",
    "glasses",
    "headwear",
    "other-accessories",
    "frame",
    "text",
    "companion",
    "sparkle",
    "customBg",
]

DEFAULT_LAYERS = {
    "backHair": "/qqshow/back-hair/default.gif",
    "bottom": "/qqshow/bottom/default.gif",
    "top": "/qqshow/top/default.gif",
    "makeup": "/qqshow/makeup/default.png",
    "frontHair": "/qqshow/front-hair/default.gif",
}

DEFAULT_LAYERS_BY_GENDER = {
    "female": DEFAULT_LAYERS,
    "male": {
        "backHair": "/qqshow/back-hair/default_male.png",
        "bottom": "/qqshow/bottom/default_male.png",
        "top": "/qqshow/top/default_male.png",
        "makeup": "/qqshow/makeup/default_male.png",
        "frontHair": "/qqshow/front-hair/default_male.png",
    },
}


def load_catalog() -> List[Dict[str, Any]]:
    if not CATALOG_PATH.exists():
        return []
    try:
        return json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    except Exception:
        return []


_CATALOG_CACHE: Optional[List[Dict[str, Any]]] = None


def get_catalog() -> List[Dict[str, Any]]:
    global _CATALOG_CACHE
    if _CATALOG_CACHE is None:
        _CATALOG_CACHE = load_catalog()
    return _CATALOG_CACHE


def _catalog_by_cat() -> Dict[str, List[Dict[str, Any]]]:
    by_cat: Dict[str, List[Dict[str, Any]]] = {}
    for item in get_catalog():
        by_cat.setdefault(item["category"], []).append(item)
    return by_cat


def _catalog_id_set() -> set[str]:
    return {item["id"] for item in get_catalog()}


def _pick_first(cat: str, idx: int = 0, gender: Optional[str] = None, style: str = "pixel") -> str:
    items = [
        i for i in _catalog_by_cat().get(cat, [])
        if i.get("style", "pixel") == style
    ]
    if gender:
        filtered = [i for i in items if i.get("gender", "unisex") in (gender, "unisex")]
        if filtered:
            items = filtered
    if not items:
        return ""
    return items[idx % len(items)]["id"]


def build_default_outfit(gender: str = "female") -> Dict[str, str]:
    if gender == "male":
        return {
            "backgrounds": _pick_first("backgrounds", 1, "male"),
            "background-decor": "",
            "vehicle": "",
            "wings": _pick_first("wings", 1, "male"),
            "backHair": "backHair_11",
            "bottom": "",
            "top": "",
            "outfit": "outfit_236",
            "makeup": "makeup_m_772cad26",
            "head-set": "",
            "frontHair": "frontHair_144",
            "neckwear": "",
            "earrings": "",
            "face-decor": "",
            "glasses": "",
            "headwear": "",
            "other-accessories": "",
            "frame": _pick_first("frame", 1, "male"),
            "text": "",
            "companion": _pick_first("companion", 0, "male"),
            "sparkle": _pick_first("sparkle", 1, "male"),
            "customBg": "",
        }
    return {
        "backgrounds": _pick_first("backgrounds", 0, "female"),
        "background-decor": "",
        "vehicle": "",
        "wings": _pick_first("wings", 2, "female"),
        "backHair": _pick_first("backHair", 2, "female"),
        "bottom": "",
        "top": "",
        "outfit": _pick_first("outfit", 1, "female"),
        "makeup": _pick_first("makeup", 2, "female"),
        "head-set": "",
        "frontHair": _pick_first("frontHair", 3, "female"),
        "neckwear": "",
        "earrings": "",
        "face-decor": "",
        "glasses": "",
        "headwear": "",
        "other-accessories": "",
        "frame": _pick_first("frame", 3, "female"),
        "text": "",
        "companion": _pick_first("companion", 2, "female"),
        "sparkle": _pick_first("sparkle", 0, "female"),
        "customBg": "",
    }


def build_preset_looks() -> List[Dict[str, Any]]:
    base = build_default_outfit("female")
    look2 = {k: "" for k in LAYER_SLOTS}
    look2.update({
        "backgrounds": _pick_first("backgrounds", 3, "female"),
        "wings": _pick_first("wings", 3, "female"),
        "backHair": _pick_first("backHair", 0, "female"),
        "outfit": _pick_first("outfit", 2, "female"),
        "makeup": _pick_first("makeup", 0, "female"),
        "frontHair": _pick_first("frontHair", 0, "female"),
        "headwear": _pick_first("headwear", 1, "female"),
        "sparkle": _pick_first("sparkle", 2, "female"),
        "text": _pick_first("text", 0, "female"),
    })
    look3 = {k: "" for k in LAYER_SLOTS}
    look3.update({
        "backgrounds": _pick_first("backgrounds", 1, "female"),
        "backHair": _pick_first("backHair", 3, "female"),
        "outfit": _pick_first("outfit", 3, "female"),
        "makeup": _pick_first("makeup", 3, "female"),
        "frontHair": _pick_first("frontHair", 2, "female"),
        "companion": _pick_first("companion", 1, "female"),
        "frame": _pick_first("frame", 1, "female"),
        "sparkle": _pick_first("sparkle", 1, "female"),
    })
    male_look1 = {k: "" for k in LAYER_SLOTS}
    male_look1.update({
        "backgrounds": _pick_first("backgrounds", 4, "male"),
        "wings": _pick_first("wings", 0, "male"),
        "backHair": "backHair_5",
        "frontHair": "frontHair_m_50788732",
        "makeup": "makeup_193",
        "outfit": "outfit_235",
        "sparkle": _pick_first("sparkle", 2, "male"),
    })
    male_look2 = {k: "" for k in LAYER_SLOTS}
    male_look2.update({
        "backgrounds": _pick_first("backgrounds", 2, "male"),
        "backHair": "backHair_11",
        "frontHair": "frontHair_144",
        "makeup": "makeup_194",
        "outfit": "outfit_m_b278e3a0",
        "frame": _pick_first("frame", 2, "male"),
        "sparkle": _pick_first("sparkle", 0, "male"),
    })
    return [
        {
            "id": "look-preset-1",
            "name": "2006经典QQ之星",
            "tag": "经典怀旧",
            "gender": "female",
            "charm": calc_charm(base),
            "created_at": 1700000000,
            "outfit": base,
        },
        {
            "id": "look-preset-2",
            "name": "葬爱丶炫紫非主流",
            "tag": "非主流",
            "gender": "female",
            "charm": calc_charm(look2),
            "created_at": 1700000100,
            "outfit": look2,
        },
        {
            "id": "look-preset-3",
            "name": "千禧甜美闪图秀",
            "tag": "甜美风",
            "gender": "female",
            "charm": calc_charm(look3),
            "created_at": 1700000200,
            "outfit": look3,
        },
        {
            "id": "look-preset-male-1",
            "name": "葬爱丶银发杀马特",
            "tag": "男生非主流",
            "gender": "male",
            "charm": calc_charm(male_look1),
            "created_at": 1700000300,
            "outfit": male_look1,
        },
        {
            "id": "look-preset-male-2",
            "name": "红钻白马王子秀",
            "tag": "男生贵族",
            "gender": "male",
            "charm": calc_charm(male_look2),
            "created_at": 1700000400,
            "outfit": male_look2,
        },
    ]


def calc_charm(outfit: Dict[str, Any]) -> int:
    score = 320
    weights = {
        "backgrounds": 110,
        "background-decor": 90,
        "vehicle": 180,
        "wings": 190,
        "backHair": 80,
        "bottom": 100,
        "top": 110,
        "outfit": 240,
        "makeup": 90,
        "head-set": 160,
        "frontHair": 120,
        "neckwear": 70,
        "earrings": 60,
        "face-decor": 70,
        "glasses": 80,
        "headwear": 100,
        "other-accessories": 90,
        "frame": 130,
        "text": 90,
        "companion": 150,
        "sparkle": 170,
        "customBg": 140,
    }
    for k, w in weights.items():
        if outfit.get(k):
            score += w
    return score


def normalize_outfit(raw: Optional[Dict[str, Any]]) -> Dict[str, str]:
    valid_ids = _catalog_id_set()
    cleaned: Dict[str, str] = {k: "" for k in LAYER_SLOTS}
    if not isinstance(raw, dict):
        return build_default_outfit()
    matched_any = False
    for k in LAYER_SLOTS:
        val = raw.get(k, "")
        if isinstance(val, str) and val:
            if k == "customBg" or val in valid_ids:
                cleaned[k] = val
                matched_any = True
    # If migrating from legacy SVG store where no authentic GIF IDs matched, load authentic default
    if not matched_any and any(k in raw for k in ("hair", "face", "bg", "suit")):
        return build_default_outfit()
    if cleaned.get("outfit"):
        cleaned["top"] = ""
        cleaned["bottom"] = ""
    if cleaned.get("head-set"):
        cleaned["frontHair"] = ""
        cleaned["backHair"] = ""
        cleaned["makeup"] = ""
    return cleaned


def build_default_store() -> Dict[str, Any]:
    default_outfit = build_default_outfit()
    favs = [v for k, v in default_outfit.items() if v and k != "customBg"]
    return {
        "profile": {
            "nickname": "︶ㄣ糖果♀公主",
            "qq_number": "20060520",
            "level": 36,
            "red_vip_level": 7,
            "signature": "吥要迷戀哥，哥只媞個傳說~ ♬ 2006の夏",
            "status": "online",
            "gender": "female",
            "style": "pixel",
            "card_theme": "qq2004",
            "region": "广东 深圳",
            "age": 18,
            "constellation": "天蝎座",
            "likes": 520,
            "icons": ["vip", "blue", "qzone", "music", "pet", "mail", "video", "qqgame", "cf", "dnf", "speed", "x5"],
        },
        "current": {k: "" for k in LAYER_SLOTS},
        "favorites": favs[:8],
        "saved_looks": build_preset_looks(),
        "custom_backgrounds": [],
        "stats": {
            "dress_changes": 18,
            "photos_taken": 4,
        },
    }


def load_store() -> Dict[str, Any]:
    if not STORE_PATH.exists():
        data = build_default_store()
        save_store(data)
        return data
    try:
        raw = json.loads(STORE_PATH.read_text(encoding="utf-8"))
        merged = build_default_store()
        if isinstance(raw, dict):
            if isinstance(raw.get("profile"), dict):
                merged["profile"].update(raw["profile"])
                merged["profile"]["style"] = "pixel"
            if isinstance(raw.get("current"), dict):
                merged["current"] = normalize_outfit(raw["current"])
            valid_ids = _catalog_id_set()
            if isinstance(raw.get("favorites"), list):
                valid_favs = [x for x in raw["favorites"] if isinstance(x, str) and x in valid_ids]
                merged["favorites"] = valid_favs
            if isinstance(raw.get("saved_looks"), list):
                migrated_looks = []
                for lk in raw["saved_looks"]:
                    if not isinstance(lk, dict):
                        continue
                    outfit = lk.get("outfit", {})
                    # Keep user-created authentic looks; replace old legacy SVG preset looks
                    if isinstance(outfit, dict) and any(
                        isinstance(outfit.get(slot), str) and outfit.get(slot) in valid_ids
                        for slot in LAYER_SLOTS
                    ):
                        lk["outfit"] = normalize_outfit(outfit)
                        migrated_looks.append(lk)
                if migrated_looks:
                    merged["saved_looks"] = migrated_looks
            if isinstance(raw.get("custom_backgrounds"), list):
                merged["custom_backgrounds"] = raw["custom_backgrounds"]
            if isinstance(raw.get("stats"), dict):
                merged["stats"].update(raw["stats"])
        return merged
    except Exception:
        data = build_default_store()
        save_store(data)
        return data


def save_store(data: Dict[str, Any]) -> None:
    tmp = STORE_PATH.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(STORE_PATH)


class OutfitPayload(BaseModel):
    model_config = ConfigDict(extra="allow")


class SaveLookPayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=32)
    tag: str = Field(default="自定义搭配", max_length=16)
    gender: str = Field(default="female", max_length=16)
    style: str = Field(default="pixel", max_length=16)
    outfit: Dict[str, Any]


class ProfilePayload(BaseModel):
    nickname: str = Field(..., min_length=1, max_length=24)
    qq_number: str = Field(default="20060520", max_length=14)
    level: int = Field(default=36, ge=1, le=999)
    red_vip_level: int = Field(default=7, ge=1, le=8)
    signature: str = Field(default="", max_length=80)
    status: str = Field(default="online", max_length=16)
    gender: str = Field(default="female", max_length=16)
    style: str = Field(default="pixel", max_length=16)
    card_theme: str = Field(default="qq2004", max_length=16)
    region: str = Field(default="广东 深圳", max_length=24)
    age: int = Field(default=18, ge=1, le=99)
    constellation: str = Field(default="天蝎座", max_length=12)
    likes: int = Field(default=520, ge=0, le=999999)
    icons: List[str] = Field(default_factory=lambda: ["vip", "blue", "qzone", "music", "pet", "mail", "video", "qqgame", "cf", "dnf", "speed", "x5"])


class GenderPayload(BaseModel):
    gender: str = Field(..., pattern="^(female|male)$")
    reset_outfit: bool = True
    clear_outfit: bool = False


class RandomizePayload(BaseModel):
    gender: Optional[str] = None


class FavoriteTogglePayload(BaseModel):
    item_id: str = Field(..., min_length=1, max_length=64)


class CustomBgPayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=24)
    data_url: str = Field(..., min_length=20)


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "service": "wish-644449"}


@app.get("/", response_class=HTMLResponse)
def index() -> HTMLResponse:
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        raise HTTPException(status_code=404, detail="index.html not found")
    return HTMLResponse(
        content=index_file.read_text(encoding="utf-8"),
        headers={"Cache-Control": "no-cache"},
    )


@app.get("/api/catalog")
def api_catalog() -> Dict[str, Any]:
    return {
        "items": get_catalog(),
        "defaults": DEFAULT_LAYERS,
        "defaults_by_gender": DEFAULT_LAYERS_BY_GENDER,
        "slots": LAYER_SLOTS,
    }


@app.get("/api/state")
def get_state() -> Dict[str, Any]:
    store = load_store()
    store["charm"] = calc_charm(store.get("current", {}))
    return store


@app.put("/api/current")
def update_current(payload: OutfitPayload) -> Dict[str, Any]:
    store = load_store()
    outfit = normalize_outfit(payload.model_dump())
    store["current"] = outfit
    store.setdefault("stats", {})["dress_changes"] = int(
        store.get("stats", {}).get("dress_changes", 0)
    ) + 1
    save_store(store)
    return {
        "current": outfit,
        "charm": calc_charm(outfit),
        "stats": store["stats"],
    }


@app.put("/api/gender")
def switch_gender(payload: GenderPayload) -> Dict[str, Any]:
    store = load_store()
    gender = payload.gender
    store.setdefault("profile", {})["gender"] = gender
    if payload.clear_outfit:
        store["current"] = {k: "" for k in LAYER_SLOTS}
    elif payload.reset_outfit:
        old_outfit = store.get("current", {})
        has_any_worn = any(bool(v) for v in old_outfit.values())
        if not has_any_worn:
            store["current"] = {k: "" for k in LAYER_SLOTS}
        else:
            cat_map = {item["id"]: item for item in get_catalog()}
            new_outfit = build_default_outfit(gender)
            for slot in ("backgrounds", "background-decor", "wings", "frame", "text", "companion", "sparkle", "customBg"):
                old_val = old_outfit.get(slot, "")
                if old_val:
                    if slot == "customBg" or cat_map.get(old_val, {}).get("gender", "unisex") == "unisex":
                        new_outfit[slot] = old_val
            store["current"] = new_outfit
    save_store(store)
    return {
        "profile": store["profile"],
        "current": store["current"],
        "charm": calc_charm(store["current"]),
    }


@app.post("/api/randomize")
def randomize_outfit(payload: Optional[RandomizePayload] = None) -> Dict[str, Any]:
    store = load_store()
    gender = (payload.gender if payload and payload.gender in ("female", "male") else store.get("profile", {}).get("gender", "female"))
    by_cat = _catalog_by_cat()

    def pick(cat: str, prob: float = 1.0) -> str:
        items = [
            i for i in by_cat.get(cat, [])
            if i.get("gender", "unisex") in (gender, "unisex")
        ]
        if not items or random.random() > prob:
            return ""
        specific = [i for i in items if i.get("gender") == gender]
        pool = specific if specific and random.random() < 0.85 else items
        return random.choice(pool)["id"]

    use_outfit = random.random() < 0.65
    use_headset = gender == "female" and random.random() < 0.15

    outfit: Dict[str, str] = {k: "" for k in LAYER_SLOTS}
    outfit["backgrounds"] = pick("backgrounds", 0.95)
    outfit["background-decor"] = pick("background-decor", 0.3)
    outfit["vehicle"] = pick("vehicle", 0.15)
    outfit["wings"] = pick("wings", 0.45)

    if use_outfit:
        outfit["outfit"] = pick("outfit", 1.0)
    else:
        outfit["top"] = pick("top", 1.0)
        outfit["bottom"] = pick("bottom", 1.0)

    if use_headset:
        outfit["head-set"] = pick("head-set", 1.0)
    else:
        outfit["frontHair"] = pick("frontHair", 1.0)
        outfit["backHair"] = pick("backHair", 0.7)
        outfit["makeup"] = pick("makeup", 0.9)

    outfit["headwear"] = pick("headwear", 0.45)
    outfit["glasses"] = pick("glasses", 0.25)
    outfit["earrings"] = pick("earrings", 0.3 if gender == "female" else 0.0)
    outfit["neckwear"] = pick("neckwear", 0.35)
    outfit["face-decor"] = pick("face-decor", 0.2)
    outfit["other-accessories"] = pick("other-accessories", 0.35)
    outfit["companion"] = pick("companion", 0.45)
    outfit["frame"] = pick("frame", 0.4)
    outfit["text"] = pick("text", 0.3)
    outfit["sparkle"] = pick("sparkle", 0.65)
    outfit["customBg"] = ""

    store["current"] = outfit
    store.setdefault("stats", {})["dress_changes"] = int(
        store.get("stats", {}).get("dress_changes", 0)
    ) + 1
    save_store(store)
    return {
        "current": outfit,
        "charm": calc_charm(outfit),
        "stats": store["stats"],
    }


@app.get("/api/looks")
def list_looks() -> Dict[str, Any]:
    store = load_store()
    return {"looks": store.get("saved_looks", [])}


@app.post("/api/looks")
def create_look(payload: SaveLookPayload) -> Dict[str, Any]:
    store = load_store()
    outfit = normalize_outfit(payload.outfit)
    look = {
        "id": f"look-{uuid.uuid4().hex[:8]}",
        "name": payload.name.strip(),
        "tag": payload.tag.strip() or "自定义搭配",
        "gender": payload.gender if payload.gender in ("female", "male") else store.get("profile", {}).get("gender", "female"),
        "style": payload.style if payload.style in ("pixel", "flash2") else store.get("profile", {}).get("style", "pixel"),
        "charm": calc_charm(outfit),
        "created_at": int(time.time()),
        "outfit": outfit,
    }
    looks: List[Dict[str, Any]] = store.setdefault("saved_looks", [])
    looks.insert(0, look)
    store["current"] = outfit
    store.setdefault("stats", {})["photos_taken"] = int(
        store.get("stats", {}).get("photos_taken", 0)
    ) + 1
    save_store(store)
    return {"look": look, "looks": looks}


@app.delete("/api/looks/{look_id}")
def delete_look(look_id: str) -> Dict[str, Any]:
    store = load_store()
    looks = store.get("saved_looks", [])
    new_looks = [item for item in looks if item.get("id") != look_id]
    if len(new_looks) == len(looks):
        raise HTTPException(status_code=404, detail="形象不存在")
    store["saved_looks"] = new_looks
    save_store(store)
    return {"deleted": look_id, "looks": new_looks}


@app.post("/api/favorites/toggle")
def toggle_favorite(payload: FavoriteTogglePayload) -> Dict[str, Any]:
    store = load_store()
    favs: List[str] = store.setdefault("favorites", [])
    if payload.item_id in favs:
        favs.remove(payload.item_id)
        favorited = False
    else:
        favs.insert(0, payload.item_id)
        favorited = True
    save_store(store)
    return {"item_id": payload.item_id, "favorited": favorited, "favorites": favs}


@app.put("/api/profile")
def update_profile(payload: ProfilePayload) -> Dict[str, Any]:
    store = load_store()
    store["profile"] = payload.model_dump()
    save_store(store)
    return {"profile": store["profile"]}


@app.post("/api/custom-bg")
def upload_custom_bg(payload: CustomBgPayload) -> Dict[str, Any]:
    match = re.match(r"^data:image/(png|jpeg|jpg|webp|gif);base64,(.+)$", payload.data_url, re.IGNORECASE)
    if not match:
        raise HTTPException(status_code=400, detail="仅支持 PNG/JPG/WEBP/GIF 图片")
    ext = match.group(1).lower()
    if ext == "jpeg":
        ext = "jpg"
    raw_b64 = match.group(2)
    try:
        binary = base64.b64decode(raw_b64)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="图片编码无效") from exc
    if len(binary) > 3 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="图片体积不能超过 3MB")

    bg_id = f"cbg-{uuid.uuid4().hex[:8]}"
    filename = f"{bg_id}.{ext}"
    (UPLOADS_DIR / filename).write_bytes(binary)

    store = load_store()
    entry = {
        "id": bg_id,
        "name": payload.name.strip(),
        "url": f"/api/uploads/{filename}",
        "created_at": int(time.time()),
    }
    bgs: List[Dict[str, Any]] = store.setdefault("custom_backgrounds", [])
    bgs.insert(0, entry)
    store.setdefault("current", {})["customBg"] = entry["url"]
    save_store(store)
    return {"background": entry, "custom_backgrounds": bgs}


@app.delete("/api/custom-bg/{bg_id}")
def delete_custom_bg(bg_id: str) -> Dict[str, Any]:
    store = load_store()
    bgs = store.get("custom_backgrounds", [])
    target = next((b for b in bgs if b.get("id") == bg_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="背景不存在")
    url = target.get("url", "")
    filename = url.split("/")[-1] if url else ""
    if filename:
        file_path = UPLOADS_DIR / filename
        if file_path.exists():
            file_path.unlink(missing_ok=True)
    store["custom_backgrounds"] = [b for b in bgs if b.get("id") != bg_id]
    if store.get("current", {}).get("customBg") == url:
        store["current"]["customBg"] = ""
    save_store(store)
    return {"deleted": bg_id, "custom_backgrounds": store["custom_backgrounds"]}


@app.get("/api/uploads/{filename}")
def get_upload(filename: str) -> FileResponse:
    if not re.match(r"^[a-zA-Z0-9_-]+\.(png|jpg|webp|gif)$", filename):
        raise HTTPException(status_code=400, detail="非法文件名")
    file_path = UPLOADS_DIR / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="文件不存在")
    return FileResponse(file_path)


@app.get("/api/widget")
def get_widget() -> Dict[str, Any]:
    store = load_store()
    current = store.get("current", {})
    charm = calc_charm(current)
    looks_count = len(store.get("saved_looks", []))
    fav_count = len(store.get("favorites", []))
    nickname = store.get("profile", {}).get("nickname", "QQ秀玩家")
    progress = min(100, int((charm / 1600) * 100))
    return {
        "title": "复刻QQ秀",
        "value": f"魅力 {charm}",
        "subtitle": f"{nickname} · {looks_count}套形象 · {fav_count}件收藏",
        "progress": progress,
        "accent": "#4F46E5",
        "actions": [
            {
                "label": "随机换装",
                "method": "POST",
                "path": "/api/randomize",
                "body": {},
            }
        ],
    }
