---
id: ETH-478
title: Check two untested cases where a Tank could still go back and forth
type: bug
status: idea
priority: P3
milestone: later
epic: adventurer-ai
size: S
depends_on: [ETH-466]
created: 2026-12-31
updated: 2026-12-31
---

## Summary
Two cases, found by reading the code after ETH-466 to ETH-468, may still make a Tank alternate between Guard the front and exploring. Neither has been seen in a run.

## Why
- An ally who is as far from the foe as the Tank, with no harmful zone in the way: Guard the front wants an ally who is nearer, so one tile may start the walk and the next may not.
- A walk to the last-seen spot that meets a harmful zone while no ally is fighting ends there, and another rule may step back.

## Acceptance criteria
- [ ] Each case is tried on a hand-built map, and the result is recorded here.
- [ ] Any that alternates is fixed, with a test that fails without the fix.

## Notes
The code is `frontOf`, `walkOn` and `ACT_HOLD_FRONT` in `src/sim/combat/tacticRoles.ts`. Close it if neither case can be reproduced.

## Log
- 2026-12-31: Noted by the ETH-466 builder (M6.2 wave 1) and filed by Claude.
