# Color Clash — V1 to V200 feature inventory
This is a source-based inventory, not a claim that 200 separate releases shipped. The first three exact historical patches are not all archived, and V12–V20 / V101–V200 were bundled: ranges below describe their actual scope. The seven explicitly deferred categories (native signing, email identity, production OAuth/TURN, distributed servers and regional matching, advanced anti-cheat/collusion, full Hindi UI, physical-device/independent-security/closed-beta testing) are out of this roadmap at the owner's request. Existing optional integration hooks remain, disabled until configured.

## Gameplay now
Ten main decks: Classic, Dimension Flip, Chaos, Survival, Speed Clash, Team Battle, Mystery Cards, Hardcore, Battle Royale, Pulse Arena. Local presets: Blitz, Custom, Practice, Teams, Tournament; campaign nine stages, solo AI, pass-and-play and AI showdown. 2–10 local or casual online players, team-specific sizes. Standard 15 seconds; Speed Clash 5 seconds, custom timer choices available. Dimension Flip shows opponents' outward faces only, has a preview and no hand-size elimination; Chaos and Survival retain their distinct knockout rules.

## Version overview
| Versions | What exists in V200.1 |
|---|---|
| V1–3 | Original color-matching deck, React browser game, local AI and pass-and-play, online Socket.IO code rooms, room join and deployment repairs. Exact per-version split not documented. |
| V4 | Classic, Dimension Flip, Chaos, Survival and variant action cards. |
| V5 | Redesigned mode selection, player settings, transitions and card effects; local Blitz, Teams, Practice, Custom, Tournament. |
| V6 | Original music loops, coded and generated original effects, themes, volume settings. |
| V7 | Online variants, timers and hand sizes, room discovery/invites, ready checks, spectator privacy, rematch and seat reconnection. |
| V8 | Optional private-key SQLite accounts, profiles and friends. |
| V9 | Local and account XP, wins, rank ladder, achievements, streak and daily rewards, public-event replays. |
| V10–11.2 | Production build, offline local play, code-split compressed assets, mode rules, in-match chat and opt-in peer voice. |
| V12–20 | Performance and visual polish, friend presence/invites, private cups, rewards, skins, installable PWA, quick reactions, Flip reverse faces and no hand limit, tests. |
| V21–25 | Master AI, rating-based queues, Team Battle, custom preset rules, solo campaign. |
| V26–30 | Missions, XP, coins, cosmetic shop, season rankings, replay/history. |
| V31–40 | Arena interface, animation polish, attack/victory effects, tables, avatars/skins, original audio and speech, graphics quality controls, responsive mobile. |
| V41–50 | Player search, global chat, clubs and weekly rankings, cups, spectators, season badges, report/block/admin moderation, server validation and rate limits. |
| V51–60 | SQLite persistence support, access-key recovery, optional identity linking hooks, account progress, load and ping checks, voice/PWA/Windows launcher, admin diagnostics, integration tests. |
| V61–70 | Regression fixes, backup/restore, whitelisted preference sync, separate team rank, public event online replays, scheduled 4-player bracket, private friend messages and scoped chat. |
| V71–80 | Adaptive AI, casual bot continuation, custom stacking/draw/UNO penalty rules, Pulse Arena, ranked 2v2, nine-stage campaign, tutorial. |
| V81–90 | Card flights, animated holo skins, victory effects, original procedural sounds, reactions, stats/replays, Hindi tutorial/announcements, mobile and reduced motion. |
| V91–100 | Friend DMs, season standings, free earnable rewards, per-mode results, competitions, moderation and health/uptime, release tests. |
| V101–110 | Cryptographic Fisher–Yates shuffling, browser-only unfinished match resume, preserve existing modes and custom rules. |
| V111–120 | Optional password rooms, waiting-room kick/host transfer, text mute, optional encrypted casual restart checkpoints. |
| V121–130 | Existing visuals with new card color symbols, interaction polish and earned backs. |
| V131–140 | Push-to-talk, per-peer volume, data-saving sound fallback, quick reactions, inherited audio/voice. |
| V141–150 | Export supported account records, confirm account deletion, sync additional settings. |
| V151–160 | Monthly free season reward milestones 15/30/50 wins, three new earned card backs. |
| V161–170 | Opponent-dependent Elo, placements, seasonal standings, 4/8/16/32 player brackets, club rankings, stats. |
| V171–180 | SQLite WAL, access guards, bounded room-password attempts, optional encrypted recovery, backup/restore and admin diagnostics. |
| V181–190 | PWA/offline browser game, reduced effects, color symbols, lazy audio caching and selected Hindi tutorial/announcements. |
| V191–200 | Help/privacy pages, signed-in bug reports, release documentation and synthetic multiplayer testing. |
| V200.1 | Faster room and match server: nonblocking password hashing, shared per-turn projections, WebSocket preference with polling fallback, batched secure shuffle, fewer repeated frontend card calculations, cached prepared checkpoint/ban statements. |

For exact V21–V100 version-level records see FEATURES-V21-V60.md and FEATURES-V61-V100.md; for V101–V200 see FEATURES.md.

## Remaining scope (excluding intentionally skipped categories)
**Priority high — reliability and operations**
1. Persistent backup scheduling and recovery drill, disk and retention settings; current backup/restore scripts require an operator. In-memory brackets and public chat do not survive a process restart. Persist bracket registrations/progress with safe restart rules if needed.
2. Room recovery is optional and limited to casual single-server rooms. Ranked, quick queues, bot-assisted matches, cups and brackets are not recovered. Consider extending recovery if wanted; preserving existing matches requires atomic durable state.
3. Deployment still needs a reviewed merge and Render restart/health check, deliberately not performed here. Monitor live ping, server error rates and database timings after rollout. No external alerts are currently provisioned.
4. Complete operator-facing retention and moderation workflows; automatic cleanup for records that presently expire on subsequent activity. Review reported players and bugs manually. Retain backup policy and account data removal controls.

**Priority medium — complete game systems**
5. Party matchmaking and a persistent group inbox (currently individual invite and friend DMs).
6. Saved campaigns and browser-local replay sync across devices, conflict-safe sync; settings/account data sync currently works selectively. Private hands never enter publicly visible replays.
7. Persistent tournament brackets and scheduled inter-club competitions; automatic season-end reward payout and rotating time-limited events are not implemented.
8. Refine balance and difficulty per deck with ordinary gameplay observations; add more tutorial lessons for each mode. Gameplay rules remain server authoritative.
9. Additional legitimate cosmetics (earned only), optional richer profile/custom avatar selection, better chat moderation UX and notification settings.

**Optional polish, not blockers**
10. 3D shuffle/table effects, animated avatars, narrative/cinematic solo campaign, new original soundtracks and richer audio/voice-activity indication. Not necessary for a fast playable card game.
11. Broader custom-rule editor, beyond current whitelisted settings, and richer replay controls.
12. Additional large-hand rendering optimizations if extremely long Dimension Flip games show device-side lag. No card limit should be added merely to improve speed.

No real-money shop or prizes are planned. Development version numbers do not establish a completion percentage. All currently enabled gameplay features are preserved by the speed patch, and the seven deferred areas are intentionally not included in this list.
