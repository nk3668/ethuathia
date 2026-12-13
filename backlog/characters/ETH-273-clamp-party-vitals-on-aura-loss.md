---
id: ETH-273
title: "Clamp surviving party vitals when a max-HP or max-MP aura bearer falls"
type: bug
status: done
assignee: antigravity
priority: P1
milestone: M5.4.1
epic: characters
size: S
depends_on: [ETH-200, ETH-221]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Re-clamp surviving party members' HP and MP via clampVitals whenever an adventurer falls so losing a party aura never leaves hp > maxHp.

## Why
Party-aura talents such as `TALENT_VANGUARD_LONG_CAMPAIGN` (+1 to +5 max HP) and `TALENT_RUNEWARD_AEGIS_VOW` (+2 max HP) only apply while the bearer is alive (`src/sim/stats/talents.ts:37-49`). When the bearer drops to `<= 0` HP, neither `killActor` nor combat/effect death paths call `clampVitals` on surviving allies, so healthy allies near full HP immediately have `a.hp > maxHp` and fail the `core.actors` invariant (`src/sim/invariants.ts:189-203`).

## Acceptance criteria
- [x] Call `clampVitals(state, member)` for every party member whenever a party member falls (`hp <= 0`) without healing anyone.
- [x] Add `checkInvariants(state)` assertions to the `Long Campaign` and `Aegis Vow` aura-loss tests when the bearer dies while an ally is at full HP.

## Notes
Source: PR #181 (`ETH-200`) and PR #184 (`ETH-221`), finding `S3-01`.
- Files: `src/sim/stats/talents.ts:37-49`, `src/content/vanguardWarlord.ts:38-50`, `src/content/runewardTalents.ts:122-128`, `src/sim/combat/death.ts:90-115`, `src/sim/combat/strike.ts:170-173`, `src/sim/stats/effects.ts:65-75`, `src/sim/run/end.ts:166-181`, `src/sim/stats/getStat.ts:127-134`, `src/sim/invariants.ts:189-203`.

## Spec

### Player-visible behavior
- Whenever a party member bearing a `scope: 'party'` or `scope: 'allies'` max-HP or max-MP aura (or `statusMod` affecting `hp`/`mp`) falls to `hp <= 0` by any lethal path, `SOURCE_TALENTS` (`src/sim/stats/talents.ts:37-59`) immediately stops applying that bearer's aura.
- All surviving party members' current HP and MP are immediately clamped down to their new post-aura maxima via `clampVitals` (`src/sim/stats/getStat.ts:127-134`) without healing anyone (`Math.min(actor.hp, maxHp)`, `Math.min(actor.mp, maxMp)`).
- The fallen bearer's own MP is also clamped (relevant if a `scope: 'party'` max-MP aura or `statusMod` drops on death), while their HP stays at `0`.
- Prevents `core.actors` invariant failures (`a.hp > maxHp` or `a.mp > maxMp` in `src/sim/invariants.ts:197-198`).
- Clamping is silent (no new event or log line), matching status expiry, bundle detach, gear unequip, run modifier expiry, and tactics switches.

### Scope & exact changes
1. **Shared helper in `src/sim/stats/getStat.ts` (re-exported from `src/sim/stats/index.ts`):**
   - Add `clampPartyVitals(state: RunState): void` calling `clampVitals(state, entity)` for every existing `memberId` in `state.party`. Placing it in `getStat.ts` preserves `getStat.ts`'s leaf-module status and avoids import cycles across `stats/`, `combat/`, and `run/`.
2. **Wire `clampPartyVitals(state)` into every party-member fall path:**
   - `src/sim/combat/death.ts` (`killActor`, line 120): when `inParty` is true, call `clampPartyVitals(state)` before returning. Covers melee/ranged kills (`strike.ts:171`), ground-zone kills (`zones.ts:413`), and lethal-status reaps (`death.ts:177`).
   - `src/sim/combat/strike.ts` (line 142): when `state.party.includes(target.id) && target.actor.hp <= 0`, call `clampPartyVitals(state)` right after `target.actor.hp -= dealt` so allies are already clamped before `TRIGGER_HIT` or other post-hit hooks run ahead of `killActor`.
   - `src/sim/stats/effects.ts` (`runEffect`, `case 'damage'`, line 73-75): when `actor.hp <= 0 && ctx.state.party.includes(target.id)`, call `clampPartyVitals(ctx.state)` immediately. Covers lethal status DoT ticks, lethal traps/bombs/spells/triggers, and lethal Thorns/Barbed `trigger.struck` retaliation (where `strike.ts:164` skips `killActor` for party members).
   - `src/sim/combat/death.ts` (`reapDead`, lines 168-178): if any actor in `dead` belongs to `state.party`, ensure `clampPartyVitals(state)` runs (note: line 171 skips `killActor` for party members when `status === undefined`).
   - `src/sim/run/end.ts` (`settleRun`, lines 166-181): call `clampPartyVitals(state)` whenever a newly fallen party member is recorded in `slice.fallen`, acting as a defensive per-turn/command backstop.
3. **Audit of other `hp` / aura sites:**
   - Verified all other `hp` mutations in `src/sim/` (`abilities/cast.ts:192` only calls `killActor` on hostiles while party damage goes through `runEffect`; `combat/zones.ts:413` calls `killActor` and damages via `runEffect`; `combat/corpses.ts:239`, `combat/index.ts:405`, `stats/leveling.ts:206`, `abilities/reviveEffects.ts:85` only raise HP within `maxHp`).
   - Verified `src/content/` party auras: currently `TALENT_VANGUARD_LONG_CAMPAIGN` (`src/content/vanguardWarlord.ts:38-50`, `+1..+5` max HP) and `TALENT_RUNEWARD_AEGIS_VOW` (`src/content/runewardTalents.ts:122-128`, `+2` max HP, `+5` `statusResist`) grant max HP; `clampVitals` also covers any future `scope: 'party'` / `'allies'` / `statusMod` max-MP aura.

### Edge cases
- **Lethal strike (`killActor`) & Thorns/Barbed retaliation**: On melee/ranged kill of a party member, `strike.ts` and `killActor` clamp immediately. When a party-member aura bearer dies to Thorns/Barbed `trigger.struck` (`strike.ts:162-166`), `strike.ts:164` (`!state.party.includes(actor.id)`) and `reapDead` (`death.ts:171`, `status === undefined`) both skip `killActor`, so clamping in `runEffect` (`case 'damage'`) is essential.
- **Lethal status tick vs non-status effect / ground zone (`runEffect` + `reapDead`)**: `reapDead` (`death.ts:171`) skips party members when `status === undefined`, so non-status lethal `runEffect` damage never hits `killActor`. Clamping immediately in `runEffect` plus defensively in `reapDead` and `settleRun` handles both.
- **Same-step ordering**: If an aura bearer falls mid-step (AoE, zone tick, or trigger chain) and another effect/trigger or `combatTurnEnd` recovery runs on an ally before `reapDead`/`settleRun`, the ally already sees the clamped HP/MP and post-aura `maxHp`/`maxMp` (preventing `actor.hp > maxHp` or negative `gained` calculations in `runEffect` heal).
- **Fallen bearer's own vitals**: `actor.hp === 0` remains `0` (`Math.min(0, maxHp) === 0` since `maxHp >= 1`); `actor.mp` is clamped if the bearer also lost their own `scope: 'party'` max-MP aura (`SOURCE_TALENTS` skips `ally.actor.hp <= 0`), and `actor.mpClock` is cleared if `mp >= maxMp`.
- **No healing**: `clampVitals` only uses `Math.min`, never raising HP or MP on injured survivors or fallen actors.
- **Revival (`Call Back` / `EFFECT_REVIVE`)**: Raising the fallen bearer back above `0` HP restores their aura's `maxHp`/`maxMp` contribution; surviving allies' current HP/MP stay unchanged (no free heal).

### Affected systems & save impact
- Pure `src/sim/` (`stats/`, `combat/`, `run/`) and `test/sim/`.
- No save or state schema changes; no `SAVE_VERSION` or `STATE_VERSION` bump.
- Deterministic; consumes no RNG. T0 baseline runs without `Long Campaign` / `Aegis Vow` unlocked should be unchanged, though runs with an aura-bearing party where a bearer falls will correctly clamp surviving allies' HP.

### Verification / test plan
1. Update existing aura-loss tests with `checkInvariants(state)` assertions:
   - `test/sim/talents.test.ts` (`Long Campaign`, lines 138-165)
   - `test/sim/runewardAegisSigilcraft.test.ts` (`Aegis Vow`, lines 147-166)
   - Replace/augment the direct `hp = 0` mutation (`bearer.actor.hp = 0` / `miraAura.actor.hp = 0`) with real sim death paths (`strike`, `runEffect`, `step`) so the tests exercise actual clamping hooks.
2. Add regression tests covering:
   - Melee/ranged strike kill of an aura bearer with a full-HP ally (clamped down, `checkInvariants(state)` passes) and a partial-HP ally (unchanged, no healing).
   - Lethal status DoT tick (`runEffect` + `reapDead`) killing an aura bearer while an ally is at full HP.
   - Lethal non-status `runEffect` damage and lethal Thorns/Barbed `trigger.struck` retaliation killing an aura bearer (paths where `killActor` is skipped) while an ally is at full HP, plus verifying same-step follow-up effects see clamped vitals.
   - Max-MP clamping on both surviving allies and the fallen bearer (including clearing `mpClock` when `mp >= maxMp`), and revival (`EFFECT_REVIVE`) restoring `maxHp` without healing allies.
3. Run `npm run check` (typecheck, lint, full test suite + 30-seed soak) and T0 20-seed comparison (`npm run sim -- --seeds 20 --compare 3d3bd92`) plus a short smoke run with an aura-bearing party. (Extended 200-seed runs remain on hold.)

### Open decisions
1. **Where to clamp party vitals (immediate drop sites vs end-of-turn `settleRun` only)**
   - *Option A (Recommended)*: Clamp immediately at every party-member fall site (`killActor`, `strike` on party drop, `runEffect` `case 'damage'` on party `hp <= 0`) plus defensive backstops in `reapDead` and `settleRun`.
   - *Option B*: Clamp only in `killActor` and `settleRun`.
   - *Option C*: Clamp inside `statValue` or unconditionally in `step`.
   - *Recommendation*: **Option A.** Option B leaves an invariant-violating window mid-turn/mid-step (e.g., Thorns retaliation, AoEs, ground-zone ticks, `TRIGGER_HIT`, or turn-end recovery) where `actor.hp > maxHp`. Option C either mutates state inside a stat getter or adds needless per-step work. Option A keeps `core.actors` valid at every instant with zero cost unless a party member falls.
2. **Event emission when clamping**
   - *Option A (Recommended)*: Silent clamp, matching every existing `clampVitals` caller (`statuses.ts`, `bundles.ts`, `runModifiers.ts`, `items/actions.ts`, `tacticsCommand.ts`).
   - *Option B*: Emit a new `vitalsClamped` event whenever an ally loses HP/MP from aura loss.
   - *Recommendation*: **Option A.** Max-HP/MP drops from buff expiry, unequip, or tactic switches are already silent; a dedicated event for aura loss would be inconsistent and unnecessary.
3. **Existing direct `hp = 0` mutation tests (`talents.test.ts:163`, `runewardAegisSigilcraft.test.ts:163`)**
   - *Option A (Recommended)*: Convert/augment those tests to kill the aura bearer via real sim paths (`strike` / `runEffect`) before calling `checkInvariants(state)`, alongside dedicated tests for all other fall paths.
   - *Option B*: Keep `actor.hp = 0` and run a `step()` to trigger `settleRun` before `checkInvariants(state)`.
   - *Option C*: Leave `actor.hp = 0` and call `clampPartyVitals(state)` directly in the test.
   - *Recommendation*: **Option A.** Option C only tests the helper manually, and Option B only exercises the `settleRun` backstop. Option A verifies the real combat/effect paths end-to-end while dedicated tests can also cover `settleRun`.

### Optional thematic ideas
- None needed for the P1 bugfix; a future UI/log polish ticket could note when a fallen adventurer's party aura fades (e.g., in the `fell` log line or status bar), kept out of scope here.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-13: Claimed by antigravity for M5.4.1 Wave 3 (`ETH-272` and `ETH-273`) on integration branch `m541` (`3d3bd92`), item branch `m541-eth-273`, worktree `.claude/worktrees/m541-eth-273`. Spec drafted and awaiting Nate's approval before implementation.
- 2026-12-13: Nate approved spec decisions Q1=A (clamp immediately at every lethal party drop site + defensive backstops in `reapDead` and `settleRun`), Q2=A (silent clamp, matching existing `clampVitals` callers), Q3=A (convert/augment existing `Long Campaign` and `Aegis Vow` aura-loss tests to real sim death paths before `checkInvariants(state)`).
- 2026-12-13: Implemented `clampPartyVitals(state)` across `src/sim/` (`getStat.ts`, `death.ts`, `strike.ts`, `effects.ts`, `run/end.ts`) and added/updated tests (`talents.test.ts`, `runewardAegisSigilcraft.test.ts`, `auraLossClamp.test.ts`) in commit `730e1bf`. Opened [PR #244](https://github.com/nk3668/ethuathia/pull/244) against `m541` (`status: done`). Verification: `npm run typecheck` and `npm run lint` passed; `npx vitest run --maxWorkers=4` passed all 268 test files (3212/3212 tests); standalone `soak.test.ts` passed 4/4 (19.7s); default-concurrency `npm run check` hit the 20s `testTimeout` on `soak.test.ts` (21.4s) and `runSummary.test.tsx` (20.0s) under parallel worker CPU contention; `npm run sim -- --seeds 20 --compare 3d3bd92` showed 0 deltas and identical state hashes across all 20 seeds; 10-seed Vanguard+Outrider (`Long Campaign` rank 5) smoke sim passed 10/10 victories. Extended 200-seed runs deferred (on hold).
- 2026-12-13: Self-reviewed published [PR #244](https://github.com/nk3668/ethuathia/pull/244) at commit `b9d2ea2` against `m541` (`3d3bd92`), the approved spec (Q1=A, Q2=A, Q3=A), and both acceptance criteria; checked PR comments/checks (`gh pr view` / `gh pr checks` — none reported). No actionable findings; ready for independent review.
- 2026-12-13: Reviewed and authorized for merge into `m541` in [PR #244](https://github.com/nk3668/ethuathia/pull/244). Combined `npm run check` after syncing `origin/m541` (`PR #245`) passed (`tsc -b`, `eslint .`, 268/268 test files, 3,214/3,214 tests; an initial run hit two transient 20s timeout/worker flakes in `soak.test.ts` and `workerHost.test.ts`, both passed on rerun). T0 20-seed comparison against `3d3bd92` matched with 0 deltas; 10-seed aura-bearing party smoke passed 10/10 victories; extended 200-seed runs deferred (on hold). Closes **M5.4.1 Wave 3** (`ETH-272` in `#245` and `ETH-273` in `#244` both `done` on `m541`); next planned wave is **Wave 4 (`ETH-278` and `ETH-276`)**.
