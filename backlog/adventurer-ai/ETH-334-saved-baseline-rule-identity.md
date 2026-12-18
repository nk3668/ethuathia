---
id: ETH-334
title: Preserve dropped AI goals when baseline rules change between saves
type: bug
status: idea
priority: P1
milestone: M5.5.1
epic: adventurer-ai
size: M
depends_on: [ETH-323, ETH-322]
created: 2026-12-17
updated: 2026-12-17
---

## Summary
Loading an older run can suppress an unrelated rule for up to 20 turns. Resolve saved goals by their meaning when the baseline changes.

## Why
`src/sim/ai/engine.ts:106–117,278–280,332–340` adds the floor net and zone hunt to the baseline. `isDropped` compares only the set and numeric index. A serialization probe retained an old `act.leave_zone` reference at index 12, which now names `act.flee`.

## Acceptance criteria
- [ ] Resume fixtures from before the zone hunt and before the floor net with an active dropped goal. Never skip a different action because its index moved.
- [ ] Check the prior intent that stuck detection can turn into a drop, and the extra Rally rule. Preserve unambiguous active drops and define a safe fallback for stale ones.
- [ ] Cover a current save round trip and deterministic continuation. Include migration and invariants if the state format changes.

## Notes
Use the stored action as a cross-check. Preserve references for player choices, tactics and monster rules. The two insertions shipped without distinct state versions, so a single global index offset would also change current saves.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#280](https://github.com/nk3668/ethuathia/pull/280), [#283](https://github.com/nk3668/ethuathia/pull/283).
