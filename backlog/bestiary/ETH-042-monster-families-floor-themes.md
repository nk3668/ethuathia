---
id: ETH-042
title: Monster families and the new monster actions (foundation for the stratum rosters)
type: feature
status: done
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-040, ETH-065, ETH-117, ETH-228]
created: 2026-11-17
updated: 2026-12-08
---

## Summary
Monsters belong to families (vermin, mossfolk, delvers, restless dead…), and the monster AI learns
the new kinds of ability the M5 roster needs: slow, blind, an accuracy debuff, area damage and a
shield ward. Two of today's plain-bolt casters are re-themed. The stratum rosters themselves are
built in ETH-235, ETH-236 and ETH-237.

## Why
Floors feel distinct and the Codex groups well (`CLAUDE.md` §6, Floor variety). Nate's variety
rule (2026-12-08): monster abilities are thematic, not a generic bolt everywhere, and many monsters
have no ability at all. The design is on the M5 design page, `docs/design/m5-foes.html`.

## Acceptance criteria
- [x] Family is data on every monster def, validated at load time, and every existing monster gets
      the family the design page gives it.
- [x] A stratum ecology (ETH-229) can weight families, using the existing tag-weight mechanism.
- [x] Monster AI role actions for the new ability kinds: hex a foe (slow, blind, accuracy debuff),
      blast an area, and ward an ally. Each uses ETH-228's MP and cooldowns, names its ability tags,
      logs a line and shows in the AI trace.
- [x] Re-theme two plain-bolt casters (Nate, 2026-12-08): the Lantern cap becomes a dazzler (a
      short blind, no damage) and the Shroudweaver a slower (a chill that slows one adventurer). The
      Mire toad and Tarn spitter stay plain ranged attackers.
- [x] The Codex groups monsters by family, and each family has a short Codex entry.
- [x] Sim tests with a fixed seed and hand-built maps for each new role action. T0 identity (20 seeds)
      with the re-themes switched off; smoke run with them on.

## Spec
(Drafted 2026-12-08. Reads: `docs/design/m5-foes.html`, ETH-228, `src/content/monsters.ts`, `monsterAbilities.ts`, `src/sim/combat/roles.ts`, `monsterPowers.ts`, `monsters.ts`.)

### Scope
Content and AI only. No new monsters, no strata, no `STATE_VERSION` bump (families are content data on the def; saves hold monster ids only). The new role actions are proven on hand-built test fixtures and on the two re-themed casters; the abilities for the stratum monsters (Dustcap, sapper, shade, lector, moth) are written in ETH-235, ETH-236 and ETH-237 (see question 1).

### 1. Families: data and validation
- New content kind `family` (`src/content/families.ts`, registry `FAMILIES`, `FAMILY_KIND`, added to `CONTENT_KINDS`). A `FamilyDef` is a normal `Def` (`id: 'family.vermin'`, `name`, `description` for the Codex, `hint`, `tags`) plus `plural` (the Codex group heading, e.g. "Vermin") and `glyph` (a sample, for the Codex list).
- Nine families, the design page's: `vermin`, `mossfolk`, `fungi`, `bogkin`, `delvers`, `constructs`, `tunnel_beasts`, `restless_dead`, `giants`. Each has at least one existing monster, so none is empty.
- `MonsterDef.family: string` (required). The schema takes `idSchema('family')`; `refs` adds `{ path: 'family', kind: 'family', id }`, so an unknown family fails load-time validation like any other ref. `check` adds: a family id's last part must not equal any monster `tags` entry anywhere (see section 3), and every family has a member (`checkContent`-level, so a dead family is caught).
- All 20 existing monsters get the family from the design page's table (vermin: gloam rat, pit badger, ashmite swarm, bone gnawer, sablewing swarm; mossfolk: mossling, moss tender; fungi: spore puff, lantern cap; bogkin: mire toad, tarn spitter; delvers: gloomchanter; constructs: clinker automaton; tunnel_beasts: slate hound, fetid stalker; restless_dead: crypt sentinel, grave cantor, shroudweaver; giants: cavern brute, basalt giant).
- Hand-placed defs (uniques, summons, test fixtures) take a family too (required keeps the check simple); the existing test fixtures that call `defineMonster` get one.

### 2. Family Codex
- New renderer `src/ui/codex/renderers/family.tsx` (kind `family`): the entry shows the description, the members the player has met (names and glyphs, with "?" for undiscovered members, so the list never leaks unmet monsters), and where the family tends to live once strata exist (omitted until ETH-229+).
- The monster renderer groups by family (`FAMILIES.get(def.family).plural`) instead of by role; the Role stays as a field (it is already there). A family entry is discovered when the first monster of the family is met (same mark the monster entry gets; the discovery hook is checked in the build).
- Codex field text for monster abilities (`abilityRows`) already shows reach, MP and cooldown; hexes, blasts and wards show the same row, so no new UI.

### 3. How ecology weights families
- Family is a tag-weight key, not a new ecology field. One helper `ecologyTagsOf(def)` in `src/sim/combat/monsters.ts` returns `def.tags` plus the family id's last part (`vermin`), and `ecologyMatches` / `monsterWeightAt` use it for `allowTags`, `denyTags` and `tagWeights`. `{ tagWeights: { vermin: 3, mossfolk: 2 } }` therefore works in the dungeon ecology today and in ETH-229's stratum ecology unchanged, because that mechanism is the same function.
- The family keys (`vermin`, `giants`, ...) and existing monster tags (`giant`, `swarm`, `beast`, ...) must not collide; the `FAMILY_KIND.check` above enforces it, and a test asserts it.
- Only the sim file changes (`monsterWeightAt`'s two tag reads); `dungeons.ts` is not touched. With no family weights in any ecology, spawn weights are identical, so the T0 identity holds.

### 4. New role actions
All three are rule actions in `src/sim/combat/roles.ts` (a new file `src/sim/combat/roleSpells.ts` if roles.ts passes ~400 lines, it is 366 now), like `act.cast_bolt`: they read ready abilities through `candidatesOf` / `chooseBest`, so MP, cooldowns, silence, range, line of sight and `useWhen` all come from ETH-228's engine. Each makes a `cast` request, has a `detail` line for the trace, and reports a `skipped` reason when it is blocked by cost (like `blockedReason`), so the AI log says "no hex now: recovering 4 turns".

| Action | Picks | Target | Ability tags | Effect shape | Trace and log line |
|---|---|---|---|---|---|
| `act.hex_foe` | best ready ability tagged `debuff` or `control` that has no `damage` and no `area` | the nearest visible enemy that does not yet have the status (`useWhen: lacksStatus`); one hex at a time per target | slow and accuracy: `debuff` + `ranged`; blind: `control` + `ranged` | `applyStatus` on the target, no damage | "hexing Mira with a grey chill" |
| `act.blast_area` | best ready ability tagged `area` + `damage` | an enemy in sight in reach; the ability's `radius` splash catches those around it; `useWhen: foesNear` / `affectedAtLeast 1`, so it is not wasted | `damage`, `area`, `ranged` | `damage` effect on `enemy` with a splash radius (existing engine: `radius`, `splashOnly`), no free bolt | "throwing a satchel charge at Bram (hits 2)" |
| `act.ward_ally` | best ready `buff` ability whose effects include a `ward` | most hurt ally, or the one being hit, in sight within reach that does not have `status.warded` (`lacksStatus`, `allyBeingHit`) | `buff` (the same tag the spur uses; the effect kind, not a new tag, tells them apart) | `ward` effect (existing shield mechanic) | "warding Gran with a shield (12 HP)" |

- `act.bolster_ally` is narrowed to `buff` abilities that have no `ward` effect, so a support with both a spur and a ward uses each in its own rule. `act.cast_bolt` is narrowed to `damage` + `ranged` abilities that are not `area`, so a blast is never fired as a free bolt. `boltOf` / `boltRange` / `boltName` in `monsterPowers.ts` follow the same filter (they feed the threat estimate and the death cause); `castersInRange` (`cond.in_bolt_range`, `act.rush_caster`) generalises to the longest reach of any hostile ability (bolt, blast, hex), via a new `offenseReach(entity)` helper, so an adventurer still rushes a hexer.
- Rule sets (content, `monsters.ts`): `CASTER_RULES` becomes: adjacent -> fall back, adjacent -> attack, then `act.blast_area`, `act.hex_foe`, `act.cast_bolt` (each returns `null` when the monster has none, so a plain bolt caster plays exactly as today), then the closing-in rules. `SUPPORT_RULES` gains `act.ward_ally` after `act.bolster_ally`. No new role: a hexer, a sapper and a bolt-thrower are all casters, and the Codex role text is unchanged.
- `roleAbilityProblems`: a caster needs at least one ability that is a bolt, a blast or a hex (tags: `damage`+`ranged`, `area`+`damage`, or `debuff`/`control` with a numeric `range`); a support needs a `heal`, a `buff` or a ward. Cost rules (`monsterCostProblems`) stay: any monster ability with a cooldown or MP needs the pool; extend the "free" rule so a blast or a ward must cost MP or have a cooldown too (a hex is allowed a cooldown only, no MP, to keep pools small; either one counts).
- A monster with a ward or hex ability and a template that adds abilities (`monsterAbilityIds`) works the same, since everything goes through `monsterAbilityDefs`.

### 5. Statuses
Reuse the M4 statuses; no new status is needed:
- Slow: `status.chilled` (speed x0.7, refresh) for the Shroudweaver; `status.hobbled` (x0.6) is reserved for the Dustcap in ETH-235.
- Accuracy debuff: `status.shaken` (-1 accuracy, Reaver) already exists and will be the weeping shade's hex; it is moved from `reaverStatuses.ts` only if a monster use needs it in a shared file (leave it where it is otherwise).
- Blind: `status.dazzled` (sight -3, extend) for the Lantern cap.
- Ward: the `ward` effect and `status.warded` (shield) already exist.

### 6. The two re-themes
- Lantern cap: its ability becomes `ability.m_spore_dazzle` ("Dazzling spore-flash", target enemy, range 4, `control` + `ranged`, `applyStatus status.dazzled 4 turns`, no damage, `useWhen: lacksStatus dazzled`, MP 2 and cooldown 4; the cap gets `mp: 4`). Its on-hit `dazzled` bundle trigger stays. `role: 'caster'` unchanged, so it still keeps range; with the flash on cooldown it fights hand to hand or closes in, as today when out of reach.
- Shroudweaver: `ability.m_grave_chill` becomes a slow: `ability.m_grave_chill` stays as the id (so the Codex and saves keep working) but its definition changes to a `debuff` + `ranged` hex, range 5, `applyStatus status.chilled 4 turns`, no damage, MP 2, cooldown 3; the Shroudweaver gets `mp: 6`. Hint text and description follow ("a silver thread of cold that slows one adventurer").
- Legacy: the old bolt versions are kept behind a harness switch (below), not as content, so the Mire toad and Tarn spitter stay plain.
- The `ability.m_spore_flash` id is replaced by `ability.m_spore_dazzle` (nothing else references it; a grep guard test checks). Death-cause and Codex text that names the bolt falls back to the monster name for a no-damage ability (a hex cannot kill).

### 7. Avoiding conflicts with ETH-229 (strata)
- This branch touches: `src/content/monsters.ts`, `monsterAbilities.ts`, `families.ts` (new), `registries.ts` (one line in `CONTENT_KINDS` and `index.ts`, one export block), `src/sim/combat/roles.ts` (+ new `roleSpells.ts`), `monsterPowers.ts`, the two lines in `src/sim/combat/monsters.ts` (`ecologyMatches`/`monsterWeightAt`), the Codex monster renderer plus a new family renderer, tests and docs.
- It does not touch `dungeons.ts`, floors, the spawn and encounter call sites, `STATE_VERSION` or the save. ETH-229's likely overlaps are `registries.ts` / `index.ts` (both append one kind: a trivial textual merge) and `src/sim/combat/monsters.ts` near `runDungeon(state).ecology` (line ~243, away from the lines I change). I will rebase on `m5-wave-2` before the PR and re-run `npm run check`.
- ETH-229's stratum ecology is a `DungeonEcology`; because family keys are read as tags in `ecologyMatches` / `monsterWeightAt`, it can write `tagWeights: { vermin: 2 }` with no code of its own. Its placeholder strata ("upper, middle, lower workings") need nothing from me.

### 8. Tests (Vitest, fixed seed, hand-built maps; `test/sim/monsterActions.test.ts` and `test/content/families.test.ts`)
- Content: every monster has a known family; every family has a member; family keys do not collide with tags; an unknown family is a validation error; `roleAbilityProblems` accepts hex, blast and ward as caster and support abilities and rejects a caster with only a heal.
- Ecology: `tagWeights: { vermin: 0 }` removes vermin from the pool at a Danger where they spawn, `allowTags: ['giants']` leaves only giants, no weights give identical weights to today (golden compare of `monsterWeightAt` over every monster and Danger 1 to 20).
- `act.hex_foe`: a fixture hexer (test-only `ability.m_test_hex`, slow) next to a hero in a room: casts at range 4, status lands, MP drops, cooldown starts; second target gets it next; with the status still active it does not recast; at cooldown the trace shows "no hex now: recovering N turns" and it falls through to the closing-in rule; out of MP the same; silenced it does not cast. Separate case for blind and for an accuracy hex.
- `act.blast_area`: two heroes side by side and one far away: the blast targets so the splash catches the two, damages both, and does not fire again during its cooldown; a lone hero is blasted too (the ability needs only one in reach); a wall blocking line of sight means no cast.
- `act.ward_ally`: a support (fixture `ability.m_test_ward`) wards an ally being hit, the shield absorbs damage in a later blow, it does not re-ward a warded ally, and a support with a spur and a ward uses the spur on the unspurred ally and the ward on a hit one (each rule independent).
- Re-themes: the Lantern cap hex deals 0 damage and dazzles for the set turns (the hero's sight drops by 3), the Shroudweaver chills (speed x0.7 for the turns), neither can appear in a "slain by" cause, both fall back to melee on cooldown. Mire toad and Tarn spitter bolts are unchanged (existing `monsterAbilities.test.ts` stays green).
- Guards (`docs/ARCHITECTURE.md` 11.6): extend the content contract guards for the new `family` kind (hint required, Codex entry exists, discovery mark), and the "every discoverable def can appear in a run" check (ETH-143) is unchanged since no monster is added.
- Codex UI test: monsters group by family, family entry lists only met members.

### 9. Harness (`docs/DIFFICULTY_PHILOSOPHY.md` 9)
- T0 identity, 20 seeds: new switch `--legacy-casters` on `npm run sim` (a tools-only in-memory swap of the two re-themed monsters' abilities to the previous bolts, with the mp pools they had). With it, the run must match `main` byte for byte (families are labels, ecology unchanged). If a family-only run differs, that is a bug.
- Smoke, switch off (re-themes on), 20 seeds: no crashes or invariant failures, and a report of how often the cap and the Shroudweaver cast and what share of deaths name them. No balance claim; ETH-166 tunes the numbers.
- No T1-T3 suites (they wait for the balance capstone).

## Decided (Nate, 2026-12-08)
1. The stratum monsters' abilities (Dustcap slow, sapper blast, weeping shade accuracy hex, vigil lector ward, lamp-eater moth) stay in ETH-235, ETH-236 and ETH-237. Here the actions are proven on test-only fixtures plus the two re-themes. The ability factories `hexAbility`, `blastAbility` and `wardAbility` (`src/content/monsterAbilities.ts`) are ready for those items.
2. Blind reuses `status.dazzled` (sight -3). No new status.
3. Hold range: a hexer or blaster whose spell is recovering keeps its distance instead of walking into melee. Built as `act.keep_distance` (the name `act.hold_range` is the adventurers' Keep away option): it backs away from a foe within 2 tiles, otherwise waits, with a trace line "keeping its distance from X (Spell is recovering: N turns)". It stops holding and closes in when the spell cannot come back (out of MP, silenced), and never applies to a plain bolt caster.
4. `family` is required on every monster def.

## Build notes
- Files: `src/content/families.ts` (kind, nine families), `monsterAbilityKinds.ts` (bolt, blast, hex, ward, spur told apart by tags and effects), `monsterAbilities.ts` (factories, the two re-themed abilities), `src/sim/combat/roleAbilities.ts` and `roleSpells.ts` (the actions), `ecologyTagsOf` in `src/sim/combat/monsters.ts` (family key read as a tag), `ui/codex/renderers/family.tsx`.
- Family discovery: a family entry is found when a monster of it is first sighted (`monsterSighted` also marks the family).
- `ability.m_spore_flash` is replaced by `ability.m_spore_dazzle` (Lantern cap, MP 4 pool, MP 2, cooldown 4, dazzled 4 turns). `ability.m_grave_chill` keeps its id and becomes a chill (Shroudweaver, MP 6 pool, MP 2, cooldown 3, chilled 4 turns).
- Harness: `npm run sim -- --legacy-casters` swaps the two casters back to the old bolts in memory (`tools/legacyCasters.ts`, env `ETH_LEGACY_CASTERS`).
- T0, 20 seeds, fresh preset, against `m5-wave-2`: with `--legacy-casters` every per-seed number is identical (turns, depth, kills, items, currencies). Only each run's final state hash differs, because monster rule lists are part of the state and the caster and support rule sets gained rules. Smoke with the re-themes on: 20 of 20 victories, 0 deaths, 117 casts (90 dazzles, 27 chills) in 19 of 20 seeds, 3 seeds with stuck detection against 2 (seeds 4, 8, 12 against 4, 8); no hold-range activity near the stuck turn on seed 12.
## Notes
- Split from the original ETH-042 on 2026-12-08 (Nate): this item is the foundation, and one item
  per stratum adds its theme and new monsters.
- No new monsters here; the families only re-label and weight existing ones.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-19: Added ETH-117 (monster templates) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: wave 2. Floor themes are now strata themes (ETH-229, 3-4 floors each); this item adds the Old Delve's three themes and the new casters and special-ability monsters Nate asked for. Depends on ETH-228 and ETH-229.
- 2026-12-08: Nate approved the M5 design page and asked to split this item. It is now the foundation (families, the new role actions, two re-themed casters); the three strata's themes and new monsters moved to ETH-235, ETH-236 and ETH-237. ETH-229 dropped from `depends_on`.
- 2026-12-08: Started (branch eth-042-families-monster-actions, off m5-wave-2). Spec and questions written; waiting for the go-ahead.
- 2026-12-08: Built and checked (npm run check green). Nate's answers recorded: hexers and blasters hold their range while a spell recovers (ct.keep_distance), blind reuses dazzled, abilities for the stratum monsters stay in ETH-235 to ETH-237, family required. T0 identity holds with --legacy-casters; smoke run clean.
- 2026-12-08: Review fixes: STATE_VERSION 52 with migrate51to52 (living monsters get the new rules, MP pools and drop a cooldown on the removed ability), Codex behavior text only names spells a monster has, keep-distance holds only while a spell truly recovers and can be paid for, templates and out-of-depth spawns read family keys, family Codex entries are found from earlier monster marks. Split of monsters.ts follows as its own refactor commit.
- 2026-12-08: Done (PR open). Rebased on m5-wave-2 (4403f35), npm run check green (234 files, 2805 tests). T0, 20 seeds with --legacy-casters against m5-wave-2: 0 non-hash differences in the per-seed report (state hashes differ because monster rule lists are in the saved state). Smoke with the re-themes on: 20 of 20 victories, 0 deaths (baseline 17 victories, 3 wipes), mean depth 10.7 both, mean kills 235.9 against 227.1, no crashes or invariant failures; 11 seeds with stuck detection against 9.
