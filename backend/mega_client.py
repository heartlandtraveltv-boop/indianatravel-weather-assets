"""Mega.nz authenticated account manager + file browser + downloader."""
import os
import asyncio
import logging
from pathlib import Path
from typing import Dict, List, Optional
from cryptography.fernet import Fernet

logger = logging.getLogger("auro.mega")

MEGA_CACHE = Path(os.environ.get("MEGA_CACHE_DIR", "/app/backend/cache/mega"))
MEGA_CACHE.mkdir(parents=True, exist_ok=True)

_KEY = os.environ.get("FERNET_KEY", "").encode()
_FERNET = Fernet(_KEY) if _KEY else None


def encrypt_password(pw: str) -> str:
    if not _FERNET:
        return pw
    return _FERNET.encrypt(pw.encode()).decode()


def decrypt_password(token: str) -> str:
    if not _FERNET:
        return token
    try:
        return _FERNET.decrypt(token.encode()).decode()
    except Exception:
        return token


class MegaSessionPool:
    """Logged-in mega.py clients keyed by account_id."""
    def __init__(self):
        self._clients: Dict[str, object] = {}
        self._lock = asyncio.Lock()

    async def get_client(self, account_id: str, email: str, password: str):
        async with self._lock:
            if account_id in self._clients:
                return self._clients[account_id]
            loop = asyncio.get_event_loop()
            def _login():
                from mega import Mega
                m = Mega()
                return m.login(email, password)
            client = await loop.run_in_executor(None, _login)
            self._clients[account_id] = client
            logger.info(f"Mega account logged in: {email}")
            return client

    def drop(self, account_id: str):
        self._clients.pop(account_id, None)

    async def list_files(self, client) -> List[dict]:
        """Return a flat list of files + folders from a logged-in client."""
        loop = asyncio.get_event_loop()
        files = await loop.run_in_executor(None, client.get_files)
        items = []
        # mega.py returns {node_id: {a: attrs, t: type, s: size, p: parent, k: key}}
        for node_id, meta in files.items():
            t = meta.get("t", 0)
            attrs = meta.get("a") or {}
            if isinstance(attrs, dict):
                name = attrs.get("n", node_id)
            else:
                name = str(node_id)
            items.append({
                "node_id": node_id,
                "name": name,
                "type": "folder" if t == 1 else ("root" if t in (2, 3, 4) else "file"),
                "size": meta.get("s", 0),
                "parent": meta.get("p", ""),
            })
        return items

    async def download(self, client, node_id: str, dest_name: str) -> str:
        """Download a node to cache, return absolute path."""
        loop = asyncio.get_event_loop()
        target_path = MEGA_CACHE / dest_name
        if target_path.exists() and target_path.stat().st_size > 0:
            return str(target_path)
        files = await loop.run_in_executor(None, client.get_files)
        if node_id not in files:
            raise ValueError(f"node {node_id} not found in account")
        meta = files[node_id]

        def _dl():
            # mega.py download takes (node_id, info) tuple OR just handle
            return client.download((node_id, meta), dest_path=str(MEGA_CACHE),
                                   dest_filename=dest_name)
        logger.info(f"Mega download start: {dest_name}")
        await loop.run_in_executor(None, _dl)
        logger.info(f"Mega download done: {target_path}")
        return str(target_path)

    async def download_public(self, public_link: str, dest_name: str) -> str:
        """Download from a public share link (no account needed)."""
        loop = asyncio.get_event_loop()
        target_path = MEGA_CACHE / dest_name
        if target_path.exists() and target_path.stat().st_size > 0:
            return str(target_path)

        def _dl():
            from mega import Mega
            m = Mega()
            # anonymous client
            return m.download_url(public_link, dest_path=str(MEGA_CACHE),
                                  dest_filename=dest_name)
        logger.info(f"Mega public download start: {public_link[:60]}")
        await loop.run_in_executor(None, _dl)
        logger.info(f"Mega public download done: {target_path}")
        return str(target_path)


pool = MegaSessionPool()
