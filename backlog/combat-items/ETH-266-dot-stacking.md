---
id: ETH-266
title: Compare stacking and ramping damage over time
type: spike
status: idea
priority: P3
milestone: later
epic: combat-items
size: S
depends_on: []
created: 2026-12-12
updated: 2026-12-12
---

## Summary
Evaluate how repeated applications should change Burning, Poison and Bleeding. Keep this design question separate from kill attribution.

## Why
Burning refreshes one effect. Poison and Bleeding add independent stacks up to three and five respectively. Repeated casts and multiple casters may benefit differently from each model.

## Acceptance criteria
- [ ] Compare current rules, independent stacks and damage that ramps with repeated applications or consecutive ticks.
- [ ] Show per-turn damage and total damage for one and two casters, including caps, duration, decay and cleansing.
- [ ] Recommend rules per status and describe ownership, balance and tooltip implications.

## Notes
Start with src/content/statuses.ts and src/sim/stats/statuses.ts. No balance change is approved.

## Log
- 2026-12-12: Filed during the [ETH-262 review](../combat-items/ETH-262-status-kill-credit.md) for later consideration.
