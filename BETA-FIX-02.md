# Color Clash — Beta Fix 02: Gameplay and AI
Build date: 2026-12-28. Based on Beta Fix 01. Package version remains 400.1.0.

## Changes
- Chaos reverse-counter tracking resets when each attack is resolved or a new attack starts.
- Hardcore turn-expiry feedback reports the total actual cards drawn.
- Special-card feedback includes public targets and amounts for Shadow, Surge, Blast, Nova, Mystery and Fusion.
- Power help describes Pulse Arena stacking and the Chaos reverse-counter rule.
- Advanced bots score decisions using their own hand and public information, including visible opposite sides in Dimension Flip. They consider threats, team coordination and follow-up moves; eliminated seats are excluded.
- Local team selection retains eight-player games; all human winning teammates receive leaderboard credit; team victory text names the team.
- Windows launcher detects missing project files and falls back to npm install --include=dev when a lockfile is missing. With the included lockfile it still uses npm ci --include=dev.
- All existing 19 modes and the 15-second default timer remain.

## Verification
- 88/88 automated regression tests passed (0 failures, 0 skipped).
- Deterministic gameplay simulation: 285/285 matches ended, 15 per mode, 23,577 total turns; maximum 646 turns. Five AI difficulties; varying player counts. Invariants checked including cards, wins, eliminations and turns.
- Production Vite build succeeded (reported build time 554 ms in this environment).
- SSR UI smoke checks passed.
- Standalone offline build succeeded.
- Raw output: reports/beta2/*.log. Simulation: node scripts/gameplay-qa.mjs.

## Limitations and next steps
Simulated matches and automated tests do not establish perfect balance or prove every possible rule interaction. Physical phone/PC multiplayer, hands-on visual and audio checks, real network conditions and the Windows launcher itself still need testing. No production deployment, GitHub write, or original website changes were performed. Continue with Beta 03: device-to-device multiplayer/reconnection and network testing.
