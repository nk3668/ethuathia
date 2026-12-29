---
id: ETH-446
title: Refresh FloorMemory after off-turn forced pull or push of a party member
type: bug
status: ready
priority: P2
milestone: M6.1
epic: sim-core
size: S
depends_on: [ETH-415]
assignee: antigravity
created: 2026-12-26
updated: 2026-12-28
---

## Summary
Call `perceive()` after an off-turn forced pull or push moves a party member so `snapshot.floor.visible` stays in sync with remembered `terrain` and `features`.

## Why
`src/sim/abilities/pull.ts:36` (and `pushBack.ts`) moves a party member during a monster's turn without calling `perceive(state, target.id, emit)`. `step.ts` only calls `perceive` for the acting party member. When a multi-member step finishes after another ally acts, `snapshot()` computes `visible` from live positions while reading stale `memory.terrain` / `memory.features` — reproduced pulling Mira through an open archway into an unseen room, leaving 31 tiles with `visible === 1` and `terrain === 0` (lit fog/blackness) until her next turn.

## Acceptance criteria
- [ ] Call `perceive(state, target.id, emit)` when `moved > 0 && state.party.includes(target.id)` in `src/sim/abilities/pull.ts` and `src/sim/abilities/pushBack.ts`.
- [ ] Ensure `snapshot(state)` after an off-turn pull or push into unseen tiles never produces `visible[i] === 1` with `terrain[i] === 0`, and that newly seen features, signs, and encounters are recorded immediately.
- [ ] Add a sim regression test pulling a party member through an archway/doorway into an unseen room and asserting zero visible-but-unremembered tiles in `snapshot(state)`.

## Notes
Check whether any other off-turn forced-movement effect can move a party member without calling `perceive`.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #407 / #409, ETH-415).
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
