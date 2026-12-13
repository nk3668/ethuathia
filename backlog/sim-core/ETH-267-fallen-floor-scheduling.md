---
id: ETH-267
title: Review monster turns on floors with only fallen adventurers
type: bug
status: idea
priority: P2
milestone: later
epic: sim-core
size: S
depends_on: []
created: 2026-12-12
updated: 2026-12-12
---

## Summary
Decide whether a fallen adventurer should keep a floor active for monsters.

## Why
The actor scheduler includes every party member’s floor. Zone pulses and corpse decay require a living member. A Burning monster can die on a floor where the last living adventurer has departed if a fallen ally remains.

## Acceptance criteria
- [ ] Compare an empty floor, a fallen-only floor and a floor with a living ally using the same status timer.
- [ ] Agree on one activity rule and verify energy, status ticks, zones and corpse decay during absence and upon return.
- [ ] Verify a split living party still simulates both floors and a remote kill cannot duplicate rewards.

## Notes
In a two-floor test, a 1 HP rat with Burning survived five steps on a completely vacated floor but died with only a fallen member present. Compare src/sim/step.ts with src/sim/combat/zones.ts.

## Log
- 2026-12-12: Filed during the [ETH-262 review](../combat-items/ETH-262-status-kill-credit.md) for later consideration.
