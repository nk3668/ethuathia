---
id: ETH-394
title: Stop the top bar overlapping itself, narrow or at 1400 wide
type: bug
status: ready
priority: P3
milestone: M6.1
epic: ui-shell
size: S
depends_on: []
assignee: antigravity
created: 2026-12-23
updated: 2026-12-28
---

## Summary
In a window about 900px wide, parts of the top bar print over each other during a run. At 1400x850, Retreat also covers part of the Stance picker while someone is possessed and all four currencies show.

## Why
The currencies, stance and Retreat are hard to read or click there.

## Acceptance criteria
- [ ] At 900px, the currencies, the floor and turn text, the Stance picker, Retreat, the speed buttons and Panels don't overlap.
- [ ] At 1400x850, nothing in the top bar overlaps while possessing someone, with Renown, Trophies, Chart Fragments and Favor all showing and at-risk amounts beside them.
- [ ] Where nothing overlaps today, the wide layout looks as before.

## Notes
- Seen at 900x900 on floor 7: the floor text covers the last currency, and Retreat sits over the Stance picker.
- At 1400x850 Retreat covers 30px of the Stance picker, with or without the goal line (measured for ETH-227).

## Log
- 2026-12-23: Found in the Wave 16 browser check. Wave 16 did not touch the top bar. Not placed in a wave yet.
- 2026-12-24: Widened to the 1400-wide overlap (Nate), found while building ETH-227.
- 2026-12-24: Seen again in the ETH-296 browser check, with nobody possessed: Retreat covers the Stance picker at 1024x640 and at 768x600 (the smallest window the app allows), and at 1024 Auto does too.
- 2026-12-24: Moved to M6.1, which holds the M5.6 follow-ups, when Nate closed M5.6.
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
