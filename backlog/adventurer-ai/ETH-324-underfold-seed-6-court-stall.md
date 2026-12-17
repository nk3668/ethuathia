---
id: ETH-324
title: Diagnose and fix the Underfold seed 6 stall on Hollow Court floors 22 to 23
type: bug
status: in-progress
priority: P1
milestone: M5.5
epic: adventurer-ai
size: S
depends_on: [ETH-253]
created: 2026-12-16
updated: 2026-12-16
---

## Summary
Underfold seed 6 hits the turn cap deep in the dungeon, around floors 22 to 23 (the Hollow Court band). It is the last unexplained turn-cap seed in the 20-seed smoke runs. Diagnose it on the finished Court and fix the cause.

## Why
ETH-320 (Wave 5) cleared the kiter loops, leaving seed 6 as the only turn-cap run in the Underfold smoke ("an older issue", ETH-320 Log; 159 stuck events in the ETH-137 baseline). Turn-cap runs distort the sim reports that ETH-248 and ETH-166 depend on, so Nate wants it fixed soon. Design: `CLAUDE.md` §5.3.

## Acceptance criteria
- [ ] Rerun `npm run sim -- --dungeon underfold --seeds 1 --from 6` on the base that includes ETH-253 (the Court was a placeholder before it). If the cap is gone, record that and close this item as dropped with the evidence.
- [ ] Otherwise the cause is written here (which rule loops, on what map feature), with a sim test on a hand-built map that fails before the fix.
- [ ] Seed 6 no longer hits the cap; Underfold 20-seed smoke shows no new turn-cap or stuck seeds.
- [ ] T0 identity on the Old Delve (20 seeds); if hashes move, explain each case and get Nate's OK.

## Notes
- If the cause is a rule that keeps firing and defeats the per-floor limit, coordinate with ETH-322 rather than adding a second safety net.
- If it is a cap that a long, large floor simply runs into, it belongs to ETH-248 (cap fixes) instead: say so and hand it over.

## Log
- 2026-12-16: Created on Nate's go-ahead (Wave 5 carry-over question 3: "prioritize these fixes soon"). Depends on ETH-253, which replaces the Court placeholder.
- 2026-12-16: Started in M5.5 Wave 8 (branch `m55-wave-8`). Nate: standing go-ahead to merge once verified; at most two builders at a time.
