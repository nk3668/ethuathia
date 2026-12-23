---
id: ETH-392
title: Use the adventurer colors on the Prepare screen
type: feature
status: done
priority: P3
milestone: M5.6
epic: ui-shell
size: S
depends_on: [ETH-380]
created: 2026-12-23
updated: 2026-12-23
---

## Summary
Show each party slot's color (ETH-380) on the Prepare screen's party, tactics and talent panels.

## Why
ETH-380 gives each slot one color on the map, the cards and the log. Prepare is where the player sets the slots up, so it should match. It was left out of ETH-380 because ETH-384 is reworking the same panels.

## Acceptance criteria
- [x] The party, tactics and talent panels show each slot's number in its color, from `src/ui/partyColors.ts`
- [x] The slot number or name is always there too, so color is never the only sign

## Notes
- UI only. It was to wait for ETH-384; Nate chose to do it first, so ETH-384 takes in these changes when it merges `main`.
- Also left out of Wave 16 because ETH-384 changes the file: the Follow button's tooltip in `src/ui/map/MapControls.tsx` still says it keeps "the first one if none is selected" in view, which ETH-381 made untrue. Suggested text: "Keep the followed adventurer in view (the label at the top of the map says who)".

## Log
- 2026-12-23: Split from ETH-380 by Claude, in the plan Nate approved. Not placed in a wave yet.
- 2026-12-23: Nate asked for it in the Wave 16 PR ([#371](https://github.com/nk3668/ethuathia/pull/371)), ahead of ETH-384. Done: the party, tactics and talent panels use the slot badge; locked slots keep a plain number. The Follow button tooltip in Notes is corrected too.
- 2026-12-23: For ETH-384 when it merges `main`: `PARTY_HUES` is gone from `src/ui/map/glyphs.ts`. Use `SlotBadge` where it shows a slot number, and `partyColor(slot)` (1-based) for its dots and chart bars.
