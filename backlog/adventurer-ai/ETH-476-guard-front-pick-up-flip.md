---
id: ETH-476
title: Stop a Tank going back and forth between Guard the front and picking up an item
type: bug
status: idea
priority: P3
milestone: later
epic: adventurer-ai
size: S
depends_on: [ETH-466]
created: 2026-12-30
updated: 2026-12-31
---

## Summary
A Tank can alternate between two tiles, guarding the front on one and walking to an item (`act.pick_up`) from the other.

## Why
It looks like ETH-466, with picking up in place of exploring. Found on cdba23ca with `--party 4 --role tank`:
- Old Delve seed 13, turn 1608, actor 43, between (3,12) and (3,11).
- Underfold seed 19, turn 1617, actor 38, between (45,5) and (44,5).

## Acceptance criteria
- [ ] The Tank settles on one of the two and doesn't alternate.
- [ ] A fixed-seed, hand-built map test covers it and fails without the fix.
- [ ] Stuck events, deaths and depth are reported before and after in both dungeons.

## Notes
ETH-466 may change or remove these cases, so check them again first.

## Log
- 2026-12-30: Found by Claude while looking for a current case of ETH-466 (M6.2 wave 1), and filed.
- 2026-12-31: Checked again on 62365e87, after ETH-466. The Old Delve seed 13 case is still there, now at turn 1603. Underfold seed 19 no longer shows it, but that run now goes differently, so the fix may not be the reason.
