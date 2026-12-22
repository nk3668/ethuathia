---
id: ETH-298
title: Add Cartographer scouting and route preferences
type: feature
status: idea
priority: P2
milestone: M5.7
epic: town-meta
size: M
depends_on: [ETH-297, ETH-301]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Add Cartographer scouting and route preferences.

## Why
Let players plan a route in town and understand the party's choice at a fork.

## Acceptance criteria
- [ ] Define the next Cartographer upgrades with Nate. Candidate benefits include advance terrain clues, supply hints and route scouting. Reserve the third dungeon for later.
- [ ] Expose route preferences in Prepare and use party stance as a fallback. Decide here whether the bonus-section entry rules (stance-driven in ETH-293) get a per-type override too. Explain the tradeoff and choice in the AI trace using only available knowledge.
- [ ] Keep idle play moving without an answer, honor retreat and preserve choices on auto-restart. Coordinate optional live prompts with ETH-226 in M6.
- [ ] Test two different preferences on the same seed and check that scouting respects hidden depth and existing exploration talents.

## Notes
See the M5.7 plan in [the index](../INDEX.md). Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: whether section entry gets a per-type override is now decided here.
- 2026-12-22: Moved to M5.7 (Nate) with ETH-297.
