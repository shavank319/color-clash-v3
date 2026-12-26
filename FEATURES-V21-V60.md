# V21–V60 roadmap coverage

This is a single V60 candidate. Implemented features are deliberately scoped. No live deployment or external-service provisioning is part of this release.

| Version | Status / implementation |
|---|---|
| V21 | Master AI heuristic and expanded mode support; no learned model. |
| V22 | Ranked matchmaking by rating with widening window when new players queue; no regional queue or party finder. |
| V23 | Team Battle local and 4/6-player online rooms, alternate teams. |
| V24 | Retained custom timer and initial hand size; full per-rule editor not implemented. |
| V25 | Six progressive solo campaign challenges; no story cinematics. |
| V26 | Daily and weekly missions, online milestones grant coins and local milestones grant XP. |
| V27 | XP and level progression, local achievements. |
| V28 | Earned coins and three purchasable cosmetics with persistent ownership; no payments. |
| V29 | Month-based seasonal ranking and win milestones. |
| V30 | Local recent public-event replays and account match history; online full replays not implemented. |
| V31 | Arena UI and community screens; original core board retained. |
| V32 | Card and action animation styling, inherited deal/flip effects. |
| V33 | Attack and victory effects with reduced motion. |
| V34 | Theme and cosmetic selection; no 3D table renderer. |
| V35 | Adaptive palette and responsive visual polish. |
| V36 | Existing avatars/skins plus earned cosmetic palette. |
| V37 | Retained and adaptive original music, no extra composed track. |
| V38 | Optional browser speech announcements; voices depend on browser. |
| V39 | Graphics quality settings; no advanced graphics engine. |
| V40 | Responsive mobile UI and browser test at 390px. |
| V41 | Authenticated prefix player search. |
| V42 | Temporary global chat, rate limiting and blocking. |
| V43 | Persistent clubs, join/leave, club channel up to 50 members. |
| V44 | Weekly club win standings; no scheduled inter-club brackets. |
| V45 | Opt-in public cups with fixed roster and multiple rounds; no automated grand tournaments. |
| V46 | Public room spectator discovery, hidden hands, no chat/voice as spectator. |
| V47 | Monthly win reward and seasonal rank display; no scheduled season-end payouts. |
| V48 | Persistent mission milestone badges and existing local achievements. |
| V49 | Reports, block community messages, admin review and ban controls. In-room per-player hide/mute remains separate. No automated moderation. |
| V50 | Authoritative server rules, invalid action checks, rate limits, rating window; no advanced collusion detection. |
| V51 | SQLite persistent disk setup and backup script; no managed cloud DB or remote backup job provisioned. |
| V52 | Optional Google OAuth and access-key recovery. Google credentials and verified deployment testing required; no automatic linking of old accounts. |
| V53 | Account data shared between sessions; local settings, campaigns and replays stay in browser; no full cloud sync. |
| V54 | Local 40-client/20-room load harness; not a production capacity guarantee. |
| V55 | Ping display and rating window; no regional infrastructure or latency SLA. |
| V56 | Existing opt-in WebRTC voice and TURN configuration; external relay and real network audio testing required. |
| V57 | PWA installation and Android packaging guidance; no signed APK. |
| V58 | PWA plus Windows launcher; no signed native EXE. |
| V59 | Administrator report console and connection count, health endpoint; no external telemetry/alerts. |
| V60 | Automated tests, build and mobile viewport integration checks. No independent penetration test or store certification. |

Room state and temporary community messages are in memory. Back up persistent data before rollout. Do not use this candidate for a public competitive launch without abuse, privacy, real-device, recovery and operational checks.
