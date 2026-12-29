---
id: ETH-347
title: Give large standalone floor tests a realistic default step budget
type: bug
status: done
priority: P2
milestone: M6.1
epic: tools-balance
size: S
depends_on: [ETH-313, ETH-329]
assignee: antigravity
created: 2026-12-17
updated: 2026-12-29
---

## Summary
The default budget stops a healthy-looking `--floor-type flooded_vast` run before it reaches the bottom. Distinguish slow progress on a large layout from a stall.

## Why
PR #263 reported the issue with standalone floors. `tools/headless/args.ts:287–292,396–397` still passes just the dungeon to `defaultCapFor`. With a floor override the dungeon is null, so the deeper-dungeon extension in ETH-329 does not apply.

## Acceptance criteria
- [x] Replay seed 1 with the default and a generous explicit budget. Record where progress continues and why the run stops.
- [x] Use a bounded default for large standalone layouts. Keep the Old Delve, named Underfold and explicit `--cap` behavior intact.
- [x] Cover the standalone and comparison paths, including an explicit 6,000-step cap. Keep argument reporting and help consistent.

## Notes
On `b9199e5`, `npm run sim -- --seeds 1 --floor-type flooded_vast --jobs 1` hit the 6,000-step cap on floor 8 of 9 at turn 6,192 with zero stuck events. The original PR reported zero caps in twenty runs with `--cap 20000`.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#263](https://github.com/nk3668/ethuathia/pull/263), [#288](https://github.com/nk3668/ethuathia/pull/288).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Replayed seed 1 on `e4479f58` with `--floor-type flooded_vast --jobs 1`: default 6,000-step cap stops on floor 8 of 9 at turn 6,191 (15.2% explored, 0 stuck, 0 deaths, 0 floor net, longest floor 1,052 turns on floor 7 `108x54`); `--cap 20000` reaches floor 9 of 9 (`done (victory)`, 8,046 turns to bottom, 9,147 total with return trip, 100.0% explored, 0 stuck, 0 deaths, 0 floor net, hash `07894a0bea5725`). Implemented area-scaled extendable default in `defaultCapFor(dungeon, floorType)` (`DEFAULT_TURN_CAP * area / floor.halls area`, rounded to nearest 100; 17,100 for `flooded_vast`, 18,400 for `fortress_vast`, extendable up to 1.5x in 2,500-step chunks; 6,000 non-extending for `floor.halls`, Old Delve, and explicit `--cap`). Updated `USAGE`, `tools/sim.ts` header, `tools/compare.ts` comments, and tests in `test/tools/headless.test.ts`, `test/tools/compare.test.ts`. No `src/sim/` changes. PR [#456](https://github.com/nk3668/ethuathia/pull/456).
- 2026-12-29: **PR #456** (Medium, targeting `m61-swarm-a`, M6.1 Swarm A). Builder verification on `5a356abb95ee4d262f01c0e9a3724b0856b69fb1`: `npm run check` typecheck + lint PASS, vitest 475/482 + 7/7 rerun (`--maxWorkers=2`, 110/110) = 482/482 files, 6541/6541 tests; seed 1 replay verified (`flooded_vast` default `17100` extends to `25650` -> victory `07894a0bea5725`; explicit `--cap 6000` -> cap floor 8/9 `1c2b53be29739a`); sim/T0 skipped (`src/sim/` untouched). Shepherd full diff review clean, no blockers. Merged to `m61-swarm-a`.
