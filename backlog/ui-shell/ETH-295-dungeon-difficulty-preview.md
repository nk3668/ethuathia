---
id: ETH-295
title: Show expected dungeon difficulty in Prepare
type: feature
status: idea
priority: P2
milestone: M5.5
epic: ui-shell
size: S
assignee: codex
depends_on: [ETH-230]
created: 2026-12-14
updated: 2026-12-14
---

## Summary
Show expected dungeon difficulty in Prepare.

## Why
Help a player compare the two descents before choosing a dungeon.

## Acceptance criteria
- [ ] Extend the ETH-230 picker with a relative difficulty label and a short explanation using public depth ranges, Danger and the length of the return trip.
- [ ] Distinguish the Underfold's similar opening from its much harder deep floors. Keep rolled depths, unseen encounters and undiscovered strata hidden.
- [ ] Verify readable, accessible text for both dungeons and locked states. Avoid suggesting a personal win probability. Recheck the labels against ETH-166.

## Notes
Coordinate with the M5.5 capstone (ETH-166). Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Dependencies reviewed in the M5.5 split; unchanged. ETH-166 now depends on this item.
