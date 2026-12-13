---
id: ETH-284
title: "Persist and render member talents and run.stash sales in RunSummary, Run History, and Trophies tooltip"
type: bug
status: idea
priority: P2
milestone: later
epic: ui-shell
size: M
depends_on: [ETH-217, ETH-245]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Record and display member talent builds for chosen-class runs and Run History, and preserve run.stash wipe sales in history and the Trophies tooltip.

## Why
Two Run Summary and Run History parity gaps drop run-end details: (1) `RunSummary` (`src/ui/shell/RunSummary.tsx:143-154`) reads talents only from `records[recordId]?.talents`, which `startRun` only saves for random recruits, and `reportFromRecord` (`src/ui/shell/runSummaryText.ts:360`) drops `m.recordId`, hiding talents on chosen-class runs and all Run History entries; and (2) `RunRecord` (`src/meta/slices/history.ts`) omits `extras['run.stash']` while `reportFromRecord` forces `convertedTrophies = 0` on wipes and `TrophiesFormulaContent` (`RunSummary.tsx:405-460`) omits stash half-price conversion.

## Acceptance criteria
- [ ] Record each adventurer's `talents` on `PartyMemberRecord` / `RunRecordMember` (preserving `recordId` too) and render them in `RunSummary` for live, chosen-class, and past runs.
- [ ] Persist optional `stash` sale records on `RunRecord`, restore `'run.stash'` and stash-backed `converted.trophies` on past wipes in `reportFromRecord`, and include stash half-price sales in `TrophiesFormulaContent`.

## Notes
Source: PR #173 (`ETH-217`, `S2-01`) and PR #231 (`ETH-245`, `S9-02`).
- Files: `src/ui/shell/RunSummary.tsx:62, 77-80, 143-154, 207-210, 405-460`, `src/ui/shell/runSummaryText.ts:353-396`, `src/meta/prepare/build.ts:211-215`, `src/meta/slices/history.ts:32, 81-101, 197-214, 254-309`, `src/sim/run/end.ts:54-66, 333-341`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
