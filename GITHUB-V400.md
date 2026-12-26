# V400 development delivery
Branch: upgrade/color-clash-v400, based on V300 1234e480e58e15d76ee26c538659a816aca6fc10.
Do not merge or deploy until independently reviewed and staged against a backup. Keep current Render service URL, disk, ACCOUNT_DB, SCORE_FILE, TURN and recovery keys, and existing environment. Render build: npm ci --include=dev && npm run build. Start: npm start. Windows: extract, Start-Color-Clash.cmd or npm ci --include=dev; npm run build; npm run local. Commit only source and docs, not SQLite, local storage, generated offline HTML or dist.
