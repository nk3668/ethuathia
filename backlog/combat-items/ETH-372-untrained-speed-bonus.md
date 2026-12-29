---
id: ETH-372
title: Decide whether an untrained wearer keeps an item's full Speed bonus
type: bug
status: idea
priority: P3
milestone: M6.1
epic: combat-items
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-28
---

## Summary
A wearer who isn't trained with an item gets half its flat bonuses but all of its Speed bonus.

## Why
Training halves only flat (`add`) bonuses, and gear changes Speed by another operation. The tooltip says "half its bonuses", so the number shown to the player and the rule disagree.

## Acceptance criteria
- [ ] The spec decides whether training reduces Speed bonuses, and by how much.
- [ ] The tooltip, the training text and the AI's gear weighing all match what combat applies.
- [ ] Tests cover trained, untrained and unfit wearers of a Speed item.

## Notes
The rule is in `src/sim/items/training.ts` (`positiveBonuses`). Found in the ETH-363 build (M5.6 Wave 8). Changes balance if the bonus is reduced.

## Log
- 2026-12-22: Filed at Nate's request while planning M5.6 Wave 9.
- 2026-12-28: Planned for M6.1 wave 5, Claude's lane (Nate). Its spec needs Nate's approval before it is built.
