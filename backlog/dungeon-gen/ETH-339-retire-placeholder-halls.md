---
id: ETH-339
title: Retire six unreachable Underfold floor types from discovery
type: bug
status: done
priority: P2
milestone: M6.1
epic: dungeon-gen
size: S
depends_on: [ETH-230, ETH-248, ETH-139]
assignee: antigravity
created: 2026-12-17
updated: 2026-12-29
---

## Summary
Six temporary Hewn Halls variants remain in the Floors Codex after every Underfold stratum received a real layout. A new player cannot complete that section through normal runs.

## Why
`src/content/floors.ts:101–141` registers six placeholder sizes, from 80×40 to 112×56. A registry probe found no stratum using any of them. Floor discovery comes from entering an actual floor, while `src/ui/codex/renderers/floor.tsx` lists the entire registry.

## Acceptance criteria
- [x] Exclude all six unreachable layouts from normal discovery and totals. Preserve older profiles and any needed tooling compatibility.
- [x] Replace the placeholder assertion in `test/sim/underfold.test.ts:155` with coverage of real layouts and guard against unreachable player-facing floor types.
- [x] Update obsolete placeholder descriptions in the floor, dungeon and stratum sources. Preserve generation and discovery of all shipped layouts.

## Notes
Check direct `--floor-type` use and previously recorded discoveries before removing any IDs. The ETH-248 report can keep the historical layout names used for its measurements.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#256](https://github.com/nk3668/ethuathia/pull/256), [#290](https://github.com/nk3668/ethuathia/pull/290), [#293](https://github.com/nk3668/ethuathia/pull/293).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Built on branch `eth-339-retire-placeholder-halls` in worktree `.claude/worktrees/eth-339` (base `m61-swarm-a` @ `e4479f58`, PR [#460](https://github.com/nk3668/ethuathia/pull/460)).
- 2026-12-29: **PR #460** (High: Codex discovery visibility/totals + replaced `underfold.test.ts` placeholder assertion; independent peer review waived by Nate, 2026-12-29). Builder verification on `37a22586576e370ecda14c314f51d2a35eea572e`: `npm run check` typecheck + lint PASS, vitest 475/482 + 7/7 rerun (`--maxWorkers=1`, 110/110) = 482/482 files (6542/6542 tests); `npm run sim -- --seeds 20` 20/20 hashes identical to `e4479f58`. Fresh `reviewer` diff review at `37a22586`: **clean, no blockers** (non-blocking note: `floor.tsx:12` recomputes `reachableFloorTypes` per def without caching). Merged to `m61-swarm-a`.
