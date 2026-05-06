"""AURO BCR backend tests — covers channels, programs, slides, RSS,
schedule, alerts, lower-thirds, playout, weather, stats."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://auro-streaming-ops.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


def _no_id_leak(obj):
    """Recursively assert no '_id' key exists."""
    if isinstance(obj, dict):
        assert "_id" not in obj, f"_id leaked in {obj}"
        for v in obj.values():
            _no_id_leak(v)
    elif isinstance(obj, list):
        for v in obj:
            _no_id_leak(v)


@pytest.fixture(scope="module")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


# ---------- Root / seed ----------
def test_root(s):
    r = s.get(f"{API}/")
    assert r.status_code == 200
    d = r.json()
    assert d["service"] == "AURO BCR" and d["status"] == "online"


def test_seeded_channels(s):
    r = s.get(f"{API}/channels")
    assert r.status_code == 200
    chans = r.json()
    _no_id_leak(chans)
    codes = {c["code"] for c in chans}
    assert {"AURO-TV-01", "AURO-TV-02", "AURO-TV-03"}.issubset(codes)


# ---------- Channels CRUD ----------
def test_channel_crud(s):
    r = s.post(f"{API}/channels", json={"code": "AURO-TV-04", "name": "Ohio Travel TV", "state": "OH"})
    assert r.status_code == 200
    ch = r.json(); cid = ch["id"]
    assert ch["code"] == "AURO-TV-04"; _no_id_leak(ch)

    r = s.put(f"{API}/channels/{cid}", json={"status": "PREVIEW"})
    assert r.status_code == 200 and r.json()["status"] == "PREVIEW"

    r = s.get(f"{API}/channels/{cid}")
    assert r.status_code == 200 and r.json()["status"] == "PREVIEW"

    r = s.delete(f"{API}/channels/{cid}")
    assert r.status_code == 200 and r.json()["ok"] is True

    assert s.get(f"{API}/channels/{cid}").status_code == 404


# ---------- Programs ----------
def test_program_mega_extract(s):
    chans = s.get(f"{API}/channels").json()
    ch_id = chans[0]["id"]
    r = s.post(f"{API}/programs", json={
        "title": "TEST_Program", "channel_id": ch_id,
        "mega_link": "https://mega.nz/file/ABC123!secretkey"})
    assert r.status_code == 200
    p = r.json()
    assert p["mega_id"] == "ABC123!secretkey" or p["mega_id"].startswith("ABC123")
    _no_id_leak(p)

    r = s.get(f"{API}/programs", params={"channel_id": ch_id})
    assert r.status_code == 200
    assert any(x["id"] == p["id"] for x in r.json())

    s.delete(f"{API}/programs/{p['id']}")


# ---------- Slides ----------
@pytest.mark.parametrize("stype", ["slide", "multiview", "ticker", "lower_third", "breaking_news", "full_card"])
def test_slides_each_type(s, stype):
    r = s.post(f"{API}/slides", json={"title": f"TEST_{stype}", "type": stype})
    assert r.status_code == 200
    sl = r.json(); sid = sl["id"]
    assert sl["type"] == stype; _no_id_leak(sl)

    r = s.put(f"{API}/slides/{sid}", json={"title": f"UPD_{stype}"})
    assert r.status_code == 200 and r.json()["title"] == f"UPD_{stype}"

    r = s.get(f"{API}/slides/{sid}")
    assert r.status_code == 200

    assert s.delete(f"{API}/slides/{sid}").status_code == 200


# ---------- RSS ----------
def test_rss_flow(s):
    r = s.post(f"{API}/rss/feeds", json={"name": "BBC", "url": "https://feeds.bbci.co.uk/news/rss.xml"})
    assert r.status_code == 200
    f = r.json(); fid = f["id"]; _no_id_leak(f)

    r = s.get(f"{API}/rss/feeds/{fid}/items", params={"limit": 5})
    assert r.status_code == 200
    data = r.json()
    assert "items" in data
    # real feed should return items; fail softly if network blocked
    assert len(data["items"]) > 0, f"No RSS items returned: {data}"

    s.delete(f"{API}/rss/feeds/{fid}")


# ---------- Schedule ----------
def test_schedule(s):
    ch_id = s.get(f"{API}/channels").json()[0]["id"]
    r = s.post(f"{API}/schedule", json={
        "channel_id": ch_id, "program_title": "TEST_Show",
        "start_time": "2026-01-15T10:00:00Z", "end_time": "2026-01-15T11:00:00Z"})
    assert r.status_code == 200
    one = r.json(); _no_id_leak(one)

    r = s.post(f"{API}/schedule/bulk", json=[
        {"channel_id": ch_id, "program_title": "B1", "start_time": "2026-01-15T12:00:00Z", "end_time": "2026-01-15T13:00:00Z"},
        {"channel_id": ch_id, "program_title": "B2", "start_time": "2026-01-15T13:00:00Z", "end_time": "2026-01-15T14:00:00Z"},
    ])
    assert r.status_code == 200 and len(r.json()) == 2

    r = s.get(f"{API}/schedule", params={"channel_id": ch_id})
    assert r.status_code == 200 and len(r.json()) >= 3
    s.delete(f"{API}/schedule", params={"channel_id": ch_id})


# ---------- Alerts ----------
def test_alert_crud(s):
    r = s.post(f"{API}/alerts", json={"title": "TEST_A", "message": "msg", "severity": "SEVERE", "states": ["IN"]})
    assert r.status_code == 200
    a = r.json(); aid = a["id"]; assert a["severity"] == "SEVERE"; _no_id_leak(a)

    r = s.put(f"{API}/alerts/{aid}", json={"active": False})
    assert r.status_code == 200 and r.json()["active"] is False

    assert s.delete(f"{API}/alerts/{aid}").status_code == 200


# ---------- Lower Thirds ----------
def test_lower_thirds(s):
    ch_id = s.get(f"{API}/channels").json()[0]["id"]
    r = s.post(f"{API}/lowerthirds", json={"channel_id": ch_id, "line1": "Breaking"})
    assert r.status_code == 200
    lt = r.json(); lid = lt["id"]; _no_id_leak(lt)

    r = s.put(f"{API}/lowerthirds/{lid}", json={"active": True})
    assert r.status_code == 200 and r.json()["active"] is True

    s.delete(f"{API}/lowerthirds/{lid}")


# ---------- Playout TAKE ----------
def test_playout_take(s):
    ch_id = s.get(f"{API}/channels").json()[0]["id"]
    # set preview
    r = s.put(f"{API}/playout/{ch_id}", json={"preview_program_id": "prog-preview-123"})
    assert r.status_code == 200 and r.json()["preview_program_id"] == "prog-preview-123"

    r = s.post(f"{API}/playout/{ch_id}/take")
    assert r.status_code == 200
    d = r.json()
    assert d["program_program_id"] == "prog-preview-123"
    assert d["preview_program_id"] is None or d["preview_program_id"] != "prog-preview-123"

    ch = s.get(f"{API}/channels/{ch_id}").json()
    assert ch["on_air_program_id"] == "prog-preview-123"
    assert ch["status"] == "ON_AIR"


# ---------- Weather ----------
def test_weather_alerts(s):
    r = s.get(f"{API}/weather/alerts", params={"state": "IN"}, timeout=30)
    assert r.status_code == 200
    d = r.json()
    assert d["state"] == "IN" and "alerts" in d


def test_weather_forecast(s):
    r = s.get(f"{API}/weather/forecast", params={"lat": 39.768, "lon": -86.158}, timeout=30)
    assert r.status_code == 200
    d = r.json()
    assert "current" in d and "daily" in d


def test_weather_radar(s):
    r = s.get(f"{API}/weather/radar-tile")
    assert r.status_code == 200
    d = r.json()
    assert "tile_url" in d and "products" in d


# ---------- Stats ----------
def test_stats(s):
    r = s.get(f"{API}/stats")
    assert r.status_code == 200
    d = r.json()
    for k in ["channels", "programs", "slides", "rss_feeds", "schedule_items", "active_alerts"]:
        assert k in d
    assert d["channels"] >= 3
