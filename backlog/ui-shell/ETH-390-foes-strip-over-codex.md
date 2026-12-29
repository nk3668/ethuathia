---
id: ETH-390
title: Keep the foes strip behind the Codex window
type: bug
status: done
priority: P3
milestone: M6.1
epic: ui-shell
size: S
depends_on: []
assignee: antigravity
created: 2026-12-23
updated: 2026-12-29
---

## Summary
With foes in sight, the foes and zones strip is drawn on top of the open Codex window and hides part of its entry list.

## Why
The Codex covers the whole screen, so nothing from the map should show over it.

## Acceptance criteria
- [x] No map overlay (foes strip, possessed strip, map pills) shows over the Codex window.
- [x] The strip still shows over the map as before.

## Notes
- `FoesZonesStrip.module.css` has `z-index: 16` and `PossessedStrip.module.css` 20; the Codex backdrop in `CodexPanel.module.css` has 15.
- ETH-290 changes the order of the two strips below 1000px. Build them together or in turn.


## Log
- 2026-12-23: Found in the Wave 15 browser check. Older than the wave. Not placed in a wave yet.
- 2026-12-24: Moved to M6.1, which holds the M5.6 follow-ups, when Nate closed M5.6.
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Implemented on branch `eth-390-foes-strip-over-codex` (worktree `.claude/worktrees/eth-390`, targeting `m61-swarm-a`, PR [#457](https://github.com/nk3668/ethuathia/pull/457)). Confirmed ETH-395 (`8dbd0d4c`, `f82c3b09`) already isolated `MapArea` (`isolation: isolate`) and moved `CodexModal` to `ModalWindow` (`z-index: 50`), above all non-portaled map overlays (`1`–`30`). Fixed the remaining leak: `MapCanvas`'s `FloatingPortal` tile tooltip (`z-index: 100`) stayed open over modals when hovering while opening Codex/Help/Start Over/Run Summary. Added `test/ui/codexStacking.test.ts` and a modal-suppression test in `test/ui/mapCanvas.test.tsx`. Left `FoesZonesStrip`/`PossessedStrip` order untouched for ETH-290.
- 2026-12-29: **PR #457** (Low, targeting `m61-swarm-a`, M6.1 Swarm A). Builder verification on `f3b3d25073f013577a01df33f40fc75d49d3960c`: targeted 2/2 files (21/21); `npm run check` typecheck + lint PASS, vitest 476/483 + 7/7 rerun (`--maxWorkers=1`, 118/118) = 483/483 files, 6552/6552 tests; sim/T0 skipped (`src/sim/` untouched). Shepherd full diff review clean, no blockers. Manual browser UI check waived by Nate (2026-12-29). Merged to `m61-swarm-a`.
