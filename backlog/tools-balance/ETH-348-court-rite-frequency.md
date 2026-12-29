---
id: ETH-348
title: Measure Rite of absolution in ordinary Hollow Court encounters
type: spike
status: done
priority: P3
milestone: M6.1
epic: tools-balance
size: S
depends_on: [ETH-253]
assignee: antigravity
created: 2026-12-17
updated: 2026-12-29
---

## Summary
Check how often Vow-keepers get a chance to cleanse allies in real Underfold runs and how often the rite succeeds.

## Why
PR #276 deferred this measurement. The controlled tests exercise `act.absolve_ally`, but the long-run report does not establish whether parties see the mechanic during play.

## Acceptance criteria
- [x] Record the seed range, party setup, revision and number of runs reaching the Court in a short sample.
- [x] Count Vow-keeper encounters, eligible afflictions, casts and successful cleanses. Distinguish absent targets from MP, cooldown or positioning limits.
- [x] Summarize whether the behavior warrants a balance follow-up. Leave tuning to ETH-166 and keep any measurement code offline and deterministic.

## Notes
See `src/content/courtMonsters.ts:38–44,87–101` and `src/sim/combat/roleSpells.ts:120`. Count `ability.m_rite_of_absolution` separately from Warding rite. A small control-focused sample can supplement the normal party if it produces no opportunities.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#276](https://github.com/nk3668/ethuathia/pull/276).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Done in [#479](https://github.com/nk3668/ethuathia/pull/479) (`3ca58148`, Low priority, spike measurement only). Added offline deterministic tool `tools/measure-court-rite.ts` (`<= 20` seeds/invocation) and [ETH-348-report.md](ETH-348-report.md) against `b5695310`. Results (seeds `1..20` each, `dungeon.underfold`, `contract.recover_relic`, all live floor features on): `ordinary` 1/20 reached Court (seed 20, victory d25, 47 keepers/40 engaged, 81 Rite casts / 81 cleanses of `status.burning`, 0 Warding rites); `forced_ordinary` (lvl 12) 14 casts / 14 cleanses, 0 Warding rites; `forced_control` (lvl 12) 56 casts / 97 statuses cleansed (1.73/cast), 0 Warding rites. Primary limits on engaged decisions: absent targets (49.7%–95.1%), 5-turn cooldown (1.6%–24.7%), and self-only affliction (0.4%–13.8%); MP=10 rarely runs dry before death (55/68 killed keepers held `>= 2 MP`). Structural finding: `template.hexspitting` (`role: 'caster'`) causes `monsterRules()` to replace custom Vow-keeper rules with `ROLE_RULES.caster`, stripping `act.absolve_ally` (100% of `eligible_not_chosen` engaged decisions: 25 in seed 20, 9 in `forced_control`). No urgent tuning needed before ETH-166. Verified: `typecheck` pass, `lint` pass (0 errors/warnings), 489/489 test files (6,669/6,669 tests) green across immediate rerun of 2 parallel load-timeout files (`test/tools/forks.test.ts`, `test/sim/collapsedSurveyPlay.test.ts`); single-count fix on `eligibleNotChosenByTemplate` verified on `forced_control 2 1 2500 12`.
