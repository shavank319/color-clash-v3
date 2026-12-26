# Final local QA report
Node v24.24.0, npm 11.21.3. 80 automated tests passed, 0 failed (24.406 seconds). Six new tests cover durable parties/chat, team queue privacy, scheduled event persistence and one-time rewards, bracket persistence, actual four-client multiplayer, 19 guided exercises and 19 unique generated audio loops. The existing randomized V300 test fixture inherited starter-card debt; made the fixture deterministic with debt/out reset and reran, rather than changing game rules.
- Vite production build passed (294 ms reported by Vite); dist 2.1 MiB on disk; offline export passed (185 ms reported by Vite).
- SSR UI smoke passed; lint exited 0 with warnings; npm audit reported 0 known vulnerabilities (not a penetration test).
- Local loopback load: 80 clients, 40 rooms, 160 acknowledgements, 13.7 ms median and 78.3 ms p95.
- Dedicated WebSocket benchmark: 32 connections, 45 ms median and 46 ms p95; 72 match-state updates, 12 rooms plus 4 password rooms, 2.4 ms median and 4.7 ms p95.
- V400 historical load: 28.1/227.0 ms median/p95; dedicated state: 4.3/12.4 ms. Runs have different scheduling/load conditions; no production performance guarantee.
- Browser test attempted but installed Chromium wrapper calls missing /usr/lib/chromium/chromium. No screenshots, physical mobile tests, FPS or microphone quality claims.
- All test data was synthetic. Raw logs: reports/final. No production request/load/deployment performed.
