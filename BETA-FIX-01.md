# Color Clash beta feedback 01 — mobile, card powers, and mode picker
Base: Final Edition 400.1.0. Original live website and GitHub draft not modified.

## Changes
- Local count selection opens a compact native scrollable mode dropdown; all 19 main modes and 5 local formats are in one picker. Only the selected mode has a preview. Custom selects configuration instead of immediately starting.
- Online setup displays a compact mode selector within the create-room form. Create links now open the form instead of automatically creating a Classic room; invite/join behavior remains.
- Expandable card power guide in mode selection and inside the match. Card tooltips and accessible descriptions, with mode-specific numeric powers and correct stack rules. Actual card designs as examples.
- Refreshed arena header, hero, login, mode preview, panels and mobile spacing. Campaign collapses; main match actions precede social sections. Larger touch controls, compact hand and guide, and reduced-motion support.
- Added seven distinct original synthesized power sound effects plus particle impact ring and pulse/shield/mystery bursts. Existing previous music and all assets retained. No gameplay/server rules modified.
- Corrected pre-existing flaky recovery test assertion: opening action cards can change initial hand size, so validate counts per seat and exact restored cards, rather than assuming both hands start equal.

## Verification
81 automated tests pass, including new coverage of every special card and Flip back, and existing multiplayer/recovery/audio tests. Production build, SSR UI smoke and standalone offline generation passed. Raw logs in reports/beta1. No real browser binary available; actual phone/PC visual check, audio listening and touch performance require user retest. No FPS or browser measurements claimed.
