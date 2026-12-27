---
id: ETH-439
title: Fix "its The Long Patience" in lines about named gear
type: bug
status: idea
priority: P3
milestone: later
epic: combat-items
size: S
depends_on: []
created: 2026-12-26
updated: 2026-12-26
---

## Summary
An artifact whose name starts with "The" still reads wrongly after another determiner: "keeps its The Long Patience", "the cursed The Long Patience".

## Why
ETH-351 fixed "the The Short Straw" with `theName`, which leaves out a second "the". After "its" or "the cursed" the name's own "The" has to go instead.

## Acceptance criteria
- [ ] Held-back lines about gear read correctly for a name that starts with "The", after "its" and after "the cursed"
- [ ] A test covers both, for The Long Patience or The Short Straw

## Notes
- The lines are in `src/sim/items/equipment.ts` (`judgeUpgrade`, `untrainedHeld`); `theName` is in `src/sim/items/name.ts`.
- Peer review: Low.

## Log
- 2026-12-26: Found while fixing the ETH-351 review findings.
