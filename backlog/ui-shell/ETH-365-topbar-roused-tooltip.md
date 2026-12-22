---
id: ETH-365
title: Correct the floor tooltip's climb-out text in dungeons with Roused monsters
type: bug
status: done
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

## Spec
1. `FloorsSnapshot.dungeonId`, filled by `floorsSnapshot` from `configDungeon(state.config).id`. Derived only: nothing new in `RunState` and no `STATE_VERSION` change. It is the player's own pick, so it reveals nothing hidden.
2. `sendsRoused(def)` in `src/content/dungeons.ts` (`surge.surgeEcology` set and `localShare > 0`), used by the Codex and the top bar. The Codex text is unchanged.
3. Where Roused monsters are sent, the tooltip says: "A few more of them are marked variants, and some are Roused: monsters of that floor, strengthened by how much deeper the party went." Otherwise, and for an id with no def in the UI (a `--floor-type` harness dungeon), it keeps the old sentence. A hand-built map with no dungeon id reports the default, the Old Delve.

## Acceptance criteria
- [x] The snapshot carries the run's dungeon id, derived from the run config. Nothing is added to stored state, and state hashes do not change.
- [x] The tooltip keeps the current sentence only for a dungeon that sends no Roused monsters, and otherwise says that some are Roused and what that means.
- [x] The Codex and the top bar use one shared rule for whether a dungeon sends Roused monsters.
- [x] Tests cover the tooltip in the Old Delve and in the Underfold.

## Notes
Also fix the garbled arrows in the doc comments of `tools/headless/runner.ts` (comments only).

## Log
- 2026-12-22: Filed from the ETH-355 review. Nate asked for it to be fixed before Wave 6 goes to `main`. Wave 6 on `m56-wave-6`, branch `eth-365-topbar-roused`, side by side with ETH-366.
- 2026-12-22: Done. `npm run typecheck` and `npm run lint` clean; `npm test` 4007 tests passed (321 files); `npm run sim -- --seeds 20 --compare b31d5372` gives the same state hashes on all 20 seeds. Both tooltips checked in the browser with a party of two, with no console errors. Peer-review priority: Medium (the UI reads a new derived snapshot field).
- 2026-12-22: PR [#327](https://github.com/nk3668/ethuathia/pull/327) into `m56-wave-6`. Self-review found no issues. Nate authorized merging this wave's item PRs into the wave branch.
