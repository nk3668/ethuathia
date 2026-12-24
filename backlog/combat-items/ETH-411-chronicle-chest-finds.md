---
id: ETH-411
title: Give valuable gear from a chest its chronicle moment
type: feature
status: idea
priority: P3
milestone: later
epic: combat-items
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-24
---

## Summary
The run chronicle records a valuable find when an adventurer picks an item up from the floor. Gear an encounter puts straight in the pack, such as a Treasure Vault chest's, gets no such moment.

## Why
A vault chest often holds the best find of a run, and the chronicle leaves it out.

## Acceptance criteria
- [ ] A valuable, identified item from an encounter gets the same kind of moment as a floor pickup.
- [ ] An unidentified item gives nothing away: no moment while its value is hidden.
- [ ] One item never gets two moments.

## Notes
- The moment is `CHRONICLE_VALUABLE_FIND` in `src/sim/items/index.ts`. Check the log highlight `HIGHLIGHT_VALUABLE_FIND` in `src/ui/shell/logText/items.ts` too.
- Since ETH-385 the opener may identify the item as they take it, so decide whether that is when the moment is recorded.

## Log
- 2026-12-24: Noticed while building ETH-385 (Wave 18), filed at Nate's request. Not placed in a wave.
