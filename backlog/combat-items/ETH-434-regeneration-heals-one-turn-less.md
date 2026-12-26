---
id: ETH-434
title: Make Regenerating heal as many turns as its text says
type: bug
status: idea
priority: P3
milestone: later
epic: combat-items
size: S
depends_on: []
created: 2026-12-26
updated: 2026-12-26
---

## Summary
Food that starts Regenerating heals one turn less than its text says. A field ration says 1 HP a turn for 10 turns and heals 9 HP; a honey cake says 2 HP a turn for 8 turns and heals 14.

## Why
Every number the player reads should be true (`CLAUDE.md` §1). The gap matters more under the Ravenous Omen (ETH-053), where a rank 2 honey cake says 2 turns at 1 HP and heals 1.

## Acceptance criteria
- [ ] A meal heals the amount its text states, with and without Ravenous
- [ ] The field ration and honey cake descriptions, the Field Rations node, the `fieldRations` capacity text, the `act.eat_ration` description, the Ravenous rank texts, the meal tooltip line and `docs/GAME-DESIGN.md` §6 all agree with the game

## Notes
- **Cause:** a status caught on the holder's own turn loses a turn at that turn's end, while Regenerating heals only at a turn's start.
- **To reproduce:** possess a hurt adventurer, eat a ration and add up the `healed` events.
- Two ways out: correct the texts (no balance change), or let the heal run its full length (changes runs, so it needs the balance checks).
- ETH-404 asks the same question about short burns; settle them together.

## Log
- 2026-12-26: Found while building ETH-053; confirmed by its reviewer. The behavior is older than that item.
