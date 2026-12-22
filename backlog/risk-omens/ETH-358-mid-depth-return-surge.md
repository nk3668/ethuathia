---
id: ETH-358
title: Check the Underfold return surge after a mid-depth contract
type: bug
status: done
priority: P2
milestone: M5.6
epic: risk-omens
size: S
depends_on: [ETH-166]
created: 2026-12-21
updated: 2026-12-22
---

## Summary
After a contract that turns back before the bottom, such as The Far Muster on floor 14, the return surge may pair strongly scaled locals with much weaker unscaled groups.

## Why
In `surgeFloor` (`src/sim/combat/encounterSurge.ts`), `surgeEcology` applies only when the party reached the bottom, but `localShare` applies on every return. On floor 1 after turning back at floor 14, about 30% of groups are Roused locals with a Danger gap of 13 (+52 HP, +11 damage). The other 70% ask the Warren's own ecology for Danger 14 to 17, where little qualifies. When nothing does, `pickSurgeDangerAndPool` falls back to unscaled local Danger. The current test only checks that one monster is absent on one seed.

## Acceptance criteria
- [x] Record which monsters the surge picks on floors 1 to 13 after turning back at floor 14, by stratum, scaled and unscaled.
- [x] Nate confirms the intended mix, and the surge follows it without silently falling back to floor-level monsters.
- [x] Tests cover a mid-depth return over several seeds and strata.

## Findings
Measured with direct `surgeFloor` calls on floors 1-13, turning back at floor 14, 20 seeds, party of 4.

**The ticket's premise was partly wrong.** Nothing fell back to floor-level monsters: about 32% of monsters were Roused locals and the other 68% matched the Danger 14-17 window. The real problem was that in the Mycelial Warren and Drowned Cisterns (floors 1-6) the only local monster reaching Danger 14-15 is `monster.sablewing_swarm` (none reaches 16-17), so every non-Roused monster there was one: 382 of 382 and 422 of 422.

HP and damage are the averages of the non-Roused monsters.

| Stratum | Monsters | Before: Roused | Before: HP / dmg | After: Roused | After: HP / dmg |
|---|---|---|---|---|---|
| Mycelial Warren | 531 | 28% | 11 / 2.0 | 27% | 45 / 7.3 |
| Drowned Cisterns | 624 | 32% | 11 / 2.0 | 29% | 45 / 7.1 |
| Ash Kilns | 625 | 32% | 30 / 4.6 | 25% | 46 / 7.4 |
| Salt Catacombs | 516 | 35% | 48 / 7.6 | 37% | 47 / 7.4 |
| Petrified Grove | 69 | 48% | 50 / 8.8 | 42% | 55 / 8.0 |

## Spec
Decided by Nate on 2026-12-22 (option picker): **"Pursuers from below"**. Keep about 30% Roused locals; every other group comes from one of the last four floors reached. Rejected: all Roused locals; keep the current mix.

- Applies only to a mid-depth return: the dungeon has `surgeEcology`, no `depthShift` override, and the deepest floor reached is above the bottom.
- Each non-Roused group draws one source floor, uniformly, from the reached floors at or below the current one whose Danger is within `dangerWindow` of the deepest (floors 11-14 after turning back on 14). It uses that floor's ecology at that floor's Danger.
- A source floor with nobody at its Danger passes to the nearest floor in the window that has someone (deeper on a tie, no extra RNG draw). If none does, the group is Roused locals, never plain floor-level monsters.
- Old Delve, full-descent Underfold returns and `depthShift` overrides are bit-identical to before. Count, `localShare`, overlays and content numbers are unchanged.

## Results
- Old Delve, 20 seeds, against `3ca7b455`: all 20 state hashes identical.
- Underfold full descent (default contract, ready party of 4), 20 seeds: all 20 state hashes identical.
- The Far Muster (same party), 20 seeds: wins 18 -> 17, wipes 2 -> 3, return-trip lethality 0/18 -> 1/18 (seed 17), stuck events 7 -> 8, turn caps 0 -> 0. Seeds 5 and 10 wipe on floor 13 before turning back, both times.
- Peer-review priority: **High** (changes simulation spawns in shared encounter code and an existing test's expectation).

## Notes
The code path is confirmed. How it plays had not been measured when this was filed; see Findings.

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-22: Wave 5, on `m56-wave-5`. Measured the surge by stratum and found the ticket's premise partly wrong (see Findings). Nate chose "Pursuers from below".
- 2026-12-22: Implemented (`combat/surgeSource.ts`, `test/sim/midDepthSurge.test.ts`). Old Delve and full-descent Underfold are identical over 20 seeds; The Far Muster goes from 18 to 17 wins of 20. Done.
- 2026-12-22: PR [#322](https://github.com/nk3668/ethuathia/pull/322) into `m56-wave-5`. Self-review of `fa48190b` found no issues. Peer review: High. Nate authorized merging this wave's item PRs into the wave branch, so the peer review can happen on the PR to `main`. Next: ETH-355, then ETH-342, ETH-359 and ETH-360; no wave is agreed yet.
