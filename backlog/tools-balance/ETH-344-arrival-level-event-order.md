---
id: ETH-344
title: Measure living party level at the first floor entry event
type: bug
status: idea
priority: P2
milestone: M5.6
epic: tools-balance
size: S
depends_on: [ETH-248]
created: 2026-12-17
updated: 2026-12-21
---

## Summary
The harness reads the previous step’s party when calculating mean level on first arrival. A death, revival or level gain earlier in the arrival step can change the answer.

## Why
`tools/headless/runner.ts:300–309,343` processes events against the old snapshot. `src/sim/step.ts:77–101` can run multiple actors before returning the batch. Code inspection found the timing gap. Its effect on the published averages is unmeasured.

## Acceptance criteria
- [ ] Use the living party at the first `floorEntered` for each depth. A change before entry affects the result and a change after entry does not.
- [ ] Cover a mixed-level party and level or membership changes on both sides of entry in a single step. Keep first-floor and return-trip behavior.
- [ ] Keep historical report readers compatible and the simulation deterministic. Avoid generating a second run solely to identify the first layout if the runner already has it.

## Notes
An end-of-step snapshot alone can also reflect later events. Pin the timing in a harness test and document any residual approximation before using the metric for ETH-166.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#290](https://github.com/nk3668/ethuathia/pull/290).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
