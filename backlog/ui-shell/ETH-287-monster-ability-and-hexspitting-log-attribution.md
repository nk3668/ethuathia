---
id: ETH-287
title: "Attribute non-bolt monster ability kills and templated Hexspitting attacks in logs"
type: bug
status: idea
priority: P2
milestone: later
epic: ui-shell
size: M
depends_on: [ETH-228, ETH-236]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Record the cast ability id on ability kills and attacks so Satchel charge and Hexspitting Sour hex render instead of 'bolt'.

## Why
`runCast` (`src/sim/abilities/cast.ts:181-188`) kills downed targets without passing the ability id, so `killerOf` (`src/sim/combat/death.ts:191-196`) scans `boltOf(entity)` (`!hasTag(a, 'area')`) and `deathPredicate` falls back to `'bolt'`, misreporting `Delver sapper` `Satchel charge` kills as `"delver sapper’s bolt"` (or `"sour hex"` if `Hexspitting`). Meanwhile `COMBAT_LOG_TEXT.attacked`/`missed` (`src/ui/shell/logText/combat.ts:120-158`) call `boltName(e.actorDef)` without templates, logging `template.hexspitting` attacks as `"with a bolt"`.

## Acceptance criteria
- [ ] Carry the cast ability id (or resolved weapon/bolt name) on ability-sourced `killed`, `attacked`, and `missed` events instead of inferring solely from `MONSTERS.get(def)`.
- [ ] Render `Satchel charge` on `Delver sapper` kills and `Sour hex` on `template.hexspitting` attacks/misses/kills in combat logs and death predicates.

## Notes
Source: PR #200 (`ETH-228`) and PR #208 (`ETH-236`), findings `S6-03` and merged duplicate `S7-02`.
- Files: `src/sim/abilities/cast.ts:181-188`, `src/sim/combat/death.ts:191-196, 243-245`, `src/sim/combat/monsterPowers.ts:22-29`, `src/content/monsterAbilityKinds.ts:22`, `src/content/galleryMonsters.ts:8-25`, `src/content/monsterTemplates.ts:219-234`, `src/ui/shell/logText/combat.ts:120-158`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
