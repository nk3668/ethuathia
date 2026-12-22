---
id: ETH-367
title: Remove the extra window scrollbar and the unused upgrade tree styles
type: bug
status: done
priority: P3
milestone: M5.6
epic: ui-shell
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-22
---

## Summary
The window shows its own vertical scrollbar beside the panels' scrollbars. `UpgradeTree.module.css` also still holds rules that nothing uses. Nate asked for the two to be one item.

## Why
The app is meant to fill the window exactly, with each panel scrolling by itself. The outer scrollbar takes up width and scrolls to empty space. The unused rules are copies of ones that now live in `src/ui/kit/NodeTree.module.css`, so an edit to them has no effect.

## Acceptance criteria
- [x] No scrollbar appears on the window itself, on the Prepare screen or during a run, at 1280, 1400 and 1920 px and in the narrow layout. Each panel still scrolls to its end.
- [x] Keyboard focus, tooltips and screen-reader text still work.
- [x] Every rule in `src/ui/town/UpgradeTree.module.css` is used by `UpgradeTree.tsx` or `NodeFacts.tsx`, and the town trees look the same.

## Notes
- **Scrollbar:** seen on Prepare at 1400 px and during a run at 1920 px. It was there before ETH-366.
- **Likely cause, not confirmed:** `.sr-only` (`src/ui/base.css`) is `position: absolute`, and the scrolling areas in `AppShell.module.css` and `PrepareScreen.module.css` are not positioned. Such text far down a panel then sits outside the panel's clipping and makes the page taller. Measure first. Don't only hide the overflow on `body`: that can leave the page scrolled by keyboard focus.
- **Unused rules:** at least 22 classes, such as `node`, `edges`, `gate`, `tiers` and `rank`. Some names are used in other town files with their own stylesheet, so check by import and not by name.

## Log
- 2026-12-22: Filed at Nate's request after Wave 6, as a candidate for Wave 7.
- 2026-12-22: Placed in M5.6 Wave 9 (Nate).
- 2026-12-22: Cause confirmed by browser measurement (`.sr-only` and a Town tab SVG escaping static scroll containers). Added `position: relative` to the scroll containers and removed 24 unused rules from `UpgradeTree.module.css`, with a guard in `test/ui/upgradeTreeStyles.test.ts`. Related tests, typecheck and lint pass. The browser checks (no window scrollbar, focus and tooltips, town trees unchanged) are still to do, so no criterion is ticked yet.
- 2026-12-22: Checked in the browser on Prepare and in a run, in all six tabs. The page is exactly the window height and width at 1280, 1400 and 1920 px, and at 900 px in a run with the drawer closed and open. Every panel scrolls to its end, and focus, tooltips and the town tree work. Before the fix the page grew to 2,015 px in a 560 px window.
- 2026-12-22: Done in PR [#339](https://github.com/nk3668/ethuathia/pull/339) into `m56-wave-9`.
