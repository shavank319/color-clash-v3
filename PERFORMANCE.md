# V200.1 room performance report
## Why the server could lag
V200 executed room password scrypt hashing synchronously on Node's event loop. Each password creation or check could pause every match in the process. It also built repeated copies of public turn fields and Dimension Flip outward faces for each recipient; shuffled with one crypto call per card; and used the Socket.IO polling-first connection sequence.

## Changes
- Password hashing now uses asynchronous scrypt with identical salts, digest sizes and algorithm. Maximum eight jobs are in flight; per-socket and per-address creation and verification rate limits are separate and bounded. Closing the target room or attempting concurrent room operations while hashing is handled safely. Passwords are never sent in room views.
- The server constructs once-per-turn public fields and reverse face projections, then adds only each player's private hand. Unconnected seats are skipped and spectators are sent counts only. No turn validation, recovery, or privacy rule is removed. The 15-second timer remains unchanged.
- WebSocket-first connection with a polling fallback, actual transport and round-trip latency display, and a clearer reconnect message for idle hosting.
- Batched cryptographic entropy for unbiased Fisher–Yates, reuse of prepared checkpoint and ban statements and no duplicate initial checkpoint. Recovery remains immediate when enabled.
- Reuse sorted cards and legal-card calculations in the browser. No card limit or new rule was introduced.

## Matched local benchmark
Command: node scripts/room-benchmark.mjs
Run against the original V200 and V200.1 with the same harness, same machine, WebSocket transport, 12 active two-player rooms, 4 concurrent password-protected room create/join pairs, 6 repeated bursts and 72 acknowledged draw-to-authoritative-state samples. Recovery disk disabled and account DB in memory in both runs. This isolates active-game contention. Unrelated internet routing, Render idle startup and production disk costs are excluded.

| Measurement | V200 original | V200.1 patch |
|---|---:|---:|
| Median draw-to-gameState | 298.7 ms | 7.1 ms |
| p95 draw-to-gameState | 399.3 ms | 16.1 ms |

Median reduction 97.6% in this particular synthetic mixed workload. p95 reduction 96.0%. First independent trial: median 250.0 -> 8.2 ms; p95 335.2 -> 40.2 ms. Local scheduling and CPU contention vary; no promise of identical public-internet latency.

Separate 80-client/40-room local load test: 160 successful acknowledgements, median 22.4 ms, p95 99.2 ms. This verifies simultaneous room creation, joining, start and ping; it is not a production capacity claim.

## Hosting
Render Free can spin down after 15 minutes of no inbound activity and take approximately a minute to start again. See https://render.com/docs/free. If opening the website from idle is slow, this is distinct from slow warm match actions; a code-only change cannot remove hosting sleep. In a warm room, check ping and whether the browser is on WebSocket or polling. Rendering and network latency also depend on device/network. Keep the same primary onrender.com URL, one server instance and existing account/persistence settings. Staging and user approval before merging. No production load test, payment or deployment was performed.
