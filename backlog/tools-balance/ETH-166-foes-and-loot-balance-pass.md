---
id: ETH-166
title: Foes and loot balance pass (M5 capstone)
type: chore
status: idea
priority: P2
milestone: M5
epic: tools-balance
size: M
depends_on: [ETH-041, ETH-042, ETH-052, ETH-045, ETH-054, ETH-153, ETH-228, ETH-229, ETH-097]
created: 2026-11-24
updated: 2026-12-09
---

## Summary
Rebalance danger and loot power after uniques, families, elites, affixes, artifacts and food land.

## Why
The milestone balance check (`docs/DIFFICULTY_PHILOSOPHY.md` §9.1). New foes and better loot shift difficulty in both directions at once.

## Acceptance criteria
- [ ] Win rate and depth for each party size stay inside the bands set by ETH-080
- [ ] Death causes are spread across monster families, with no single outlier
- [ ] T3 acceptance sweep recorded in the Log
- [ ] The checks deferred from ETH-146: raise difficulty (M4 mixed parties win 99-100%), stalemate turn caps, the party-size ordering and 2x ratio, composition and tactics margins, and the habit-slot experiment
- [ ] Carried from ETH-153 (party-scaled return-trip surge): tune `RETURN_SURGE_PARTY_COUNT_STEP` (0.2) and `RETURN_SURGE_PARTY_TEMPLATE_STEP` (0.03) with `--party-sweep` at 200 seeds on both presets, on two seed sets (1-200 and 201-400): 1<2<3<4, party 4 wins at least 2x as often as solo, and party-of-4 return-trip lethality on relic runs moves toward solo's (set the target from data). Also check loot on the way out (surge elites carry gear, ETH-052). Fresh solo stays inside its section 2 bands. Record the baseline in `docs/DIFFICULTY_PHILOSOPHY.md` section 9.2.
- [ ] Balances the Old Delve only; the second dungeon is ETH-233 (M5.5)

## Log
- 2026-11-24: Created in the backlog reorganization by theme.
- 2026-12-08: M5 planning: also carries the checks ETH-146 deferred (closed measure-only by Nate). Depends on ETH-228, ETH-229 and ETH-097.
- 2026-12-09: ETH-153's T3 acceptance criteria (party sweeps on two seed sets, 2x rule, lethality target, 9.2 update) moved here by Nate; ETH-153 ships the mechanism and first-guess steps.
