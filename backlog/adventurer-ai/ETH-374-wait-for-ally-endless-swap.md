---
id: ETH-374
title: Check whether two helpers can swap places forever while waiting for an ally
type: bug
status: idea
priority: P3
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-22
---

## Summary
`act.wait_for_ally` may let two helpers trade places forever in a corridor on the way to a resting ally.

## Why
Each helper wants the other's tile, and waiting members agree to swap. This was read from the code and has not been reproduced.

## Acceptance criteria
- [ ] A hand-built corridor map with two helpers and a resting ally shows whether the loop happens.
- [ ] If it does, the helpers settle, and a fixed-seed test covers it. If it doesn't, the test stays and the item is closed with the finding.

## Notes
See `willingToSwap` (`src/sim/ai/navigate.ts`) and `src/sim/combat/escort.ts`. Found in the ETH-370 build (M5.6 Wave 8). Peer review: High if AI code changes.

## Log
- 2026-12-22: Filed at Nate's request while planning M5.6 Wave 9.
