# Beta Fix 09 — Release Candidate 400.1.1

## Changes made
- Version 400.1.1 is sourced from package.json by both HTTP version headers and health details; package-lock.json updated consistently.
- Added GET /ready (checks dist/index.html, dist/sw.js and SQLite availability; responds 503 when missing). Existing /health stays compatible with the previous service.
- Backups now require a brand-new folder, SQLite integrity checks, score JSON validation, SHA-256 file manifests and private POSIX file permissions. Restore-check compares checksums and account count and refuses existing destinations. Older backups require explicit --legacy; it validates structure but cannot prove file integrity without a manifest. Rotation does not count unfinished backups lacking a manifest.
- Added scripts/release-check.mjs for loopback production serving, compression/cache and independent Socket.IO session checks, using disposable in-memory storage.
- Added scripts/prepare-release.mjs to copy editable source into a clean, matching local Git clone on an upgrade branch. No deletion, commit, push, PR creation, merge or production deployment.
- Added RELEASE-GUIDE.md with Windows setup, staging, backup, rollback, settings and a manual acceptance checklist. Retained existing functionality, all modes, communication, database schema, timer and site routes.

## Actual tests (fresh copy, Node 24.24.0 / npm 11.21.3)
- Clean npm ci --include=dev installed 48 packages in 2 seconds; npm ls --depth=0 succeeded.
- 107/107 regression tests passed, 0 failures/skips (22.55s), including new disposable account backup/restore retaining account key, XP and streak, both score files, corrupted backup rejection, existing destination refusal and readiness failure/success.
- Vite production build passed (1.36s); UI SSR and standalone offline builds passed.
- npm audit returned zero known vulnerabilities in the queried dependency database (not an independent security audit).
- Local production rehearsal: 375ms process startup, seven CSS/JS assets 525,833 bytes uncompressed, 151,522 bytes Brotli. All seven matched decompressed source and returned valid cache/ETag behavior. Health, ready, PWA static files, private-file access denial, two independent WebSocket clients, room join, draw and 15-second timer passed.
- Local load: 80 clients, 40 rooms, 160 acknowledged requests, median 26.3ms, p95 121.1ms. Mixed gameplay/password workload: 32 connections, 12 active games plus 4 password rooms, 72 committed moves; median ACK+state 2.1ms, p95 4.3ms. Measurements from one local machine, not real internet latency or throughput guarantees.
- Logs in reports/beta9; previous 19-mode simulation and AI checks remain in reports/beta8. No live data or production requests made.

## Release limitations
- Ready for local testing and staging review, not certified for public launch. Real phone/PC browser rendering and touch, cross-network voice/TURN, Google login, live Render performance and persistent disk, independent testing and closed beta still require operator verification. Actual Windows launcher execution not tested in this Linux environment.
- The readiness check is shallow; the release-check separately verifies assets and sockets. No new cloud service was provisioned. Single-instance room routing remains required.
- No GitHub branch or pull request created remotely; the source-copy tool and guide prepare the update locally. No production merge or deployment, no production database backed up, no credentials bundled.
- Backups are plaintext; store securely and separately from the encryption key. Pause writes for consistent SQLite/leaderboard snapshots. Older snapshots can lose newer progress if used for restoration.

Next: follow RELEASE-GUIDE.md, test on your phone and PC, verify staging and backups, then approve production rollout.

GitHub preparation script was separately checked against a disposable local Git repo: source copied, clean branch enforced, second run rejected dirty tree, no commit/push; no database, build, dependency directory or .env copied. Raw log in reports/beta9/github-preparation.log.
