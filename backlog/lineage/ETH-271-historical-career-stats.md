---
id: ETH-271
title: Preserve historical run breakdowns and adventurer career statistics
type: feature
status: idea
priority: P3
milestone: M7
epic: lineage
size: M
depends_on: [ETH-048, ETH-119, ETH-270]
created: 2026-12-12
updated: 2027-01-01
---

## Summary
Extend [ETH-270](../ui-shell/ETH-270-damage-breakdown.md) to reopened run summaries and each adventurer's career. Let players compare earlier parties and see how an adventurer contributed over multiple runs.

## Why
The live panel and immediate summary describe one run. [Run history](../town-meta/ETH-048-run-history.md) retains a limited list of past runs, while [adventurer records](ETH-119-adventurer-records.md) already track lifetime kills and other totals under a stable identity.

## Acceptance criteria
- [ ] Reopen a retained run after saving and loading. Show the same per-adventurer damage, healing and kill breakdown seen when that run ended, independent of later runs and build changes.
- [ ] Accumulate career breakdowns once per completed run by stable adventurer ID. Reconcile with existing kill totals and keep adventurers with identical names distinct.
- [ ] Preserve career totals when old runs leave the recent history list. Reopening a summary never increments totals.
- [ ] Reuse the compact totals and detailed presentation from ETH-270 in history and the relevant adventurer record view. Preserve access for retained fallen and retired records.
- [ ] Load older saves safely. Mark missing breakdowns as unavailable and distinguish partial career coverage from a measured zero. Test save round trips and history trimming.

## Notes
Coordinate record views with [ETH-068](ETH-068-roster-lineage-core.md). Store compact aggregates in [run history](../../src/meta/slices/history.ts) and [adventurer records](../../src/meta/slices/adventurers.ts). Avoid storing the combat event log or recalculating old runs from current equipment.

## Log
- 2026-12-12: Nate requested option D as a separate follow-up during ETH-270 Q5. Proposed for M7 alongside the roster and graveyard.
- 2027-01-01: M7 planning with Nate. Wave 2, Codex lane, in one PR with ETH-460. Both change the adventurer record, so they share one migration.
