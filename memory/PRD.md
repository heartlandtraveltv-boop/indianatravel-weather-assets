# AURO Broadcast Control Room (BCR) — PRD

## Original Problem Statement
24/7 Streaming TV Channels application. Switch between channels (AURO-TV-01 Indiana, AURO-TV-02 Illinois, AURO-TV-03 Kentucky, + add more). Programs pulled from Mega.nz. Studio One for slides (multiview, ticker, lower third, breaking news, full card) with RSS binding. Playout section with canvas, schedule (CSV/manual), emergency alerts targeted to state channels, lower thirds. Weather section with NEXRAD radar (NWS/AWS), NWS alerts, custom weather graphics. Full TV broadcast app.

## User Choices (Iteration 1)
- Mega.nz: paste public share link per show; auto-extract mega_id
- Playout: simulated browser-based (canvas preview + channel switching + overlays). Phase 2: real RTMP/HLS infra
- Weather: NWS public API + Open-Meteo + NEXRAD radar via Iowa State Mesonet (AWS-backed)
- RSS: server-side fetched, push items to slide/ticker/lower-third/breaking news/full card
- Auth: none

## Architecture
- **Backend**: FastAPI + Motor/MongoDB + httpx + feedparser; all routes under `/api`
- **Frontend**: React 19 + React Router 7 + shadcn/ui + Tailwind; dark operator theme (IBM Plex / Inter / JetBrains Mono); pages composed in `/src/pages/*`
- **State**: lightweight Context store (`/lib/store.js`) with channels + active channel + master clock

## Iteration 1 — Built (May 2026)
- Backend (`/app/backend/server.py`): Channels, Programs, Slides, Slideshows, RSS feeds + item parser, Schedule (single + bulk + clear + CSV-friendly), Emergency Alerts, Lower Thirds, Playout state + TAKE swap, Weather (NWS alerts proxy, Open-Meteo forecast, NEXRAD radar info), Stats. Auto-seed of 3 default channels. Mega.nz `mega_id` auto-extraction.
- Frontend pages: Multiviewer Dashboard, Channels CRUD, Studio One slide designer (canvas + inspector + 6 slide types + element editor), Playout (Preview/Program canvases, TAKE button, media sources, overlay slides, lower-thirds push, EAS push by state), Schedule (manual + CSV import), Media Library (mega.nz link cards), RSS Feeds (live fetch + push to slide types), Weather (NEXRAD radar + Open-Meteo current/5-day + NWS alerts + push-to-slide), Emergency Alerts (state/channel targeting + severity).
- Top-bar channel switcher pills with ON-AIR LED, dual UTC/Local clocks, sidebar nav.
- Backend tests: **19/19 passing**.

## Iteration 2 — Phase 2 Real Streaming (May 2026)
- System: `ffmpeg 5.1.8` installed; Python `mega.py` + `cryptography` (Fernet-encrypted Mega password storage).
- New modules:
  - `streaming.py` — StreamEngine + per-channel StreamSession. FFmpeg subprocess with `tee` muxer fanning out to N RTMP destinations + local HLS. Optional drawtext burn-in from active lower third.
  - `mega_client.py` — MegaSessionPool (logged-in clients cached), list_files, download (to `/app/backend/cache/mega/`), download_public for anonymous share links.
  - `scheduler.py` — One asyncio ChannelWorker per channel. Polls schedule every 5 s; switches program whenever a slot's start_time is crossed. Persistent "enabled" state in `scheduler_state` collection, auto-resumed on backend restart.
- New endpoints: `destinations` CRUD, `mega/accounts` CRUD + `/files` browser, `stream/{cid}/status|start|stop`, `scheduler/{cid}/enable|disable|status`, `hls/{cid}/{filename}` HLS serving with path-traversal protection.
- Program fields added: `mega_account_id`, `mega_node_id` (pick a file from a logged-in account).
- Frontend:
  - **Destinations** page — per-channel RTMP target CRUD; platform presets (YouTube Live, Twitch, Roku, Fire TV, Custom); per-destination enable switch.
  - **Mega Accounts** page — add/validate Mega login (400 on invalid), browse account files, click "AS PROGRAM" to push into active channel.
  - **Playout page Stream Engine panel**: START/STOP, RUNNING/IDLE LED, PID + current program, destination toggles, `hls.js` local HLS monitor, AUTO-DRIVER toggle.
  - Sidebar: added `MEGA ACCTS` and `RTMP OUT` nav entries.
- Tests: **14/14 new phase-2 tests passing** (32/33 overall). One pre-existing iteration-1 state-pollution test.
- Validated end-to-end: FFmpeg + `tee` muxer writing `index.m3u8` + `seg_*.ts` within 6 s of start; served over `/api/hls/{cid}/index.m3u8` with correct MIME.

## Backlog
**P1**: Hot-swap program switching (ffmpeg input pipe instead of process restart) to avoid HLS segment churn on scheduler transitions.
**P1**: Split `server.py` (~900 lines) into per-resource routers.
**P1**: Drag-resize-rotate slide elements; WebSocket live-sync of playout state.
**P1**: Object-storage upload for slide images.
**P2**: Mega download progress in UI; prefetch next-up program a few minutes early.
**P2**: Per-destination health telemetry (bitrate in, dropped frames) from ffmpeg stats.
**P2**: Multi-graphics compositor + saved WX templates; Sora 2 / nano-banana motion graphics; analytics.

## Test Credentials
None — no auth in MVP.
