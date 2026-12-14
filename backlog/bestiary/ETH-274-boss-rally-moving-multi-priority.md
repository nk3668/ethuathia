---
id: ETH-274
title: "Fix Rally on bosses standoff tracking, multi-boss splits, and rule priority"
type: bug
status: done
assignee: antigravity
priority: P2
milestone: M5.4.1
epic: bestiary
size: M
depends_on: [ETH-238]
created: 2026-12-13
updated: 2026-12-14
---

## Summary
Keep Rally on bosses working against moving foes, multiple simultaneous rally foes, and ranged/caster/rush rules.

## Why
Three interacting issues break `tactic.rally` (`src/sim/combat/rally.ts`, `src/sim/ai/engine.ts`) in real runs: (1) `rally.point` is frozen when a rally begins while `inPlace` requires `distance(member, foe) >= RALLY_STANDOFF` (7), so an advancing foe (`BASE_SIGHT_RADIUS = 8`) makes `'engaged'` impossible and stalls the party at `point`; (2) `updateRally` picks the closest `isRallyFoe` before checking if a peer already has an active `rally.boss`, splitting the party between two rally points when two bosses/tier-2+ elites are visible; and (3) `RALLY_AFTER` places `act.rally` below `act.cast_ability`, `act.shoot`, and `act.rush_caster`, so members solo-engage instead of holding back together.

## Acceptance criteria
- [x] Recompute `rally.point` (or engage/resolve) when the tracked foe advances within `RALLY_STANDOFF` of `rally.point`.
- [x] Adopt any peer's live active `rally.boss`, `since`, and `point` before scanning `visibleEnemies` for a new rally target.
- [x] Order `act.rally` ahead of `act.rush_caster`, `act.shoot`, and offensive `act.cast_ability` (keeping urgent survival rules above it), and add tests with real moving foes without `act.wait` stubs.

## Notes
Source: PR #224 (`ETH-238`, findings `S8-03`, `S8-04`, `S8-05`).
- Files: `src/sim/combat/rally.ts:41-73, 118-164, 208-230`, `src/sim/ai/engine.ts:94-121, 162, 303-307`, `src/sim/stats/statIds.ts:94`.

## Approved spec

### Player-visible behavior & scope

1. **Advancing foe & standoff tracking (`src/sim/combat/rally.ts`, `src/ui/shell/logText/combat.ts`)**
   - During an active rally (`rally.boss !== undefined`), whenever `distance(rally.point, foe.pos) < RALLY_STANDOFF` (7), refresh `rally.point`:
     - First check if any same-floor peer with `p.boss === foe.id` already has a valid `point` (`distance(p.point, foe.pos) >= RALLY_STANDOFF`) and adopt it so the party stays anchored on one shared tile.
     - Otherwise recompute via `rallyPoint(state, actor, lead, foe)` on `aiPathGrid`, excluding tiles with `distance(tile, foe.pos) <= 1` from traversal so the party never routes through melee range behind the foe.
   - Keep `inPlace(member, point, foe)` (`distance(member.pos, point) <= RALLY_RADIUS && distance(member.pos, foe.pos) >= RALLY_STANDOFF`) for per-member walk/wait decisions in `act.rally` so early arrivals still back up while waiting.
   - Gathered resolution (`'engaged'`) and cornered fallback (`rallyPoint` returning `null`) are settled in **Decisions 1 & 2** below.

2. **Multi-boss / multi-elite peer adoption (`src/sim/combat/rally.ts`)**
   - In `updateRally` when `rally.boss === undefined` (after the existing early-return guards: `headingOut`, `fleeing`, `attacked`, `party.length < 2`, `STANCE_FALL_BACK`), compute `done` across `rally.done` and all peers' `done`.
   - Before scanning `visibleEnemies`, scan `peers` for any peer with an active `p.boss !== undefined` whose foe is still live/awake on `actor.floor` (`liveFoe`) and not in `done`. If multiple peers ever disagree (e.g. from a pre-fix save), pick deterministically by earliest `since`, then lowest `boss` entity id.
   - Adopt `boss`, `since`, and `point` without emitting a duplicate `'gather'` event, then immediately run the active-rally update path (refreshing `point` if the foe stepped inside `RALLY_STANDOFF` between turns, and checking `'engaged'` / `'gaveUp'`).
   - Only if no peer has a live active rally, scan `visibleEnemies` across the party for a new `isRallyFoe` (nearest to `actor`, tie-breaking by lowest `e.id`), compute `rallyPoint`, and emit `'gather'`.

3. **Rule priority (`src/sim/ai/engine.ts`, `src/sim/abilities/ai.ts`, `src/sim/combat/rally.ts`, plus own-tactic gates per Decision 4)**
   - Export `isRallying(actor: AiActor): boolean` from `src/sim/combat/rally.ts` (`actor.ai.memory.rally?.boss !== undefined && rallies(actor)`).
   - Move `RALLY_AFTER` in `src/sim/ai/engine.ts` from `act.eat_best_food` up to `act.attack_adjacent`, keeping `RALLY_BASELINE` yielded at index `BASELINE_RULES.length` so baseline rule indices never shift and non-rally runs stay 0-diff on T0. This places `act.rally` ahead of `act.shoot`, `act.ambush`, `act.rush_caster`, recovery, and pre-fight food (eaten right after `'engaged'` instead of wasting buff turns while waiting), while keeping urgent survival rules (`act.cast_ability` [filtered], `act.consume_corpse`, `ITEMS_BASELINE_URGENT`, `act.back_off`, `act.flee`, `act.leave_zone`, `act.wield_by_pick`, `act.hold_range`, `act.attack_adjacent`) above it.
   - Filter `act.cast_ability` (`src/sim/abilities/ai.ts`) while `isRallying(actor)` per **Decision 3**, and gate non-survival own-tactic rules (`habitYields`, `stanceBlock` when `!hurt`, `cond.control_target`, `act.scout_ahead`, `calmWithExit`) per **Decision 4** so default class builds (`Skirmisher`, `Berserker`, `Bulwark`/`Aegis`/`Warden`, etc.) and stragglers (`Scout`, `Delve`, `Treasure hunter`, `Curious`) actually rally instead of solo-engaging or wandering off.

### Edge cases
- **Equal-speed boss spotted closer than `RALLY_STANDOFF`:** Covered by Decision 2 so members don't backpedal forever after catching up to each other.
- **Cornered party with no known standoff tile:** Covered by Decision 1.
- **Foe stepping between two party members' turns on the same tick:** Peer point adoption only accepts a peer's `point` when `distance(p.point, foe.pos) >= RALLY_STANDOFF`; otherwise recomputes and keeps the party unified.
- **Two bosses/tier-2 elites visible to different members:** Peer adoption runs before `visibleEnemies` scan, preventing split rally targets; pre-fix saves with disagreeing peers converge deterministically (`since`, then `boss` id).
- **Sleeping, dead, or possessed members:** `liveFoe` still excludes asleep/dead foes; `waitedOn` excludes possessed and dead/other-floor members; `inPlace` / group tightness checks `waitedOn`.
- **Stances & survival overrides:** `Fall back`, `Cautious` (`party_worn`), fleeing, healing, harmful-zone exit, and adjacent combat still take priority over `act.rally`.
- **Non-rally runs:** `tactic.rally` off leaves `updateRally` a no-op, `isRallying` false, and `BASELINE_RULES` indices untouched -> 0 T0 hash diffs.

### Affected systems & save impact
- **Sim AI:** `src/sim/combat/rally.ts`, `src/sim/ai/engine.ts`, `src/sim/abilities/ai.ts`, `src/sim/combat/habitRules.ts`, `src/sim/ai/stanceRules.ts`, `src/sim/combat/controlRules.ts`, `src/sim/combat/tacticRoles.ts`, `src/sim/items/rules.ts`.
- **UI log wording:** One small branch in `src/ui/shell/logText/combat.ts` for `bossRally` `'calledOff'` when `e.other` is omitted.
- **Save compatibility:** No `AiMemory.rally` schema change, no `bossRally` event schema change, and **no `STATE_VERSION` or `SAVE_VERSION` bump**.

### Verification plan (post-approval)
- Fixed-seed hand-built map tests in `test/sim/bossRally.test.ts` using **real moving foes** (no `act.wait` stubs) covering:
  - Advancing boss standoff tracking (`rally.point` updates cleanly and engages instead of stalling).
  - Cornered fallback when `rallyPoint` becomes `null`.
  - Two simultaneous rally foes (boss + tier-2 elite / two bosses) adopting one peer target without splitting.
  - Outrider (`Skirmisher`), Mistcaller offensive vs healing casts, Reaver (`Berserker`), caster `act.rush_caster`, urgent survival preempting rally, and stragglers (`Scout`, `Delve`, `Treasure hunter`).
- `npm run check` (typecheck, lint, full test suite).
- T0 20-seed identity compare against `m541` (`tactic.rally` unused -> 0 hash diffs).
- Short smoke run with `tactic.rally` on; extended 200-seed runs remain deferred.

### Decisions and alternatives

1. **Cornered mid-rally (`rallyPoint` returns `null` when the foe closes in):**
   - **(a) (Recommended):** Resolve as `'engaged'` if the party is already tightly gathered (Decision 2), otherwise `'calledOff'` with `other` omitted, logged as `"Rally on <foe> called off: nowhere left to hold back."` (also fixes the latent empty-`other` string in `src/ui/shell/logText/combat.ts`).
   - **(b):** Always resolve as `'gaveUp'` with elapsed turns (`state.turn - rally.since`, pluralizing `turn`/`turns`).
   - **(c):** Always resolve as `'engaged'` even if a straggler is still far away.

2. **Engaging against an equal-speed (or faster) advancing foe spotted closer than `RALLY_STANDOFF`:**
   - **(a) (Recommended):** Keep `distance(member, foe) >= RALLY_STANDOFF` in `inPlace` (so early arrivals back up in `act.rally`), and let `'engaged'` fire when **either** all `waitedOn` members are `inPlace` **or** every `waitedOn` member is within `RALLY_RADIUS` of `point` *and* within `RALLY_RADIUS` tiles of every other `waitedOn` member (tight shoulder-to-shoulder group; prevents infinite backpedaling once everyone has caught up, while preventing premature engagement when split across `point`).
   - **(b):** Require strict `inPlace` (`>= RALLY_STANDOFF` for every member) for `'engaged'` too (simpler, but an equal-speed boss spotted at 4–6 tiles forces backpedaling until cornered or give-up even after everyone gathers).
   - **(c):** Remove `distance(member, foe) >= RALLY_STANDOFF` from `inPlace` altogether (not recommended: a lead spotted at 4 tiles stops backing up).

3. **Which `act.cast_ability` casts remain allowed above `act.rally` while rallying:**
   - **(a) (Recommended):** Survival-only (`heal` and `escape`, matching `fleeingNow`, excluding any hybrid carrying `damage`, `debuff`, or `control` or targeting an enemy). Keeps urgent heals, revives, and escapes above `act.rally` while holding both offensive spells and short combat buffs (`Runic Ward`, `Fortify`, `War Cry`) until the party engages.
   - **(b):** Block only offensive abilities (`damage`, `debuff`, `control`, or enemy/harmful-tile targets), allowing `buff` and `utility` casts during the rally (allows pre-buffing, at the cost of pausing retreat for 1 turn and ticking down buff duration while waiting).

4. **Own tactic rows (`actor.ai.rules`) while rallying:**
   - **(a) (Recommended):** Yield non-survival own-tactic rows while `isRallying(actor)` — `habitYields` (`Skirmisher`, `Bulwark`, `Aegis`, `Warden`, `Hexer`, `Dreadbringer`, `Softens targets`, `Finisher`, `Treasure hunter`, `Bodyguard`, `Ambusher`), `stanceBlock` when `!hurt` (`Reckless`, `Berserker`, `Delve`), `cond.control_target` (`Controller`), `act.scout_ahead` (`Scout`/`Trailblazer`), and `calmWithExit` (`Curious`) — while keeping healing role rows (`Healer`/`Tideweaver`/`Warden`/`Hexer` heals) and retreat stance rows (`Fall back`, `Cautious` `party_worn`) active.
   - **(b):** Yield only offensive own-tactic rows (`Skirmisher`, `Berserker`/`Reckless`, `Controller`/`Bulwark`/`Aegis`/`Warden`/`Hexer`/`Dreadbringer`/`Softens targets`/`Finisher`), leaving calm straggler rows (`Delve`, `Scout`, `Treasure hunter`, `Bodyguard`, `Curious`) untouched.
   - **(c):** Touch `BASELINE_RULES` only (not recommended: default Outrider `Skirmisher` and Reaver `Berserker` still solo-engage).

### Optional thematic additions
- A subtle canvas rally-point marker while gathering so the player can see where the party is regrouping (out of scope for ETH-274; would be a separate `idea` item if Nate wants to pursue it).

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-14: Antigravity claimed M5.4.1 Wave 7 (ETH-274; Codex owns ETH-270) on m541-eth-274 in .claude/worktrees/m541-eth-274 from m541 at cd423bb.
- 2026-12-14: Drafted the ETH-274 spec and open decisions for Nate's review before implementation.
- 2026-12-14: Nate approved the spec and recommendations (1a, 2a, 3a, 4a). Starting implementation.
- 2026-12-14: Implemented standoff tracking, cornered fallback, multi-boss peer adoption, baseline rule reordering, survival-only rally casts, and non-survival own-tactic gates. Fixed-seed tests with real moving foes pass in `test/sim/bossRally.test.ts` (25/25). `typecheck`, `lint`, and all 269 test files (3277/3277 tests) passed (`vitest run --maxWorkers=4`; default-concurrency `npm run check` hit 20s timeouts on `soak.test.ts` once and `runSummary.test.tsx` once before passing standalone 27/27). T0 20-seed comparison against `cd423bb` (`tactic.rally` off) matched all 20 state hashes (0 diffs). Smoke run with `tactic.rally` on (20 seeds, party of 3: vanguard, outrider, mistcaller) finished 20/20 victories (0 wipes, 1 death to `monster.foreman_dunmarrow`). Extended 200-seed runs remain deferred.
- 2026-12-14: Opened [PR #254](https://github.com/nk3668/ethuathia/pull/254) against `m541` for independent review.
- 2026-12-14: Self-reviewed published diff at `204b1d3` against `m541` (`cd423bb`), acceptance criteria, and approved Decisions 1a–4a (`gh pr view 254`: no comments, reviews, or CI failures). No actionable findings. Ready for independent review.
- 2026-12-14: Addressed PR #254 review feedback (`IC_kwDOSE2R1M8AAAAByzXxsg`) in `src/sim/combat/rally.ts` and `test/sim/bossRally.test.ts`:
  - **P1:** Extracted `rallyPathGrid` to share the `distance <= 1` foe melee-ring exclusion between `rallyPoint` and `ACT_RALLY.resolve`, and backed blocked members away (`buildFleeMap`) when no safe path around the melee ring reaches `point` and `gap < RALLY_STANDOFF`.
  - **P2:** Extracted `winningRally` and reconciled conflicting active rallies (`[rally, ...peers]`) by earliest `since` then lowest foe ID before `maintain()` runs.
  - Added regressions for opposite-side routing (`Foreman Dunmarrow` Turn 1 repro, `Gran Hollowmoss` full route-around and engage, and blocked 3-row corridor backoff) plus conflicting-rally convergence across both decision orders and equal-turn ties.
  - Re-verified: `bossRally.test.ts` (27/27 passed), `typecheck`, `lint`, and full suite (`vitest run --maxWorkers=4`: 269/269 files, 3279/3279 tests passed); T0 20-seed compare against `cd423bb` (20/20 state hashes identical); 20-seed rally-on smoke run (20/20 victories, 0 wipes, 1 death to `monster.foreman_dunmarrow`). Extended 200-seed runs remain deferred.
- 2026-12-14: Closed in [PR #254](https://github.com/nk3668/ethuathia/pull/254) (commit `4b8bbd3`, `m541-eth-274` -> `m541`) after post-merge verification (`typecheck`, `lint`, `bossRally.test.ts` 27/27). Wave 7 (`ETH-274` and `ETH-270`) is the final wave of M5.4.1; next planned wave after `m541` merges into `main` is M5.5 Wave 1 (`ETH-230`, `ETH-232`, fill-in `ETH-254`), left unclaimed.
