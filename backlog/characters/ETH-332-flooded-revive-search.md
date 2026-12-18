---
id: ETH-332
title: Respect both distance limits when reviving an ally in deep water
type: bug
status: done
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
- [x] Find the free square at (7,6) in the branching pond below without using the caster fallback.
- [x] Allow a landing at 16 total steps and reject one at 17, even when the last steps are dry. Keep the three-dry-step limit.
- [x] Test both origins, occupied tiles, closed doors and deterministic tie breaking. A revived ally must land on dry ground.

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

## Approved spec

Call Back finds the nearest reachable free dry landing from the fallen ally. Only if none exists does it search from a same-floor caster. Count every move toward the inclusive 16-step limit and each move onto dry floor toward the inclusive three-dry-step limit. Preserve current neighbor order for deterministic ties, closed-door blocking, occupied-floor traversal and the free dry origin check. Water is traversable but never a landing. AI eligibility and casting continue to use the shared search. No save format or RNG changes.

**Search decision**

Use breadth-first search by total steps, retaining the lowest dry-step count seen for each tile and revisiting it when that count improves. Queue order makes the first valid landing nearest. A route with fewer dry steps may open a previously exhausted path. Enforce both limits before accepting or enqueuing a candidate. Tracking every (tile, dry steps) pair would queue redundant states. Prioritizing dry steps could choose a farther landing.

**Verification**

Add regression maps for the branching pond and the 16 versus 17 step boundary with dry final steps. Exercise the three versus four dry step boundary, both origins and same-floor fallback, occupied tiles, closed doors, water-only candidates and repeatable equal-distance ties. Run resurrection and flood tests, `npm run check`, `npm run sim -- --seeds 20 --compare a9c4d7c` and `npm run sim -- --dungeon underfold --seeds 20`. Investigate any hash differences and record outcomes, turn caps and stalls. Extended 200-seed runs remain on hold. High peer priority applies to revival pathfinding.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#263](https://github.com/nk3668/ethuathia/pull/263).
- 2026-12-18: Nate assigned M5.5.1 Wave 2 (ETH-332 and ETH-333) to Codex on `m551-wave-2` from Wave 1 at `294c176`. ETH-313 is done. Claimed `eth-332-flooded-revive-search` in `.claude/worktrees/eth-332` for GPT-6.1 Terra. High peer priority for revival pathfinding. Target the wave branch. Spec pending Nate's approval.
- 2026-12-18: Drafted the proposed search and verification spec for Nate's approval. Implementation pending.
- 2026-12-18: Nate approved both Wave 2 specs conditional on Codex approval. Codex explicitly approved both before implementation.
- 2026-12-18: Full npm run check passed with 3787 tests across 304 files after retrying timeouts under lower load. Compared against a9c4d7c, all 20 Old Delve and 20 Underfold end hashes matched. Underfold recorded 10 victories, 10 wipes, 0 caps and 31 stuck events across 12 runs, unchanged. Extended 200-seed runs remain on hold. High priority for independent review of revival pathfinding.
- 2026-12-18: Opened [#304](https://github.com/nk3668/ethuathia/pull/304) against `m551-wave-2`. Codex compared the published diff at `097e4ae` with the tested changes against `a9c4d7c` and reviewed both distance limits, dry-cost revisits, deterministic ties and caster fallback. No actionable findings. GitHub showed no comments, review threads or CI checks. Awaiting independent review.
- 2026-12-18: Nate waived independent review for [#304](https://github.com/nk3668/ethuathia/pull/304), the other Wave 2 item and the combined wave PR. Nate directed promotion to main before ETH-166 after Codex verification. Criteria verified for M5.5.1 Wave 2 (ETH-332 and ETH-333) on `m551-wave-2`. This is the final planned P1 wave. Leave the remaining findings unclaimed.
- 2026-12-18: Verified Wave 2 merges #304 (`622023f`) and #305 (`dd19295`). Combined code passed `npm run check` with 3,792 tests across 304 files. All 20 Old Delve and 20 Underfold hashes matched `a9c4d7c`. Underfold had 10 victories, 10 wipes, 31 stuck events and no turn caps. No implementation changes after these checks. Extended 200-seed runs remain deferred.
- 2026-12-18: Codex reviewed the published [Wave 2 PR #306](https://github.com/nk3668/ethuathia/pull/306) at `e97ebe5` against main `22c71cd`. Both approved fixes and their regressions match the tested tree. No actionable findings, review threads, comments or CI checks. Both item worktrees removed.
