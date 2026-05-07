"""
AURO Broadcast Control Room (BCR) — Backend
24/7 Streaming TV operations: Channels, Programs, Studio One, Playout,
Schedule, RSS, Weather, Emergency Alerts.
"""
from fastapi import FastAPI, APIRouter, HTTPException
from fastapi.responses import FileResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import re
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Any, Dict
import uuid
from datetime import datetime, timezone
import httpx
import feedparser
import asyncio

from streaming import engine as stream_engine, HLS_BASE
from mega_client import pool as mega_pool, encrypt_password, decrypt_password
from scheduler import Scheduler

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="AURO BCR API")
api = APIRouter(prefix="/api")

scheduler: Optional[Scheduler] = None  # initialized on startup

logging.basicConfig(level=logging.INFO,
                    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger("auro")


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def new_id():
    return str(uuid.uuid4())


# ---------------------------- MODELS ----------------------------
class Channel(BaseModel):
    id: str = Field(default_factory=new_id)
    code: str
    name: str
    state: str
    description: Optional[str] = ""
    thumbnail: Optional[str] = ""
    status: str = "OFFLINE"  # ON_AIR | PREVIEW | OFFLINE
    on_air_program_id: Optional[str] = None
    created_at: str = Field(default_factory=now_iso)


class ChannelCreate(BaseModel):
    code: str
    name: str
    state: str
    description: Optional[str] = ""
    thumbnail: Optional[str] = ""


class Program(BaseModel):
    id: str = Field(default_factory=new_id)
    title: str
    channel_id: Optional[str] = None
    mega_link: Optional[str] = ""
    mega_id: Optional[str] = ""
    mega_account_id: Optional[str] = None
    mega_node_id: Optional[str] = None
    local_path: Optional[str] = None  # bypass mega — direct local file
    duration_seconds: int = 0
    thumbnail: Optional[str] = ""
    description: Optional[str] = ""
    created_at: str = Field(default_factory=now_iso)


class ProgramCreate(BaseModel):
    title: str
    channel_id: Optional[str] = None
    mega_link: Optional[str] = ""
    mega_id: Optional[str] = ""
    mega_account_id: Optional[str] = None
    mega_node_id: Optional[str] = None
    local_path: Optional[str] = None
    duration_seconds: int = 0
    thumbnail: Optional[str] = ""
    description: Optional[str] = ""


class SlideElement(BaseModel):
    id: str = Field(default_factory=new_id)
    type: str  # text | image | rss | weather | shape
    x: float = 50
    y: float = 50
    w: float = 400
    h: float = 100
    content: Optional[str] = ""
    src: Optional[str] = ""
    color: Optional[str] = "#FFFFFF"
    bg: Optional[str] = "transparent"
    font_size: Optional[int] = 32
    rss_feed_id: Optional[str] = None


class Slide(BaseModel):
    id: str = Field(default_factory=new_id)
    title: str
    type: str  # slide | multiview | ticker | lower_third | breaking_news | full_card
    background: Optional[str] = "#0A0A0A"
    elements: List[SlideElement] = []
    rss_feed_id: Optional[str] = None
    duration_seconds: int = 8
    created_at: str = Field(default_factory=now_iso)


class SlideCreate(BaseModel):
    title: str
    type: str
    background: Optional[str] = "#0A0A0A"
    elements: List[SlideElement] = []
    rss_feed_id: Optional[str] = None
    duration_seconds: int = 8


class Slideshow(BaseModel):
    id: str = Field(default_factory=new_id)
    title: str
    slide_ids: List[str] = []
    created_at: str = Field(default_factory=now_iso)


class SlideshowCreate(BaseModel):
    title: str
    slide_ids: List[str] = []


class RssFeed(BaseModel):
    id: str = Field(default_factory=new_id)
    name: str
    url: str
    category: Optional[str] = "general"
    last_fetched: Optional[str] = None
    item_count: int = 0
    created_at: str = Field(default_factory=now_iso)


class RssFeedCreate(BaseModel):
    name: str
    url: str
    category: Optional[str] = "general"


class ScheduleItem(BaseModel):
    id: str = Field(default_factory=new_id)
    channel_id: str
    program_id: Optional[str] = None
    program_title: str
    start_time: str  # ISO
    end_time: str    # ISO
    notes: Optional[str] = ""
    created_at: str = Field(default_factory=now_iso)


class ScheduleItemCreate(BaseModel):
    channel_id: str
    program_id: Optional[str] = None
    program_title: str
    start_time: str
    end_time: str
    notes: Optional[str] = ""


class EmergencyAlert(BaseModel):
    id: str = Field(default_factory=new_id)
    title: str
    message: str
    severity: str = "WARNING"  # INFO | WARNING | SEVERE
    states: List[str] = []
    channel_ids: List[str] = []
    active: bool = True
    created_at: str = Field(default_factory=now_iso)


class EmergencyAlertCreate(BaseModel):
    title: str
    message: str
    severity: str = "WARNING"
    states: List[str] = []
    channel_ids: List[str] = []
    active: bool = True


class LowerThird(BaseModel):
    id: str = Field(default_factory=new_id)
    channel_id: str
    line1: str
    line2: Optional[str] = ""
    accent_color: str = "#FF3B30"
    active: bool = False
    created_at: str = Field(default_factory=now_iso)


class LowerThirdCreate(BaseModel):
    channel_id: str
    line1: str
    line2: Optional[str] = ""
    accent_color: str = "#FF3B30"
    active: bool = False


class PlayoutState(BaseModel):
    id: str = "playout"
    channel_id: Optional[str] = None
    preview_program_id: Optional[str] = None
    program_program_id: Optional[str] = None
    active_lower_third_id: Optional[str] = None
    active_alert_id: Optional[str] = None
    updated_at: str = Field(default_factory=now_iso)


# --------------------------- HELPERS ----------------------------
async def seed_channels():
    count = await db.channels.count_documents({})
    if count > 0:
        return
    seed = [
        Channel(code="AURO-TV-01", name="Indiana Travel TV", state="IN",
                description="24/7 Indiana travel and lifestyle programming.",
                thumbnail="https://images.unsplash.com/photo-1657653038900-ec2fda7affcd?w=800&q=80",
                status="ON_AIR"),
        Channel(code="AURO-TV-02", name="Illinois Travel TV", state="IL",
                description="24/7 Illinois travel and lifestyle programming.",
                thumbnail="https://images.unsplash.com/photo-1689739327362-4fc6129d3c49?w=800&q=80",
                status="ON_AIR"),
        Channel(code="AURO-TV-03", name="Kentucky Travel TV", state="KY",
                description="24/7 Kentucky travel and lifestyle programming.",
                thumbnail="https://images.unsplash.com/photo-1775480757783-d252fd54a888?w=800&q=80",
                status="ON_AIR"),
    ]
    await db.channels.insert_many([c.model_dump() for c in seed])
    logger.info("Seeded 3 default channels.")


def extract_mega_id(link: str) -> str:
    if not link:
        return ""
    m = re.search(r"mega\.nz/(?:file|folder|#!?)/([A-Za-z0-9_\-!#]+)", link)
    return m.group(1) if m else ""


# --------------------------- ROUTES -----------------------------
@api.get("/")
async def root():
    return {"service": "AURO BCR", "status": "online", "time": now_iso()}


# ----- Channels -----
@api.get("/channels", response_model=List[Channel])
async def list_channels():
    docs = await db.channels.find({}, {"_id": 0}).to_list(500)
    return docs


@api.post("/channels", response_model=Channel)
async def create_channel(payload: ChannelCreate):
    ch = Channel(**payload.model_dump())
    await db.channels.insert_one(ch.model_dump())
    return ch


@api.get("/channels/{cid}", response_model=Channel)
async def get_channel(cid: str):
    doc = await db.channels.find_one({"id": cid}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Channel not found")
    return doc


@api.put("/channels/{cid}", response_model=Channel)
async def update_channel(cid: str, payload: Dict[str, Any]):
    payload.pop("_id", None)
    payload.pop("id", None)
    res = await db.channels.update_one({"id": cid}, {"$set": payload})
    if res.matched_count == 0:
        raise HTTPException(404, "Channel not found")
    doc = await db.channels.find_one({"id": cid}, {"_id": 0})
    return doc


@api.delete("/channels/{cid}")
async def delete_channel(cid: str):
    await db.channels.delete_one({"id": cid})
    return {"ok": True}


# ----- Programs / Media library -----
@api.get("/programs", response_model=List[Program])
async def list_programs(channel_id: Optional[str] = None):
    q = {"channel_id": channel_id} if channel_id else {}
    return await db.programs.find(q, {"_id": 0}).to_list(1000)


@api.post("/programs", response_model=Program)
async def create_program(payload: ProgramCreate):
    data = payload.model_dump()
    if data.get("mega_link") and not data.get("mega_id"):
        data["mega_id"] = extract_mega_id(data["mega_link"])
    p = Program(**data)
    await db.programs.insert_one(p.model_dump())
    return p


@api.put("/programs/{pid}", response_model=Program)
async def update_program(pid: str, payload: Dict[str, Any]):
    payload.pop("_id", None); payload.pop("id", None)
    if payload.get("mega_link") and not payload.get("mega_id"):
        payload["mega_id"] = extract_mega_id(payload["mega_link"])
    res = await db.programs.update_one({"id": pid}, {"$set": payload})
    if res.matched_count == 0:
        raise HTTPException(404, "Program not found")
    doc = await db.programs.find_one({"id": pid}, {"_id": 0})
    return doc


@api.delete("/programs/{pid}")
async def delete_program(pid: str):
    await db.programs.delete_one({"id": pid})
    return {"ok": True}


# ----- Slides -----
@api.get("/slides", response_model=List[Slide])
async def list_slides(type: Optional[str] = None):
    q = {"type": type} if type else {}
    return await db.slides.find(q, {"_id": 0}).to_list(1000)


@api.post("/slides", response_model=Slide)
async def create_slide(payload: SlideCreate):
    s = Slide(**payload.model_dump())
    await db.slides.insert_one(s.model_dump())
    return s


@api.get("/slides/{sid}", response_model=Slide)
async def get_slide(sid: str):
    doc = await db.slides.find_one({"id": sid}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Slide not found")
    return doc


@api.put("/slides/{sid}", response_model=Slide)
async def update_slide(sid: str, payload: Dict[str, Any]):
    payload.pop("_id", None); payload.pop("id", None)
    res = await db.slides.update_one({"id": sid}, {"$set": payload})
    if res.matched_count == 0:
        raise HTTPException(404, "Slide not found")
    doc = await db.slides.find_one({"id": sid}, {"_id": 0})
    return doc


@api.delete("/slides/{sid}")
async def delete_slide(sid: str):
    await db.slides.delete_one({"id": sid})
    return {"ok": True}


# ----- Slideshows -----
@api.get("/slideshows", response_model=List[Slideshow])
async def list_slideshows():
    return await db.slideshows.find({}, {"_id": 0}).to_list(500)


@api.post("/slideshows", response_model=Slideshow)
async def create_slideshow(payload: SlideshowCreate):
    s = Slideshow(**payload.model_dump())
    await db.slideshows.insert_one(s.model_dump())
    return s


@api.put("/slideshows/{sid}", response_model=Slideshow)
async def update_slideshow(sid: str, payload: Dict[str, Any]):
    payload.pop("_id", None); payload.pop("id", None)
    await db.slideshows.update_one({"id": sid}, {"$set": payload})
    doc = await db.slideshows.find_one({"id": sid}, {"_id": 0})
    return doc


@api.delete("/slideshows/{sid}")
async def delete_slideshow(sid: str):
    await db.slideshows.delete_one({"id": sid})
    return {"ok": True}


# ----- RSS Feeds -----
@api.get("/rss/feeds", response_model=List[RssFeed])
async def list_feeds():
    return await db.rss_feeds.find({}, {"_id": 0}).to_list(500)


@api.post("/rss/feeds", response_model=RssFeed)
async def create_feed(payload: RssFeedCreate):
    f = RssFeed(**payload.model_dump())
    await db.rss_feeds.insert_one(f.model_dump())
    return f


@api.delete("/rss/feeds/{fid}")
async def delete_feed(fid: str):
    await db.rss_feeds.delete_one({"id": fid})
    return {"ok": True}


@api.get("/rss/feeds/{fid}/items")
async def get_feed_items(fid: str, limit: int = 20):
    feed = await db.rss_feeds.find_one({"id": fid}, {"_id": 0})
    if not feed:
        raise HTTPException(404, "Feed not found")
    try:
        loop = asyncio.get_event_loop()
        parsed = await loop.run_in_executor(None, feedparser.parse, feed["url"])
        items = []
        for e in parsed.entries[:limit]:
            items.append({
                "title": getattr(e, "title", ""),
                "summary": getattr(e, "summary", "")[:500],
                "link": getattr(e, "link", ""),
                "published": getattr(e, "published", ""),
            })
        await db.rss_feeds.update_one(
            {"id": fid},
            {"$set": {"last_fetched": now_iso(), "item_count": len(items)}})
        return {"feed": feed["name"], "items": items}
    except Exception as e:
        logger.error(f"RSS error: {e}")
        return {"feed": feed["name"], "items": [], "error": str(e)}


# ----- Schedule -----
@api.get("/schedule", response_model=List[ScheduleItem])
async def list_schedule(channel_id: Optional[str] = None):
    q = {"channel_id": channel_id} if channel_id else {}
    return await db.schedule.find(q, {"_id": 0}).sort("start_time", 1).to_list(2000)


@api.post("/schedule", response_model=ScheduleItem)
async def create_schedule(payload: ScheduleItemCreate):
    s = ScheduleItem(**payload.model_dump())
    await db.schedule.insert_one(s.model_dump())
    return s


@api.post("/schedule/bulk", response_model=List[ScheduleItem])
async def bulk_schedule(items: List[ScheduleItemCreate]):
    created = [ScheduleItem(**i.model_dump()) for i in items]
    if created:
        await db.schedule.insert_many([c.model_dump() for c in created])
    return created


@api.delete("/schedule/{sid}")
async def delete_schedule(sid: str):
    await db.schedule.delete_one({"id": sid})
    return {"ok": True}


@api.delete("/schedule")
async def clear_schedule(channel_id: Optional[str] = None):
    q = {"channel_id": channel_id} if channel_id else {}
    res = await db.schedule.delete_many(q)
    return {"deleted": res.deleted_count}


# ----- Emergency Alerts -----
@api.get("/alerts", response_model=List[EmergencyAlert])
async def list_alerts(active: Optional[bool] = None):
    q = {"active": active} if active is not None else {}
    return await db.alerts.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.post("/alerts", response_model=EmergencyAlert)
async def create_alert(payload: EmergencyAlertCreate):
    a = EmergencyAlert(**payload.model_dump())
    await db.alerts.insert_one(a.model_dump())
    return a


@api.put("/alerts/{aid}", response_model=EmergencyAlert)
async def update_alert(aid: str, payload: Dict[str, Any]):
    payload.pop("_id", None); payload.pop("id", None)
    await db.alerts.update_one({"id": aid}, {"$set": payload})
    doc = await db.alerts.find_one({"id": aid}, {"_id": 0})
    return doc


@api.delete("/alerts/{aid}")
async def delete_alert(aid: str):
    await db.alerts.delete_one({"id": aid})
    return {"ok": True}


# ----- Lower Thirds -----
@api.get("/lowerthirds", response_model=List[LowerThird])
async def list_lt(channel_id: Optional[str] = None):
    q = {"channel_id": channel_id} if channel_id else {}
    return await db.lower_thirds.find(q, {"_id": 0}).to_list(500)


@api.post("/lowerthirds", response_model=LowerThird)
async def create_lt(payload: LowerThirdCreate):
    lt = LowerThird(**payload.model_dump())
    await db.lower_thirds.insert_one(lt.model_dump())
    return lt


@api.put("/lowerthirds/{lid}", response_model=LowerThird)
async def update_lt(lid: str, payload: Dict[str, Any]):
    payload.pop("_id", None); payload.pop("id", None)
    await db.lower_thirds.update_one({"id": lid}, {"$set": payload})
    doc = await db.lower_thirds.find_one({"id": lid}, {"_id": 0})
    return doc


@api.delete("/lowerthirds/{lid}")
async def delete_lt(lid: str):
    await db.lower_thirds.delete_one({"id": lid})
    return {"ok": True}


# ----- Playout state -----
@api.get("/playout/{channel_id}")
async def get_playout(channel_id: str):
    doc = await db.playout.find_one({"id": channel_id}, {"_id": 0})
    if not doc:
        return {"id": channel_id, "channel_id": channel_id,
                "preview_program_id": None, "program_program_id": None,
                "active_lower_third_id": None, "active_alert_id": None,
                "updated_at": now_iso()}
    return doc


@api.put("/playout/{channel_id}")
async def update_playout(channel_id: str, payload: Dict[str, Any]):
    payload.pop("_id", None)
    payload["id"] = channel_id
    payload["channel_id"] = channel_id
    payload["updated_at"] = now_iso()
    await db.playout.update_one({"id": channel_id}, {"$set": payload}, upsert=True)
    doc = await db.playout.find_one({"id": channel_id}, {"_id": 0})
    return doc


@api.post("/playout/{channel_id}/take")
async def take_to_air(channel_id: str):
    """Swap preview into program (broadcast TAKE)."""
    doc = await db.playout.find_one({"id": channel_id}, {"_id": 0}) or {}
    preview = doc.get("preview_program_id")
    new_state = {
        "id": channel_id,
        "channel_id": channel_id,
        "preview_program_id": doc.get("program_program_id"),
        "program_program_id": preview,
        "active_lower_third_id": doc.get("active_lower_third_id"),
        "active_alert_id": doc.get("active_alert_id"),
        "updated_at": now_iso(),
    }
    await db.playout.update_one({"id": channel_id}, {"$set": new_state}, upsert=True)
    if preview:
        await db.channels.update_one({"id": channel_id},
                                     {"$set": {"on_air_program_id": preview,
                                               "status": "ON_AIR"}})
    return new_state


# ----- Weather (NWS + Open-Meteo) -----
@api.get("/weather/alerts")
async def weather_alerts(state: str = "IN"):
    url = f"https://api.weather.gov/alerts/active?area={state}"
    async with httpx.AsyncClient(timeout=15) as c:
        try:
            r = await c.get(url, headers={"User-Agent": "AURO-BCR/1.0 (operator@auro.tv)",
                                          "Accept": "application/geo+json"})
            data = r.json()
            features = data.get("features", [])
            alerts = []
            for f in features[:30]:
                p = f.get("properties", {})
                alerts.append({
                    "id": f.get("id", ""),
                    "event": p.get("event", ""),
                    "headline": p.get("headline", ""),
                    "severity": p.get("severity", ""),
                    "urgency": p.get("urgency", ""),
                    "areaDesc": p.get("areaDesc", ""),
                    "effective": p.get("effective", ""),
                    "expires": p.get("expires", ""),
                    "description": (p.get("description") or "")[:600],
                })
            return {"state": state, "alerts": alerts}
        except Exception as e:
            return {"state": state, "alerts": [], "error": str(e)}


@api.get("/weather/forecast")
async def weather_forecast(lat: float = 39.768, lon: float = -86.158):
    url = ("https://api.open-meteo.com/v1/forecast"
           f"?latitude={lat}&longitude={lon}"
           "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code"
           "&hourly=temperature_2m,precipitation_probability,weather_code"
           "&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_sum"
           "&timezone=auto&forecast_days=5&temperature_unit=fahrenheit&wind_speed_unit=mph")
    async with httpx.AsyncClient(timeout=15) as c:
        try:
            r = await c.get(url)
            return r.json()
        except Exception as e:
            return {"error": str(e)}


@api.get("/weather/radar-tile")
async def weather_radar_info():
    """NEXRAD radar source info — frontend uses this WMS tile URL via Iowa State Mesonet."""
    return {
        "wms_url": "https://mesonet.agron.iastate.edu/cgi-bin/wms/nexrad/n0r.cgi",
        "tile_url": "https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png",
        "products": [
            {"code": "N0Q", "name": "Base Reflectivity"},
            {"code": "N0R", "name": "Base Reflectivity (Legacy)"},
            {"code": "N0V", "name": "Base Velocity"},
            {"code": "EET", "name": "Echo Tops"},
            {"code": "DVL", "name": "Vert Integrated Liquid"},
        ],
        "source": "Iowa State Mesonet NEXRAD composite (AWS-backed)"
    }


# ----- Stats -----
@api.get("/stats")
async def stats():
    return {
        "channels": await db.channels.count_documents({}),
        "programs": await db.programs.count_documents({}),
        "slides": await db.slides.count_documents({}),
        "rss_feeds": await db.rss_feeds.count_documents({}),
        "schedule_items": await db.schedule.count_documents({}),
        "active_alerts": await db.alerts.count_documents({"active": True}),
        "time": now_iso(),
    }


# ==================== PHASE 2: STREAMING ENGINE =====================

class Destination(BaseModel):
    id: str = Field(default_factory=new_id)
    channel_id: str
    label: str
    type: str = "custom"  # youtube_live | twitch | roku | firetv | custom
    rtmp_url: str
    stream_key: Optional[str] = ""
    enabled: bool = True
    created_at: str = Field(default_factory=now_iso)


class DestinationCreate(BaseModel):
    channel_id: str
    label: str
    type: str = "custom"
    rtmp_url: str
    stream_key: Optional[str] = ""
    enabled: bool = True


class MegaAccount(BaseModel):
    id: str = Field(default_factory=new_id)
    label: str
    email: str
    # password_enc is stored encrypted; never returned in plain form
    password_enc: str
    created_at: str = Field(default_factory=now_iso)


class MegaAccountCreate(BaseModel):
    label: str
    email: str
    password: str


class MegaAccountPublic(BaseModel):
    id: str
    label: str
    email: str
    created_at: str


# ----- Destinations -----
@api.get("/destinations", response_model=List[Destination])
async def list_destinations(channel_id: Optional[str] = None):
    q = {"channel_id": channel_id} if channel_id else {}
    return await db.destinations.find(q, {"_id": 0}).to_list(500)


@api.post("/destinations", response_model=Destination)
async def create_destination(payload: DestinationCreate):
    d = Destination(**payload.model_dump())
    await db.destinations.insert_one(d.model_dump())
    return d


@api.put("/destinations/{did}", response_model=Destination)
async def update_destination(did: str, payload: Dict[str, Any]):
    payload.pop("_id", None); payload.pop("id", None)
    res = await db.destinations.update_one({"id": did}, {"$set": payload})
    if res.matched_count == 0:
        raise HTTPException(404, "Destination not found")
    return await db.destinations.find_one({"id": did}, {"_id": 0})


@api.delete("/destinations/{did}")
async def delete_destination(did: str):
    await db.destinations.delete_one({"id": did})
    return {"ok": True}


# ----- Mega accounts -----
@api.get("/mega/accounts", response_model=List[MegaAccountPublic])
async def list_mega_accounts():
    docs = await db.mega_accounts.find({}, {"_id": 0, "password_enc": 0}).to_list(100)
    return docs


@api.post("/mega/accounts", response_model=MegaAccountPublic)
async def create_mega_account(payload: MegaAccountCreate):
    # validate login synchronously in thread
    loop = asyncio.get_event_loop()

    def _try():
        from mega import Mega
        Mega().login(payload.email, payload.password)
    try:
        await loop.run_in_executor(None, _try)
    except Exception as e:
        raise HTTPException(400, f"Mega login failed: {e}")
    acct = MegaAccount(label=payload.label, email=payload.email,
                       password_enc=encrypt_password(payload.password))
    await db.mega_accounts.insert_one(acct.model_dump())
    return MegaAccountPublic(id=acct.id, label=acct.label,
                             email=acct.email, created_at=acct.created_at)


@api.delete("/mega/accounts/{aid}")
async def delete_mega_account(aid: str):
    mega_pool.drop(aid)
    await db.mega_accounts.delete_one({"id": aid})
    return {"ok": True}


@api.get("/mega/accounts/{aid}/files")
async def list_mega_files(aid: str):
    acct = await db.mega_accounts.find_one({"id": aid}, {"_id": 0})
    if not acct:
        raise HTTPException(404, "Mega account not found")
    try:
        client = await mega_pool.get_client(
            acct["id"], acct["email"], decrypt_password(acct["password_enc"]))
        items = await mega_pool.list_files(client)
        return {"account_id": aid, "items": items}
    except Exception as e:
        raise HTTPException(500, f"Mega list error: {e}")


# ----- Stream control -----
@api.get("/stream/{channel_id}/status")
async def stream_status(channel_id: str):
    st = stream_engine.status(channel_id)
    st["scheduler"] = scheduler.status(channel_id) if scheduler else None
    return st


@api.post("/stream/{channel_id}/start")
async def stream_start(channel_id: str, body: Dict[str, Any] = None):
    body = body or {}
    program_id = body.get("program_id")
    if not program_id:
        # fall back to channel.on_air_program_id
        ch = await db.channels.find_one({"id": channel_id}, {"_id": 0})
        program_id = ch.get("on_air_program_id") if ch else None
    if not program_id:
        raise HTTPException(400, "program_id required (none on-air)")
    program = await db.programs.find_one({"id": program_id}, {"_id": 0})
    if not program:
        raise HTTPException(404, "program not found")
    dests = await db.destinations.find(
        {"channel_id": channel_id, "enabled": True}, {"_id": 0}).to_list(50)
    if not dests:
        raise HTTPException(400, "no enabled destinations for channel")
    # Resolve media path
    from scheduler import ChannelWorker
    worker = ChannelWorker(channel_id, db)
    try:
        input_path = await worker._resolve_program_path(program)
    except Exception as e:
        raise HTTPException(400, f"cannot resolve program media: {e}")
    if not input_path:
        raise HTTPException(400, "cannot resolve program media (mega link or node missing)")
    burn_text = body.get("burn_text")
    await stream_engine.start(channel_id, input_path, dests,
                              program["title"], burn_text)
    await db.channels.update_one(
        {"id": channel_id},
        {"$set": {"on_air_program_id": program_id, "status": "ON_AIR"}})
    return stream_engine.status(channel_id)


@api.post("/stream/{channel_id}/stop")
async def stream_stop(channel_id: str):
    st = await stream_engine.stop(channel_id)
    await db.channels.update_one(
        {"id": channel_id}, {"$set": {"status": "OFFLINE"}})
    return st


# ----- Scheduler auto-driver -----
@api.post("/scheduler/{channel_id}/enable")
async def enable_scheduler(channel_id: str):
    return await scheduler.enable(channel_id)


@api.post("/scheduler/{channel_id}/disable")
async def disable_scheduler(channel_id: str):
    return await scheduler.disable(channel_id)


@api.get("/scheduler/{channel_id}/status")
async def scheduler_status(channel_id: str):
    return scheduler.status(channel_id)


# ----- HLS serving -----
@api.get("/hls/{channel_id}/{filename:path}")
async def serve_hls(channel_id: str, filename: str):
    # sanitize
    if ".." in filename or "/" in filename:
        raise HTTPException(400, "invalid path")
    fp = HLS_BASE / channel_id / filename
    if not fp.exists():
        raise HTTPException(404, "hls file missing")
    media_type = "application/vnd.apple.mpegurl" if filename.endswith(".m3u8") else "video/mp2t"
    return FileResponse(str(fp), media_type=media_type,
                        headers={"Cache-Control": "no-cache"})


# ----- Demo seeder: generates a test clip + program + destination + 90-min schedule -----
DEMO_CLIP_PATH = "/app/backend/cache/demo_clip.mp4"


@api.post("/demo/seed/{channel_id}")
async def seed_demo(channel_id: str):
    """Seed a runnable demo schedule on a channel — no Mega, no YT key required."""
    ch = await db.channels.find_one({"id": channel_id}, {"_id": 0})
    if not ch:
        raise HTTPException(404, "channel not found")
    # 1) generate demo clip if missing (2 min, color bars + tone)
    if not os.path.exists(DEMO_CLIP_PATH):
        os.makedirs(os.path.dirname(DEMO_CLIP_PATH), exist_ok=True)
        proc = await asyncio.create_subprocess_exec(
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-f", "lavfi", "-i", f"testsrc2=size=1280x720:rate=30,format=yuv420p",
            "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100",
            "-t", "120",
            "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-shortest", DEMO_CLIP_PATH,
            stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.PIPE,
        )
        _, err = await proc.communicate()
        if proc.returncode != 0:
            raise HTTPException(500, f"clip generation failed: {err.decode()[:200]}")

    # 2) program with local_path (bypasses mega)
    prog = Program(
        title=f"AURO Demo Test Pattern — {ch['code']}",
        channel_id=channel_id,
        local_path=DEMO_CLIP_PATH,
        duration_seconds=120,
        description="Auto-generated 2-minute color bars + 440Hz tone for pipeline validation.",
    )
    await db.programs.insert_one(prog.model_dump())

    # 3) destination — local HLS only (no RTMP key needed)
    existing = await db.destinations.find_one(
        {"channel_id": channel_id, "label": "Demo HLS Only"}, {"_id": 0})
    if not existing:
        d = Destination(channel_id=channel_id, label="Demo HLS Only",
                        type="custom", rtmp_url="", stream_key="", enabled=True)
        await db.destinations.insert_one(d.model_dump())

    # 4) schedule: 6 back-to-back 2-minute slots starting 10 sec from now
    from datetime import timedelta
    base = datetime.now(timezone.utc) + timedelta(seconds=10)
    slots = []
    for i in range(6):
        s = ScheduleItem(
            channel_id=channel_id,
            program_id=prog.id,
            program_title=prog.title,
            start_time=(base + timedelta(minutes=i * 2)).isoformat(),
            end_time=(base + timedelta(minutes=(i + 1) * 2)).isoformat(),
            notes="demo seed",
        )
        slots.append(s.model_dump())
    await db.schedule.insert_many(slots)

    return {
        "channel_id": channel_id,
        "channel_code": ch["code"],
        "demo_program_id": prog.id,
        "demo_clip": DEMO_CLIP_PATH,
        "destination": "Demo HLS Only (rtmp_url empty — HLS monitor only)",
        "schedule_slots": len(slots),
        "schedule_window_minutes": 12,
        "next_steps": [
            "Open /playout, select this channel.",
            "Click START STREAM (manual) — encodes the demo clip and HLS monitor populates in ~6s.",
            "OR click AUTO ON — scheduler will auto-start in ~10s and rotate slots every 2 minutes.",
            "Add real YouTube key in /destinations to simulcast to YT Live alongside the HLS monitor."
        ],
    }


@api.delete("/demo/seed/{channel_id}")
async def clear_demo(channel_id: str):
    """Remove the demo program + destination + demo schedule slots."""
    progs = await db.programs.find(
        {"channel_id": channel_id, "local_path": DEMO_CLIP_PATH}, {"_id": 0}).to_list(50)
    pids = [p["id"] for p in progs]
    await db.programs.delete_many({"id": {"$in": pids}})
    await db.schedule.delete_many({"notes": "demo seed", "channel_id": channel_id})
    await db.destinations.delete_many({"channel_id": channel_id, "label": "Demo HLS Only"})
    return {"removed_programs": len(pids), "channel_id": channel_id}


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    global scheduler
    scheduler = Scheduler(db)
    await seed_channels()
    # Re-enable scheduler workers that were enabled before the process restarted
    saved = await db.scheduler_state.find({"enabled": True}, {"_id": 0}).to_list(100)
    for s in saved:
        await scheduler.enable(s["channel_id"])


@app.on_event("shutdown")
async def shutdown():
    await stream_engine.stop_all()
    if scheduler:
        await scheduler.shutdown()
    client.close()
