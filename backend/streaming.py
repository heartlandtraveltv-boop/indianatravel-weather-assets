"""FFmpeg subprocess manager — per-channel RTMP + HLS streaming."""
import asyncio
import os
import shutil
import signal
import logging
from pathlib import Path
from typing import Dict, List, Optional

logger = logging.getLogger("auro.streaming")

HLS_BASE = Path(os.environ.get("HLS_BASE_DIR", "/app/backend/static/hls"))
HLS_BASE.mkdir(parents=True, exist_ok=True)


class StreamEngine:
    """
    One StreamSession per channel. Each session wraps a single ffmpeg
    subprocess that fans out (tee) to N RTMP destinations + local HLS.
    """
    def __init__(self):
        self._sessions: Dict[str, "StreamSession"] = {}

    def status(self, channel_id: str) -> dict:
        s = self._sessions.get(channel_id)
        if not s:
            return {"channel_id": channel_id, "state": "IDLE",
                    "pid": None, "current_program": None, "last_error": None,
                    "hls_url": None}
        return s.status()

    async def start(self, channel_id: str, input_path: str,
                    destinations: List[dict], program_title: str,
                    burn_text: Optional[str] = None) -> dict:
        await self.stop(channel_id)
        sess = StreamSession(channel_id, input_path, destinations, program_title, burn_text)
        await sess.start()
        self._sessions[channel_id] = sess
        return sess.status()

    async def stop(self, channel_id: str) -> dict:
        s = self._sessions.pop(channel_id, None)
        if s:
            await s.stop()
            return s.status()
        return {"channel_id": channel_id, "state": "IDLE", "pid": None,
                "current_program": None, "last_error": None, "hls_url": None}

    async def stop_all(self):
        for cid in list(self._sessions.keys()):
            await self.stop(cid)


class StreamSession:
    def __init__(self, channel_id: str, input_path: str,
                 destinations: List[dict], program_title: str,
                 burn_text: Optional[str] = None):
        self.channel_id = channel_id
        self.input_path = input_path
        self.destinations = destinations
        self.program_title = program_title
        self.burn_text = burn_text
        self.proc: Optional[asyncio.subprocess.Process] = None
        self.state = "STARTING"
        self.last_error: Optional[str] = None
        self.hls_dir = HLS_BASE / channel_id
        self.hls_dir.mkdir(parents=True, exist_ok=True)
        # cleanup old segments
        for f in self.hls_dir.glob("*"):
            try: f.unlink()
            except Exception: pass

    def status(self) -> dict:
        running = self.proc is not None and self.proc.returncode is None
        return {
            "channel_id": self.channel_id,
            "state": "RUNNING" if running else self.state,
            "pid": self.proc.pid if self.proc else None,
            "current_program": self.program_title,
            "destinations": [{"label": d.get("label"), "type": d.get("type"),
                              "rtmp_url": d.get("rtmp_url")} for d in self.destinations],
            "last_error": self.last_error,
            "hls_url": f"/api/hls/{self.channel_id}/index.m3u8",
        }

    def _build_cmd(self) -> List[str]:
        cmd = [
            "ffmpeg", "-hide_banner", "-loglevel", "warning",
            "-re", "-i", self.input_path,
        ]
        # Optional burn-in text (lower third / breaking news ticker)
        vfilter = None
        if self.burn_text:
            safe = self.burn_text.replace("'", "").replace(":", " - ")[:200]
            vfilter = (
                f"drawtext=text='{safe}':"
                "fontcolor=white:fontsize=28:box=1:boxcolor=red@0.85:"
                "boxborderw=12:x=40:y=h-80"
            )
        if vfilter:
            cmd += ["-vf", vfilter]
        cmd += [
            "-c:v", "libx264", "-preset", "veryfast", "-tune", "zerolatency",
            "-b:v", "2500k", "-maxrate", "2500k", "-bufsize", "5000k",
            "-pix_fmt", "yuv420p", "-g", "60", "-keyint_min", "60",
            "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
            "-f", "tee", "-map", "0:v:0", "-map", "0:a:0?",
        ]
        outputs = []
        for d in self.destinations:
            if d.get("enabled") is False:
                continue
            url = d.get("rtmp_url", "").rstrip("/")
            key = d.get("stream_key", "")
            if not url:
                continue
            full = f"{url}/{key}" if key else url
            outputs.append(f"[f=flv:onfail=ignore]{full}")
        # Always also write HLS for in-app preview
        hls_out = self.hls_dir / "index.m3u8"
        outputs.append(
            f"[f=hls:hls_time=2:hls_list_size=6:hls_flags=delete_segments+independent_segments:"
            f"hls_segment_filename={self.hls_dir}/seg_%05d.ts]{hls_out}"
        )
        cmd.append("|".join(outputs))
        return cmd

    async def start(self):
        if not shutil.which("ffmpeg"):
            self.state = "ERROR"; self.last_error = "ffmpeg not installed"
            return
        if not os.path.exists(self.input_path):
            self.state = "ERROR"; self.last_error = f"input missing: {self.input_path}"
            return
        cmd = self._build_cmd()
        logger.info(f"[CH {self.channel_id}] ffmpeg: {' '.join(cmd[:8])} ... outputs={len(self.destinations)+1}")
        try:
            self.proc = await asyncio.create_subprocess_exec(
                *cmd, stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.PIPE,
            )
            self.state = "RUNNING"
            asyncio.create_task(self._reader())
        except Exception as e:
            self.state = "ERROR"; self.last_error = str(e)
            logger.error(f"[CH {self.channel_id}] ffmpeg start failed: {e}")

    async def _reader(self):
        if not self.proc or not self.proc.stderr:
            return
        while True:
            try:
                line = await self.proc.stderr.readline()
                if not line:
                    break
                txt = line.decode(errors="ignore").strip()
                if txt:
                    # retain last error line
                    self.last_error = txt[-300:]
            except Exception:
                break
        rc = await self.proc.wait()
        self.state = "STOPPED" if rc == 0 else "ERROR"
        logger.info(f"[CH {self.channel_id}] ffmpeg exited rc={rc}")

    async def stop(self):
        if self.proc and self.proc.returncode is None:
            try:
                self.proc.send_signal(signal.SIGTERM)
                try:
                    await asyncio.wait_for(self.proc.wait(), timeout=5)
                except asyncio.TimeoutError:
                    self.proc.kill()
                    await self.proc.wait()
            except ProcessLookupError:
                pass
        self.state = "STOPPED"


engine = StreamEngine()
