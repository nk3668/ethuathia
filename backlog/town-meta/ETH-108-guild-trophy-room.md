---
id: ETH-108
title: Guild trophy room
type: feature
status: done
priority: P3
milestone: M7
epic: town-meta
size: M
depends_on: [ETH-041]
created: 2026-11-18
updated: 2027-01-02
---

## Summary
Killing uniques and bosses leaves a mounted trophy in town, each with a tiny passive and a story tooltip.

## Why
Idea accepted in Nate's interview answers (2026-11-18).

## Approved specification

- The Guild Hall Trophy Room shows a permanent collectible for each of the 17 uniques, including Ethan. Discovery stays private until the first credited kill.
- Three Places of Honour auto-fill vacant hooks on first kills. Between expeditions the player may freely change the display. Tiny displayed bonuses are fixed in the next expedition's modifiers.
- Each collectible has an authored name and inscription, lifetime credited kill count, and the first party kill story with names, floor, outcome and survivors. Wipes count. Party allies share the existing Codex kill credit.
- Historic Codex kills backfill weathered plaques with known counts and no invented history. Keep existing saves readable.

## Acceptance criteria
- [x] Trophy per unique
- [x] Trophy room view in the Town

## Log
- 2026-11-18: Created from Nate's interview answers (2026-11-18).
- 2026-11-24: Moved from M5 to M7 in the backlog reorganization by theme.
- 2027-01-01: M7 planning with Nate. Wave 1, Codex lane. Kept in M7 by Nate. Needs a spec.
- 2027-01-01: Claimed by Codex on `eth-108`, worktree `.claude/worktrees/eth-108`, from M7 branch `m7-wave-1` (wave 1, Codex items ETH-123 and ETH-108). Nate approved the specification with "Implement the plan".
- 2027-01-02: Antigravity/Gemini took over from Codex for M7 wave 1: merged `origin/m7-wave-1` (`b2a83e42`), verified `typecheck`, `lint`, `validate:content`, `build`, `npm test` (7,041/7,042; `test/tools/forks.test.ts` timed out and passed 10/10 alone), 20-seed T0 on both dungeons (0 metric/spawn deltas; every hash diff matches a unique boss kill populating `track.bossTrophies`), and `vite preview` HTTP 200 smoke check. Opening PR into `m7-wave-1`.
- 2027-01-02: Closed in PR [#521](https://github.com/nk3668/ethuathia/pull/521) into `m7-wave-1` (verified code commit `a6438ca6`; scope and evidence clean, no PR comments). Full interactive browser check deferred to wave review. Peer review priority: **High** (codex v3 migration, new run tracker and run modifiers, existing test expectations); comes with the M7 wave 1 PR.
