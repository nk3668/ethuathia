---
id: ETH-282
title: "Clear ai.possessed on adventurer death so Call Back revival does not stall the run"
type: bug
status: idea
priority: P2
milestone: M5.4.1
epic: characters
size: S
depends_on: [ETH-066, ETH-173]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Delete ai.possessed when an adventurer falls and when EFFECT_REVIVE restores them so revival never unexpectedly hijacks manual input.

## Why
Neither `killActor` nor `settleRun` clears `ai.possessed` when a possessed adventurer dies, and `EFFECT_REVIVE` (`Call Back`) does not delete it on revival (`src/sim/abilities/reviveEffects.ts:88-103`). Because UI possession controls filter by `m.possessed && m.alive`, possession banners vanish on death, yet possessing another ally emits a spurious `released` event for the dead member and reviving the dead member later silently makes `awaitsPlayer(target)` true and stalls `step()`.

## Acceptance criteria
- [ ] Clear `ai.possessed` when a party member drops to `0` HP (and defensively inside `EFFECT_REVIVE.run`).
- [ ] Guard `possessedMember(state)` (`src/sim/ai/possession.ts`) so fallen actors never count as possessed, and add a death + `Call Back` regression test.

## Notes
Source: PR #187 (`ETH-173`, finding `S4-02`).
- Files: `src/sim/abilities/reviveEffects.ts:88-103`, `src/sim/combat/death.ts:90-115`, `src/sim/stats/effects.ts:65-75`, `src/sim/run/end.ts:166-181`, `src/sim/ai/possession.ts:50-61, 91-95`, `src/sim/snapshot.ts:262-263`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
