---
id: ETH-402
title: Fix the backup export after a failed load and two overlapping controls
type: bug
status: done
priority: P2
milestone: M5.6
epic: ui-shell
size: S
depends_on: [ETH-399]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
Three small problems found while building Wave UI-2: a save export that is really a blank new game, a tooltip over its own open menu, and an ability strip over the map buttons.

## Why
The export matters most: after a save fails to load, a player who exports a backup gets a file with none of their progress and may trust it. The other two hide controls or text the player needs (`CLAUDE.md` §8).

## Acceptance criteria
- [x] After a save fails to load, "Export as text" and "Export to file" in Options give the stored save exactly as it is, and say so. If it can't be read, they are disabled with the reason.
- [x] With a save that loaded, both exports work as before.
- [x] The auto-pause button's tooltip closes when its menu opens and stays closed while the menu is open.
- [x] While possessing, the ability strip covers none of the map's buttons (Follow, Whole floor, Legend, help) at 1400x850, 1600x950 or in a narrow window.
- [x] Tests cover the export after a failed load and the tooltip. The strip is checked in the browser. `docs/VISUAL-DESIGN.md` matches.

## Notes
- `profileStore.storedSave()` (ETH-399) already reads the stored text; the Start over dialog's backup uses it.
- The auto-pause menu is `AutoPauseQuickMenu` in `TopBarControls.tsx`. Check the top bar's other menus for the same overlap.
- The strip is `PossessedStrip.tsx`, the map buttons `MapControls.tsx`.

## Log
- 2026-12-24: Filed at Nate's request as one item, from the ETH-399 and ETH-401 builds. Planned for Wave UI-3 with ETH-227.
- 2026-12-23: Claimed in Wave UI-3 (Claude), on branch eth-402-ui-2-follow-ups from m56-ui-wave-3.
- 2026-12-23: Built and reviewed by Claude; 4,863 tests pass. The strip was measured in the browser at four sizes, with the long ability list and the foes strip injected into the page. Peer review: Medium.
- 2026-12-24: Nate had the map Legend button tooltip added, which overlapped its open legend the same way. Done in PR #382; 4,866 tests pass. Merged on the go-ahead from Nate, with no outside review on record.
