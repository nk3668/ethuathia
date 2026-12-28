---
id: ETH-453
title: Tighten hatch doorway geometry, visible-brood discovery and section 11.6 guards
type: bug
status: idea
priority: P3
milestone: later
epic: combat-items
size: S
depends_on: [ETH-416]
created: 2026-12-26
updated: 2026-12-26
---

## Summary
Respect doorway diagonal restrictions in `hatchTile`, mark visibly hatched broods sighted/discovered immediately, and close §11.6 invariant/content-validation/corpse guards for `hatch`.

## Why
1. `hatchTile` (`src/sim/abilities/hatch.ts:23-32`) does not check `stepBlocker`, allowing a Husk nurse standing in an open doorway to hatch diagonally across doorframes (reproduced).
2. On visible `hatched` events, `COMBAT_LOG_TEXT.hatched` renders a live Codex link for `broodDef`, yet `brood.monster.sighted` stays `false` and `COMBAT_DOMAIN.discoveries.hatched` omits `broodDef` and its family (reproduced), causing duplicate sighting lines and `???` Explain tooltips if the brood leaves sight or dies before `turnEnd`.
3. `MonsterPart.hatched`/`hatches` lack runtime invariants in `src/sim/combat/invariants.ts`, `validateContent()` does not reject hatching `unique`/`boss` defs, and `leaveCorpse()` (`src/sim/combat/corpses.ts:85-89`) does not skip `victim.monster?.hatched === true`.

## Acceptance criteria
- [ ] Check `stepBlocker(state, user.floor, user.pos, d) === null` in `hatchTile` (`src/sim/abilities/hatch.ts`).
- [ ] When `sawBrood` is true on a `hatched` event, mark `brood.monster.sighted = true` and emit `seen` discovery for `broodDef` and its family from `COMBAT_DOMAIN.discoveries.hatched` (`src/sim/combat/index.ts`).
- [ ] Add runtime invariants for `MonsterPart.hatched`/`hatches` in `src/sim/combat/invariants.ts`, forbid hatching `unique`/`boss` monsters in `validateContent()` (`src/content/abilities.ts`, `src/content/bundles.ts`), and skip `victim.monster?.hatched === true` in `leaveCorpse()` (`src/sim/combat/corpses.ts`).

## Notes
Note `hatch.ts` was updated in M6 wave 1 (`isFirmGround` and `hunter` propagation); preserve those changes.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #411 / #413, ETH-416).
