---
id: ETH-392
title: Use the adventurer colors on the Prepare screen
type: feature
status: idea
priority: P3
milestone: M5.6
epic: ui-shell
size: S
depends_on: [ETH-380, ETH-384]
created: 2026-12-23
updated: 2026-12-23
---

## Summary
Show each party slot's color (ETH-380) on the Prepare screen's party, tactics and talent panels.

## Why
ETH-380 gives each slot one color on the map, the cards and the log. Prepare is where the player sets the slots up, so it should match. It was left out of ETH-380 because ETH-384 is reworking the same panels.

## Acceptance criteria
- [ ] The party, tactics and talent panels show each slot's number in its color, from `src/ui/partyColors.ts`
- [ ] The slot number or name is always there too, so color is never the only sign

## Notes
- UI only. Start once ETH-384 is merged.
- Also left out of Wave 16 because ETH-384 changes the file: the Follow button's tooltip in `src/ui/map/MapControls.tsx` still says it keeps "the first one if none is selected" in view, which ETH-381 made untrue. Suggested text: "Keep the followed adventurer in view (the label at the top of the map says who)".

## Log
- 2026-12-23: Split from ETH-380 by Claude, in the plan Nate approved. Not placed in a wave yet.
