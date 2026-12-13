---
id: ETH-281
title: "Make stanceBlock yield to Briarfolk corpses and ready class healing abilities"
type: bug
status: idea
priority: P2
milestone: later
epic: adventurer-ai
size: S
depends_on: [ETH-179, ETH-205]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Update stanceBlock to yield below healBelowOf when a Briarfolk has a corpse in reach or an adventurer has a ready class healing ability.

## Why
Stance rules run before `BASELINE_RULES` (`act.cast_ability`, `act.consume_corpse`, `act.quaff_healing`). Unlike `habitYields`, `stanceBlock` (`src/sim/ai/stanceRules.ts:44-56`) still checks only `carriesHealingPotion(state, actor)`. Below `healBelowOf`, a Briarfolk standing by a corpse or an injured hero with a ready `Second Wind`/`Field Bandage`/`Mend` and no healing potion descends early under `Delve` or charges under `Reckless` instead of healing.

## Acceptance criteria
- [ ] Update `stanceBlock` (`src/sim/ai/stanceRules.ts`) to yield below `healBelowOf` when `carriesHealingPotion(state, actor) || corpseInReach(state, actor) || candidatesOf(ctx, 'heal', actor).length > 0`.
- [ ] Add tests without `withoutClassAbilities()` covering Briarfolk `corpseInReach` and ready class healing abilities under `Delve`/`Reckless`.

## Notes
Source: PR #164 (`ETH-205`) and PR #167 (`ETH-179`), finding `S1-01`.
- Files: `src/sim/ai/stanceRules.ts:44-56, 85-95, 144-150`, `src/sim/combat/habitRules.ts:43-49`, `src/sim/combat/corpses.ts:179-181`, `src/sim/ai/engine.ts:94-98`, `test/sim/stances.test.ts:25`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
