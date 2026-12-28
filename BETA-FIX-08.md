# Beta Fix 08 — Gameplay, AI and mobile hand navigation

## Changes
- Kept the 19 named modes, Custom mode, original room routes, account data formats, voice/chat, and the 15-second Classic default. No mode or card was removed and no hand cap was introduced.
- Each rematch rotates the nominal starting seat. Actual first turn still respects the opening card's effect. Reserved matching power cards in Dimension Flip, Survival and Chaos follow that seat. Existing saves without starter metadata use seat zero as the fallback.
- Strategic AI uses actual legal follow-up cards (including Color Lock), recognizes extra turns from attacks in duels, reverse, bonus plays and predictable mystery effects, weighs wild conservation and threats, and excludes allies from the adaptive threat check. Uses its own active hand, public opponents' outward faces in Dimension Flip, opponent hand sizes and public table information. Does not peek at hidden opponent faces or future draws.
- Large hands now display 12 cards per page, with previous/next controls, playable-first sorting and Find playable shortcut. All cards remain in the game. Landscape phones scroll horizontally on touch without drag capture; tap to play. Portrait and mouse drag remain available.
- Short phone layouts no longer pin an oversized hand panel; landscape status and Flip preview span the table width. Quick reactions scroll horizontally. Team win announcements and eliminated or spectator call/catch controls handle the seat correctly. Updated help text for timers, attacks and crowned-color rules.

## Actual validation
- 105/105 automated regression tests passed, no failures/skips. Includes independent Socket.IO sessions, server-authoritative moves, room joins, rematch starter rotation, account and security regressions, hidden opponent-face fairness and 107-card hand paging.
- Production build succeeded (1.45s Vite build on this machine). SSR UI smoke passed, including all 107 cards reachable via the data model and only 12 card controls rendered on page 1. Offline HTML regenerated successfully (356ms Vite bundle).
- Deterministic simulations: all 285 matches (19 modes, five difficulty settings, three lobby sizes) completed with a valid winner, unique card IDs, conservation of cards, and no eliminated current seat. 24,775 turns, longest 818. Before changes: 285/285, 23,577 turns, longest 646. More turns are not a speed improvement.
- All 456 additional personality matches completed with the same invariants; 36,381 turns, longest 799. Eight personalities, 19 modes, three lobby sizes.
- Separate seeded master-vs-medium comparison: 760 completed before and after, master won 347/760 (45.7%) before, 356/760 (46.8%) after. Nine additional wins in this sample, not proof of overall improvement: master still loses more than it wins against medium, with mixed results by mode. Further AI tuning and human balance feedback are needed. The benchmark uses two-player or four-seat team games only; no claim of difficulty ordering or general skill superiority.
- Browser launch was blocked by a missing Chromium executable. No real mobile/desktop rendering, drag/touch behavior, frame rate, real-device voice or external live hosting was verified in this turn. SSR is not a substitute for physical-device testing.
- Raw logs and per-mode outcomes are in reports/beta8. No production data, repository changes, merge or deployment performed. No new paid service requirements.

## Test on your phone and PC
1. Extract to a separate folder and double-click Start-Color-Clash.cmd. Keep existing data and recovery keys backed up.
2. Use Dimension Flip or a long Classic match to try pagination, sort and Find playable. Rotate the phone; swipe sideways and tap a playable card. Try portrait drag and desktop drag. Check access to unplayed cards after swapping or flipping.
3. Start a room with two separate browser profiles; finish rounds and vote for rematch. Verify that seat rotation, both hands, and the visible turn timer agree. Choose Team Battle or Team Clash with 4 seats and verify team win text.
4. Use the LAN test instructions in BETA-FIX-03.md on a trusted home network. For cross-network microphone testing use HTTPS staging, not LAN HTTP.
5. Next recommended stage: Beta Fix 09 — clean installation, staging deployment rehearsal, release/rollback checklist, and remaining manual compatibility checks.
