---
id: ETH-336
title: Align Under fire and Rush the caster with damaging zone casters
type: bug
status: idea
priority: P2
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-251, ETH-139]
assignee: codex
created: 2026-12-17
updated: 2026-12-28
---

## Summary
The Thornsower and Cinder-flue count as ranged casters for focus, yet Under fire ignores both even when they can place a damaging patch on the adventurer.

## Why
`src/sim/combat/monsterPowers.ts:57–89` filters offensive reach to bolts, blasts and hexes. `src/sim/combat/roles.ts:302–324` uses that filter for a condition described as covering attacks from a distance. Both monsters had a zone in range at three tiles and failed `reachesWithOffence`.

## Acceptance criteria
- [ ] Agree how damaging zone casts, cooldowns, silence and depleted MP should affect Under fire and Rush the caster. Match the condition, action and help text.
- [ ] Exercise both monsters on a fixed map in and out of range. Keep zone escape, personal tactics and attack priority intact.
- [ ] Keep support-only smoke distinct and cover any effect on the shared flee logic and existing bolt, blast and hex users.

## Notes
ETH-331 concerns speed effects and pursuit. This issue concerns which foes the rules recognize in the first place. Avoid granting a direct bolt attack to a zone caster.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#269](https://github.com/nk3668/ethuathia/pull/269), [#293](https://github.com/nk3668/ethuathia/pull/293).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 wave 5, Codex's lane (Nate). Its spec needs Nate's approval before it is built.
