---
id: ETH-454
title: Scale Overlay.Ordered staircase checkmark halo to cell size in Fit mode
type: bug
status: idea
priority: P3
milestone: later
epic: map-renderer
size: S
depends_on: [ETH-418]
created: 2026-12-26
updated: 2026-12-26
---

## Summary
Scale the `Overlay.Ordered` staircase checkmark stroke and halo to cell dimensions so it stays inside small cells in Whole floor (`fit`) mode and leaves no stale pixels when toggled off.

## Why
`src/ui/map/MapRenderer.ts:395-413` draws a fixed `line * 4` outer background halo starting at `py + view.cellH * 0.17`. Whenever `view.cellH <= 11 * line` (common in Underfold Fit mode on `96×48` / `80×40` floors or compact viewports), the halo spills into `(x, y - 1)` (and `(x - 1, y)` at narrow widths). Because incremental redraw only clears the staircase tile itself, spilled outline pixels persist after `Overlay.Ordered` toggles off.

## Acceptance criteria
- [ ] Scale the `Overlay.Ordered` checkmark stroke and halo in `src/ui/map/MapRenderer.ts` to `cellW`/`cellH` (e.g., using `markThickness(cellH)` from `theme.ts`) so all pixels stay inside `[px, px + cellW]` × `[py, py + cellH]` and never leave stale pixels on toggle-off.
- [ ] Add a renderer test exercising a compact Fit-mode cell size (`cellH <= 10`, `cellW <= 6`) verifying all stroke coordinates remain within the cell bounds.

## Notes
`test/ui/routeOrder.test.tsx:252-270` only exercises `cellH = 80, cellW = 48` (`12×5` map in `600×400`).

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #410 / #413, ETH-418).
