# Start Color Clash Final
1. Extract the ZIP into a new folder. Keep V100 and your existing account key as backup.
2. Double-click Start-Color-Clash.cmd. The launcher chooses port 3012 or the next free port (up to 3031). Wait for the build and follow the exact URL printed in the terminal. No need to stop the older game.
3. For offline play, open Color-Clash-Final-Offline.html. It includes local game modes and campaign. Server features require the Node server.
4. For online play on separate devices, deploy one service using DEPLOY.md. The local launcher is bound to loopback for safety. It is not a public server.
5. Select player count followed by deck. Try Pulse Arena: a matching Pulse gives an extra turn, Shield clears the attack. Select Casual Classic custom rules in room settings, or local Custom mode.
6. Online: create a room or join with code. For casual matches enable bot continuation before starting if desired. No reward for a permanent bot-assisted match.
7. For 2v2, choose Team Battle then Ranked 2v2. In the community hub sign in, review account statistics, recent replays, send a private message to a mutual friend or equip a purchased cosmetic.
8. In the scheduled competition panel create a 4, 8, 16 or 32-player bracket. Share the code. All signed-in players join, host starts at the scheduled time, then each pair selects Play my match. After winning, leave the room before playing the final.
9. Optional Google linkage and device preferences are under Account & friends. Settings include holographic cards and English/Hindi tutorials and announcements.
10. Try password rooms, host controls, local resume, color symbols, PTT and privacy export. Never delete your real account for a test.
11. Read TEST_RESULTS and FEATURES for limitations. Test on separate devices before public release.

## Beta 03 — Phone and PC on the same Wi-Fi
See BETA-FIX-03.md for the new opt-in LAN test, results and limitations. In PowerShell run npm ci --include=dev, npm run build, then npm run local:lan. Keep the terminal open and use the printed LAN URL on your phone. Use only a trusted private network and guest names; do not expose this HTTP server publicly.

## Beta 04 — Chat and voice
See BETA-FIX-04.md for account, room-chat and microphone test instructions. Voice is opt-in and requires HTTPS or localhost; account-block and report controls are available for registered players. LAN HTTP supports chat but not mobile microphone use.

## Beta 05 — Visual effects and audio
See BETA-FIX-05.md for power effects, graphics quality, original music, audio feedback, win/lose presentation and actual test results. Use the same launcher and check the new effects on PC and mobile before deployment.

## Beta 06 — Speed and server performance
See BETA-FIX-06.md for local benchmark results, optimized downloads, conditional match synchronization, and hosting limitations. Use the same launcher, and keep the existing database and accounts backed up. No deployment or repository update has been performed.

## Beta 07 — Account security and anti-cheat
See BETA-FIX-07.md. The current client and server must be upgraded together; reload any old tabs before playing. Match/turn/event IDs are mandatory for server gameplay actions, and room/account attempts have bounded rate limits. Keep your previous database and recovery keys backed up. No production or GitHub changes were made.

## Beta 08 — Gameplay balancing and mobile hands
See BETA-FIX-08.md for the complete results. Large hands now have paging, playable-first sorting and a Find playable shortcut. Rematches rotate the nominal first seat, and strategic bots account for more mode-specific effects. Test the mobile landscape swipe and tap controls on your actual phone; physical-device testing was not available here.

## Beta 09 — Release preparation
Open RELEASE-GUIDE.md for local testing, safe GitHub upload, Render staging, backups and rollback. The build version is 400.1.1. Production is unchanged. Do not merge until the acceptance checklist is complete.
