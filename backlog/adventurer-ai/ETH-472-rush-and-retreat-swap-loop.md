---
id: ETH-472
title: Stop members rushing a caster and members retreating from swapping places
type: bug
status: done
priority: P3
milestone: M6.2
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-30
updated: 2027-01-01
assignee: antigravity
---

## Summary
While the party is heading out, members who rush a caster and members who walk to the stairs can keep trading places in a corridor until stuck detection steps in.

## Why
Rush the caster (`act.rush_caster`) ranks above the retreat (`act.retreat_run`), so members in the caster's reach turn toward it while the others walk away from it. In the trace the same members change between the two rules from turn to turn.

## Acceptance criteria
- [x] The spec decides who gives way when the party is heading out and a caster has some of its members in reach.
- [x] A fixed-seed test on a hand-built map covers it, and fails without the fix.
- [x] Stuck events, deaths and depth over 20 seeds are compared before and after in both dungeons.

## Spec (approved by Nate, 2026-12-30)

### High-level breakdown
- **What happens:** While the party is heading out (`cond.heading_out`), a member standing on a doorway or corner tile inside a caster's sight/range runs `act.rush_caster` and steps back toward the caster, swapping places with a retreating ally (`act.retreat_run`) on the adjacent tile just out of sight/range.
- **Why it loops:** On `origin/m62-swarm-a` (`cdba23ca`), `act.rush_caster` outranks `act.retreat_run`. In seed 14 (Old Delve `d6`, turns 4093–4103), doorway tile `(10,15)` has line of sight and hex range (4) to a swift hexspitting sablewing swarm at `(6,12)`, while the adjacent step toward it `(9,14)` is occluded by wall `(8,13)`. Whoever lands on `(10,15)` fires `act.rush_caster` and swaps with the ally retreating from `(9,14)`; on the next turn their positions—and therefore their active rules—invert, so they swap back and forth every turn until `STUCK_TURNS` (10) fires (3 stuck events on `d6`: 2 `act.rush_caster`, 1 `act.retreat_run`). Even after the two-member swap clears, the last member alone on `(10,15)` can bounce `(10,15) <-> (9,14)` on the same corner geometry.
- **What the recommended fix does at a glance:** Keep `act.rush_caster` active on open ground during retreats (measurement showed unconditionally suppressing it causes return-trip caster deaths to jump +4 to +8), but make baseline `act.rush_caster` **give way to the retreat** whenever (1) its step would `swap` with or `wait` on an ally actively walking out (`act.retreat_run`, `act.floor_net`, `act.escort_ally`, `act.head_out_escorted`, `act.go_back_for_ally`, or queued behind one), or (2) its `move` step while heading out would lose known line of sight or increase Chebyshev distance to the caster (preventing the single-member corner bounce). Every yield emits a `skipped` trace reason so the AI log explains why the adventurer chose to head out instead of rushing.

### Confirmed trace on `origin/m62-swarm-a` (`cdba23ca`)
- Command: `npm run sim -- --from 14 --seeds 1 --party 4 --stuck-by-rule` (four default Vanguards with `tactic.bulwark`, Old Delve `d6`, stairs up at `(13,18)` south through doorway `(10,15)`). Note: `--role tank` does not reproduce this seed's loop; on `cdba23ca` the caster is a `swift hexspitting sablewing_swarm` (`M834`) at `(6,12)` (tarn spitters are elsewhere on `d6`).
- Turns 4095–4102: Mira and Brannoc alternate `(10,15) <-> (9,14)` every turn (`act.rush_caster` squeezing past `act.retreat_run` on even turns, `act.retreat_run` squeezing past `act.rush_caster` on odd turns) while Oren and Tamsin queue behind `(10,15)` and `M834` hexes whoever holds `(10,15)` every turn. At turn 4103, Mira (`act.rush_caster`), Tamsin (`act.retreat_run`), and Brannoc (`act.rush_caster`) all hit `STUCK_TURNS = 10` (3 stuck events).

### Options considered (who gives way when heading out?)

| Option | Behavior | Files touched | 20-seed Old Delve (vs `cdba23ca`: 6 stuck, 28 deaths, 16W/1R/3L) | Verdict |
|---|---|---|---|---|
| **A. Retreat + Gather always win** | Defer baseline `act.rush_caster` below `act.gather (dir: 'up')` whenever `headingOut(state)` and not fleeing | `src/sim/ai/engine.ts` only | 6 stuck (4 runs; seed 14 fixed, new `cycle_blocked`/`flee` on seeds 5, 15, 17), **36 deaths (+8)**, **14W/3R/3L** | **Not recommended** — gathered tanks stood idle on stairs (`act.gather`) getting hexed to death on seed 15, and walking parties took free hexes on seed 16. |
| **B. Retreat walk wins, Gather still rushes (`1B` / `1C`)** | Defer baseline `act.rush_caster` between `act.retreat_run` and `act.gather (dir: 'up')` (`1C` adds commit-to-rush hysteresis once started) | `src/sim/ai/engine.ts` only | `1B`: 5 stuck (new stair-edge `act.rush_caster` bounce on seed 2), **32 deaths (+4)**, 16W/1R/3L. `1C`: 5 stuck, **31 deaths (+3)**, **15W/1R/4L** (1 return-trip wipe on seed 16) | **Not recommended** — `1B` bounces across `GATHER_RADIUS` at the stairs; both still raise deaths because walking away from fast hexspitters across a floor invites free ranged fire. |
| **C. Surgical yield: Rush gives way when blocked by a retreating ally or breaking corner sight/reach *(Recommended)*** | Keep `act.rush_caster` above `act.retreat_run` on open ground, but while `headingOut(state)` and not fleeing, baseline `act.rush_caster` yields (`skipped` note) if its step would `swap` with / `wait` on an ally walking out (or queued behind one), or if its `move` step would break known FOV (`knownSightBlockers`) or increase distance to the caster | `src/sim/ai/engine.ts` (1 call site) + `src/sim/ai/navigate.ts` (helper, keeping `engine.ts` <= 600 lines) — **strictly within Swarm A lane; no `roles.ts` needed** | **3 stuck (2 runs; -50%, seed 14: 3→0)**, **27 deaths (-1)**, **16W/1R/3L**, depth 10.4 unchanged, 0.0% return-trip lethality | **Recommended** — eliminates both the multi-member swap loop and the solo/last-member corner bounce while preserving return-trip caster defense and zero survival regression. |
| **C-narrow. Blocked-by-retreating-ally yield only** | Same as Option C without the corner sight/reach check | `src/sim/ai/engine.ts` + `src/sim/ai/navigate.ts` | **3 stuck (2 runs; seed 14: 3→0)**, **28 deaths (0 change)**, **16W/1R/3L** (19/20 seeds bit-for-bit identical) | Viable fallback if Nate prefers minimum diff, but leaves a solo corner bounce for the last healthy member through a doorway against a stationary caster. |
| **D. Rush wins (whole party joins rush)** | Widen `act.rush_caster` so allies out of sight/range still join a rush while heading out | `src/sim/combat/roles.ts` (**outside Swarm A lane — needs Nate's permission**) | Not prototyped | **Not recommended** — contradicts retreat / Fall back intent, drags battered parties deeper into floors after kiting casters, and pulls members off stairs/escorts. |
| **E. Swap-guard only (`willingToSwap`)** | Block `act.rush_caster <-> act.retreat_run` swaps in `navigate.ts` without changing rule priority | `src/sim/ai/navigate.ts` | Ruled out analytically | **Not viable** — symmetric no-swap deadlocks both actors until `STUCK_TURNS`; asymmetric no-swap still loops forever because tile `(10,15)` vs `(9,14)` flips each actor's rule after every swap. |

### Prototype measurements (20 seeds, both dungeons, matching `cdba23ca` baselines)

Commands:
- Old Delve: `npm run sim -- --seeds 20 --party 4 --stuck-by-rule`
- Underfold: `npm run sim -- --seeds 20 --party 4 --dungeon underfold --stuck-by-rule`

| Dungeon (20 seeds, party 4, fresh) | Baseline (`cdba23ca`) | Option A (Retreat+Gather) | Option B (`1B` / `1C`) | Option C-narrow | **Option C (Recommended)** |
|---|---:|---:|---:|---:|---:|
| **Old Delve** stuck events (runs) | 6 (3) | 6 (4) | 5 (3) / 5 (4) | **3 (2)** | **3 (2)** |
| **Old Delve** seed 14 stuck events | 3 (`2 rush, 1 retreat`) | 0 | 0 / 0 | **0** | **0** |
| **Old Delve** deaths (per run) | 28 (1.40) | 36 (1.80) | 32 (1.60) / 31 (1.55) | 28 (1.40) | **27 (1.35)** |
| **Old Delve** outcomes (W/R/L) | 16 / 1 / 3 | 14 / 3 / 3 | 16 / 1 / 3 &nbsp;/&nbsp; 15 / 1 / 4 | 16 / 1 / 3 | **16 / 1 / 3** |
| **Old Delve** mean depth (med) | 10.4 (10.0) | 10.4 (10.0) | 10.4 (10.0) | 10.4 (10.0) | **10.4 (10.0)** |
| **Underfold** stuck events (runs) | 1 (1) | 1 (1) | 1 (1) / 1 (1) | **1 (1)** | **1 (1)** |
| **Underfold** deaths (per run) | 80 (4.00) | 80 (4.00) | 80 (4.00) | **80 (4.00)** | **80 (4.00)** |
| **Underfold** mean depth (med) | 8.3 (7.0) | 8.3 (7.0) | 8.3 (7.0) | **8.3 (7.0)** | **8.3 (7.0)** |

*(Note: in fresh Underfold all 20 parties wipe on the way down before heading out, so all 20 Underfold runs are bit-for-bit identical across all variants; ETH-336 zone casters are covered by the same `act.rush_caster` rule and will be verified directly in hand-built tests.)*

### Player-visible behavior
- On the way out of the dungeon (after completing contracts, finishing the bottom floor, triggering Cautious wear-down retreat, or ordering Fall back), party members no longer trade places back and forth in doorways/corridors between rushing a caster and retreating to the stairs, nor bounce alone across a corner tile that hides the caster.
- The AI log explains each yield via `skipped` notes (e.g. `giving way to Tamsin, who is heading out` or `heading out: rushing around this corner would lose sight of the caster`).
- Open-room / clear-path rushing of casters during a retreat continues unchanged, so the party still shuts down ranged foes chasing them to the stairs.

### Scope & affected systems
- **In scope (Option C):**
  - `src/sim/ai/navigate.ts`: add `rushYieldsToRetreat` (plus pure helpers `retreatingAhead`, `keepsCasterInReach`) alongside `fightAhead`/`lootAhead`. Uses `knownSightBlockers(getMemory(state, actor.floor))` + `computeFov` so unseen terrain is never leaked.
  - `src/sim/ai/engine.ts`: call `rushYieldsToRetreat(dctx, ref, action.id, ...)` in `firstRule` right after `frontFirst` (1 line; keeps `engine.ts` below the 600-line ESLint cap and leaves `BASELINE_RULES` indices untouched).
  - Tests in `test/sim/` (new focused file `test/sim/rushRetreatSwap.test.ts`).
- **Out of scope:**
  - Forbidden / other-lane AI files (`tacticRoles.ts`, `frontFirst.ts`, `escort.ts`, `roles.ts`) are NOT touched unless Nate explicitly approves updating `ACT_RUSH_CASTER`'s help text in `src/sim/combat/roles.ts`.
  - No changes to monster roles, `reachesWithOffence` (ETH-336), flee thresholds, or `willingToSwap`.

### Edge cases
1. **Cornered while fleeing (ETH-420):** Disabled whenever `actor.ai.memory.fleeing !== null`, so a hurt fleeing adventurer cornered by a caster still rushes/stands to fight instead of freezing in `act.hold_position`.
2. **Gathered at the stairs (`act.gather`):** Intentionally excluded from `HEADING_OUT_ACTIONS`, so a member standing idle at the stairs (`act.gather`) does not block an ally from squeezing past to kill a caster shooting the gathered party.
3. **Floor net & escort (ETH-322, ETH-370):** `act.floor_net`, `act.escort_ally`, `act.head_out_escorted`, and `act.go_back_for_ally` are included in `HEADING_OUT_ACTIONS` alongside `act.retreat_run`, and queued chains up to depth 3 (`retreatingAhead`) are followed just like `fightAhead`.
4. **ETH-336 damaging-zone casters (`Thornsower`, `Cinder-flue`):** Covered automatically because they execute through baseline `act.rush_caster` with `goal: caster.pos`.
5. **Player-owned custom rules:** Applies only to `ref.set === 'baseline'`; a player's own `act.rush_caster` rule is never overridden.
6. **Hidden-state secrecy:** `keepsCasterInReach` uses `knownSightBlockers(getMemory(state, actor.floor))` rather than live floor terrain, obeying `docs/ARCHITECTURE.md` §11.6.
7. **Descent / exploration (`!headingOut(state)`):** Completely untouched (zero change before `state.domains.run.leaving !== null`).

### Save impact
- **None.** No `STATE_VERSION` bump, no `AiMemory` fields added, and no `BASELINE_RULES` index shifts.

### Tests (to add after approval)
- Hand-built doorway/corner map reproducing Seed 14's exact geometry (`act.rush_caster` vs `act.retreat_run`):
  1. Two healthy adventurers heading out through a doorway with a caster visible from the doorway tile but occluded from the step back: zero swaps/stuck events, both reach the stairs up, trace includes `giving way to ... who is heading out`, and **fails without the fix**.
  2. Solo / last healthy adventurer on the same doorway tile: does not bounce back and forth, steps toward stairs up, trace includes the corner sight note, and **fails without the fix**.
  3. Open corridor/room on the way out (no retreating ally in the way, sight kept): adventurer still rushes and engages the caster (both bolt caster and ETH-336 zone caster).
  4. Hurt fleeing adventurer cornered by a caster while heading out: still rushes per ETH-420 (`fleeing !== null`).
  5. Gathered idle ally (`act.gather`) does not stop an ally from rushing a caster at the stairs.
  6. Save/load mid-retreat determinism and `checkInvariants(state)` clean.

### Optional thematic / polish ideas (separate)
- Update `ACT_RUSH_CASTER.description` in `src/sim/combat/roles.ts` to note that while heading out it gives way to retreating allies and won't step round a corner out of sight of the caster. *(Requires Nate's permission to touch `roles.ts`.)*

## Notes
- To see it, with ETH-457 in: `npm run sim -- --from 14 --seeds 1 --party 4 --stuck-by-rule`. Four Tanks in the Old Delve, floor 6, turns 4093 to 4103, against a tarn spitter. Three stuck events, and then the party walks on.
- ETH-336 may widen which foes Rush the caster answers to, so check this again after it.
- Peer review: High (AI rules).

## Log
- 2026-12-30: Found in a trace by the ETH-457 builder and filed by Claude. Not planned into a wave yet; Nate decides.
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, the Gemini swarm (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-30: Claimed by Antigravity (M6.2, Swarm A with ETH-465/470/472/473, branch `eth-472`, worktree `.claude/worktrees/eth-472`). Drafting spec and measuring prototype before asking for Nate's approval.
- 2026-12-30: Nate approved Option C (surgical yield in `src/sim/ai/navigate.ts` + 1-line hook in `src/sim/ai/engine.ts`; leave `src/sim/combat/roles.ts` untouched). Implemented Option C and added 9 fixed-seed hand-built map tests in `test/sim/rushRetreatSwap.test.ts` (red->green: 2 failed before fix -> 9/9 passed).
- 2026-12-30: Opened [PR #507](https://github.com/nk3668/ethuathia/pull/507) into `m62-swarm-a` (High peer-review priority: AI rules). Verified on `63bf53af`: scope and evidence clean, no findings; typecheck and lint PASS (0 errors, 0 warnings); 497/497 test files (6807/6807 tests) PASS (5 CPU-contention timeouts verified standalone at default timeout). 20-seed before/after vs `cdba23ca`: Old Delve stuck 6/3 -> 3/2 (seed 14: 3 -> 0, 0 deaths), deaths 28 -> 27, depth 10.4 unchanged, 16W/1R/3L; Underfold 20/20 identical (stuck 1/1, deaths 80, depth 8.3). Extended 200-seed runs deferred. Merged `origin/m62-swarm-a` (`901a5ab0`) and closed backlog records (`done`). Peer review comes with the M6.2 swarm A PR.
- 2027-01-01: Claude took over the swarm from Gemini (Nate). Reviewed by a fresh Claude agent at da70c81d: approved with small findings, fixed in 0d32a230 and rechecked. The trace note now tells losing sight of the caster from going farther from it, the help text of Rush the caster in `roles.ts` says when it gives way (text only), and the tests mark the floor as seen with the right codes. Full check on 03d579d6: typecheck, lint, `validate:content` and 6,818 tests in 498 files. Against cdba23ca, 20 seeds, four members: Old Delve stuck 6 to 3, deaths 28 to 27, depth 10.45 unchanged; Underfold (progressed) unchanged at 2, 80 and 9.20.
- 2027-01-01: Codex [reviewed #513](https://github.com/nk3668/ethuathia/pull/513#issuecomment-8287693176) at f0249edc and found no blockers here, and the swarm PR is approved.
