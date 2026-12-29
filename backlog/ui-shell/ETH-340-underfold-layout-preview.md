---
id: ETH-340
title: Describe the Underfold’s varied floors in Prepare and the Codex
type: bug
status: done
priority: P2
milestone: M6.1
epic: ui-shell
size: S
depends_on: [ETH-230, ETH-295, ETH-139]
assignee: antigravity
created: 2026-12-17
updated: 2026-12-29
---

## Summary
The unlocked Underfold is advertised as Hewn Halls even though none of its seven strata uses that layout.

## Why
`src/ui/prepare/components/DungeonPanel.tsx:36–38` and `src/ui/codex/renderers/dungeon.tsx` in the Floors field display the dungeon fallback. `src/sim/floors/dungeon.ts:226` gives the stratum’s floor type precedence. A registry check confirmed all seven override the fallback.

## Acceptance criteria
- [x] Use consistent, accurate layout wording in Prepare, its tooltip and the dungeon Codex. Keep Hewn Halls for the Old Delve.
- [x] Avoid revealing the names or order of undiscovered strata, their lengths or the rolled depth.
- [x] Cover locked and unlocked profiles and a dungeon with a single effective layout.

## Notes
A generic phrase such as “Varied floors” can describe a mixed dungeon without enumerating hidden content. Keep the existing seed-independent difficulty calculation.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#256](https://github.com/nk3668/ethuathia/pull/256), [#262](https://github.com/nk3668/ethuathia/pull/262), [#293](https://github.com/nk3668/ethuathia/pull/293).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Implemented in PR [#468](https://github.com/nk3668/ethuathia/pull/468) at `3b74991b` (shared `src/ui/dungeonLayout.ts` reusing `reachableFloorTypes([def])` for Prepare, its tooltips, and the Dungeon Codex; `dungeonDifficulty` unchanged; no sim/content runtime edits). Targeted tests passed (3/3 files, 27/27 tests). Full `npm run check` passed `typecheck`, `lint`, and 477/487 test files (6631/6645 tests); 10 timeout/timing files failed under concurrent swarm CPU load (5 passed on rerun; 5 remaining deferred to the quiet halfway check on `m61-swarm-b`). `npm run build` exited 0. Manual browser visual check was not run in the headless CLI.
