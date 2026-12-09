---
id: ETH-041
title: Named uniques and bosses
type: feature
status: done
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-040, ETH-065, ETH-117, ETH-228, ETH-229, ETH-235, ETH-236, ETH-237]
created: 2026-11-17
updated: 2026-12-09
---

## Summary
Hand-written unique monsters with names, abilities and Codex entries.

## Why
Memorable foes for the Slay contract and mini-bosses. See `CLAUDE.md` §6.

## Acceptance criteria
- [x] Unique defs with abilities built from effects
- [x] A unique appears at most once per run
- [x] Each Old Delve stratum has a themed mini-boss: a unique placed by the stratum's mini-boss hook (ETH-229) on its last floor, guarding the stairs down
- [x] Codex entry unlocks on first sighting; kills are recorded

## Notes
- The boss flag (ETH-238) and Ethan (ETH-109) build on this; see the Spec.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-18: Ethan, an extremely rare and very weak boss, is filed as ETH-109.
- 2026-11-19: Added ETH-117 (monster templates) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: wave 3. Uniques double as the themed mini-boss of each stratum (Nate: a mini-boss on the last floor of each 3-4 floor theme). Abilities come from ETH-228. Depends on ETH-228 and ETH-229.
- 2026-12-08: Nate approved the three mini-boss shapes on the M5 design page (Gran Hollowmoss, Foreman Dunmarrow, the Vigil-Keeper). Now depends on the three stratum items (ETH-235/236/237), since each boss leads monsters they add. Moved to wave 5.
- 2026-12-09: Started (Wave 5, branch eth-041-stratum-uniques). Spec and questions written; waiting for the go-ahead.
- 2026-12-09: Built (Wave 5). Answers to the four questions recorded; check, T0 and smoke done.
- 2026-12-09: Merged into m5-wave-5 (PR #215). Done.

## Spec

### Design
- **Unique flag on the monster def.** `MonsterDef.unique?: true`: a def that is a named individual. The schema requires `handPlaced: true` with it (so ETH-143 reachability skips it). A unique gets a proper name (no article in log lines and the Codex), default `codexTiers` of 1 / 2 / 3 kills (a unique can only be killed once a run), and a hand-set `threat`. This is separate from the later `boss` flag (ETH-238), a second optional boolean on the same def: a mini-boss is `unique` and (after ETH-238) `boss`; Ethan (ETH-109) is `unique` and not a boss.
- **At most once per run, by construction and by guard.** A stratum has one last floor and the hook places its boss there once; floor plans are deterministic from seed and floor id, so the boss exists once however floors are reached. Backing guards: (1) the random spawn pool, return-trip respawn and the deep surge skip `unique` / `handPlaced` defs (verify in the pool builder, add the filter if it relies on Danger bands alone); (2) a sim invariant (`invariants.ts`) fails if two live entities share a unique def; (3) a killed unique is never respawned (waves only draw from the pool).
- **Three mini-boss defs** in a new `src/content/uniqueMonsters.ts` (about 120 lines), in the existing monster style:
  - **Gran Hollowmoss** (S1, family mossfolk, role support): huge, slow, tanky for its Danger, finite MP pool; abilities `ability.m_moss_pack` (heal) and `ability.m_moss_croak` (buff), or boss-strength variants (new ids) if the originals are too weak. Guard: 3-4 mosslings and 1-2 moss tenders. Lesson: focus the healer.
  - **Foreman Dunmarrow** (S2, family delvers, role brute): no ability, very high damage, good HP. Guard: a delver sapper, 2 pickmen and a gloomchanter (whose Mine drum is the rally). Lesson: split the warband from its leader.
  - **The Vigil-Keeper** (S3, family restless dead, role brute): no ability, very high HP and armor, slow, no corpse (undead). Guard: 2 vigil lectors (warding rite on it) and a vigil warden. Lesson: break the lectors first.
  - Stats come from the benchmark table in `docs/DIFFICULTY_PHILOSOPHY.md` §8.1 (a few times a normal monster of the stratum's peak Danger); provisional, tuned in ETH-166.
- **Data shape.** `StratumDef.miniBoss` grows from `{ monster }` to `{ monster, guards: [{ monster, count: { min, max } }] }`, validated (refs exist, boss is `unique`, guards are not unique, counts positive). The three strata fill it in.
- **The hook.** `src/sim/bestiary/miniBoss.ts` registers a `STRATUM_BOSS_HOOKS` entry `bestiary.mini_boss` through a new `stratumBossHooks` field on `SimDomain`, collected in `domains.ts` like `floorPlanHooks` (the registry comment already expects this). It reads `ctx.stratum.miniBoss`, puts the boss on a free floor tile within about 3 tiles of `ctx.stairsDown` and the guards on free tiles around it, all with `ctx.rng`, and appends to `plan.spawns` via `newMonster(def, pos, overlay, { groupId, homeRoom })` so the guard fights as a group and holds its post (ETH-135 group AI). No stairs down (bottom floor): see Question 1.
- **Codex and sighting.** `monsterSighted` already marks the Codex entry seen on first sighting; kills use the existing `codex.kills`, so nothing new in meta. The entry shows the proper name, a "Named foe" tag, and a "Guards the stairs of <stratum>" line only once that stratum's floor has been reached. Add a first-sighting log line ("Gran Hollowmoss waits by the stairs, her court around her."), a distinct death log line, and the run summary's kill list picks the kill up. Tooltips on the Codex entry and map hover.
- **Room for later.** `unique` and `boss` are separate booleans; the hook reads a data table, so ETH-109 adds a second hook (`bestiary.rare_unique`, a rare seeded roll on any floor) reusing the unique rules, at-most-once guard and Codex handling without touching the mini-boss path. ETH-238 only sets `boss: true` on the three defs and reads it in `cond.tough_foe_sighted`.

### Files to touch
- `src/content/monsters.ts` (`unique`, schema rule, name handling), `src/content/strata.ts` (miniBoss shape, three strata filled), new `src/content/uniqueMonsters.ts`, `src/content/index.ts`, maybe `src/content/monsterAbilities.ts`.
- `src/sim/domain.ts`, `src/sim/domains.ts`, `src/sim/registries.ts` (hook field and collection), new `src/sim/bestiary/miniBoss.ts`, the combat domain (or a small new domain) to register it, `src/sim/invariants.ts` (unique-once guard), spawn pool filter in `src/sim/combat/` if missing.
- UI text: `src/ui/shell/text.ts` (sighting and death lines), Codex entry view (unique tag, proper name).
- Docs: `docs/design/m5-foes.html` and its README row only if a decision changes; `docs/ARCHITECTURE.md` §11.6 guard list (new unique guard).

### Tests (fixed seeds, hand-built maps where possible)
- `test/sim/uniques.test.ts`: schema (unique requires handPlaced; guard refs; counts); each boss is planned on exactly its stratum's last floor, near the stairs down, guards in one group, across seeds and any floor build order; never on other floors; absent when `monsters: false`; deterministic per seed and under Rematch.
- At-most-once: building every floor of many seeds yields at most one entity per unique def; respawn waves and the deep surge never produce one; the invariant fires on a hand-built duplicate.
- Behaviour on a hand-built map: Hollowmoss mends and spurs its guard and stays back; Dunmarrow and the Vigil-Keeper charge; the Vigil-Keeper leaves no corpse.
- Codex: sighting marks the entry seen once; a kill lands in `codex.kills`; tiers reveal as set.
- Extend the contract and property guards (§11.6): every `unique` def is referenced by a stratum (or a later hook), so none is dead content.

### Save and STATE_VERSION impact
- No new run-state fields: bosses are ordinary monster entities placed at plan time. No STATE_VERSION bump (stays 52) and no meta slice change. A mid-run save keeps working: built floors are unchanged, unbuilt floors include the boss when built.
- Stable ids: `monster.gran_hollowmoss`, `monster.foreman_dunmarrow`, `monster.vigil_keeper`.

### T0 and smoke plan
- T0 identity (`npm run sim -- --seeds 20`) with the new content off: remove the three `miniBoss` entries from the strata (the hook is then a no-op) and compare to main; reports must be identical. The hook draws only from `ctx.rng`, so no other draw moves.
- Smoke run with it on (a few seeds, then 20), using the per-monster spawn report to confirm each boss appears once per run that reaches its floor and nowhere else. No balance conclusions (T1+ waits for ETH-166).

## Questions
Nate approved all four recommendations on 2026-12-09 (answers recorded under each).

1. **The bottom floor has no stairs down, so where does the Vigil-Keeper stand?** Recommendation: in the room with the contract relic if there is one, else the room farthest from the arrival stairs, so it still guards the goal. S1 and S2 keep "guarding the stairs down".
   **Answer: approved.** Built: the mini-boss hook now runs after the other floor plan hooks, so it can stand the boss by the relic they placed (`StratumBossCtx.goal`).
2. **Is the boss a hard gate, or can the party slip past?** Recommendation: not a gate. It stands in the stairs room with its guard holding its post, so a Delve stance can try to slip past, and that is the player's risk (consistent with "risk is a choice"). A scripted gate would need a mechanic we do not have.
   **Answer: approved.** No gate.
3. **Codex kill tiers for uniques.** Recommendation: 1 / 2 / 3 kills (basics, stats, lore), shown with the existing "Rare: reveals faster" note (ETH-150), since a boss can only be killed once a run. Alternative: 1 / 3 / 5.
   **Answer: approved** (1 / 2 / 3, `UNIQUE_KILL_TIERS`).
4. **Special loot in this item?** Recommendation: no. Better loot tables belong to ETH-052 and ETH-045; ETH-041 only leaves the `unique` flag as the hook so ETH-052 can give uniques and mini-bosses the better table without touching this code.
   **Answer: approved.** No special loot yet.

## Result (Phase 2)
- Built as specced. `MonsterDef.unique` (needs `handPlaced`), `UNIQUE_KILL_TIERS`, `StratumDef.miniBoss` with `guards`, three defs in `src/content/uniqueMonsters.ts`, the `stratumBossHooks` domain field, `src/sim/combat/miniBoss.ts` (hook `bestiary.mini_boss`), invariant `combat.uniques`, reachability check for unplaced uniques, unique naming in `shownName`, sighting log line, Codex "Named foe" and "Found on" rows.
- `monsterWeightAt` now returns 0 for any `handPlaced` def, and the respawn, surge and out-of-depth pools skip them, so no pool can draw a unique. Tested in `test/sim/uniques.test.ts`.
- For ETH-097 (sleeping): the boss and its guard share one `groupId` and `homeRoom`, are appended to `plan.spawns` after generation, and `isBossGroup(spawns, groupId)` (in `src/sim/combat/miniBoss.ts`) says whether a group holds a unique. A monster whose def is `unique`, or whose group holds one, must never sleep.
- For ETH-238: set `boss: true` on the three defs and read it in `cond.tough_foe_sighted`. For ETH-109: add a second hook for a rare seeded unique on any floor.
- T0 (20 seeds, miniBoss entries removed): identical state hashes against `m5-wave-5`. Smoke (20 seeds, on): each boss spawns once in 20 of 20 runs, all 20 runs still win, mean turns +3.7%.
- No STATE_VERSION change (52).
