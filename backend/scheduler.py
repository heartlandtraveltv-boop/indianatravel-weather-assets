"""Schedule auto-driver — polls schedule per channel and flips ffmpeg
to whatever program should be on-air right now.
"""
import asyncio
import os
import logging
from datetime import datetime, timezone
from typing import Dict, Optional

from streaming import engine
from mega_client import pool, decrypt_password

logger = logging.getLogger("auro.scheduler")


class ChannelWorker:
    def __init__(self, channel_id: str, db):
        self.channel_id = channel_id
        self.db = db
        self.task: Optional[asyncio.Task] = None
        self.last_program_id: Optional[str] = None
        self.last_error: Optional[str] = None
        self.enabled: bool = False

    def start(self):
        if self.task and not self.task.done():
            return
        self.enabled = True
        self.task = asyncio.create_task(self._run())

    async def stop(self):
        self.enabled = False
        if self.task:
            self.task.cancel()
            try: await self.task
            except asyncio.CancelledError: pass
        await engine.stop(self.channel_id)

    async def _run(self):
        logger.info(f"[auto-driver] channel {self.channel_id} started")
        try:
            while self.enabled:
                try:
                    await self._tick()
                except Exception as e:
                    self.last_error = str(e)
                    logger.error(f"[auto-driver] {self.channel_id} tick error: {e}")
                await asyncio.sleep(5)
        except asyncio.CancelledError:
            pass
        logger.info(f"[auto-driver] channel {self.channel_id} stopped")

    async def _tick(self):
        now = datetime.now(timezone.utc)
        # Find the schedule slot covering "now"
        slots = await self.db.schedule.find(
            {"channel_id": self.channel_id}, {"_id": 0}
        ).to_list(2000)
        current_slot = None
        for s in slots:
            try:
                start = datetime.fromisoformat(s["start_time"].replace("Z", "+00:00"))
                end = datetime.fromisoformat(s["end_time"].replace("Z", "+00:00"))
                if start <= now < end:
                    current_slot = s
                    break
            except Exception:
                continue
        if not current_slot:
            return
        program_id = current_slot.get("program_id")
        if not program_id:
            return
        if program_id == self.last_program_id:
            return
        program = await self.db.programs.find_one({"id": program_id}, {"_id": 0})
        if not program:
            return
        # Gather destinations for this channel
        dests = await self.db.destinations.find(
            {"channel_id": self.channel_id, "enabled": True}, {"_id": 0}
        ).to_list(50)
        if not dests:
            self.last_error = "No enabled destinations"
            return
        input_path = await self._resolve_program_path(program)
        if not input_path:
            self.last_error = "Could not resolve program media"
            return
        # Pull burn-in text from active lower third if any
        burn_text = None
        pl = await self.db.playout.find_one({"id": self.channel_id}, {"_id": 0})
        if pl and pl.get("active_lower_third_id"):
            lt = await self.db.lower_thirds.find_one(
                {"id": pl["active_lower_third_id"]}, {"_id": 0})
            if lt and lt.get("active"):
                burn_text = lt["line1"] + (f" - {lt.get('line2')}" if lt.get("line2") else "")
        await engine.start(self.channel_id, input_path, dests,
                           program["title"], burn_text)
        # Update channel status
        await self.db.channels.update_one(
            {"id": self.channel_id},
            {"$set": {"on_air_program_id": program_id, "status": "ON_AIR"}})
        self.last_program_id = program_id
        self.last_error = None
        logger.info(f"[auto-driver] {self.channel_id} switched to {program['title']}")

    async def _resolve_program_path(self, program: dict) -> Optional[str]:
        """Download from mega if needed and return local path."""
        # 0) direct local path (used for demo seeds / pre-staged media)
        local = program.get("local_path")
        if local and os.path.exists(local):
            return local
        # 1) logged-in account + node
        acct_id = program.get("mega_account_id")
        node_id = program.get("mega_node_id")
        if acct_id and node_id:
            acct = await self.db.mega_accounts.find_one({"id": acct_id}, {"_id": 0})
            if acct:
                client = await pool.get_client(acct["id"], acct["email"],
                                               decrypt_password(acct["password_enc"]))
                safe = f"{program['id']}-{program.get('title','media')[:40].replace('/','_')}.mp4"
                return await pool.download(client, node_id, safe)
        # 2) public link
        if program.get("mega_link"):
            safe = f"{program['id']}-{program.get('title','media')[:40].replace('/','_')}.mp4"
            return await pool.download_public(program["mega_link"], safe)
        return None


class Scheduler:
    def __init__(self, db):
        self.db = db
        self.workers: Dict[str, ChannelWorker] = {}

    async def enable(self, channel_id: str):
        w = self.workers.get(channel_id)
        if not w:
            w = ChannelWorker(channel_id, self.db)
            self.workers[channel_id] = w
        # reset state so the worker re-evaluates the current schedule slot
        w.last_program_id = None
        w.last_error = None
        w.start()
        await self.db.scheduler_state.update_one(
            {"channel_id": channel_id},
            {"$set": {"channel_id": channel_id, "enabled": True}},
            upsert=True)
        return self.status(channel_id)

    async def disable(self, channel_id: str):
        w = self.workers.get(channel_id)
        if w: await w.stop()
        await self.db.scheduler_state.update_one(
            {"channel_id": channel_id},
            {"$set": {"channel_id": channel_id, "enabled": False}},
            upsert=True)
        return self.status(channel_id)

    def status(self, channel_id: str) -> dict:
        w = self.workers.get(channel_id)
        return {
            "channel_id": channel_id,
            "enabled": bool(w and w.enabled),
            "last_program_id": w.last_program_id if w else None,
            "last_error": w.last_error if w else None,
        }

    async def shutdown(self):
        for w in list(self.workers.values()):
            await w.stop()
