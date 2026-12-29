---
id: ETH-373
title: Clear or tag the flee cycle's blocked tile when the floor changes
type: bug
status: ready
priority: P3
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: []
assignee: codex
created: 2026-12-22
updated: 2026-12-28
---

## Summary
`fleeCycle.blocked` keeps coordinates from the old floor after an adventurer changes floors.

## Why
The memory stores a position with no floor. On the next floor the same coordinates are an unrelated tile, so an AI decision that reads them can be wrong.

## Acceptance criteria
- [ ] A blocked tile recorded on one floor never affects a decision on another.
- [ ] A regression test takes an adventurer with a blocked flee cycle down the stairs.
- [ ] Saves made before the change still load.

## Notes
The field is on `AiMemory` (`src/sim/ai/types.ts`). `src/sim/combat/escort.ts` reads it. Check whether `fleeCycle.pos` has the same problem. Found in the ETH-370 build (M5.6 Wave 8). Peer review: High (AI decisions).

## Log
- 2026-12-22: Filed at Nate's request while planning M5.6 Wave 9.
- 2026-12-28: Planned for M6.1 wave 6, Codex's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
