---
id: ETH-435
title: Stop a Reaver's Berserker charge trading steps with Keep away
type: bug
status: idea
priority: P3
milestone: later
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-26
updated: 2026-12-26
---

## Summary
A Reaver with the Berserker charge and the *Keep away* range option steps toward an enemy with `act.charge` and back with `act.hold_range`, over and over.

## Why
Any combination of tactics is meant to be valid (`CLAUDE.md` §5.2), and trading steps wastes turns in a fight.

## Acceptance criteria
- [ ] A Reaver with both picks settles on one behavior behind an ally in melee, tested over 20 turns or more with a foe that steps back after striking
- [ ] The texts say which pick wins

## Notes
ETH-031 had the same problem with its *Bounty hunter* habit and settled it from the adventurer's picks alone (`standsBack` in `src/sim/quests/bountyRules.ts`), not from who stands next to whom.

## Log
- 2026-12-26: Found by the ETH-031 reviewer and builder. It happens without that item's habit too.
