---
id: ETH-343
title: Separate distinct stuck rules and resolve Rally in the harness
type: bug
status: pending-review
priority: P2
milestone: M6.1
epic: tools-balance
size: S
depends_on: [ETH-330]
assignee: antigravity
created: 2026-12-17
updated: 2026-12-28
---

## Summary
The stuck report groups distinct custom rules together and prints an unknown condition for Rally on bosses. Keep rule identity useful when comparing runs.

## Why
`tools/headless/stuckReport.ts:47–54,125–128` strips every numeric index. The cautious preset at `tools/headless/config.ts:123–131` has three different conditions leading to retreat. A probe produced one key for rows 2, 3 and 5. Rally uses the extra index `BASELINE_RULES.length` at `src/sim/ai/engine.ts:334`.

## Acceptance criteria
- [ ] Distinguish the three cautious retreat conditions and keep seed lists and totals correct in regular and comparison tables.
- [ ] Resolve the extra Rally rule to `cond.boss_rally` and `act.rally`. Keep a safe fallback for unknown historical references.
- [ ] Test index shifts across baseline revisions, notices and legacy JSON. Keep default reports and sim hashes unchanged.

## Notes
Continue aligning equivalent baseline rules by condition and action across revisions. Use condition metadata or preserve identifying information for own rules where the condition is unavailable.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#289](https://github.com/nk3668/ethuathia/pull/289).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate. Rally is no longer the only rule indexed past the baseline: the section, vent, front, slay, fetch and trap rows are too (`src/sim/ai/engine.ts`), so resolve those as well.
- 2026-12-28: Implemented in `tools/headless/stuckReport.ts` and `tools/headless/runner.ts` with tests in `test/tools/stuckReport.test.ts` (PR pending). `StuckRecorder` now receives `ownRules` so `own` rules carry condition ids (`own#2 cond.hurt_no_healing`, etc.); `ruleKey` strips `#\d+` only for `baseline`/`own` labels with a known condition id, keeping legacy `own#N`, tactic labels, and unknown historical `baseline#N ?` references distinct. All rules indexed past `BASELINE_RULES.length` (Rally, section, vent, front, slay/foe, fetch, trap, underfoot, bounty, curse) resolve through existing `baselineRuleAt` with no `src/sim/` changes.
