# Color Clash V20

Start with START-HERE.md. This is a separate development build based on the Render-ready Color Clash V3. No live service or repository was changed.

## Changes in order

- V4. Classic retains the existing color and symbol matching game. Dimension Flip turns all hands and both piles over. Shadow brings +3 and Eclipse, which gives an extra turn. Chaos allows any draw attack on a stack, a one-time Reverse counter per seat, +5, +8 and exchanges with the next seat. Collect at 18 and you're out. Survival uses +2, +3 and +4 attacks. At 12 cards you are eliminated. Clearing your hand sends +4 to all rivals and refills yours to three. Only the last player wins. The three variants guarantee a matching opening move for seat one. Playing a final card wins before a swap. Timed out players take the stack.
- V5. New four-deck selector, collapsing player settings, adaptive colors, animated flips and attack effects. Original local play, pass-and-play, AI showdown, Practice, Tournament and Custom remain. Blitz lasts five seconds. Teams supports alternating seats at 2v2, 3v3 or 4v4. Either teammate finishing wins for the team. AI styles are heuristics.
- V6. Three original instrumental loops and three short effects for flipping, impacts and countdown. Music starts disabled. Light, shadow and attacks change the sound. The existing short V3 effects remain. Seven additional table palettes are available.
- V7. The four main decks work in online rooms and separate matchmaking queues. In the online lobby, custom rooms allow 5, 7 or 9 starting cards and optional timers. Quick and ranked use 15 seconds. Rooms are unlisted by default. Anyone with a code can join or watch. QR and WhatsApp invitations, preset chat and readiness toggles supplement host start, spectator privacy and rematch voting. Players start ready. A missing player gets 30 seconds to return. In casual play a bot covers after 3.5 seconds on that seat. After the grace period the match stops. Ranked disconnects can forfeit. A server restart clears rooms.
- V8. Optional SQLite accounts use a private access key stored locally, hashed on the server. Use HTTPS. Copy the key and keep it safe. There is no email recovery, key rotation or session revocation. A guest nickname is not verified identity. Friends become mutual after acceptance. Refresh to see requests. Send room invites separately. Browser avatars and local replays stay on this device.
- V9. Ranked duels start at 1000 and move 16 points. Guest rankings use a browser identity. Registered players have server-side online XP, wins and a daily 20 XP claim. Local profile XP is separate and includes solo play, achievements, streaks, 3-win daily and 10-win monthly rewards, frames and cosmetic unlocks. Replays contain the last 100 public events in up to 12 games, without hidden hands. Local rankings now use browser storage. Earlier Firebase leaderboards are not imported.
- V10. Removed unused Firebase client from this build. Precached audio and assets for offline local play after an initial successful online load. Added engine, server and markup tests. See TEST_RESULTS.txt.

- V11.2. Player-only text chat, unread counts, per-player hiding, opt-in voice calls, mute and leave controls, direct voice signaling and optional TURN. Static JS and CSS files are precompressed at build time. The server negotiates gzip, and retains plain files for clients that need them. Audio effects reuse player instances. The game avoids parsing the same profile history repeatedly and suppresses move logging unless DEBUG_GAME=1.

## Verification

Run npm run build, npm run test:ui and npm test. Run node standalone.mjs to rebuild the four offline HTML shortcuts after changing local gameplay. The editable entry points are src/App.jsx for local play, src/online/OnlineLobby.jsx for online play and server/index.js for multiplayer. See tests/comms.test.js for call and chat coverage.

Before deployment, use two devices on separate networks. Verify two-way sound, deny and re-allow microphone access, mute one caller, close the panel, start a match, disconnect and reconnect. Confirm the microphone indicator turns off on leave. Check text chat with the microphone denied. Test a spectator tab and a second room for isolation.

## Scope and limits

This is a playable candidate for testing with friends. It has no production identity verification, distributed room storage, full anti-cheat, automatic cloud sync of local cosmetics or full video replay. Team, tournament and practice presets are local. Table environments are color themes. The game uses the existing circular turn clock. Browser rendering, mobile gestures, audio balance, offline installation and live Render deployment need device checks.

The QR encoder in server/qr comes from qrcode-terminal's vendored QRCode implementation. License notices are included. The new audio was generated with Sound.

## V20 · Reading the table in Dimension Flip

In the main game choose a player count and then Dimension Flip. The starting player has a playable ↻.

Each opponent shows the face pointing toward you. Light play exposes Shadow backs and vice versa. The corner badge on each of your cards shows its other face. Use Expand all to see longer rows. Scroll the rows or your hand to reach every card.

When you can play a Flip, choose a preview above the rows. For example, if it turns into a blue 6, look at the next opponent's blue cards, sixes and legal wilds. A count of 0 / 5 means no match among their five cards. A count of 1 / 1 means they could go out immediately. Later seats may face a different discard by the time they play. The preview spends no card. Play the corresponding ↻ in your hand to commit. The turn clock continues.

Only seated players see these backs. Spectators get counts. In pass-and-play, hand over the device at the privacy screen. There is no hand-size elimination in Dimension Flip. The discard recycles first. If every spare card is held, another double-sided deck enters play. Chaos and Survival retain their knockout rules.

## V20 release

See START-HERE.md for private cups, mutual friend invitations, streaks, skins, voice and app shortcuts. The built-in cup is a multi-round points race for a fixed table of 2–10 players. Rankings and accounts need persistent storage to survive redeployment. Voice uses peer-to-peer WebRTC and can require a TURN relay on restrictive networks.
