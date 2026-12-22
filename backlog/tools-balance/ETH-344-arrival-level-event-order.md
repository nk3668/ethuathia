---
id: ETH-344
title: Measure living party level at the first floor entry event
type: bug
status: done
priority: P2
milestone: M5.6
epic: tools-balance
size: S
depends_on: [ETH-248]
created: 2026-12-17
updated: 2026-12-21
---

## Summary
The harness reads the previous step’s party when calculating mean level on first arrival. A death, revival or level gain earlier in the arrival step can change the answer.

## Why
`tools/headless/runner.ts:300–309,343` processes events against the old snapshot. `src/sim/step.ts:77–101` can run multiple actors before returning the batch. Code inspection found the timing gap. Its effect on the published averages is unmeasured.

## Acceptance criteria
- [x] Use the living party at the first `floorEntered` for each depth. A change before entry affects the result and a change after entry does not.
- [x] Cover a mixed-level party and level or membership changes on both sides of entry in a single step. Keep first-floor and return-trip behavior.
- [x] Keep historical report readers compatible and the simulation deterministic. Avoid generating a second run solely to identify the first layout if the runner already has it.

## Spec
- `runSeed` folds each step's events, in order, over the harness view from before the step (`PartyLevels`, `tools/headless/arrivalLevel.ts`), and reads the living members' mean level at the first `floorEntered` per depth. The tracker is re-seeded from the view every step.
- It applies `leveledUp` (level), `fell`, `killed` on a party member and a lethal `damaged` (dead), and `revived` (alive). No event changes who is in the party during a run.
- Anything after the entry event, the entry's depth XP included, does not count. The first floor uses the start-of-run view. Only the first arrival per depth is recorded, so the return trip is unchanged.
- Floor 1's type comes from the run the harness already has (`SimSession.debugFloorType`, or `floorTypeOf` on the own-rules state). It reads only.
- The report format is unchanged and `FloorResult.level` stays optional.
- Residual: a death with no `killed` or lethal `damaged` is only seen at `fell`, after the acting actor's turn. That would matter only if it came before a `floorEntered` in the same turn, and the stairs action damages nobody before emitting the entry.

## Notes
An end-of-step snapshot alone can also reflect later events. Pin the timing in a harness test and document any residual approximation before using the metric for ETH-166.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#290](https://github.com/nk3668/ethuathia/pull/290).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: Wave 5, on m56-wave-5 (Nate asked for the wave on 2026-12-21). Branch eth-344-arrival-level.
- 2026-12-21: Built. Verification: typecheck and lint clean; npm test -- --maxWorkers=6, 3969 passed in 316 files; 20-seed compare with 3ca7b455, all 20 state hashes the same.
- 2026-12-21: Measured effect, old formula (the view before the step) against new, seeds 1 to 20, --preset progressed. Default dungeon: 0 of 194 first arrivals changed. Underfold: 1 of 135 changed (seed 9, floor 2, 1.667 to 2.000). Default dungeon with --preset progressed and a passed party of four: 0 of 194. A view from after the step would have differed from the new value on 98 of 194 (default) and 46 of 135 (Underfold), mostly from the entry's depth XP.
- 2026-12-22: PR [#321](https://github.com/nk3668/ethuathia/pull/321) into `m56-wave-5`. Self-review of `ac52cb6c` found no issues; focused and harness tests rerun (35 pass). Peer review: Medium. Nate authorized merging this wave's item PRs into the wave branch.
