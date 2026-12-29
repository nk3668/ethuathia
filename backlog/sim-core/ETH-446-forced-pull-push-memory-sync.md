---
id: ETH-446
title: Refresh FloorMemory after off-turn forced pull or push of a party member
type: bug
status: done
priority: P2
milestone: M6.1
epic: sim-core
size: S
depends_on: [ETH-415]
assignee: antigravity
created: 2026-12-26
updated: 2026-12-29
---

## Summary
Call `perceive()` after an off-turn forced pull or push moves a party member so `snapshot.floor.visible` stays in sync with remembered `terrain` and `features`.

## Why
`src/sim/abilities/pull.ts:36` (and `pushBack.ts`) moves a party member during a monster's turn without calling `perceive(state, target.id, emit)`. `step.ts` only calls `perceive` for the acting party member. When a multi-member step finishes after another ally acts, `snapshot()` computes `visible` from live positions while reading stale `memory.terrain` / `memory.features` — reproduced pulling Mira through an open archway into an unseen room, leaving 31 tiles with `visible === 1` and `terrain === 0` (lit fog/blackness) until her next turn.

## Acceptance criteria
- [x] Call `perceive(state, target.id, emit)` when `moved > 0 && state.party.includes(target.id)` in `src/sim/abilities/pull.ts` and `src/sim/abilities/pushBack.ts`.
- [x] Ensure `snapshot(state)` after an off-turn pull or push into unseen tiles never produces `visible[i] === 1` with `terrain[i] === 0`, and that newly seen features, signs, and encounters are recorded immediately.
- [x] Add a sim regression test pulling a party member through an archway/doorway into an unseen room and asserting zero visible-but-unremembered tiles in `snapshot(state)`.

## Notes
Check whether any other off-turn forced-movement effect can move a party member without calling `perceive`.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #407 / #409, ETH-415).
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Completed in PR [#473](https://github.com/nk3668/ethuathia/pull/473) (code commit `dfb4b976`). Added `perceive(state, target.id, emit)` after `pulled`/`pushedBack` when `moved > 0` and `target` is a living, present party member, plus 5 regression tests in `test/sim/perception.test.ts` (archway pull/push, off-turn `step()` pull before a possessed ally, fork-sign pull, and zero/fallen/monster guards). Pre-fix repro failed all 5 (51/51/43/13 visible-but-unremembered tiles); post-fix `perception` 19/19 passed; `rimeLarders`/`abilities`/`abilityEdges`/`sporeBeds`/`traps` 5/5 passed. Full `npm run check`: `typecheck`/`lint` green, 474/486 files (6,629/6,646 tests) passed; 12 concurrent-load timeout/timing files rerun passed 4/12, remaining 8 deferred to the quiet halfway check on `m61-swarm-b`. T0 compare (20 seeds vs `origin/m61-swarm-b`): Old Delve and Underfold both 20/20 identical hashes and 0 delta (`hookhand` did not spawn in either default fresh sweep). Peer review owed (High): sim perception / `FloorMemory` on off-turn forced movement, Claude or Codex to review. Audit side find (left untouched): `swap` (`src/sim/coreActions.ts:174`) calls `perceive` only for `actor`, not `other` (could miss tiles if `other` has strictly larger `sight` than `actor`).
- 2026-12-29: Codex reviewed #473 in the Swarm B review (#480). The forced movement perception refresh passed review. Recorded in [#481](https://github.com/nk3668/ethuathia/pull/481).
