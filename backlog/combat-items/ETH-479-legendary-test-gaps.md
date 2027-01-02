---
id: ETH-479
title: Test Tripwright's Gloves in the hands slot and Candlemother on a shared heal
type: chore
status: idea
priority: P3
milestone: later
epic: combat-items
size: S
depends_on: [ETH-461]
created: 2027-01-01
updated: 2027-01-01
---

## Summary
Two gaps in the tests for ETH-461's legendaries, found by Codex in the [M6.2 wave 1 review](https://github.com/nk3668/ethuathia/pull/511#issuecomment-8284194583). The effects themselves work as intended.

## Why
- **Tripwright's Gloves:** both tests put the gloves in `ring1`, which the game never does, because gloves fit only `hands`. They pass because `wornItems` reads every slot. Codex tried all five traps with the gloves in `hands`, by step, shove and failed disarm, and all 15 cases were right.
- **Candlemother with Shared Wind:** ETH-461 changed how a shared self-heal is worked out, so that the bonus looks at each ally's own HP. No test covers the two together.

## Acceptance criteria
- [ ] `wear` in `test/sim/legendarySetup.ts` accepts `hands`, and both glove tests in `test/sim/legendaryArtifacts.test.ts` use it.
- [ ] With Shared Wind and Candlemother, and the caster and an adjacent ally on opposite sides of 40% HP, only the one below gets the bonus. Tested both ways round.

## Notes
Tests only, no change in play. The shared heal is in `runCast` in `src/sim/abilities/cast.ts`.

## Log
- 2027-01-01: Filed by Claude from Codex's review of [#511](https://github.com/nk3668/ethuathia/pull/511). Nate chose to merge the wave first if the findings weren't urgent.
