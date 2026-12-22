---
id: ETH-366
title: Show upgrade names in full in the town trees
type: bug
status: done
priority: P2
milestone: M5.6
epic: town-meta
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-22
---

## Summary
In the Town side panel, upgrade names in the tree are cut to fragments such as "Thir d..." and "Cou nc...", and the panel scrolls sideways.

## Why
The side panel is 360 px wide (`--side-width`), and `NodeTree` divides it evenly by the widest row's column count. That leaves about 65 px per upgrade, less padding, the status icon and the rank. Names break in the middle of words and stop after two lines. The player has to hover each upgrade to learn what it is.

## Spec
- **Space in the node.** The name has the node's full width. The status icon, cost and rank sit on one line under it, node padding is 4 px, the line clamp and `overflow-wrap: anywhere` are gone, and the default row height is 68 px (gap 32 px, so the two-line tier gate label no longer touches a node).
- **Wrapping tiers.** Node space alone cannot work: four cells share about 290 px, about 61 px of text each, and "Quartermaster's" is about 101 px at body size. `NodeTree` measures each cell's min-content width and `kit/nodeTreeLayout.ts` puts as many cells on a tier's line as all its nodes fit, keeping pick-one pairs together. Unwrapped tiers keep their columns. In a wrapped tree a line that would pass behind a node bends through a gap between cells. "or" marks and tier dividers come from the same geometry.
- **Side width unchanged.** A panel wide enough for four such columns (about 550 px) would squeeze the map and the Prepare columns.
- **Sideways scroll.** It was the Class Mastery list, not the tree. Its narrow two-column layout now follows the list's own width (container query) instead of the window's.

## Acceptance criteria
- [x] In every town building, each upgrade's full name is readable in the tree without hovering, and no word is broken in the middle, at window widths of 1280, 1400 and 1920 px and in the narrow layout.
- [x] The Town panel does not scroll sideways at those widths.
- [x] Status, rank and cost stay visible, and prerequisite lines, "or" marks and tier dividers still line up.
- [x] The class talent trees on the Prepare screen, which share `NodeTree`, look the same or better.
- [x] `docs/VISUAL-DESIGN.md` §5.2 matches the result.

## Log
- 2026-12-22: Filed from the ETH-342 browser check. Nate asked for it to be fixed before Wave 6 goes to `main`. Wave 6 on `m56-wave-6`, branch `eth-366-tree-names`, side by side with ETH-365.
- 2026-12-22: Done. Browser check at 1280, 1400, 1920 and 900 px: before, 48 to 51 of 68 town names were clipped and the panel scrolled sideways by 223 to 255 px; after, no name is clipped or split, no node overflows or overlaps, and nothing scrolls sideways. Vanguard's Bulwark talent tree is also clean (6 to 10 clipped names before at 1280, 1400 and 900 px). Only that talent tree was measured. `npm test` 4005 of 4005, typecheck and lint clean. Peer-review priority Low (UI layout, no new data).
- 2026-12-22: PR [#328](https://github.com/nk3668/ethuathia/pull/328) into `m56-wave-6`. Self-review of the code and screenshots found no issues. Nate authorized merging this wave's item PRs into the wave branch.
