---
id: ETH-277
title: "Fix sleeper wake/noise on thrown flasks and exclude sleepers from awake monster supports"
type: bug
status: in-progress
assignee: codex
priority: P2
milestone: M5.4.1
epic: bestiary
size: M
depends_on: [ETH-042, ETH-097, ETH-237]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Wake and alert sleepers hit by thrown flasks, and stop awake monster supports from buffing or hiding behind sleeping allies.

## Why
Two cross-system sleeper bugs bypass `ETH-097` stealth/wake rules: (1) `THROW_ACTION.execute` (`src/sim/combat/throw.ts:62-81`) runs flask effects (`Thunderpod`, `Hobbling tar`) on a visible sleeping monster without calling `alertMonsterOnDamage` or `makeNoise`, leaving the target and its room group asleep with zero alert; and (2) `isAlly` and `visibleAllies` (`src/sim/combat/roles.ts:34-75`) include sleeping monsters, so awake supports (`Vigil lector`, `Moss tender`, etc.) cast wards/spurs onto sleepers adjacent to adventurers and `ACT_HANG_BACK` treats sleepers as front-liners.

## Acceptance criteria
- [ ] Call `alertMonsterOnDamage` when hostile thrown flask effects land (matching `ETH-261` effect-landing rules) and emit `makeNoise` in `THROW_ACTION.execute`.
- [ ] Exclude sleeping monsters (`monster?.asleep === true`) from `visibleAllies` / monster support targeting and `ACT_HANG_BACK` ally selection.
- [ ] Cover both interactions with deterministic fixed-seed sleeper tests.

## Notes
Source: PR #204 (`ETH-042`), PR #214 (`ETH-237`), and PR #220 (`ETH-097`), findings `S7-01` (merged with `S6-04`) and `S8-02`.
- Files: `src/sim/combat/throw.ts:54-81`, `src/content/kitItems.ts:33-65`, `src/sim/combat/roles.ts:34-75, 237-299`, `src/sim/combat/roleSpells.ts:93-114`, `src/sim/abilities/targets.ts:178-228`, `src/sim/abilities/useWhen.ts:141-144`, `src/sim/combat/sleep.ts:81-91, 114-130`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-13: Codex claimed M5.4.1 Wave 6 (ETH-265 and ETH-277) on m541-eth-277 in .claude/worktrees/m541-eth-277 from m541 at fb4443b. Nate authorized specs while Wave 5 remains open. Recheck after Wave 5 merges and wait for spec approval before implementation.
