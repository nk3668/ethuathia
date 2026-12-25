---
id: ETH-423
title: Correct the text that says monster MP never comes back
type: bug
status: idea
priority: P3
milestone: later
epic: bestiary
size: S
depends_on: []
created: 2026-12-25
updated: 2026-12-25
---

## Summary
The Thornsower's description says "its MP never comes back". Monsters do recover MP while no enemy is in sight.

## Why
The player should be able to trust what a description says (`CLAUDE.md` §1).

## Acceptance criteria
- [ ] The Thornsower's description is true: its MP doesn't come back while an enemy is in sight.
- [ ] No other player text or code comment says that monster MP never recovers.

## Notes
The text is in `src/content/groveMonsters.ts`. The rule is described at the MP field in `src/content/monsters.ts`. ETH-416's builder reports the same claim in comments in `src/sim/combat/roleSpells.ts`.

## Log
- 2026-12-25: Found while building ETH-416. It predates that item.
