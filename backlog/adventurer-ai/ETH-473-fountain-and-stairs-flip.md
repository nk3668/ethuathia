---
id: ETH-473
title: Stop Delve going back and forth between a fountain and the stairs
type: bug
status: done
priority: P3
milestone: M6.2
epic: adventurer-ai
size: S
depends_on: [ETH-389]
created: 2026-12-30
updated: 2027-01-01
---

## Summary
A Delve member below half HP with no healing potion turns between a known fountain and the stairs, a step each way, until stuck detection steps in.

## Why
It is the same family as ETH-382 (exploring) and ETH-389 (looting). The likely cause, not confirmed, is the same too: a threat in sight switches Delve's stairs row off, so the baseline's fountain rule runs, and then the row comes back.

## Acceptance criteria
- [x] The cause is confirmed in a trace.
- [x] A hurt Delve member goes to the fountain or heads down, without turning round again and again.
- [x] A fixed-seed test on a hand-built map covers it, and fails without the fix.
- [x] Steady and Plunder play as before (T0).

## Spec (approved by Nate, 2026-12-30)
**Chosen: Option B (`DELVE_FOUNTAIN_DETOUR = 12`, fountain first within 12 steps, leave farther fountains) + Option R1 (Delve only, leave Reckless unchanged).** Permission granted for `src/content/stances.ts`, `STATE_VERSION` `79 -> 80` (`src/sim/state.ts`, `src/sim/migrate.ts`, `src/sim/serialize.ts`), and `docs/ARCHITECTURE.md`.

### High-level breakdown
- **Confirmed trace cause (seed 14, Old Delve, d8 turns 1503–1514):** Brannoc is below 50% HP (`47/96`) with no healing potion (`carriesHealingPotion === false`, carrying a `scroll_of_renewal` so `isWounded === false` and `avoidedThreats === []`). The stairs down at `(48,9)` are known with 82% explored, and a flowing fountain at `(7,3)` is 40 turns away. When a gloomchanter is out of sight at `(28,16)`, `cond.delve_ready` holds and `own#1 (tactic.delve) act.descend` steps toward the stairs to `(29,17)`. That step brings the gloomchanter into sight (`stanceBlock === 'a threat is in sight'`), switching Delve's rows off; baseline rule #36 (`cond.hurt_no_healing { below: 50 } -> act.use_encounter { kinds: ['encounter.fountain'] }`, uncapped) fires and steps back to `(28,16)` toward the 40-turn-away fountain, hiding the gloomchanter again. After 10 alternating turns, `checkProgress` drops `own#1 (tactic.delve) act.descend` as stuck on turn 1514. The same flip also occurs in ordinary default-section Delve runs (Old Delve seeds 15 and 17: fountains 20–35 turns away vs stairs 11–19 turns away).
- **Reckless check:** Reckless shares `cond.delve_ready` (60%), but its row 0 is `cond.reckless_charge -> act.charge`. When a threat is in sight at >= 20% HP, Reckless charges the threat instead of falling through to the baseline fountain rule; below 20% HP it flees. Across 20 seeds in both Old Delve and Underfold (party 4, progressed), Reckless had **0** fountain/descend stuck events (only 1 `cond.cycle_blocked act.rest` per dungeon). Reckless can only theoretically flip if a visible threat is unreachable (e.g., across deep water, so `act.charge` returns `null`) while HP is 20–49% with no healing potion.
- **What the recommended fix does at a glance (Option B + R1):** Give Delve a short fountain detour (**12 steps**, `DELVE_FOUNTAIN_DETOUR = 12`) after nearby loot and before heading down: a hurt Delve member (< 50% HP, no healing potion) visits a known usable fountain within 12 steps whether calm or with a threat in sight, and leaves farther fountains (like seed 14's 40-turn fountain) alone to head for the stairs. Steady, Plunder, and Reckless are untouched (80/80 T0 runs identical).

### Open decisions & options

#### 1. Fountain vs stairs (and how far)
- **Option A — Leave the fountain (stairs win when threat-blocked).**
  - Mirrors ETH-382 (`exploreYieldsToStairs`): when only a threat in sight holds `cond.delve_ready` back, baseline #36 (`cond.hurt_no_healing -> act.use_encounter`) stands down on walk steps (still drinks if already `inReach`, 0 steps). Calm descents unchanged.
  - **Pros:** Zero save migration (`STATE_VERSION` stays 79); stays strictly inside Swarm A's allowed AI files (`src/sim/ai/stanceRules.ts` and `src/sim/ai/engine.ts`); fixes seed 14 (2481t victory).
  - **Cons:** When a hurt Delve member also has `avoidedThreats > 0` (truly wounded, zero healing items/abilities — e.g. Old Delve seed 17), suppressing the fountain falls through to `act.explore`, where `exploreYieldsToStairs` intentionally refuses to yield (ETH-382), converting fountain-vs-stairs flips into explore-vs-stairs flips. Measured worst of A/B on stucks in Old Delve (**12** vs baseline 10, B's **8**) and no reduction in Underfold (**15** vs baseline 15, B's **7**).
- **Option B — Fountain first within a short detour (`DELVE_FOUNTAIN_DETOUR = 12` steps), leave farther fountains. *(Recommended)***
  - Adds a Delve stance row right after `act.pick_up` and before `act.descend`: `cond.delve_fountain { percent: 25 } -> act.use_encounter { kinds: ['encounter.fountain'], maxDetour: 12 }`.
  - When a threat is in sight and `threatBlockedDelve` holds, baseline #36 checks whether a usable fountain is within 12 steps (and `act.use_encounter` is not dropped as stuck): if within 12 steps, both calm and threat-in-sight walk to the same fountain; if farther than 12 steps (e.g., seed 14's 40-turn fountain), baseline #36 yields to the stairs. Already `inReach` always drinks.
  - **Pros:** Best stuck-event reduction in **both** dungeons (**10 -> 8** in Old Delve, **15 -> 7** in Underfold — more than halved!); fixes seed 14 cleanly (2481t victory, d8 stuck gone); never sends a lone hurt member on a 40-turn trek across the floor while 3 allies wait at the stairs; preserves `act.pick_up` priority over fountains (so nearby healing potions within 4 steps are still picked up first, keeping `delveLoot.test.ts` behavior intact).
  - **Cons:** Needs `src/content/stances.ts` (new constant, row, and updated Delve description) plus a `STATE_VERSION` bump (`79 -> 80`) and 10-line migration (`addDelveFountainRow`, identical pattern to ETH-389's `78 -> 79`).
- **Option C — Fountain first, uncapped (any known reachable fountain on the floor).**
  - Same Delve stance row as Option B, without `maxDetour`.
  - **Pros:** Eliminates fountain-vs-stairs flips at every distance, even when `avoidedThreats > 0`; reduced Underfold stucks (15 -> 9) and raised Underfold median depth (8.0 -> 9.0).
  - **Cons:** Sends hurt Delve members on 35–40-turn solo cross-floor treks away from the stairs and party ("The stairs are the point; the rest is detail"). Caused **seed 14 to wipe** (3257t vs 2481t victory under A/B), raised Old Delve deaths (**36** vs 30 baseline / 32 A & B), lowered Old Delve wins (**14W** vs 16W baseline / 15W A & B), and increased Old Delve stuck events (**14** vs 10 baseline / 8 B). Also requires `STATE_VERSION` 79 -> 80 and `src/content/stances.ts`.

#### 2. Reckless stance
- **Option R1 — Delve only; leave Reckless unchanged. *(Recommended)***
  - Matches Nate's ETH-389 decision ("Reckless showed no stuck events, so it stays as it is"). Reckless already has 0 fountain/descend stucks across 40 seeds (20 Old Delve + 20 Underfold) because `act.charge` handles visible threats above 20% HP and `act.flee` handles below 20% HP. Guarantees Reckless T0 identity.
- **Option R2 — Give Reckless the threat-blocked fountain yield only (Option A behavior, no new row).**
  - Closes the narrow unreachable-threat edge case for Reckless without adding a stance row or changing Reckless's identity (1-line toggle in `fountainYieldsToStairs`, 0/40 ordinary seeds affected).
- **Option R3 — Give Reckless the 12-step fountain-first row too.**
  - Not recommended: contradicts Reckless's identity ("Deeper, faster, and ask questions later"; Reckless also walks past nearby loot after ETH-389) and adds save migration scope for Reckless with zero observed stuck events.

### Prototype measurements (base `origin/m62-swarm-a` @ `cdba23ca`, all <= 20 seeds)

| Run (party 4, progressed, Delve) | Baseline (`cdba23ca`) | Option A (Leave) | **Option B (<= 12 steps, rec.)** | Option C (Uncapped) |
|---|---:|---:|---:|---:|
| **Old Delve** 20s stuck (events / runs) | 10 / 4 (`2 fountain, 4 descend, 2 explore`) | 12 / 4 (`0 fountain, 3 descend, 5 explore`) | **8 / 4** (`0 fountain, 3 descend, 3 explore`) | 14 / 4 (`0 fountain, 5 descend, 6 explore`) |
| **Old Delve** 20s deaths / wins / depth | 30 / 16W / 10.4 | 32 / 15W / 10.4 | **32 / 15W / 10.4** | 36 / 14W / 10.4 |
| **Underfold** 20s stuck (events / runs) | 15 / 10 (`9 rest, 4 descend, 1 explore`) | 15 / 10 (`9 rest, 4 descend, 1 explore`) | **7 / 6** (`2 rest, 2 descend, 2 explore`) | 9 / 6 (`3 rest, 1 descend, 2 explore`) |
| **Underfold** 20s deaths / depth (med) | 80 / 8.2 (8.0) | 80 / 8.2 (8.0) | **80 / 8.0 (7.5)** | 80 / 8.4 (9.0) |
| **Seed 14** (`--bonus-sections none`) | d8 stuck T1514, 2700t win | d8 fixed, 2481t win | **d8 fixed, 2481t win** | d8 fixed, 3257t **WIPE** |

**T0 identity on Option B (vs `@verifier` `#7` baselines on `cdba23ca`):**
- Steady Old Delve (`--seeds 20 --party 4 --stuck-by-rule`): **20/20** state hashes identical (0 diffs; 6 stuck in 3 runs, 28 deaths, depth 10.4).
- Steady Underfold (`--seeds 20 --party 4 --dungeon underfold --stuck-by-rule`): **20/20** state hashes identical (0 diffs; 1 stuck in 1 run, 80 deaths, depth 8.3).
- Plunder Old Delve (`--seeds 20 --party 4 --stance plunder --stuck-by-rule`): **20/20** state hashes identical (0 diffs; 10 stuck in 6 runs, 22 deaths, depth 10.4).
- Plunder Underfold (`--seeds 20 --party 4 --stance plunder --dungeon underfold --stuck-by-rule`): **20/20** state hashes identical (0 diffs; 6 stuck in 6 runs, 80 deaths, depth 9.3).

### Player-visible behavior (Option B + R1)
- When Delve is ready to head down (`>= 25%` explored, stairs down known, nothing urgent), a hurt member (`< 50%` HP with no healing potion) first picks up wanted loot within 4 steps (ETH-389), then drinks from a known usable fountain if one is within **12 steps** (`DELVE_FOUNTAIN_DETOUR`), and otherwise heads down the stairs without turning back and forth when a distant threat flickers in and out of sight.
- A fountain already in reach (adjacent / underfoot) is still used immediately.
- Delve's stance description in `src/content/stances.ts` states the 12-step fountain detour alongside the 4-step loot detour, reading from `DELVE_FOUNTAIN_DETOUR`.
- Trace messages explain when a distant fountain walk stands down for the stairs (`Delve: the stairs are known and enough is seen, so not walking to a distant fountain past a threat in sight`).
- Steady, Plunder, Cautious, Fall back, and Reckless (under R1) behave identically to before.

### Scope & affected files
- **Swarm A allowed AI files:**
  - `src/sim/ai/stanceRules.ts`: shared `threatBlockedDelve` helper, `COND_DELVE_FOUNTAIN`, and `fountainYieldsToStairs`.
  - `src/sim/ai/engine.ts`: apply `fountainYieldsToStairs` in `firstRule` for baseline `cond.hurt_no_healing -> act.use_encounter` walk steps (never for `interact` in reach, never for `act.seek_bounty` or section visits).
- **Additional files needing Nate's approval (for Option B or C; not needed if Nate chooses Option A):**
  - `src/content/stances.ts`: `DELVE_FOUNTAIN_DETOUR = 12`, new Delve row after `act.pick_up`, updated Delve description.
  - `src/sim/state.ts`, `src/sim/migrate.ts`, `src/sim/serialize.ts`: bump `STATE_VERSION` `79 -> 80` and add `addDelveFountainRow` migration (mirroring ETH-389's `78 -> 79` step) so saved Delve runs satisfy `core.tactics` and shift `own` rule indices (`intent` / `dropped`).
  - `docs/ARCHITECTURE.md`: document `STATE_VERSION` 80.
  - Note: Does NOT touch `tacticRoles.ts`, `frontFirst.ts`, `escort.ts`, `roles.ts`, or `encounterRules.ts` (avoiding the `encounterRules -> stanceRules -> floors/rules` circular ESM init).

### Edge cases
- **Fountain already in reach:** `resolved.request.id === 'interact'` bypasses `fountainYieldsToStairs`, so standing beside a fountain drinks immediately without stepping away.
- **Unreachable, dry, or known-harmful fountain:** `act.use_encounter` returns `null` / `{ skipped }`, so Delve does not stall and proceeds to `act.descend`.
- **Stuck detection dropped `act.use_encounter`:** `fountainYieldsToStairs` yields while `dropped.action === 'act.use_encounter'` is active (`DROP_TURNS`), so baseline #36 does not retry a dropped fountain while a threat is in sight.
- **Nearby healing potion + fountain (ETH-389 regression guard):** `own#0 (act.pick_up)` remains ahead of `own#1 (act.use_encounter)`, so a Mending draught within 4 steps is taken before walking to a fountain (keeps `delveLoot.test.ts` "takes the item before a fountain can lead it out of reach" passing).
- **Ally resting far off (ETH-388):** `threatBlockedDelve` returns `null` when `cond.ally_resting` holds, so the party still walks back to the resting ally.
- **Bounties & bonus section visits:** `act.seek_bounty` and section visit rules are separate actions and are completely unaffected.
- **Fleeing / adjacent enemies / healing potion carried / overloaded / reviving / rallying:** `stanceBlock` still blocks Delve rows first, so combat and survival always take priority.

### Save impact
- **Option B / C:** Bumps `STATE_VERSION` `79 -> 80` with `addDelveFountainRow` in `src/sim/migrate.ts` (inserts the new row after `act.pick_up` for saved `tactic.delve` actors, shifts `own` rule indices in `memory.intent` and `memory.dropped` at or after the insertion point, idempotent, leaves other stances untouched). No meta-profile (`SAVE_VERSION`) impact.
- **Option A:** None (`STATE_VERSION` stays 79).

### Tests
- New `test/sim/delveFountain.test.ts` (hand-built map, fixed seed):
  - Flickering threat beside a fountain **beyond 12 steps** (e.g., 18 steps): Delve heads straight down without flipping or triggering stuck detection (fails without fix).
  - Flickering threat beside a fountain **within 12 steps** (e.g., 8 steps): Delve walks to the fountain, drinks, and then heads down without flipping or triggering stuck detection.
  - Fountain already in reach (`inReach`): drinks immediately before descending.
  - Known-harmful, dry, or unreachable fountain within 12 steps: does not hold Delve back.
  - Dropped `act.use_encounter` goal: Delve heads down even with a threat in sight.
  - Reckless (under R1): unchanged (walks past a nearby fountain when calm).
  - Save migration `79 -> 80`: saved v79 Delve actor gains the fountain row, `own` rule indices shift, `core.tactics` invariant passes, idempotent, non-Delve stances untouched.
- Update `test/sim/delveLoot.test.ts` `NEW_ROWS` / migration assertions for the extra Delve row (under Option B/C).
- Full `npm run check` and 20-seed T0 identity verification for Steady and Plunder (plus Reckless under R1) in both dungeons.

### Optional thematic ideas
- None (focused bug fix).

## Notes
- To see it, with ETH-389 in: `npm run sim -- --from 14 --seeds 1 --party 4 --preset progressed --stance delve --bonus-sections none --stuck-by-rule`. Old Delve, turns 1504 to 1514, one member at 47 of 96 HP.
- For the spec: whether Delve goes for the fountain first, as it now does for loot, and how far. The fountain above was 40 turns away.
- Reckless has the same stairs rows and wasn't checked for this.
- Peer review: High (AI rules).

## Log
- 2026-12-30: Found by Claude in the ETH-389 traces. Not planned into a wave yet; Nate decides.
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, the Gemini swarm (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-30: Claimed in M6.2 Swarm A (with ETH-465, ETH-470, ETH-472). Branch `eth-473` from `origin/m62-swarm-a` (`cdba23ca`), worktree `C:\Users\NatePC\ethania\.claude\worktrees\eth-473`. Starting Phase 1 trace, spec, and prototype measurement.
- 2026-12-30: Traced seed 14 (d8 T1503–T1514) and ordinary Old Delve Delve runs (seeds 15 & 17), verified Reckless has 0 fountain/descend stucks over 40 seeds, and measured Options A, B (12 steps), and C across 20 seeds in both dungeons + 80/80 Steady/Plunder T0 runs.
- 2026-12-30: Nate approved Option B (`DELVE_FOUNTAIN_DETOUR = 12`) + Option R1 (Delve only, Reckless unchanged), including `src/content/stances.ts`, `STATE_VERSION` `79 -> 80`, and `docs/ARCHITECTURE.md`. Implemented with `test/sim/delveFountain.test.ts` (red->green: 4 failed / 3 passed without fix -> 7/7 passed with fix).
- 2026-12-30: Opened [PR #512](https://github.com/nk3668/ethuathia/pull/512) into `m62-swarm-a` on commit `b5137698`. Scope & evidence verified clean, no findings. `npm run check`: typecheck PASS, lint PASS, 497/497 test files (6,805/6,805 tests) PASS (9 CPU-contention timeouts verified standalone 130/130). 20-seed Delve (vs `cdba23ca`): Old Delve stuck 10/4 -> 8/4 (fountain 2 -> 0), deaths 30 -> 32, depth 10.4 -> 10.4; Underfold stuck 15/10 -> 7/6, deaths 80 -> 80, depth 8.2 -> 8.0; seed 14 d8 flip gone (2700t -> 2481t victory). Steady & Plunder T0: 80/80 play rows identical (80/80 hashes identical on v79 before the approved `STATE_VERSION` 79 -> 80 bump). Extended 200-seed runs deferred per `backlog/README.md`. Merged `origin/m62-swarm-a` (`81507c62`) cleanly and closed records. Peer review comes with the M6.2 swarm A PR.
- 2027-01-01: Claude took over the swarm from Gemini (Nate). Reviewed by a fresh Claude agent at da70c81d: approved, including the 79 to 80 migration. One nit left as it is: the 12 steps are a path cost, so nearby allies and harmful zones make a fountain count as farther. Full check on 03d579d6: typecheck, lint, `validate:content` and 6,818 tests in 498 files.
- 2027-01-01: [Codex's review](https://github.com/nk3668/ethuathia/pull/513#issuecomment-8286209345) asked for one change: with the baseline's fountain walk dropped as stuck, Delve's own row still walked there, and the two alternated. Fixed in e46842a5: while either walk is dropped, neither row walks, and a fountain in reach is still drunk. Three of the new tests fail without the fix. Across 540 staged walks on a known floor, runs with two or more turns back went from 84 to 37. With unexplored ground past the fountain, one case got worse (14 to 29 of 90), which is filed as ETH-480.
- 2027-01-01: Full check on e46842a5, with `m62` and wave 1 merged in: typecheck, lint, `validate:content` and 6,955 tests in 503 files. Against 6c8d9e59, 20 seeds with four members, all state hashes are identical in both dungeons, with the default stance and with Delve. So ordinary runs didn't reach the fixed case.
- 2027-01-01: Codex [reviewed #513](https://github.com/nk3668/ethuathia/pull/513#issuecomment-8287693176) at f0249edc and approved the fix, with no blockers left.
