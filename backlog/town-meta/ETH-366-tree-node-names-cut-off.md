---
id: ETH-366
title: Show upgrade names in full in the town trees
type: bug
status: in-progress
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

## Acceptance criteria
- [ ] In every town building, each upgrade's full name is readable in the tree without hovering, and no word is broken in the middle, at window widths of 1280, 1400 and 1920 px and in the narrow layout.
- [ ] The Town panel does not scroll sideways at those widths.
- [ ] Status, rank and cost stay visible, and prerequisite lines, "or" marks and tier dividers still line up.
- [ ] The class talent trees on the Prepare screen, which share `NodeTree`, look the same or better.
- [ ] `docs/VISUAL-DESIGN.md` §5.2 matches the result.

## Log
- 2026-12-22: Filed from the ETH-342 browser check. Nate asked for it to be fixed before Wave 6 goes to `main`. Wave 6 on `m56-wave-6`, branch `eth-366-tree-names`, side by side with ETH-365.
