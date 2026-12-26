---
id: ETH-438
title: "Check that a vent does not name a monster the party cannot see"
type: bug
status: idea
priority: P3
milestone: later
epic: sim-core
size: S
depends_on: []
created: 2026-12-26
updated: 2026-12-26
---

## Summary
`scorchOnVent` hides its own log line for an unseen monster, but applies Burning without the `unseen` flag, so the status line may name the monster.

## Why
The log should not give away what the party has not seen.

## Acceptance criteria
- [ ] A test shows whether an unseen monster set alight by a vent is named in the log.
- [ ] If it is, the Burning lines are hidden as the spore bed's Drowsy lines are.

## Notes
- From reading the code only; not reproduced.
- `src/sim/vents.ts` against `drowseOnBed` in `src/sim/sporeBeds.ts`, which passes the flag.
- Peer review: Medium (hidden state).

## Log
- 2026-12-26: Found while building ETH-325.
