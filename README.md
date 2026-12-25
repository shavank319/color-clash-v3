# Color Clash V60 — release candidate

Built from the V20 Color Clash source. See START-HERE.md for launching and DEPLOY.md for deployment. FEATURES.md tracks the V21–V60 roadmap and remaining limitations. TEST_RESULTS.txt records verification.

## Play and edit

- Windows: extract the ZIP and run Start-Color-Clash.cmd with Node.js 24 or 26 installed.
- Other platforms: npm ci --include=dev, npm run build, npm start. Open http://localhost:3012.
- Offline: open Color-Clash-V60-Offline.html in a modern browser.
- Original online URL: https://color-clash-v3-online.onrender.com/online. This release does not change that live service.
- npm test, npm run test:ui, npm run lint, node scripts/load-test.mjs. Rebuild standalone pages using node standalone.mjs.

## Gameplay

Original Classic, Dimension Flip, Chaos and Survival remain. Select player count first in the local menu. Dimension Flip displays opponents' outward faces while hiding inner faces, previews a legal Flip and has no hand-size elimination. New modes include Speed Clash, Team Battle, Mystery Cards, Hardcore and Battle Royale. The default turn lasts 15 seconds, with an explicit 5-second Speed Clash exception. Local Custom and casual online room settings permit different timers and initial hands. Team Battle alternates seats, and online supports 4 or 6 players. Private cups remain available for non-team modes.

Online includes optional accounts, friends, room codes, public room discovery, private and public cups, reconnect tickets, text chat, opt-in voice, reaction controls and rankings. The Community hub contains missions, earned coins, cosmetics, search, club membership, weekly club standings, chat, reports, blocks and account history. Campaign and local replays remain device-local. Browser-based install support is retained. No real-money purchases.

Server gameplay is authoritative. Do not deploy without checking the documented security and operational limits. The QR encoder in server/qr is the vendored QRCode implementation from qrcode-terminal; notices are included. Existing original audio is retained.
