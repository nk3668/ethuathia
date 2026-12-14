---
id: ETH-282
title: "Clear ai.possessed on adventurer death so Call Back revival does not stall the run"
type: bug
status: done
assignee: antigravity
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
- [x] Clear `ai.possessed` when a party member drops to `0` HP (and defensively inside `EFFECT_REVIVE.run`).
- [x] Guard `possessedMember(state)` (`src/sim/ai/possession.ts`) so fallen actors never count as possessed, and add a death + `Call Back` regression test.

## Notes
Source: PR #187 (`ETH-173`, finding `S4-02`).
- Files: `src/sim/abilities/reviveEffects.ts:88-103`, `src/sim/combat/death.ts:90-115`, `src/sim/stats/effects.ts:65-75`, `src/sim/run/end.ts:166-181`, `src/sim/ai/possession.ts:50-61, 91-95`, `src/sim/snapshot.ts:262-263`.

## Spec

### Player-visible behavior
- When a possessed adventurer drops to `0` HP by any lethal path, possession ends immediately and silently (no misleading `"You release <name>; the AI takes over again."` log entry from `src/ui/shell/logText/core.ts:47`).
- Possessing another living ally afterward never emits a spurious `released` event for the fallen member.
- Reviving the fallen member via `Call Back` (`EFFECT_REVIVE`) returns them under AI control instead of setting `awaitsPlayer(target)` (`src/sim/ai/possession.ts:59-61`) and stalling `step()` (`src/sim/step.ts:84`).
- If an existing save still has `ai.possessed: true` on a fallen member, UI snapshots (`PartyColumn`, `TopBar`, `PossessedStrip`, `TargetingHud`), `possessedMember(state)`, `possess`, and `EFFECT_REVIVE` all treat the fallen member as unpossessed and clean up the stale flag without spurious `released` events or input stalls.

### Scope & exact changes
1. **Cycle-safe `clearPossession` helper in `src/sim/ai/types.ts`:**
   - Export `clearPossession(entity: { ai?: AiPart } | undefined): void`, which returns if `entity?.ai === undefined`, deletes `entity.ai.possessed`, and clears `entity.ai.memory.intent = null` when `entity.ai.memory.intent?.rule.set === 'player'`, without emitting `released`.
   - Placing it in `src/sim/ai/types.ts` (which uses only `import type` statements and has zero runtime sim imports) avoids any `stats/ -> ai/possession.ts -> items/{inventory,equipment}.ts -> stats/getStat.ts` or `stats/ -> ai/possession.ts -> actions.ts -> domains.ts -> stats/` circular import.
2. **Wire `clearPossession` into every party-member fall path and revival:**
   - `src/sim/combat/death.ts` (`killActor`, lines 121-124): when `inParty` is true, call `clearPossession(victim)` alongside `clampPartyVitals(state)` before returning.
   - `src/sim/combat/death.ts` (`reapDead`, lines 174-178): when `status === undefined` and `state.party.includes(victim.id)` (where `killActor` is skipped), call `clearPossession(victim)` alongside `clampPartyVitals(state)` (when `status !== undefined`, line 182 already calls `killActor`).
   - `src/sim/stats/effects.ts` (`runEffect`, `case 'damage'`, lines 75-78): when `actor.hp <= 0`, call `clearPossession(target)` alongside `delete actor.queued` (and `clampPartyVitals(ctx.state)` when in `state.party`). Covers lethal status DoT ticks, traps/items/abilities, ground zones (`src/sim/combat/zones.ts:370`), and lethal `trigger.struck` retaliation (`src/sim/combat/strike.ts:163`).
   - `src/sim/run/end.ts` (`settleRun`, lines 170-172): call `clearPossession(entity)` whenever recording a newly fallen party member in `slice.fallen`, acting as a per-step/command backstop.
   - `src/sim/abilities/reviveEffects.ts` (`EFFECT_REVIVE.run`, lines 91-101): defensively call `clearPossession(target)` inside `if (target.ai !== undefined)`, handling pre-fix saves cleanly.
   - `src/sim/combat/strike.ts` needs **no edits**: lethal melee/ranged strikes on party targets call `killActor` immediately (`lines 171-173`), and lethal `TRIGGER_STRUCK` damage against a party attacker goes through `runEffect` (`src/sim/stats/effects.ts:75-78`), avoiding merge conflicts with Wave 4's `ETH-278` (`src/sim/combat/strike.ts:165`).
3. **Update `src/sim/ai/possession.ts`:**
   - Reuse `clearPossession` from `./types` inside `release()`.
   - Guard `isPossessed(entity)` (lines 45-47) with `&& (entity?.actor?.hp ?? 0) > 0`, so `possessedMember(state)` (lines 50-53) and `awaitsPlayer` (lines 59-61) also exclude fallen actors. Verified all `isPossessed` call sites (`possessedMember`, `awaitsPlayer`, `src/sim/combat/rally.ts:47` via `partyOnFloor`, and `test/sim/guildHallGates.test.ts:84` on a living hero).
   - In `POSSESSION_COMMANDS.possess` (lines 86-97), after releasing any living `before`, silently call `clearPossession(state.entities[id])` on any fallen party member that still has `ai.possessed !== undefined` (legacy save hygiene).
   - In `POSSESSION_COMMANDS.release` (line 104), check `!isPossessed(member)` for consistent rejection on fallen members.
   - Extend `core.possession` invariant (lines 210-219) per Open Decision 2 (`Q2 = Option A`) to forbid dead or non-actor possessed entities (`if (e.actor === undefined || e.actor.hp <= 0) problems.push(\`dead actor \${e.id} is still possessed\`);`).
4. **Update `src/sim/snapshot.ts` (`memberView`, line 262):**
   - Guard `possessed: e.ai?.possessed === true && actor.hp > 0` so snapshot views agree with `awaitingInput` (line 263) and `possessedMember(state)`.

### Edge cases
- **Melee/ranged kill (`strike.ts:171-173` -> `killActor`)**: clears `ai.possessed` and `player` intent immediately without emitting `released`.
- **Lethal status DoT (`runEffect` + `reapDead`)**: cleared in `runEffect` at the moment HP reaches `0`, and confirmed by `killActor` in `reapDead`.
- **Non-status lethal `runEffect` / ground zone (`zones.ts:370, 413, 418`) / Thorns & Barbed `trigger.struck` retaliation (`strike.ts:163`)**: cleared immediately in `runEffect` (plus `reapDead` when `status === undefined` for party members).
- **Direct HP drop caught by `settleRun` (`run/end.ts:167-172`)**: cleared as a per-step/command backstop when `slice.fallen` records the fall.
- **Fall interception (`selfWouldFall` / `allyWouldFall` Last Bastion, `abilities/triggers.ts:72-95`)**: keeps `actor.hp >= 1`, so possession stays intact when an adventurer is saved from falling.
- **Possessing a living ally after a possessed ally falls**: emits only `possessed` (no spurious `released` event for the fallen member), even on a pre-fix save with stale `ai.possessed: true`.
- **Reviving a previously possessed fallen member via `Call Back` (`EFFECT_REVIVE`)**: `ai.possessed` remains absent, `awaitsPlayer(revived)` is `false`, `step(state, [])` advances normally under AI control without stalling, and reviving a legacy-save fallen member with stale `ai.possessed: true` also clears it cleanly.
- **Full-party wipe while possessed**: `settleRun` clears possession and transitions cleanly to `'wipe'`; `PacedRunner.answer` (`src/sim/host/paced.ts:101`) exits cleanly because `session.possessed()` becomes `null`.
- **Snapshot & UI HUD consistency (`PartyColumn`, `TopBar`, `PossessedStrip`, `TargetingHud`)**: `memberView` exposes `possessed: false` and `awaitingInput: false` whenever `actor.hp <= 0`.

### Affected systems & save impact
- Pure `src/sim/` (`ai/`, `combat/`, `stats/`, `run/`, `abilities/`, `snapshot.ts`) and `test/sim/`.
- No `SAVE_VERSION` or `STATE_VERSION` bump; legacy saves with a dead `ai.possessed: true` actor are handled defensively by `isPossessed`, `possessedMember`, `POSSESSION_COMMANDS`, `snapshot`, and `EFFECT_REVIVE`.
- Deterministic; consumes no RNG.

### Verification & test plan
- Add regression tests in `test/sim/possession.test.ts` and `test/sim/resurrectionEdges.test.ts` covering:
  1. Possessed adventurer killed by melee/ranged strike, lethal status DoT (`runEffect` + `reapDead`), and non-status `runEffect` damage clears `ai.possessed` and `player` intent silently (no `released` event, `possessedMember(state) === null`, `snapshot` has `possessed: false`, `checkInvariants(state)` is `[]`).
  2. Possessing another living ally after a possessed ally dies emits only `possessed` (no spurious `released` for the dead member).
  3. Death + `Call Back` (`EFFECT_REVIVE`) revival leaves `ai.possessed === undefined`, `awaitsPlayer(revived) === false`, and `step(state, [])` advances normally without stalling, with `checkInvariants(state)` empty.
  4. Defensive legacy-save coverage: a fallen party member with stale `ai.possessed = true` is ignored by `isPossessed`, `possessedMember`, and `snapshot`, flagged by `checkInvariants(state)`, cleaned up silently on `possess` of another ally without emitting `released`, and cleared on `EFFECT_REVIVE`.
- Gates: `npm run check` (`typecheck`, `lint`, Vitest + soak) and T0 20-seed sim compare against `a2ad405` (`npm run sim -- --seeds 20 --compare a2ad405` — 0 hash diffs since headless runs do not possess). Extended 200-seed runs remain on hold.

### Open decisions
1. **Emit `released` vs silent clear on death:**
   - *Option A (Silent clear — Recommended, Approved)*: delete `ai.possessed` and clear `player` intent silently; avoids contradictory `"You release <name>; the AI takes over again."` log lines (`src/ui/shell/logText/core.ts:47`) beside the death line.
   - *Option B (Emit `released` on death)*: reuses `release()` but logs `"You release <name>; the AI takes over again."` for a dead adventurer.
   - *Option C (Add `reason: 'death'` to `released` event and branch log formatting)*: unnecessary event/UI churn for a P2 bugfix.
   - *Decision*: **Option A** (approved by Nate).
2. **Extend `core.possession` invariant to forbid dead possessed actors (`src/sim/ai/possession.ts:210-219`):**
   - *Option A (Guard `possessedMember`/`isPossessed`/`snapshot.ts` AND enforce `actor.hp > 0` in `core.possession` — Recommended, Approved)*: mirrors `core.actors` forbidding dead actors with `queued` actions (`src/sim/invariants.ts:200`) so soak tests catch any future regression.
   - *Option B (Guard `possessedMember` and `snapshot.ts` only, leave `core.possession` unchanged)*: narrower, but provides no invariant backstop.
   - *Decision*: **Option A** (approved by Nate).

### Optional thematic ideas
- Keep out of scope; a future UI/log polish could mention control returning to the party in the `fell` log line if Nate ever wants it.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-13: Claimed by antigravity for M5.4.1 Wave 5 (`ETH-282` and `ETH-275`) targeting integration branch `m541` at `a2ad405`, on item branch `m541-eth-282` in `.claude/worktrees/m541-eth-282`. Drafted implementation spec for Nate's approval.
- 2026-12-13: Nate approved spec decisions `Q1 = Option A` (silent clear on death without emitting `released`) and `Q2 = Option A` (guard `isPossessed`/`possessedMember`/`snapshot.ts` and enforce living possessed actors in `core.possession`). Proceeding to implementation.
- 2026-12-13: Implemented `clearPossession` across `src/sim/` (`ai/types.ts`, `combat/death.ts`, `stats/effects.ts`, `run/end.ts`, `abilities/reviveEffects.ts`, `ai/possession.ts`, `snapshot.ts`) and added regression tests (`test/sim/possession.test.ts`, `test/sim/resurrectionEdges.test.ts`) in commit `11dce64`. Verification: `npm run check` passed (`tsc -b`, `eslint .`, `268/268` test files, `3220/3220` tests); `npm run sim -- --seeds 20 --compare a2ad405` showed `0` metric deltas and identical state hashes across all 20 seeds; extended 200-seed runs deferred (on hold). Opened [PR #248](https://github.com/nk3668/ethuathia/pull/248) targeting `m541` (`status: done`).
- 2026-12-13: Post-opening self-review of [PR #248](https://github.com/nk3668/ethuathia/pull/248) (`a7c778d` against `m541`): verified the published diff matches the approved spec (`Q1=A`, `Q2=A`), both acceptance criteria, and tested changes; checked PR comments and CI status (none posted). No actionable findings.
- 2026-12-13: Independent Codex review approved 9f59dee with no blockers, and Nate authorized merge into m541. Merged origin/m541 (fb4443b) into m541-eth-282 and re-verified typecheck/lint (0 errors), full Vitest via npx vitest run --maxWorkers=4 (268/268 test files, 3,232/3,232 tests, 136.04s; default unbounded npm run check hit transient timeouts in soak, headless, runSummary, and workerHost), and npm run sim -- --seeds 20 --compare fb4443b (0 metric deltas, 20/20 identical state hashes); extended 200-seed runs remain deferred per WORKFLOW.md. Closed ETH-282 for [PR #248](https://github.com/nk3668/ethuathia/pull/248) merge into m541; Wave 5 peer ETH-275 (PR #249 @ 1b77493) remains open awaiting independent re-review before Wave 5 closes (next planned wave: Wave 6 — ETH-265 and ETH-277).
