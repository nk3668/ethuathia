---
id: ETH-270
title: Show damage and healing sources during runs and at run end
type: feature
status: done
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
- [x] Show damage amounts and percentages for basic attacks, abilities, consumables, equipment effects, damage over time and ground zones. Include individual status contributions and kills by source. Credit Thorned retaliation to the wearer under equipment.
- [x] Break down actual healing by direct healing, healing over time, healing zones, consumables and passive recovery. Exclude overhealing and keep shielding separate.
- [x] Count each point of HP lost or restored once. A zone pulse counts toward zones and a later status tick toward the relevant over-time category. Keep unknown sources separate. Verify mixed sources, refreshed and stacked effects, posthumous kills and log rollover.
- [x] Keep live cards compact and expose details on hover and keyboard focus. Hide zero-value categories and handle zero totals. For example, 410 attack damage, 2,170 ability damage and 2,240 Burning damage give 4,820 total and a 46.5% damage-over-time share.
- [x] Reuse the breakdown in the immediate run summary. Verify final totals include the last turn and agree with live statistics across victory, retreat and wipe. Starting another run must not mix results.

## Notes
Coordinate attribution with [ETH-262](../combat-items/ETH-262-status-kill-credit.md), including nonlethal ticks. Extend [run metrics](../../src/ui/stores/runMetrics.ts), [This Run](../../src/ui/stats/ThisRunStats.tsx) and the existing [run summary](../../src/ui/shell/RunSummary.tsx). Share calculations and presentation across both views.

## Review decisions
1. **B.** Group damage by category. Defer a full list of every ability and item.
2. **B.** Include healing sources alongside damage.
3. **A.** Give equipment effects their own category and credit the wearer.
4. **B.** Hide empty categories.
5. **B.** Live statistics and the immediate run summary share the same breakdown. [ETH-271](../lineage/ETH-271-historical-career-stats.md) covers option D's historical runs and career totals.

## Approved spec

### Player experience

- Keep **This Run** member cards compact. Expose details on hover and keyboard focus. Group damage into basic attacks, abilities, consumables, equipment, damage over time and ground zones. Show actual damage, percentage of that member's damage and kills by source, with named statuses under damage over time. Show actual healing by direct healing, healing over time, healing zones, consumables and passive recovery, with named healing statuses. Show shielding separately.
- Calculate shares to one decimal place. For 410 basic attack damage, 2,170 ability damage and 2,240 Burning damage, show 4,820 total and 46.5% damage over time. Status rows are included in the parent totals. Hide rows with zero amount and zero kills, omit percentages when the total is zero, and show an empty state when there are no contributions.
- Replace **Zones & DoTs** with **Unattributed** when ownership is unknown. Retain known category and status names in its details. Show **Unknown source** on a member's breakdown when the owner is known but the category is missing. Damage taken stays a separate measure.
- Use the same breakdown and calculations inside the immediate summary's party section on victory, retreat and wipe, including fallen members and the unattributed totals. ETH-271 covers Run History and career totals.

### Attribution and lifecycle

- Extend the existing combat events with typed category and credited actor where HP changes. Use the actual amounts from attacked, damaged and healed, after mitigation, shields, overkill and overhealing. Recognize ability weapon strikes from the strike's ability context, consumables from their effect context, and equipment procs from the equipment bundle. Credit Thorned retaliation to the wearer. Keep the ordinary weapon hit in basic attacks and count a separate gear proc only for its own HP delta. Keep producer details consistent with item identification.
- Reuse ETH-262's exact tick metadata and ActiveStatus.by for per-instance ownership, including refreshes, stacks, cross-floor owners and fallen owners. Count a zone pulse under zones and a later status tick under damage or healing over time. Count recovered events as passive recovery and actual corpse-consumption healing as direct self-healing. Keep casts and existing defense and control counters on their event paths.
- Count kills once per settled death using the actual lethal source. Carry the source through kill settlement for attacks, abilities, equipment, consumables, statuses and zones. Where an effect death produces a died event without killed, connect the settled death to its lethal HP event for telemetry while preserving reward and trigger rules. Keep party IDs for posthumous credit. Exclude known nonparty damage from party contributions. Read source attribution from the exact HP event.
- Fold every incoming batch in tallyRunMetrics before the log is capped at 500 events. Capture the final metrics alongside the immediate report in runStore when App receives onRunEnded. PacedRunner already flushes the final event batch before that callback. Clear final and live metrics at the next run, including Rematch and auto-restart.

### Options reviewed with Nate

1. **Self-applied status ownership.** A. Treat a missing applier as the holder. B. Record an optional explicit self-application marker alongside the existing external applier. C. Leave all statuses without an applier unattributed. Recommend **B** so self-applied regeneration earns credit and legacy or source-less statuses stay unattributed. Give the marker the same refresh and stack lifetime as the existing applier and keep death-message attribution intact.
2. **Revival and environmental healing.** A. Count actual revival HP as direct healing credited to its reviver and environmental fountain healing as direct healing with unattributed ownership. B. Add dedicated categories. C. Exclude both. Recommend **A** to account for restored HP using the existing categories. Starting vitals and HP gained or lost from maximum-HP bookkeeping are outside the combat breakdown.

### Save impact

The UI breakdown is transient and requires no profile or history migration. If decision 1B is approved, the optional self-application marker is additive to serialized active statuses. Legacy status records without ownership continue to load as unknown.

### Verification

- Cover mixed strike/effect sources, Thorned, zones and their later ticks, refreshes, stacks, cross-floor and posthumous contributors, old saves and save/load with the optional marker, exact lethal source, shields, overkill and overhealing. Check existing kill rewards and triggers.
- Extend runMetrics and UI coverage for percentages, zeros, unknowns, split batches and log rollover. Verify keyboard focus and hover, final-event totals matching live data across victory, retreat and wipe, and isolation across fresh starts, Rematch and auto-restart.
- Run the full check and a 20-seed T0 identity comparison against the item base. If an approved self-application marker survives into the terminal state, investigate metadata-only hash diffs and verify matching gameplay state and outcomes. Extended 200-seed verification remains on hold.

## Log
- 2026-12-12: Nate selected the detailed breakdown with compact cards during ETH-262 Q5. Filed for M5.4.1 on `m541`, proposed Wave 3 (ETH-265 and ETH-270).
- 2026-12-12: Nate selected B, B, A, B, B and requested a separate item for option D. All five design questions are resolved. Implementation has not started.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 3 on `m541`. Nate will review the item spec before implementation.
- 2026-12-14: Codex claimed ETH-270 for M5.4.1 Wave 7 (ETH-270 and ETH-274) on m541 at cd423bb. Branch m541-eth-270 in .claude/worktrees/m541-eth-270. ETH-222 and ETH-262 are done. Spec approval pending.
- 2026-12-14: Nate selected GPT-6.2 Sol for the Codex item worker. Proposed spec recorded for Wave 7. Awaiting Nate's review.
- 2026-12-14: Nate approved the spec with 1B and 2A. Record explicit self-application and keep missing ownership unattributed. Count revival HP as direct healing by the reviver and fountain HP as unattributed direct healing.
- 2026-12-14: Opened [PR #253](https://github.com/nk3668/ethuathia/pull/253) into m541. The self-application marker is limited to statuses with HP-changing triggers. The final report uses transient metrics and excludes historical runs. ETH-271 covers history. Full npm run check passed on the b317205 code (3,274 tests in 269 files). At cb65ada all 20 seed hashes matched cd423bb. No balance changes. Extended 200-seed runs remain on hold.
- 2026-12-14: Edge at 1440 × 960 with bundled fonts matched hover, keyboard focus and the immediate retreat summary after 43,505 events (2,176 damage, 644 healing, 188 kills), without overflow or console errors. Automated checks cover all outcomes, final worker flush and run reset.
- 2026-12-14: Self-reviewed the published b317205 changes against m541 at cd423bb for source attribution, actual HP, kill settlement, status ownership, save compatibility, live and final parity and run isolation. No actionable findings, comments or CI results. Awaiting independent review. ETH-274 is the other item in this final M5.4.1 wave.
- 2026-12-14: Independent review of 8d32287 on [PR #253](https://github.com/nk3668/ethuathia/pull/253) found no blockers. Addressed both suggestions. The empty tooltip message occupies its own line and status rows sort by descending contribution with ties broken by ID. Added regression coverage. Edge confirmed the line break on hover and keyboard focus, matching populated live and summary totals and no overflow or console errors. Full npm run check passed (3,275 tests across 269 files). These UI-only revisions leave the verified 20-seed results unchanged. Closing ETH-270 into m541. ETH-274 remains in Wave 7.
