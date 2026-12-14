---
id: ETH-270
title: Show damage and healing sources during runs and at run end
type: feature
status: in-progress
assignee: codex
priority: P2
milestone: M5.4.1
epic: ui-shell
size: M
depends_on: [ETH-222, ETH-262]
created: 2026-12-12
updated: 2026-12-14
---

## Summary
Keep each This Run card compact. Reuse the same damage, healing and kill breakdown in the live card tooltip and the end-of-run summary for victory, retreat and wipe.

## Why
Players comparing builds need to see how much each adventurer contributed, including delayed damage and healing. The shared Zones & DoTs line can hide those contributions.

## Acceptance criteria
- [ ] Show damage amounts and percentages for basic attacks, abilities, consumables, equipment effects, damage over time and ground zones. Include individual status contributions and kills by source. Credit Thorned retaliation to the wearer under equipment.
- [ ] Break down actual healing by direct healing, healing over time, healing zones, consumables and passive recovery. Exclude overhealing and keep shielding separate.
- [ ] Count each point of HP lost or restored once. A zone pulse counts toward zones and a later status tick toward the relevant over-time category. Keep unknown sources separate. Verify mixed sources, refreshed and stacked effects, posthumous kills and log rollover.
- [ ] Keep live cards compact and expose details on hover and keyboard focus. Hide zero-value categories and handle zero totals. For example, 410 attack damage, 2,170 ability damage and 2,240 Burning damage give 4,820 total and a 46.5% damage-over-time share.
- [ ] Reuse the breakdown in the immediate run summary. Verify final totals include the last turn and agree with live statistics across victory, retreat and wipe. Starting another run must not mix results.

## Notes
Coordinate attribution with [ETH-262](../combat-items/ETH-262-status-kill-credit.md), including nonlethal ticks. Extend [run metrics](../../src/ui/stores/runMetrics.ts), [This Run](../../src/ui/stats/ThisRunStats.tsx) and the existing [run summary](../../src/ui/shell/RunSummary.tsx). Share calculations and presentation across both views.

## Review decisions
1. **B.** Group damage by category. Defer a full list of every ability and item.
2. **B.** Include healing sources alongside damage.
3. **A.** Give equipment effects their own category and credit the wearer.
4. **B.** Hide empty categories.
5. **B.** Live statistics and the immediate run summary share the same breakdown. [ETH-271](../lineage/ETH-271-historical-career-stats.md) covers option D's historical runs and career totals.

## Log
- 2026-12-12: Nate selected the detailed breakdown with compact cards during ETH-262 Q5. Filed for M5.4.1 on `m541`, proposed Wave 3 (ETH-265 and ETH-270).
- 2026-12-12: Nate selected B, B, A, B, B and requested a separate item for option D. All five design questions are resolved. Implementation has not started.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 3 on `m541`. Nate will review the item spec before implementation.
- 2026-12-14: Codex claimed ETH-270 for M5.4.1 Wave 7 (ETH-270 and ETH-274) on m541 at cd423bb. Branch m541-eth-270 in .claude/worktrees/m541-eth-270. ETH-222 and ETH-262 are done. Spec approval pending.
