---
id: ETH-442
title: Classify Husk nurse and hatch casters as casters in enemyKind
type: bug
status: in-progress
priority: P1
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-416]
assignee: codex
created: 2026-12-26
updated: 2026-12-28
---

## Summary
Ensure `enemyKind()` classifies monsters with `hatch` abilities (such as `monster.husk_nurse`) as casters so **Focus: Casters** and anti-caster abilities target them.

## Why
`enemyKind()` in `src/sim/combat/focus.ts:26-30` defines `caster` as `ranged || hasMonsterTag(enemy, 'heal') || hasMonsterTag(enemy, 'buff')`. Because `ability.m_hatch` (`src/content/monsterAbilities.ts:500-515`) is tagged `['utility']` with `target: 'self'`, `enemyKind(huskNurse)` returns `{ caster: false, ranged: false }` (reproduced). **Focus: Casters**, Lorekeeper **Hush**, Runeward silence circle, and Vanguard disrupt all ignore the Husk nurse, breaking the primary Pale Orchard counterplay described in the Codex.

## Acceptance criteria
- [ ] Update `enemyKind()` in `src/sim/combat/focus.ts` so monsters carrying a `hatch` ability return `caster: true`.
- [ ] Verify `tactic.focus_casters` targets Husk nurses, and anti-caster abilities (Lorekeeper `ability.hush`, Runeward silence circle, Vanguard disrupt) trigger on Husk nurses in The Pale Orchard.
- [ ] Add sim regression tests in `test/sim/paleOrchard.test.ts` (or a focused test) for `enemyKind(huskNurse)`, `tactic.focus_casters`, and `ability.hush`.

## Spec
Use `isHatchAbility` on the monster's abilities, including template grants. Hatching qualifies a monster as a caster even while the ability is on cooldown. It gives no ranged reach and leaves other utility powers alone. Update the Casters description. No save or ability changes.

In fixed-seed combat, verify that `tactic.casters` picks the nurse over a weaker melee foe, Hush silences her, Null Circle targets her alone and Overpower targets her without a wounded ally. Check a melee foe as a negative control.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #411 / #413, ETH-416).
- 2026-12-28: Planned for M6.1 wave 1, Codex's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Nate approved implementation. Codex started ETH-442 alongside ETH-443 and ETH-345 in M6.1 wave 1. Preparing in `.claude/worktrees/eth-442` on `eth-442-prep` at `56816ec1` pending `m61-wave-1`. Peer review priority is High (AI targeting).
