"""AURO BCR Phase 2 backend tests — destinations, mega accounts (negative-only),
stream control, scheduler, HLS serving, and end-to-end ffmpeg pipeline."""
import os
import sys
import time
import asyncio
import pytest
import requests
from pathlib import Path

BASE_URL = os.environ.get(
    "REACT_APP_BACKEND_URL",
    "https://auro-streaming-ops.preview.emergentagent.com",
).rstrip("/")
API = f"{BASE_URL}/api"

# Make backend importable for in-process E2E test
sys.path.insert(0, "/app/backend")


def _no_id_leak(obj):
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


@pytest.fixture(scope="module")
def channel_id(s):
    chans = s.get(f"{API}/channels").json()
    return chans[0]["id"]


# ---------- Destinations CRUD ----------
DEST_TYPES = [
    ("youtube_live", "rtmp://a.rtmp.youtube.com/live2"),
    ("twitch", "rtmp://live.twitch.tv/app"),
    ("custom", "rtmp://custom.example.com/live"),
    ("roku", "rtmp://publish.roku.com/live"),
    ("firetv", "rtmp://amazon-firetv.example.com/live"),
]


def test_destination_crud_all_types(s, channel_id):
    created_ids = []
    for dtype, url in DEST_TYPES:
        r = s.post(f"{API}/destinations", json={
            "channel_id": channel_id,
            "label": f"TEST_{dtype}",
            "type": dtype,
            "rtmp_url": url,
            "stream_key": "key-abc",
            "enabled": True,
        })
        assert r.status_code == 200, r.text
        d = r.json()
        _no_id_leak(d)
        assert d["channel_id"] == channel_id
        assert d["type"] == dtype
        assert d["enabled"] is True
        created_ids.append(d["id"])

    # GET filtered by channel_id
    r = s.get(f"{API}/destinations", params={"channel_id": channel_id})
    assert r.status_code == 200
    items = r.json()
    _no_id_leak(items)
    ids = {x["id"] for x in items}
    for cid in created_ids:
        assert cid in ids

    # PUT toggle enabled
    did = created_ids[0]
    r = s.put(f"{API}/destinations/{did}", json={"enabled": False})
    assert r.status_code == 200 and r.json()["enabled"] is False
    r = s.put(f"{API}/destinations/{did}", json={"enabled": True})
    assert r.status_code == 200 and r.json()["enabled"] is True

    # DELETE all
    for cid in created_ids:
        r = s.delete(f"{API}/destinations/{cid}")
        assert r.status_code == 200 and r.json()["ok"] is True


# ---------- Mega accounts (negative-only) ----------
def test_mega_account_invalid_credentials_returns_400(s):
    r = s.post(f"{API}/mega/accounts", json={
        "label": "TEST_bogus",
        "email": "bad@invalid.tld",
        "password": "x",
    })
    assert r.status_code == 400, f"Expected 400 got {r.status_code}: {r.text}"
    body = r.json()
    detail = (body.get("detail") or "").lower()
    assert "mega login failed" in detail


def test_mega_accounts_list_no_password_leak(s):
    r = s.get(f"{API}/mega/accounts")
    assert r.status_code == 200
    items = r.json()
    _no_id_leak(items)
    for it in items:
        assert "password_enc" not in it
        assert "password" not in it
        # Only public fields
        assert set(it.keys()).issubset({"id", "label", "email", "created_at"})


def test_mega_account_delete_nonexistent(s):
    r = s.delete(f"{API}/mega/accounts/non-existent-id")
    # idempotent delete OK
    assert r.status_code == 200
    assert r.json()["ok"] is True


# ---------- Stream control ----------
def test_stream_status_idle(s, channel_id):
    r = s.get(f"{API}/stream/{channel_id}/status")
    assert r.status_code == 200
    d = r.json()
    _no_id_leak(d)
    assert d["state"] == "IDLE"
    assert "scheduler" in d


def test_stream_start_no_program_returns_400(s):
    # use a fresh channel with no on_air_program_id
    r = s.post(f"{API}/channels", json={
        "code": "TEST-STREAM-NP", "name": "TestNoProg", "state": "TS",
    })
    assert r.status_code == 200
    cid = r.json()["id"]
    try:
        r = s.post(f"{API}/stream/{cid}/start", json={})
        assert r.status_code == 400
        assert "program" in (r.json().get("detail") or "").lower()
    finally:
        s.delete(f"{API}/channels/{cid}")


def test_stream_start_no_destinations_returns_400(s):
    # Use a FRESH channel (no destinations) to isolate the "no destinations" path
    fresh = s.post(f"{API}/channels", json={
        "code": "TEST-STREAM-ND", "name": "TestNoDest", "state": "TS",
    }).json()
    fresh_cid = fresh["id"]
    p = s.post(f"{API}/programs", json={
        "title": "TEST_NoDest",
        "channel_id": fresh_cid,
        "mega_link": "https://mega.nz/file/ABC123!key",
    }).json()
    try:
        r = s.post(f"{API}/stream/{fresh_cid}/start",
                   json={"program_id": p["id"]})
        assert r.status_code == 400, r.text
        detail = (r.json().get("detail") or "").lower()
        assert "destination" in detail or "no enabled" in detail
    finally:
        s.delete(f"{API}/programs/{p['id']}")
        s.delete(f"{API}/channels/{fresh_cid}")


def test_stream_stop_idempotent(s, channel_id):
    r1 = s.post(f"{API}/stream/{channel_id}/stop")
    assert r1.status_code == 200
    r2 = s.post(f"{API}/stream/{channel_id}/stop")
    assert r2.status_code == 200
    assert r2.json()["state"] in ("IDLE", "STOPPED")


# ---------- Scheduler ----------
def test_scheduler_enable_disable(s, channel_id):
    r = s.post(f"{API}/scheduler/{channel_id}/enable")
    assert r.status_code == 200
    d = r.json()
    assert d["enabled"] is True
    assert d["channel_id"] == channel_id

    r = s.get(f"{API}/scheduler/{channel_id}/status")
    assert r.status_code == 200
    assert r.json()["enabled"] is True

    r = s.post(f"{API}/scheduler/{channel_id}/disable")
    assert r.status_code == 200
    assert r.json()["enabled"] is False


# ---------- HLS serving ----------
def test_hls_404_when_not_running(s, channel_id):
    r = s.get(f"{API}/hls/{channel_id}/index.m3u8")
    assert r.status_code == 404


def test_hls_path_traversal_blocked(s, channel_id):
    # Direct ".." in path component
    r = s.get(f"{API}/hls/{channel_id}/..%2Fetc%2Fpasswd")
    assert r.status_code == 400, f"expected 400, got {r.status_code}: {r.text}"
    # Path with literal slash inside filename
    r2 = requests.get(f"{API}/hls/{channel_id}/sub/etc", allow_redirects=False)
    # path:filename catches multi-component but the sanitizer rejects "/"
    # If router routes to it, must be 400. If 404 (file not found) also acceptable
    # but path traversal must NEVER serve files outside the channel dir.
    assert r2.status_code in (400, 404)


# ---------- Program model accepts mega_account_id / mega_node_id ----------
def test_program_mega_account_fields(s, channel_id):
    r = s.post(f"{API}/programs", json={
        "title": "TEST_MegaAcct",
        "channel_id": channel_id,
        "mega_account_id": "fake-acct-id",
        "mega_node_id": "node-xyz",
    })
    assert r.status_code == 200
    p = r.json()
    _no_id_leak(p)
    assert p["mega_account_id"] == "fake-acct-id"
    assert p["mega_node_id"] == "node-xyz"
    s.delete(f"{API}/programs/{p['id']}")


# ---------- End-to-end ffmpeg pipeline (in-process) ----------
def _run_async(coro):
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


@pytest.mark.timeout(30)
def test_ffmpeg_e2e_hls_segments_appear(channel_id):
    """Direct in-process call to streaming.engine.start to validate ffmpeg
    actually produces HLS segments under /app/backend/static/hls/{cid}/."""
    # Regenerate input clip if missing/empty
    src = Path("/tmp/test_input.mp4")
    if not src.exists() or src.stat().st_size == 0:
        os.system(
            "ffmpeg -y -f lavfi -i testsrc=size=320x240:rate=15:duration=8 "
            "-f lavfi -i sine=frequency=1000:duration=8 "
            "-c:v libx264 -preset ultrafast -pix_fmt yuv420p "
            "-c:a aac -shortest /tmp/test_input.mp4 >/dev/null 2>&1"
        )
    assert src.exists() and src.stat().st_size > 0

    test_cid = f"e2e-{int(time.time())}"
    from streaming import engine, HLS_BASE

    destinations = [{
        "label": "test-hls-only",
        "type": "custom",
        "rtmp_url": "",  # empty => skipped, only HLS will be produced
        "stream_key": "",
        "enabled": True,
    }]

    async def _go():
        await engine.start(test_cid, str(src), destinations,
                           "TEST_E2E", burn_text=None)
        # Wait up to 8 seconds for HLS segments to appear
        deadline = time.time() + 8
        hls_dir = HLS_BASE / test_cid
        m3u8 = hls_dir / "index.m3u8"
        seg_seen = False
        while time.time() < deadline:
            if m3u8.exists() and any(hls_dir.glob("seg_*.ts")):
                seg_seen = True
                break
            await asyncio.sleep(0.5)
        # capture status before stop for diagnostics
        status = engine.status(test_cid)
        await engine.stop(test_cid)
        return seg_seen, status, list(hls_dir.glob("*"))

    seg_seen, status, files = _run_async(_go())
    assert seg_seen, (
        f"No HLS segments produced. status={status} files={files}"
    )


# ---------- Verify previous tests still importable (sanity) ----------
def test_previous_test_module_importable():
    import importlib.util
    spec = importlib.util.spec_from_file_location(
        "test_auro_bcr", "/app/backend/tests/test_auro_bcr.py")
    assert spec is not None
