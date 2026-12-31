---
id: ETH-477
title: Stop adventurers going back and forth at the edge of a harmful zone
type: bug
status: idea
priority: P3
milestone: later
epic: adventurer-ai
size: S
depends_on: [ETH-466]
created: 2026-12-31
updated: 2026-12-31
---

## Summary
An adventurer can leave a harmful ground zone (`act.leave_zone`) and be sent straight back by another rule.

## Why
Two cases seen by the ETH-466 builder:
- **Guard the front:** beside a thurifer's censer smoke, a Tank wanders between leaving the smoke and guarding the front. The code before ETH-466 does the same. No seed was recorded.
- **Rush the caster:** in a Thornseed patch, in the Underfold, seed 8, turn 11865. Seen on 8d71283b with `npm run sim -- --seeds 1 --from 8 --classes vanguard,lorekeeper,reaver,outrider --dungeon underfold`.

## Acceptance criteria
- [ ] In both cases the adventurer settles and doesn't alternate.
- [ ] Fixed-seed, hand-built map tests cover both and fail without the fix.
- [ ] Stuck events, deaths and depth are reported before and after in both dungeons.

## Notes
Find a current seed for the censer case first. Near ETH-472, which is about swaps with members rushing a caster.

## Log
- 2026-12-31: Found by the ETH-466 builder (M6.2 wave 1) and filed by Claude.
