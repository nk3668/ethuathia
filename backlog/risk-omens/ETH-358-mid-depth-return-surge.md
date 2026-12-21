---
id: ETH-358
title: Check the Underfold return surge after a mid-depth contract
type: bug
status: idea
priority: P2
milestone: M5.6
epic: risk-omens
size: S
depends_on: [ETH-166]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
After a contract that turns back before the bottom, such as The Far Muster on floor 14, the return surge may pair strongly scaled locals with much weaker unscaled groups.

## Why
In `surgeFloor` (`src/sim/combat/encounterSurge.ts`), `surgeEcology` applies only when the party reached the bottom, but `localShare` applies on every return. On floor 1 after turning back at floor 14, about 30% of groups are Roused locals with a Danger gap of 13 (+52 HP, +11 damage). The other 70% ask the Warren's own ecology for Danger 14 to 17, where little qualifies. When nothing does, `pickSurgeDangerAndPool` falls back to unscaled local Danger. The current test only checks that one monster is absent on one seed.

## Acceptance criteria
- [ ] Record which monsters the surge picks on floors 1 to 13 after turning back at floor 14, by stratum, scaled and unscaled.
- [ ] Nate confirms the intended mix, and the surge follows it without silently falling back to floor-level monsters.
- [ ] Tests cover a mid-depth return over several seeds and strata.

## Notes
The code path is confirmed. How it plays has not been measured.

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
