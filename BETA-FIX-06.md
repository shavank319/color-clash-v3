# Color Clash — Beta Fix 06: Speed and performance
Based on Beta Fix 05. Build date: 2026-12-28. Package version remains 400.1.0.

## Changes
- Production build now ships Brotli and gzip representations of JavaScript, CSS, HTML, manifests and SVGs. The Node server selects a supported encoding, falls back to identity, sets Vary and representation-specific ETags, and supports conditional GET/HEAD (304 with no body). Content-hashed Vite assets have an immutable cache policy and a bounded 4 MiB/64-entry in-process LRU cache; simultaneous reads of the same hashed representation share a pending request. Mutable HTML and service workers are never kept in the in-process cache.
- Match snapshots include a monotonically incremented broadcast revision. Foreground synchronization may omit the full private snapshot only if the client already has the exact match, seat, revision, turn deadline and recovery state. The room roster still refreshes. Old clients, stale hints, action-timeout recovery and reconnects still receive full snapshots as needed. No changes to game authority, private card visibility, or timers.
- Idle hidden tabs no longer send recurring application-level ping requests. Ping requests cannot overlap, and callbacks from disconnected connections cannot update the current connection's ping. Returning to the foreground requests the latest room information.
- Community SQL statement reuse is capped at 128 prepared statements. Results (including block/ban checks, account data and rewards) remain live, not cached. Avoids repeat club lookup in a community snapshot. No database schema changes.
- Routine connection and room lifecycle logging is opt-in via DEBUG_GAME=1, reducing unnecessary log writes. Error and startup messages remain enabled.
- All game modes, account storage, previous reconnect/room fixes, communication and the 15-second default remain. No production service changes, new external providers or GitHub writes.

## Actual local results
Three trials per version. Beta 05 was run from its saved archive with the same installed dependencies. All benchmarks were local loopback with temporary in-memory account DB, no recovery encryption and no production traffic. Reported aggregate is the median of the three per-run statistics, not a pooled percentile.

| Metric | Beta 05 | Beta 06 |
|---|---:|---:|
| 80 clients / 40 rooms / 160 ACKs per trial, median ACK | 24.3 ms | 24.2 ms |
| Same workload, p95 ACK | 143.8 ms | 96.3 ms |
| Mixed password-room creation + 12 active matches, median move ACK+state | 2.9 ms | 2.8 ms |
| Same mixed workload, p95 move ACK+state | 6.4 ms | 5.6 ms |
| Mixed workload, median WebSocket connection setup | 68.0 ms | 66.1 ms |
| Combined built JS/CSS representations (all 7 chunks) | 159,593 bytes gzip | 150,447 bytes Brotli |

Brotli is ~5.7% smaller than Beta 05 gzip for these assets. Median ACK speed was essentially unchanged; tail acknowledgment latency was lower in this local comparison (about 33%). Individual runs varied, and first-run mixed latency was higher after the change. These are local observations, not guarantees or measurements of Render speed, real device FPS, or end-to-end game load time. All trials completed successfully. Reproduce with LOAD_ROOMS=40 node scripts/load-test.mjs and node scripts/room-benchmark.mjs, using the same machine and isolated temporary data for each version. Full individual logs and comparison.json are in reports/beta6.

## Testing
- Full npm test with ACCOUNT_DB=:memory:: 98 passed, 0 failures, 0 skipped. Initial suite exposed an outdated test assuming gzip even when both gzip and Brotli were advertised; updated it to verify both explicitly and reran.
- New targeted integration tests (2/2) verify compression, fallback, ETag, HEAD, mutable release safety, stale/legacy state recovery, unchanged snapshot suppression and spectator isolation. Existing tests cover all game modes, timers, multiplayer, accounts, communication and recovery.
- Production build passed (1.49 s with build-time compression); rendered UI smoke passed; offline HTML built (394 ms).
- No physical phone/PC or real-world cross-network latency tests performed. No new browser visual/FPS/voice quality claim.

## Running and deployment
Extract to a fresh folder and use Start-Color-Clash.cmd. Or run npm ci --include=dev, npm run build, npm start in the project folder containing package-lock.json. Test PC plus phone on trusted Wi-Fi using Beta 03 LAN instructions. Keep existing account storage and backups. Render staging uses npm ci --include=dev && npm run build and npm start; existing PORT, environment, data paths and URL stay the same. No auto-deploy or merge performed.

A cold or resource-constrained hosting instance can still delay initial connections; this source update cannot guarantee public-server wake time or network latency. For persistent data and reliable public multiplayer, keep the existing database on durable storage, evaluate hosting capacity, and test the deployed staging service under realistic cross-network load before merging. Multi-instance room scaling is unchanged.

## Progress checklist
- [x] Baseline measurements.
- [x] Static delivery optimization.
- [x] Reconnection/synchronization traffic reduction.
- [x] Database and logging overhead reduction.
- [x] Regression tests, production build, offline build, repeated local load checks.
- [ ] Physical device and live staging measurement.
- [ ] Beta 07: final security and anti-cheat verification.
- [ ] Beta 08: gameplay balancing and compatibility testing.
- [ ] Beta 09: deployment preparation and release approval.
