---
id: ETH-394
title: Stop the top bar overlapping itself in a narrow window
type: bug
status: idea
priority: P3
milestone: M5.6
epic: ui-shell
size: S
depends_on: []
created: 2026-12-23
updated: 2026-12-23
---

## Summary
In a window about 900px wide, parts of the top bar print over each other during a run.

## Why
The currencies, stance and Retreat are hard to read or click there.

## Acceptance criteria
- [ ] At 900px, the currencies, the floor and turn text, the Stance picker, Retreat, the speed buttons and Panels don't overlap.
- [ ] The wide layout looks as before.

## Notes
- Seen at 900x900 on floor 7: the floor text covers the last currency, and Retreat sits over the Stance picker.

## Log
- 2026-12-23: Found in the Wave 16 browser check. Wave 16 did not touch the top bar. Not placed in a wave yet.
