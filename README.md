# Color Clash 3.0

## Windows
Extract the whole ZIP to a writable folder. Double-click Start-Color-Clash.cmd. The first run needs Node.js 24 or newer, npm and internet access. It installs dependencies, builds the game and starts both parts at http://localhost:3001. Keep the console open. Ctrl+C stops the game. Close older servers on 3001 before starting. If the browser does not open, enter the address manually.

For other systems run npm ci and then npm run play from the extracted folder. For development run npm run dev and npm run server in separate terminals. To test run npm test, npm run test:ui and npm run lint.

## Play
Classic keeps the 15-second limit. Blitz uses 10 seconds. Custom lets you choose 5, 7 or 9 cards and 10, 15, 30 or 60 seconds. Practice has no time limit. Teams uses alternating seats A/B/A/B, with the first empty hand winning for their team. AI players use the ordinary strategy. Tournament continues with Next round until a player wins twice. These variants are local. Online uses Classic.

Choose Quick match & ranked to enter a casual or ranked two-player queue. Two players must choose the same queue. Private rooms accept 2–10 players. Copy the invitation link to share. Guests without a saved name enter one and click Join room. Anyone with the private room code can watch public cards and counts. Reactions are limited to one per 1.2 seconds. All players vote to rematch. A lost connection reserves the player's seat for 30 seconds in the same tab. The clock continues. Leaving explicitly or exceeding that window ends the match. Ranked forfeits count as losses. A server restart ends all rooms.

## Profile and privacy
Solo and online finishes earn 60 XP for wins and 15 for losses. Browser storage holds 12 recent results per name, achievements and levels (200 XP each). Level 2 unlocks Sunset and level 3 gold card backs in Settings. Ranked points start at 1,000 and change by 16 per win or loss. They use a browser-generated identity. Clearing browser storage loses access. These are casual guest profiles with no verified accounts or cross-device sync. Use a nickname. The original Firebase local-match leaderboard remains separate from server rankings and needs its own database rules review.

## Deployment
Use a single persistent Node service with WebSocket support. Build with npm ci && npm run build and start with npm start. Set CLIENT_ORIGIN to your exact public HTTPS origin without a trailing slash. For multiple allowed origins use commas. Set SCORE_FILE to a writable absolute path on persistent storage, e.g. /data/scores.json. That file and its .ranked companion hold the rankings and should stay private. Without this variable rankings reset on restart. The Windows launcher sets it locally. Health endpoint is /health. Keep the service on one instance since rooms and queues are in memory.

For a separate Vercel frontend set VITE_SOCKET_URL to the backend HTTPS origin before building and add the frontend to CLIENT_ORIGIN on the backend. A static deployment alone cannot host the live server. Localhost links only work on your own computer. To test locally use an incognito window for a second identity.

Offline local play is available after the production service worker caches the game on HTTPS or localhost. Online rooms and leaderboard updates require connectivity. Install from Settings or the browser's install menu. On iPhone use Share then Add to Home Screen. Close older tabs when updating. Fullscreen and vibration vary by device. No live deployment was made.
