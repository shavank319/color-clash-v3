# Color Clash — Beta Fix 05: Animation, sound and visual polish
Based on Beta Fix 04. Build date: 2026-12-28. Package version remains 400.1.0.

## Changes
- Added presentation metadata for real committed mode powers (Rush, Twin, Energy, Crown, Reality, Fusion, Team Relay, Color Shift and Mystery Storm), with distinct effects, labels and sound cues. Powers still use the existing authoritative rules; no new deck or mode added.
- Card flight effects are keyed by match and event ID to avoid restarting on repeated snapshots. Dimension Flip has a distinctive reveal. Victory, defeat, shared-device results and spectator results use separate presentations; defeats no longer launch winner confetti.
- Graphics quality caps particles, draw flights and confetti. Low/reduced-motion disables these effects. Medium uses at most 6 rays/2 draw flights/10 confetti, high 10/4/20, ultra 16/6/32; an ordinary played card may animate in addition to draw flights. Compact mobile and landscape styles reduce visual clutter.
- Improved the original procedural soundtrack arrangements for 19 modes, including a distinct shadow arrangement. Introduced nine power sound cues; no third-party music or samples. Music generation yields cooperatively and cancels obsolete work, with a four-track cache. Bounded sound voices, voice-chat ducking, and mute/visibility settings reduce unwanted audio; duplicate committed sound events and timer alerts are suppressed.
- Preserved previous Beta fixes, accounts, modes, 15-second default timer, communication, routes, existing production URL, and data formats. No database migration or live deployment required.

## Validation
- npm test: 96 passed, 0 failed, 0 skipped; includes existing multiplayer/account/communication tests.
- Targeted audio/presentation: 7 passed, 0 failed; four new tests check actual mode metadata, reduced-motion/graphics budgets, deterministic audio and cancellable rendering. 
- Vite production build: passed, 516 ms. SSR UI smoke passed, including defeat and fusion rendering. Offline HTML build passed, 420 ms.
- Initial synchronous soundtrack benchmark on this development host: 19 tracks, median cold render 40.43 ms, max 105.96 ms, mean cached lookup 0.0016 ms. This measured the synchronous renderer before cooperative playback scheduling, not browser FPS or final audio startup latency.
- Logs: reports/beta5. Tests: tests/beta05.test.js and render-smoke.mjs.

## Limitations
No direct browser rendering or physical mobile/PC visual, FPS, speaker or headphone tests performed in this environment. Actual animation quality, audio mix, real-device throughput and WebRTC audio need manual testing. Existing external service limitations from previous builds remain. No GitHub or production changes made.

## Manual check
1. Extract this package into a new folder, retain your previous build and actual account data, then run Start-Color-Clash.cmd.
2. Play a local Classic and Dimension Flip match, then try Fusion, Energy and other power modes; check that action and audio match what actually happened.
3. Compare win/lose results. Check graphics Low/Medium/High/Ultra and reduced motion. Try portrait and landscape on a phone.
4. Change mode and sound settings rapidly; verify audio stops when muted, changes track properly, and no repeated sound after reconnection.
5. Use your previous LAN testing procedure from Beta 03; voice needs localhost or HTTPS. Next recommended stage: final performance, security and release verification.
