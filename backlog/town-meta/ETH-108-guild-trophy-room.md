---
id: ETH-108
title: Guild trophy room
type: feature
status: in-progress
priority: P3
milestone: M7
epic: town-meta
size: M
depends_on: [ETH-041]
created: 2026-11-18
updated: 2027-01-01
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
- [ ] Trophy per unique
- [ ] Trophy room view in the Town

## Log
- 2026-11-18: Created from Nate's interview answers (2026-11-18).
- 2026-11-24: Moved from M5 to M7 in the backlog reorganization by theme.
- 2027-01-01: M7 planning with Nate. Wave 1, Codex lane. Kept in M7 by Nate. Needs a spec.
- 2027-01-01: Claimed by Codex on `eth-108`, worktree `.claude/worktrees/eth-108`, from M7 branch `m7-wave-1` (wave 1, Codex items ETH-123 and ETH-108). Nate approved the specification with ?Implement the plan?.
