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

## Backlog
**P0 — Real broadcast playout** (phase 2): RTMP/HLS encoding pipeline (FFmpeg/SRT), live composite renderer, Mega SDK download integration for actual playback.
**P1**: Drag-resize-rotate of slide elements on the canvas; WebSocket live sync of playout state across operators; recurring schedule blocks; user roles.
**P1**: Image upload to object storage for slide assets (currently URL-only).
**P2**: Multi-graphics layer compositor in Weather Studio; saved weather graphic templates; Sora 2 / nano-banana driven motion graphics; analytics & on-air report.

## Test Credentials
None — no auth in MVP.
