---
id: ETH-343
title: Separate distinct stuck rules and resolve Rally in the harness
type: bug
status: idea
priority: P2
milestone: M6.1
epic: tools-balance
size: S
depends_on: [ETH-330]
created: 2026-12-17
updated: 2026-12-21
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
