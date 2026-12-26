# GitHub and Render
Branch: upgrade/color-clash-v300 (based on V200.1 release branch).
Never commit .env, .sqlite, score files, access keys, node_modules or generated dist/offline files. Source, tests, docs and lockfile are tracked. Review a cumulative draft PR against main. Do not merge until production migration backup and staging checks are complete.
Windows: extract ZIP, run Start-Color-Clash.cmd or manually npm ci --include=dev, npm run build, npm run local.
Render configuration when approved: build npm ci --include=dev && npm run build; start npm start. Keep current URL and persistent disk. Do not replace it with a new service by accident. Review DEPLOY.md for existing environment settings and backup instructions.
