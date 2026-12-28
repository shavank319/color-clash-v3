> Current release: **400.1.1 / Beta Fix 09**. Follow RELEASE-GUIDE.md first; the historical instructions below are not the current release checklist.

# V300 staging and rollout instructions

This ZIP is a development candidate. Do not merge or deploy until independent review and staging verification. Create a separate staging service or run locally. Preserve the production URL, persistent disk (ACCOUNT_DB, SCORE_FILE, ROOM_RECOVERY_KEY), credentials, existing environment and Render settings. Backup and verify restore before replacing source. V300 adds one additive SQLite table for collection equips; existing account/reward tables remain unchanged. No database is included in this ZIP. The historical V200 instructions below are retained for context: use the V300 branch instead of V200. Do not replace the production disk with a fresh database.

# Update the existing V3 service

Use the current Render web service for color-clash-v3-online.onrender.com. Keep the same repository and main branch. Use one instance. Deploy the same revision to the old -uapq alias if you still maintain it. Its online page forwards to the primary service. Do not create a second service. A deploy ends active matches and calls. Schedule it between games.

## Before merging

1. In Render, note the last successful deployment and current settings. The first start adds coins and community tables to the SQLite database. Back up any stored scores or account data before redeploying. Review the pull request for any V3 custom changes you want to preserve. Existing V20 account keys remain valid with the same database. Earlier Firebase accounts and rankings are not imported.
2. Open the existing service settings and check the following values.

| Setting | Value |
| --- | --- |
| Branch | main |
| Root directory | Repository root, leave blank |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start` |
| Health check path | `/health` |
| Node | 24 or 26 |

Use the port Render supplies. For a single service leave VITE_SOCKET_URL unset and remove stale CLIENT_ORIGIN overrides after reviewing the existing values. Never put secrets in Git. Use a writable persistent disk if account and score data must survive restarts. Only if mounted at /var/data set ACCOUNT_DB=/var/data/clash.sqlite and SCORE_FILE=/var/data/scores.json. Otherwise data can disappear on redeploy. Voice is optional. Some networks require TURN, see .env.example.

## Release

Merge the reviewed branch into main. If automatic deployment is off, use Manual Deploy and Deploy latest commit on the existing service. Wait for Live, then open https://color-clash-v3-online.onrender.com/health and check for OK. Verify V200 at the game URL in a private window. If an older installed app remains open, close all its tabs and reopen it. Do not clear local storage without saving your account key.

Invite a second player over HTTPS. Check the timer, play and draw, and use Chat and Voice call above the hand. Verify both microphones, mute, leave, reconnect, and rematch. Test on separate networks. Inspect each mode. To roll back, revert the merged pull request on GitHub and deploy the revert. Restore any previous Render settings if necessary. Code rollback does not restore stored data.

## Optional services and operations

- Google sign-in: set PUBLIC_ORIGIN to the exact HTTPS service origin, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to your own OAuth Web client credentials. Register the exact callback URL https://color-clash-v3-online.onrender.com/auth/google/callback. Keep consent configuration and credentials private. Google sign-in creates a separate account keyed by Google subject. Use Link Google to this account while signed in to link an existing access-key account. Two existing accounts are never automatically merged. The default is disabled.
- Recovery: in Account & friends save a private one-time recovery code somewhere offline. Redeem it with the same handle to rotate the access key. Old keys are revoked. Do not share access or recovery keys.
- Storage: set ACCOUNT_DB and SCORE_FILE to persistent disk paths. Back up before every deployment. Stop match traffic and run `node scripts/backup.mjs /path/to/new-backup-folder` with the existing environment variables. Test restoration on a separate instance before replacing existing data. The backup includes SQLite and score files. No external cloud service has been provisioned.
- Voice: optional TURN_URLS and TURN_SECRET must point at your own configured shared-secret relay. Test audio on two actual devices on different networks. Do not add relay credentials to the frontend.
- Moderation: create your own authenticated account first, save its access key, then set ADMIN_HANDLES to its lowercase handle. Never assign a handle that another player could register. Reports and bans are available in Community. Review reports manually.
- Scale: use one instance while rooms live in memory. The load script is local and never targets the public website. Distributed rooms, external databases and multi-region deployment require additional implementation.
- Android and Windows: install the PWA from the supported browser. A signed Android TWA release needs an Android SDK, signing key, verified site association and store account. A signed native Windows package needs a packaging tool and signing certificate. No such binaries are included. The Windows CMD launcher starts the local game.

The branch is for review. Do not merge before backing up existing storage and testing on a staging service. Merging may trigger automatic deployment. The existing website is unchanged until you choose to deploy.

## V200 rollout and restore
Keep the same primary public URL https://color-clash-v3-online.onrender.com/online. V60 was the current main when checked; the cumulative V200 draft includes the unmerged V100 changes. Review only the cumulative PR rather than merging both independently. Alternatively use source files from the new ZIP, excluding dist, generated offline pages, node_modules, credentials and databases. Check the Git diff before merging; Render may automatically deploy on main updates.

The V200 launcher is local-only and selects a free port, avoiding the V60 EADDRINUSE conflict. The Render service continues using npm start and the assigned PORT. Do not use npm run local on Render.

Back up `ACCOUNT_DB` and `SCORE_FILE` with the existing backup script. Test a restoration into a NEW directory:
```
node scripts/restore-check.mjs path/to/backup path/to/new-restore-test
```
Run this on a copy, never overwrite the running database. For a recurring backup, configure a host scheduler and encrypted offsite transfer with a private retention policy; this archive does not provision them. Keep a single instance until distributed room state is developed. Brackets are held in memory and expire after their scheduled time plus 24 hours; a server restart interrupts them. Schedule deployment outside active competitions.


## V200 optional recovery and operations
1. Back up the current account SQLite database and score JSON before changing versions. Keep the existing persistent paths; no destructive schema migration is required.
2. For single-instance casual room restart recovery, generate a 32-byte key privately with the command in .env.example; set ROOM_RECOVERY_KEY as a Render secret and ACCOUNT_DB to a persistent volume path. Do not commit or rotate the key without a recovery plan.
3. The recovery grace period is 2 minutes after server launch. Both original seats must reconnect with their current browser tickets. Ranked, bot-assisted, cup, bracket and quick games are excluded.
4. Use one server instance; do not scale multiple workers or replicas until shared room routing and database coordination are implemented. SERVER_REGION is a display label, not actual matchmaking routing.
5. Use scripts/backup.mjs with a new protected destination on a scheduler (e.g., nightly) and scripts/restore-check.mjs to verify a copy. Store backups off-host privately and configure retention; keep the encryption key separately. No scheduler or storage was provisioned by this update.
6. Test Google sign-in with your credentials and WebRTC with separate networks and optional TURN. Privacy page requires operator review and retention policy. Account deletion is irreversible for live data.
7. Test on a staging service first; do not merge until satisfied. Keep the same public URL and existing start command npm start. Native app signing, production monitoring/alerts and multi-region distribution are not included.

## V200.1 latency patch
Use the same Render service, npm ci --include=dev && npm run build as build command and npm start as start command. Keep the existing PORT and primary URL. Browser sockets now try WebSocket first and fall back to polling; the live room's status shows ping and actual connection transport. Password hashing runs off the JavaScript event loop with bounded concurrency. The server still validates every turn and writes enabled room recovery checkpoints immediately. Do not disable passwords, checkpoint encryption or turn validation to reduce latency.
If the service is on Render Free, after 15 idle minutes it may spin down; wake-up can take roughly a minute. That is hosting startup delay, separate from in-match latency. See https://render.com/docs/free. A warm service, stable network and sufficient CPU are still needed. No hosting plan or live deploy was changed.

## Final release staging
Use `npm ci --include=dev && npm run build` as Render build command and `npm start` as start command. Keep the existing service URL and all environment variables. The additive tables `durable_state` and `scheduled_events` are created with IF NOT EXISTS on startup, without altering existing account tables. Use an authorized persistent SQLite disk and verify backups before upgrading. The party queue is intentionally single-instance and in memory. Set ADMIN_HANDLES only to verified, pre-existing owner account handles; the event scheduler appears in the Community hub. No production credentials are bundled. Do not merge or deploy the draft before staging, physical-device QA and review of FINAL-AUDIT.md.
