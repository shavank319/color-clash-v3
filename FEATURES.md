# Color Clash V100 — roadmap and scope
V60 is the base. The existing V21–V60 report is retained as FEATURES-V21-V60.md. This is a single source release candidate, not a guaranteed production service. Prioritize testing and migration before deploying.

| Version | Implementation and limits |
|---|---|
| V61 | Regression tests across decks, bug fixes (spectator-to-seat, club chat namespace, port conflict), plus new UI and protocol tests. |
| V62 | Existing key recovery plus optional Google linking to existing accounts; tested with mock provider. Actual OAuth credentials and consent needed. No automatic merging of two different accounts. |
| V63 | SQLite migration, persistent disk environment setup, backup and isolated restore-check scripts. Cloud DB, scheduled backup job and offsite storage require operator provisioning. |
| V64 | Existing server account progress, inventory, persisted equipped cosmetic; explicit save/restore for whitelisted settings. Local campaigns/replays/avatars remain device-local; no conflict-free automatic sync. |
| V65 | Rating-matched queues, separate 2v2 ranking, unique rated identities, authoritative rules, request/room/queue/spectator limits. No full fraud, collusion or device-fingerprint detection. |
| V66 | Private account match history, server-side public-event snapshots/replay, last 300 events, 30-day/2000-replay limit. No hidden hands, full-game video or deterministic full playback. |
| V67 | Four-account scheduled single-elimination competition with two semifinals and final, server-confirmed wins and forfeits; weekly club standings. Brackets in memory; no large persistent bracket scheduling service. |
| V68 | Existing WebRTC and room chat, club/global isolation and private friend messages. TURN configuration and cross-network voice quality need real testing. |
| V69 | Existing installable PWA and improved Windows CMD launcher. No signed APK/MSIX/EXE or store publishing. |
| V70 | Build, tests, security regression checks and release instructions; no independent audit or production deployment. |
| V71 | Adaptive heuristic AI considers opponent hand counts and recent public discards; not trained ML or individual player modeling. |
| V72 | Existing 30-second reconnect coverage plus opt-in permanent bot replacement in casual non-cup matches, no rewards for bot-assisted matches. |
| V73 | Custom timer, starting hand, Classic attack stacking, draw count and one-card catch penalty. Not arbitrary user-authored rules. |
| V74 | Original Pulse Arena mode with Pulse (extra turn) and Shield (clears stack). |
| V75 | Ranked 2v2 quick queue and separate team rating. Casual team rooms still 4/6 players. |
| V76 | Expanded nine-stage solo campaign and final AI boss challenge; no story cinematics or boss-only AI model. |
| V77 | Existing daily/weekly missions, UTC rewards and monthly milestones. |
| V78 | Pulse Arena and existing rotating challenges; no automatically expiring new event deck system. |
| V79 | Four-step interactive tutorial with immediate legal-move feedback and Hindi option. |
| V80 | Legal-action and conservation regression tests; no comprehensive human balance study. |
| V81 | Existing card deal/flip effects, responsive animation polish; no new 3D shuffle simulation. |
| V82 | Animated holographic skin, existing earned palettes and additional effects. |
| V83 | Existing themed tables and responsive quality controls; no 3D interactive scene. |
| V84 | Victory animation and corrected generic win text; existing confetti. No cinematic cutscenes. |
| V85 | Holographic light sweep and existing arena backgrounds; no advanced lighting engine. |
| V86 | Original procedural pulse, shield, mystery and wave sound effects; existing original adaptive music retained. |
| V87 | Existing reaction overlays and quick reactions; no new character animation rigs. |
| V88 | Local avatars/profile plus mode statistics, owned and equipped cosmetics, account replay history. |
| V89 | English/Hindi tutorial and spoken announcements; no full translation of all UI text. |
| V90 | Responsive layout, keyboard focus, motion preference support, tested mobile-sized UI. Real device and accessibility audit pending. |
| V91 | Mutual-friend private messages, existing private room invitations. No party-wide persistent group inbox. |
| V92 | Separate solo/team ranked ladders, season ratings and matchmaking. No advanced skill calibration. |
| V93 | Existing monthly ranking, coin milestones, daily/weekly rewards. No automatic end-season payouts. |
| V94 | Per-mode games, wins, win rate and replay timeline. |
| V95 | Four-account competitions with virtual match rewards. No large global championship infrastructure. |
| V96 | Administrator report, ban/unban, open report count, connection count, process memory and uptime. No external monitoring service. |
| V97 | Friend-only messaging, block/report, account auth, separation of club/global channels and server validation. No automated moderation or full abuse review operation. |
| V98 | Single-instance capacity limits, local load harness, safe isolated restore check. Distributed rooms, HA and disaster recovery automation still require infrastructure. |
| V99 | Browser and automated compatibility checks; actual Android/iOS/Windows install and real network voice testing remain. |
| V100 | Candidate integrated ZIP; no live deployment or store submission. |

## Privacy/operations
Private friend messages are restricted by server authorization, not end-to-end encrypted. Retain up to 100 sent messages per sender and show only within 30 days; old rows are purged on subsequent sends. Public chat remains in memory. Replay content contains public actions, counts and names only. Configure a persistent disk and restricted backups; do not store secrets in Git. Real public operation still needs a privacy policy, abuse moderation process, removal requests and a retention/backup schedule.
