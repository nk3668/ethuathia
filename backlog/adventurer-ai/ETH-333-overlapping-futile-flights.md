---
id: ETH-333
title: Keep each pursuer ignored until its own futile flight expires
type: bug
status: in-progress
assignee: codex
priority: P1
milestone: M5.5.1
epic: adventurer-ai
size: M
depends_on: [ETH-320]
created: 2026-12-17
updated: 2026-12-18
---

## Summary
An injured adventurer can start fleeing a fast ranged enemy again as soon as a second chase ends. Preserve the original timeout for each pursuer.

## Why
`src/sim/combat/threat.ts:71–81,144–159` excludes earlier pursuers from the new chase and then replaces the entire list. A focused test with two Swift Hexspitting pollen-mites reproduced the immediate restart.

## Acceptance criteria
- [ ] Give up on A, then B while A still has time left. Neither may restart or sustain flight until its own timeout expires.
- [ ] Keep new threats eligible. Announce each give-up once and include only the newly ignored foes.
- [ ] Test staggered expiry, save and reload, revival and deterministic replay, including the existing single-kiter case.

## Notes
Start with a wounded Vanguard at (2,2), A and B at (4,2) and (5,2). Set A’s remaining timeout to 300 turns. Start flight and keep B in reach for 24 decisions. Only B remains in memory and the next threat update starts flight from A. Cover both visible threats and remembered marks.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#273](https://github.com/nk3668/ethuathia/pull/273).
- 2026-12-18: Nate assigned M5.5.1 Wave 2 (ETH-332 and ETH-333) to Codex on `m551-wave-2` from Wave 1 at `294c176`. ETH-320 is done. Claimed `eth-333-overlapping-futile-flights` in `.claude/worktrees/eth-333` for GPT-6.2 Sol. High peer priority for flight AI and saved memory. Target the wave branch. Spec pending Nate's approval.
