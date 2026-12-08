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
updated: 2026-12-08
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
- [ ] Balances the Old Delve only; the second dungeon is ETH-233 (M5.5)

## Log
- 2026-11-24: Created in the backlog reorganization by theme.
- 2026-12-08: M5 planning: also carries the checks ETH-146 deferred (closed measure-only by Nate). Depends on ETH-228, ETH-229 and ETH-097.
