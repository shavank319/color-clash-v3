# COLOR CLASH 400.1.1 — Beta Fix 09 release guide

**Local release candidate, not deployed.** Existing live URL:
https://color-clash-v3-online.onrender.com/online
Repository: https://github.com/shavank319/color-clash-v3

This guide supersedes historical version-specific deployment instructions in DEPLOY.md.
Do not create a replacement production service, change its URL, upload secrets, or overwrite the account database.

## 1. Local acceptance on Windows
Extract to a fresh folder. Open Color-Clash, where package.json and package-lock.json are located.
Double-click Start-Color-Clash.cmd, or use PowerShell from this folder:
```powershell
npm ci --include=dev
npm run build
npm run local
```
Use the printed localhost address. Node 24.24.0 and npm 11.21.3 were tested on Linux; Windows must be retested.
For clean local build verification: `npm run test:ui` and `node scripts/release-check.mjs`. Full tests must be run against disposable storage: in PowerShell set `$env:ACCOUNT_DB = ':memory:'` and `$env:SCORE_FILE = ''` before `npm test`; then remove these temporary environment overrides before playing with a persistent local database.
Do not point test scripts at production data. The release-check script starts a loopback server with an in-memory account DB.

## 2. Back up existing production data BEFORE upgrading
Record the existing Render deployment ID, branch, build/start commands, health path, environment variable names, disk mount and exact ACCOUNT_DB/SCORE_FILE paths. Never paste actual secrets into chat or Git.
Confirm persistent storage. If no persistent disk or external storage exists, do not redeploy until you have safely exported the existing data, because ephemeral files can be lost.
Schedule downtime and stop match/account activity for a consistent snapshot. A disk is only available at runtime — not during Render's build or pre-deploy command.
From the running service's authorized shell, if available, with the existing ACCOUNT_DB and SCORE_FILE environment variables:
```sh
node scripts/backup.mjs /var/data/backups/cc-release-backup
```
Use a new folder on your actual mounted disk (the example assumes /var/data). If currently live code lacks this newer script, use its existing backup script before changing code; verify its output with the newer restore-check using --legacy in an isolated environment. Never update service code merely to obtain a backup script before securing current data.
Copy the backup to a private off-host location, not GitHub or public storage. Keep the original room recovery key and OAuth settings securely and separately. Verify the backup on an isolated machine, using a new folder:
```sh
node scripts/restore-check.mjs path/to/backup path/to/new-restore-test
```
For old backups without a manifest, append `--legacy` (structural checks only). New backups have SHA-256 file checksums, SQLite integrity verification, JSON leaderboard validation and restrictive POSIX file modes; no overwrite of an existing backup or restore folder. Checksums detect accidental corruption, not intentional edits by someone with write access. Backups are not encrypted by this tool and must be protected by the operator. A successful check is NOT permission to replace production data. Keep backup and key separately.

## 3. Prepare a GitHub pull request (no production changes)
Clone the existing repository into a new folder:
```powershell
cd $HOME\Downloads
git clone https://github.com/shavank319/color-clash-v3.git Color-Clash-Release-Review
cd Color-Clash-Release-Review
git switch -c upgrade/color-clash-beta09
```
From the extracted Color-Clash release folder, run:
```powershell
node scripts/prepare-release.mjs "$HOME\Downloads\Color-Clash-Release-Review"
```
The script checks a clean clone, matching origin and an upgrade branch, copies only source/config/docs, and does not commit, push, merge, deploy, delete files or include generated builds or database files. Review old tracked files, because they are not automatically deleted. Review any existing custom changes rather than replacing them blindly.
From the clone:
```powershell
git status
git diff --stat
git diff
git add .
git diff --cached --stat
git commit -m "Color Clash Beta Fix 09 release candidate"
git push -u origin upgrade/color-clash-beta09
```
Open https://github.com/shavank319/color-clash-v3/compare/main...upgrade/color-clash-beta09 and create a pull request with base main. **Do not merge before staging and backup verification.** Merging may trigger automatic deployment.

## 4. Render staging
Create a separate staging service from the review branch or use a service preview if your plan supports it. Do not use production account paths, credentials, or recovery keys on staging. Use disposable accounts and a separate storage location.
Review these settings:

| Setting | Recommended value |
|---|---|
| Runtime | Node (24.24.0 tested locally) |
| Root directory | Repository root; leave blank |
| Build command | npm ci --include=dev && npm run build |
| Start command | npm start |
| HEALTH check | /ready (new in 400.1.1) |
| Port | Render's assigned PORT; do not hardcode |
| Instances | One |
| VITE_SOCKET_URL | Unset for same-origin hosting |
| LOCAL_ONLY | Unset (Render needs 0.0.0.0) |

Preserve existing production settings; do not change CLIENT_ORIGIN or PUBLIC_ORIGIN blindly. For staging only, set CLIENT_ORIGIN/PUBLIC_ORIGIN if needed to the exact staging origin; leave Google disabled unless you have a separate authorized staging OAuth client. Persistent paths must be separate from production. The /health endpoint remains compatible, /ready checks static build files and SQLite, and /health/details shows the runtime version.
Official docs: https://render.com/docs/health-checks , https://render.com/docs/disks , https://render.com/docs/web-services , https://render.com/docs/rollbacks

## 5. Acceptance gate
- [ ] Staging /ready returns HTTP 200 and version 400.1.1; /health returns OK.
- [ ] Open staging on PC and phone; select player count then scroll-select mode; inspect power guide, card navigation, landscape swipe, audio and animations.
- [ ] Join the same room on separate networks using two independent browser profiles; play and draw, timer expiry, disconnect/rejoin and rematch.
- [ ] Verify guest and disposable account progress persists after restart on staging storage.
- [ ] Test chat, mute, reporting and optional voice on HTTPS with actual microphones; relay settings if required.
- [ ] Test all 19 modes and pass-and-play. Check PWA reload/offline on actual devices.
- [ ] Confirm independent feedback, data restore rehearsal and prior deploy ID.
- [ ] Review the PR and explicitly authorize production release.
No physical-device or live Render checks were performed by this task.

## 6. Release only after approval
Use the existing Render service (same URL, existing persistent database and environment). If auto-deploy is enabled, merging starts deployment. Schedule a maintenance window; active calls or matches may end.
Once merged and deployed, inspect logs and /ready, confirm version, test room joining and account access. Reload old browser tabs (without clearing account keys or local storage). Keep a previous working revision available.

## 7. Rollback
If the new release fails, use the previous successful Render deploy's rollback option (if available), or revert the merge and redeploy the old commit. Review changed settings including start command, health path and secrets; restore compatible values deliberately, not blindly. Rollback restores code/configuration, NOT the persistent data disk. If data repair is needed, stop writes, preserve a fresh copy of the current state, verify both backups privately, and restore only with explicit operator approval. Restoring an older backup can lose newer progress. Never run restore-check against a live database path. Test the old version with a separate restored copy before reopening traffic.
