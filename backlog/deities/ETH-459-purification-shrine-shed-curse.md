---
id: ETH-459
title: Purification shrine to shed a mid-run curse
type: feature
status: idea
priority: P3
milestone: M8
epic: deities
size: S
depends_on: [ETH-070, ETH-105]
created: 2026-12-27
updated: 2026-12-27
---

## Summary
Allow the party to shed an active mid-run cursed modifier (from ETH-105) at a deity altar or purification shrine in the dungeon, forfeiting its reward multiplier bonus (and optionally spending Favor or an offering).

## Why
Thematic follow-up requested by Nate during ETH-105 spec review (2026-12-27). Complements mid-run opt-in curses by giving players an interesting risk-management exit at deity altars (`CLAUDE.md` §6).

## Acceptance criteria
- [ ] Encounter or altar choice removes one active mid-run curse modifier cleanly via `removeRunModifier`
- [ ] Forfeiting the curse removes its reward multiplier contribution and updates Run Summary / Run History accurately
- [ ] Asks via decision prompt when unanswered, with a stance rule

## Notes
Open design questions for M8 spec time:
- Does it remove a chosen curse or only the most recently accepted one?
- Does it cost Favor, gold, or only the curse's reward bonus?
- Can it undo a Black well Omen escalation as well as bespoke rare curses?

## Log
- 2026-12-27: Created as a thematic follow-up from ETH-105 (Nate liked the idea during Wave 8 spec review).
