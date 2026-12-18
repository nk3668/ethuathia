---
id: ETH-332
title: Respect both distance limits when reviving an ally in deep water
type: bug
status: in-progress
assignee: codex
priority: P1
milestone: M5.5.1
epic: characters
size: S
depends_on: [ETH-313]
created: 2026-12-17
updated: 2026-12-18
---

## Summary
Call Back can miss a free shore near a fallen ally or place them beyond its search limit. Keep the nearest valid landing within both the three-dry-step and sixteen-total-step limits.

## Why
At `src/sim/abilities/reviveEffects.ts:38–59`, the first path to a tile closes it to paths that spend fewer dry steps. Only the water branch checks the total step limit. Both failures reproduced with `findReviveSpot` on hand-built maps.

## Acceptance criteria
- [ ] Find the free square at (7,6) in the branching pond below without using the caster fallback.
- [ ] Allow a landing at 16 total steps and reject one at 17, even when the last steps are dry. Keep the three-dry-step limit.
- [ ] Test both origins, occupied tiles, closed doors and deterministic tie breaking. A revived ally must land on dry ground.

## Notes
Use zero-based coordinates. Move the fallen ally from `@` to (1,1), block (3,4), (4,4) and (5,5) with monsters and omit the caster. The route through (3,4), (4,5) and (5,5) reaches the vacated `@` in seven steps with three dry steps. The search returns `null`.

```text
#########
#~#######
##~######
##~######
###..####
####~.~##
#######@#
#########
```

For the second case, enclose `#~~~~~~~~~~~~~~~~.@#` between walls. Start the body at (1,1) and block (17,1). The search returns (18,1), seventeen steps away.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#263](https://github.com/nk3668/ethuathia/pull/263).
- 2026-12-18: Nate assigned M5.5.1 Wave 2 (ETH-332 and ETH-333) to Codex on `m551-wave-2` from Wave 1 at `294c176`. ETH-313 is done. Claimed `eth-332-flooded-revive-search` in `.claude/worktrees/eth-332` for GPT-6.1 Terra. High peer priority for revival pathfinding. Target the wave branch. Spec pending Nate's approval.
