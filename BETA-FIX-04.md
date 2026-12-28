# Color Clash — Beta Fix 04: Accounts, chat and voice
Based on Beta Fix 03. Build date: 2026-12-28. Package version remains 400.1.0.

## Changes
- Account blocking now filters room chat, reactions, voice rosters and voice signaling in both directions, including a block made from another signed-in device. Blocked accounts cannot create new peer connections through the signaling service. The official client drops an existing blocked voice peer when its roster changes. Unblocking does not automatically restart a previously closed media connection; rejoin voice if desired.
- Added stable, nonsecret communication seat IDs, kept through reconnect/checkpoint recovery. Local hide/mute and individual volume settings follow the same opponent seat across a reconnect; locally hidden reactions are suppressed.
- Added accessible in-match voice settings, participant controls even without joining voice, host pause/restore text-chat controls in casual matches, account block and report buttons for signed-in players, and visible HTTPS/microphone availability guidance. Guests can hide/mute other seats locally. Local hide is temporary for the current room component; account block is persistent. Registered-player labels identify recipients without exposing private keys.
- Chat gives delivery feedback, prevents repeated send while an acknowledgment is pending, suppresses duplicate message IDs, and preserves a draft if delivery is unconfirmed.
- Push-to-talk rejoins with microphone already muted; no audio until the user unmutes/holds to talk. Stale peer callbacks and invalid volume values handled; old peer connections closed on replacement.
- Account UI handles invalid/rotated keys, stale authentication callbacks, reconnects and repeated registration/recovery clicks. One-time recovery atomically rotates keys, preserves progress and invalidates old devices. No new account database schema or production configuration required.
- No mode, route, timer, previous multiplayer fix or existing user data removed.

## Verification
- Full npm test: 92/92 passed, 0 failures, 0 skipped. Includes local LAN runner test from Beta 03.
- New integration tests (2/2) cover a running multiplayer match, two registered players and an independent guest/spectator, account blocking from another signed-in device, bidirectional signaling rejection, chat/reaction delivery, host moderation, report deduplication, unblocking and stable seat ID after recovery; one-time recovery preserves XP/streak and invalidates both old signed-in connections.
- Existing communication tests (5/5) passed, including player-only chat, voice opt-in, rejection of stale or video signals, simulated browser microphones, peer offer/answer/ICE exchange, mute and microphone cancellation, and in-match communication.
- Vite production build passed (583 ms); SSR UI smoke passed; offline standalone built (394 ms).
- See reports/beta4/*.log and tests/beta04.test.js. All tests used local, temporary test accounts; no production or GitHub writes.

## Limitations
- Browser binary unavailable in this environment. Direct visual testing and actual microphone/audio playback between physical devices not performed. The WebRTC test uses simulated browser media/peer objects over live local Socket.IO clients; it does not prove media quality, latency or relay traversal.
- Real voice on phones requires a secure HTTPS origin, microphone permission and working WebRTC. Localhost on a PC can use voice; a plain LAN HTTP phone URL supports text chat but not microphone access. Different networks may need a configured TURN relay (TURN_URLS / TURN_SECRET). No external TURN provider or production Google OAuth tested/configured.
- Media is peer-to-peer, not routed through this game server. The official client closes blocked peer connections; the server cannot directly terminate a malicious client's already established external media transport. No audio recording, automated moderation, or public-review guarantee. Reports require a configured administrator to review. Guests can locally mute/hide but cannot submit persistent account reports without signing in.
- No live deployment changes.

## Manual testing checklist
1. Extract into a fresh folder; run Start-Color-Clash.cmd. Open 2 independent browser profiles (or separate browsers) on localhost. Create guest room, join and start a match. Chat and quick reactions must work in both directions.
2. For accounts, use temporary test handles; save only your own private key. Add a mutual friend. Test sign-in with key, daily reward, one-time recovery (old keys stop working), and progress preservation. Never test deletion on your real account.
3. In a casual match, use Chat to pause another player's text chat as host and then re-enable it. Hide/mute a seat, refresh the other player's browser while reconnectable, and check that local hide remains active on the observer's screen. Signed-in players can block or report another registered player.
4. On localhost or a separately approved HTTPS test deployment, both players open Voice call and select Join voice call, accept microphone permission, use headphones, test speech both ways, per-player volume, mute/unmute, push-to-talk, leave voice, network reconnect (must rejoin manually). Do not use real account credentials over plain HTTP LAN. Test phone-to-PC voice on HTTPS, not on the live website unless you explicitly deploy.
5. Continue Beta 05: animation, audio and visual polish.
