# Color Clash — Beta Fix 03: Online multiplayer stability
Based on Beta Fix 02. Build date: 2026-12-28. Package version stays 400.1.0 for compatibility.

## Changes
- Resume requests are idempotent on the same connection; transient acknowledgment timeouts do not erase the saved ticket. Active-but-stalled sockets can be replaced by a client providing the private ticket and matching browser/account identity. The old connection is detached before replacement.
- Room sync is targeted to the requesting client; ordinary resume sends the hand/state only to the returning player instead of all players. Full broadcast remains when all checkpoint-restoration seats return.
- Repeat join returns current room and game state. A reconnect does not duplicate history entries for an identical event. Foreground return and action ACK timeout request synchronization. Stale action acknowledgments are ignored. UNO requests include match/event guards; play/draw keep existing turn guards.
- Ping midpoint samples estimate client/server clock offset. Spectators may restore their current view on reconnect (same tab, password retained only in memory); hands remain private.
- Host succession prefers connected human players. Public room discovery shows correct capacity (6 teams, 10 otherwise).
- Added opt-in LAN runner that lists IPv4 URLs and permits only explicit origins, with manual IPv4 fallback. Default launcher still listens on localhost. No production URLs, routes, database schema or existing game modes changed. All 19 modes and 15-second default preserved.

## Actual tests
- 89/89 automated tests passed (0 failures/skips), including all Beta 02 tests and one multi-transport integration test covering room joins, targeted resync, malformed/unauthorized seat resume, private hands, active seat replacement, spectator privacy, stale turn rejection and host migration.
- Production build succeeded (561 ms); SSR UI smoke passed; offline standalone built (383 ms).
- Local load: 80 independent Socket.IO clients, 40 simultaneous rooms, 160 acknowledgments; median 26.7 ms, p95 113.8 ms.
- Baseline controlled WebSocket benchmark: 12 match rooms plus 4 password room pairs, 72 move samples, median 2.8 ms, p95 7.4 ms. Post-change idle repeat: median 4.0 ms, p95 5.5 ms; a separate repeat under concurrent testing was median 4.0 ms, p95 16.1 ms. These are local measurements, variable with CPU load; they do not establish a general speed improvement. Targeted reconnect reduces unnecessary state messages to other players, verified by integration test.
- LAN manual-IP runner test passed with simulated allowed origin and rejection of untrusted origin. OS interface enumeration unavailable in this container, so automatic discovery could not be tested here.
- Chromium browser script attempted but failed before opening a page: browser binary unavailable. scripts/beta03-browser.py is included for a machine with working Chromium/Playwright. No screenshot or real-device visual test was captured.
- Logs in reports/beta3. No test hit production. No deployment or GitHub merge.

## Same Wi-Fi phone and PC testing
1. Extract ZIP and open PowerShell in Color-Clash (the folder containing package.json).
2. Run `npm ci --include=dev`, then `npm run build`, then `npm run local:lan`.
3. Keep terminal running. Open the printed localhost URL on PC and the printed LAN URL (http://YOUR_PC_IPV4:PORT/online) on phone. Both devices must be on the same trusted private Wi-Fi, not guest-isolated Wi-Fi. If Windows prompts, permit private network only.
4. If IP detection fails, run `ipconfig`, locate your Wi-Fi IPv4 address, and run `npm run local:lan -- --ip=YOUR_PC_IPV4`.
5. Create a room on PC, enter its code on phone, start. Refresh the phone or temporarily disconnect and restore Wi-Fi within the existing 30-second match grace window. Test with guest profiles only on LAN HTTP: browser microphone APIs, secure account traffic and some install/clipboard features require HTTPS or localhost. Do not forward router ports or expose this runner publicly.
6. Ctrl+C stops the local server. No need to alter the deployed website.

## Remaining
Physical phone/PC testing, real internet/mobile connection latency and browser visual checks are still required. Rooms remain single-process; the optional encrypted checkpoint system is unchanged and must be configured for process restart recovery. Beta 04: accounts, chat and voice communication testing.
