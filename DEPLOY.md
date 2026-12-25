# Update the existing V3 service

Use the current Render web service for color-clash-v3-online.onrender.com. Keep the same repository and main branch. Use one instance. Deploy the same revision to the old -uapq alias if you still maintain it. Its online page forwards to the primary service. Do not create a second service. A deploy ends active matches and calls. Schedule it between games.

## Before merging

1. In Render, note the last successful deployment and current settings. The first start adds a streak column to the SQLite users table. Back up any stored scores or account data before redeploying. Review the pull request for any V3 custom changes you want to preserve. This release uses its own account keys. It does not migrate Firebase accounts or old rankings.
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

Merge the reviewed branch into main. If automatic deployment is off, use Manual Deploy and Deploy latest commit on the existing service. Wait for Live, then open https://color-clash-v3-online.onrender.com/health and check for OK. Verify V20 at the game URL in a private window. If an older installed app remains open, close all its tabs and reopen it. Do not clear local storage without saving your account key.

Invite a second player over HTTPS. Check the timer, play and draw, and use Chat and Voice call above the hand. Verify both microphones, mute, leave, reconnect, and rematch. Test on separate networks. Inspect each mode. To roll back, revert the merged pull request on GitHub and deploy the revert. Restore any previous Render settings if necessary. Code rollback does not restore stored data.
