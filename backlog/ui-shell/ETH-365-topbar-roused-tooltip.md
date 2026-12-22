---
id: ETH-365
title: Correct the floor tooltip's climb-out text in dungeons with Roused monsters
type: bug
status: in-progress
priority: P2
milestone: M5.6
epic: ui-shell
size: S
depends_on: [ETH-355]
created: 2026-12-22
updated: 2026-12-22
---

## Summary
The top bar's floor tooltip says "No monster's base stats grow" on the climb out. In the Underfold that is false: about 30% of the groups are Roused.

## Why
ETH-355 corrected the same sentence in the Codex. The top bar (`src/ui/shell/TopBar.tsx`) could not be corrected with it, because the snapshot does not say which dungeon the run is in.

## Acceptance criteria
- [ ] The snapshot carries the run's dungeon id, derived from the run config. Nothing is added to stored state, and state hashes do not change.
- [ ] The tooltip keeps the current sentence only for a dungeon that sends no Roused monsters, and otherwise says that some are Roused and what that means.
- [ ] The Codex and the top bar use one shared rule for whether a dungeon sends Roused monsters.
- [ ] Tests cover the tooltip in the Old Delve and in the Underfold.

## Notes
Also fix the garbled arrows in the doc comments of `tools/headless/runner.ts` (comments only).

## Log
- 2026-12-22: Filed from the ETH-355 review. Nate asked for it to be fixed before Wave 6 goes to `main`. Wave 6 on `m56-wave-6`, branch `eth-365-topbar-roused`, side by side with ETH-366.
