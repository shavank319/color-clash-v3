# V300 test evidence (local, Node 24.24.0)
- `npm test`: 71 passed, 0 failed; 21.13 seconds. Includes existing mode, audio, room, account, privacy, recovery, security, replay, reward and communication tests, plus new V300 tests.
- `npm run build`: PASS, Vite production build 410 ms; dist packed in ZIP, about 1.9 MiB on disk.
- `npm run test:ui`: PASS, SSR smoke covering guest entry, menu, ten-seat board, hand actions, clock, warning color, settings, effects, reduced motion, victory panel, online lobby. Not browser/device testing.
- `node standalone.mjs`: PASS; offline V300 and three quick-start HTML exports generated with embedded existing audio.
- `npm audit --audit-level=high --fetch-retries=0`: reported 0 vulnerabilities. Dependency scanner, not a penetration test.
- `LOAD_ROOMS=40 node scripts/load-test.mjs`: 80 local Socket.IO clients, 40 rooms, 160 acknowledgements, median 7.4 ms, p95 95.1 ms.
- `node scripts/room-benchmark.mjs` (WebSocket): 32 connections median 87.7 ms, p95 110 ms; 72 match state actions in 12 rooms while 4 password rooms were exercised, median 7.7 ms, p95 85 ms. Measured earlier during this development run; no before/after comparison under controlled conditions. Local CPU/scheduling noise affects results; not Render/internet latency.
- New modes: all 19 simulated with five AI difficulty levels, unique card IDs; separate existing multi-seat regressions 2/4/8/10. All nine new variants and upgraded Battle Royale start/join and synchronize over real independent sockets, preserve private hands, reject stale draw actions. This does not prove complete manual gameplay across all modes.
- Server cosmetic tests: unauthenticated action rejected, cannot equip unowned, cannot buy above level, duplicate purchase rejected, ownership survives reconnect, export includes equipped categories.
- Failure found: Color Lock could stalemate; fixed by rotating active color on draw. Initial test process shared default SQLite file; tests now isolate in-memory DB. Final suite passes.
- Browser screenshot/device test could not run because installed Chromium launcher points at a missing executable. Existing Playwright script retained for local verification. No simulated screenshot is presented as an actual screenshot.
- Physical microphone, TURN, real network, FPS, actual mobile viewport and long-duration production capacity remain untested.
Raw logs included under reports/. 

Final repeat after the production build: 80 clients and 40 rooms, 160 acknowledgements, median 31.3 ms and p95 311.2 ms. Dedicated WebSocket benchmark: 32 connection median 89 ms/p95 153.5 ms, 72 in-match updates median 7.5 ms/p95 45.7 ms. Both local runs passed; concurrent load tail latency varies, so these results do not establish a guaranteed improvement over V200.1.
