---
id: ETH-385
title: Give gear from encounters the same Wits identify roll as floor pickups
type: feature
status: idea
priority: P3
milestone: M5.6
epic: combat-items
size: S
depends_on: [ETH-304]
created: 2026-12-23
updated: 2026-12-23
---

## Summary
An unidentified item that an encounter puts straight into an adventurer's pack should get the same one-time Wits roll to identify it as an item picked up from the floor.

## Why
Picking an item up rolls the adventurer's `identify` stat (`tryIdentifyOnPickup`, ETH-044, ETH-081). An encounter that gives an item to the pack skips that roll, so a high-Wits adventurer gets no benefit from it on a Treasure Vault chest.

## Acceptance criteria
- [ ] An item an encounter puts in the pack gets one identify roll for the adventurer who used the encounter, with the usual log line on success.
- [ ] It is still one roll per item: dropping it and picking it up again doesn't roll again.
- [ ] Items an encounter leaves on the ground are unchanged: they already get their roll when picked up.
- [ ] Fixed-seed tests cover the vault chest, an item granted to the pack and an item left on the ground.
- [ ] With no encounter used, T0 is identical. Any hash that moves otherwise is explained by the extra roll.

## Notes
- Two places in `src/sim/floors/encounterOutcomes.ts` add to the pack: `grant` (when `to` is `pack`) and the `loot` outcome.
- The roll draws from `state.rng.loot`, so a run that uses such an encounter changes afterwards.
- For the spec: whether the grant is announced before or after the roll. A floor pickup is announced first.

## Log
- 2026-12-23: Idea raised in Wave 14 (ETH-304). Filed at Nate's request, planned for M5.6 Wave 18.
