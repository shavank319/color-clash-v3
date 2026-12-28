# Color Clash — Beta Fix 09 release candidate (400.1.1)
Final integration cycle based on verified V400. Nineteen original Color Clash game modes, accounts, 15-second default timer, room creation and joins, Dimension Flip outward faces and unlimited hand size, chat and opt-in voice preserved.

## Final completion changes
- SQLite-backed party membership, invitations and bounded party chat, rival-party and rival-clan team matchmaking.
- Durable single-elimination brackets; an interrupted bracket match restarts as a rematch (not an exact game recovery).
- Administrator-scheduled event windows, event history and authoritative reward claims.
- Guided, actual engine exercises for all 19 modes, and distinct original procedural loops generated only when music is enabled.
- Periodic private-message cleanup and minor mobile layout/focus improvements.
- Read FINAL-AUDIT.md and reports/final before considering deployment. This is a development candidate, not a certification of every roadmap feature.

## What changed in V400
- Parties, UTC event missions, club roles, friends leaderboard, mode practice and three original tracks. See CHANGELOG-V400.md, PROGRESS-V400.md and TEST-REPORT-V400.md.

## Retained V300 changes
- 19 selectable modes (nine new original variants and the existing Battle Royale upgraded); Classic still defaults to 15 seconds.
- Five AI levels and eight named personalities, with opponent scoring based on public information.
- Responsive design polish and a 240-entry procedural cosmetic catalog. Local progression and account-owned purchases are separate.
- Account collection ownership/equipping checks, new reactions and nine competitive rank tiers.
- Read PROGRESS-V300.md, CHANGELOG-V300.md, TEST-REPORT-V300.md and LIMITATIONS-V300.md before considering deployment.

## Local setup
Extract the whole ZIP to a new folder. Install Node.js 24 or 26. Double-click Start-Color-Clash.cmd on Windows. It installs dev dependencies, builds and selects an unused local port from 3012–3031. Open the URL printed in the terminal. It does not kill your existing server.
On other platforms: run npm ci --include=dev, npm run build, npm run local. Use the printed port. To start the deployable server, use npm start.

## Retained V200.1 performance improvements
- WebSocket-first with polling fallback, asynchronous rate-limited password hashing, one shared public view per turn, batched secure shuffle and less repeated hand calculation; durable checkpoints remain immediate. See PERFORMANCE.md and FEATURE-INVENTORY.md.

## Retained V200.1 features
- Pulse Arena, adaptive AI, nine-stage solo campaign and interactive tutorial.
- Custom rules (Classic stack, starting cards, timer, draw count, catch penalty) and optional continuation with bots in casual online rooms.
- Authenticated ranked 2v2 and separate team leaderboard.
- Scheduled 4/8/16/32-player single-elimination bracket (both opponents must be connected and outside rooms), server-confirmed match result.
- Account-scoped server replay timeline and mode statistics.
- Mutual-friend private messages; separate global and club chat.
- Explicit device preference sync and synchronized equipped earned cosmetic. Optional Google account linking.
- Holographic animated skin, original procedural action effects, Hindi tutorial and spoken announcements.
- Backup and isolated restore check, moderation diagnostics and capacity limits.

- Password-protected rooms, host controls, optional encrypted casual room recovery, local match resume.
- Account export and confirmed deletion, push-to-talk and per-player volume, color symbols, data saver, free seasonal reward tiers, new earned skins, Elo placements and help/bug reporting.

## Verification and deployment
Read FEATURES.md and TEST_RESULTS.txt before deployment. Existing earlier roadmap coverage in FEATURES-V21-V60.md and FEATURES-V61-V100.md. Read DEPLOY.md for the existing Render service. This archive does not deploy the live service. Review the V400 draft pull request and test on a staging checkout before merging.

The QR encoder in server/qr is vendored from qrcode-terminal with notices. Existing original music retained. No paid random rewards or real-money purchases.


For the current release, use RELEASE-GUIDE.md before uploading or deploying. Historical guides below are retained for context.
