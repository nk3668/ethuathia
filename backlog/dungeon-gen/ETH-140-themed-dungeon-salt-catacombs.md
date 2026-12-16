---
id: ETH-140
title: "Stratum 4: The Salt Catacombs (wide halls, Danger 10 to 14)"
type: content
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-250, ETH-254]
created: 2026-11-23
updated: 2026-12-15
---

## Summary
Stratum 4 of The Underfold, **The Salt Catacombs** (wide halls (`floor.halls_wide`, 96x48), floors 10 to 14, Danger 10 to 14): the dead cured in brine and stacked in niches, with keepers who still walk the aisles. First deep stratum: it also brings the deep encounter profile (`StratumDef.encounters`, budget 1.6) and the new `status.salted`. Replaces the old "dungeon variant" placeholder; its depth, Danger and unlock come from ETH-230. Monsters: new families Saltbound and Sextons: Cured husk (`Z`), Brineveil (`v`, Salting), Grave-sexton (`Σ`), Thurifer (`a`, smothering censer). Mini-boss: The Reliquarian (`Z`, controller with Salting; guard 2 husks, 2 thurifers, 1 sexton).

## Why
Part of the second dungeon (ETH-230); the page [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html) (approved 2026-12-10) holds its families, stat sketches, Codex hints and guard. `docs/DIFFICULTY_PHILOSOPHY.md` section 8 sets the stat benchmarks.

## Acceptance criteria
- [x] The stratum def replaces the placeholder in `dungeon.underfold`: floor type wide halls (`floor.halls_wide`, 96x48), floors 10 to 14, Danger 10 to 14, ecology (family keys in `allowTags`, edge spawns at 0.3) and the lengths on the page.
- [x] The new monsters, with hint, description and Codex text, are built on the ability engine where the page gives an ability, and use the glyphs on the page. Names and lore are clean-room.
- [x] The mini-boss with its guard and lesson from the page, carrying tier 3 loot, with the boss mark (ETH-254) and a Codex entry.
- [x] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [x] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- All names, descriptions, and monsters must be 100% original (clean-room, `CLAUDE.md` §9).
- Stratum 4 of 7. Page label "231d". Size L (four monsters, a new status and the deep profile): before starting, split it or confirm size M, then set `ready`. Uses the new glyph `Σ` (ETH-254).

## Log
- 2026-11-23: Created as a future themed dungeon placeholder leveraging ETH-133's extensible Danger schema.
- 2026-11-24: Moved from M6 to M8 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: now a stratum theme (3-4 floors with a themed mini-boss) in the second dungeon (ETH-230), not a dungeon of its own. Its depth, Danger and unlock come from ETH-230; this item keeps the theme, its floor look and its families (with ETH-231).
- 2026-12-10: Re-scoped to stratum 4 of The Underfold by the M5.5 split with Nate; was an old dungeon-variant placeholder. Status idea because of size L.
- 2026-12-15: Replanned to M5.5 Wave 3 (waves now hold two items that build in parallel; Nate).
- 2026-12-15: Started (in-progress), M5.5 Wave 3 with ETH-314, on branch `eth-140-salt-catacombs` (worktree `.claude/worktrees/eth-140`, cut from `m55-wave-3`). Spec and questions written; waiting for Nate's go-ahead before building. Finding: the deep encounter profile (budget 1.6, ramp 0.4, sleep 0.22, ood 0.06) already sits on the stratum from ETH-230, so this item keeps it and does not build it.

- 2026-12-15: Nate's answers: size M, Q1 (a), Q2 (b) against my recommendation, Q3 (a), Q4 (a). Built. `npm run check` green (280 files, 3468 tests). T0 (20 seeds, Old Delve, vs m55-wave-3), final tree: all 20 state hashes differ, but every metric delta is 0 (runs, victories, stuck events, kills, deaths, flights) and no monster changed its spawn count, so the only difference is the saved rule index (as in ETH-054: `act.lay_zone` is spliced into `SUPPORT_RULES`, which moves the later support rules one place). With that one line temporarily removed: all 20 hashes identical, no spawn change. An earlier run that showed spawn and kill drift was contaminated by a since-reverted edit adding `act.lay_zone` to `PROACTIVE_ACTIONS` in `threat.ts`, which made every support monster a threat and changed fleeing (caught by `test/sim/fleeing.test.ts`). A lector test covers that a support with no zone ability behaves as before. Underfold smoke (10 seeds, party 2, vs m55-wave-3): 10 victories, 0 deaths, 0 turn caps; every new monster spawns (husk 312, sexton 281, Brineveil 251, Thurifer 212, Reliquarian 10 of 10 seeds); stuck events 52 to 69 (runs with stuck 9 to 10), a rise worth a look in ETH-248 or ETH-166 (the wide halls floors with niches and closed doors are the likely source, not checked here). Status stays in-progress until the PR.
- 2026-12-15: Review fixes applied (see What was built). `npm run check` green (280 files, 3472 tests); T0 (20 seeds, Old Delve, vs m55-wave-3) again: every metric delta 0, no spawn change, hashes differ only through the saved rule index. Done; the PR follows.

## Spec

### Size decision
Recommend confirming **M**, no split. The deep encounter profile is already built (ETH-230: `STRATUM_SALT_CATACOMBS.encounters`, pinned by `test/sim/underfold.test.ts`), so the "first deep profile" part of L is gone. What is left is four monsters in two new families, one mini-boss, one new status, one small engine step for the status and one for the censer. Every part edits the same few files (`monsterAbilities.ts`, `statuses.ts`, the monster files, `index.ts`, `underfoldStrata.ts`), and the monsters and the mini-boss reference the status and the abilities, so a split (A: status and abilities, B: monsters and boss) would put B in the next wave and push ETH-251 back with it. One lane in one worktree is quicker and has no merge friction.

### Files and defs that change
- `src/content/underfoldStrata.ts`: only `STRATUM_SALT_CATACOMBS`. `floorType: 'floor.halls_wide'` (ETH-250; replaces the placeholder `floor.underfold_96x48`, which stays for the strata that still use it), ecology, `miniBoss`. `encounters` stays as it is. No `dangerCap` (the test already pins that). Update the file's header comment for the Catacombs.
- `src/content/families.ts`: `family.saltbound` ("Saltbound", the preserved dead, crusted white, no chant and no rising) and `family.sextons` ("Sextons", living tomb-keepers of a forgotten rite), with Codex description and hint, following the existing family defs. Family keys `saltbound` and `sextons`.
- New `src/content/saltMonsters.ts` (same pattern as `galleryMonsters.ts` and `vigilMonsters.ts`): the four monsters. The Reliquarian goes in `src/content/uniqueMonsters.ts` with the other three bosses. Both are imported from `src/content/index.ts`.
- `src/content/monsterAbilities.ts`: `ability.m_salting` (a `hexAbility`) and `ability.m_smothering_censer` (a zone ability, see below).
- `src/content/monsterAbilityKinds.ts`: `isZoneAbility` (target `tile`, a `createZone` effect that affects foes). It does not overlap the other kinds: hex needs `target: 'enemy'` and no `area` tag.
- `src/content/statuses.ts`: `status.salted`.
- `src/sim/stats/statIds.ts` and `src/sim/stats/effects.ts`: the heal scale stat (Question 1).
- `src/sim/combat/roleSpells.ts` (or a sibling file if it passes the size guideline): `act.lay_zone`, plus `src/ui/codex/behaviorText.ts` and the `PROACTIVE_ACTIONS` set in `src/sim/combat/threat.ts` (Question 2).
- `docs/design/m55-deep.html` only if a number or name departs from it (and the artifact copy with it, per CLAUDE.md section 9).
- Shared spots with ETH-314, kept to one localized line each: the `test/content/bestiary.test.ts` count bound and the `backlog/INDEX.md` row. ETH-314 edits strata 2 and 6 in `underfoldStrata.ts`; I edit only the Catacombs const, so no overlap is expected.

### The new monsters (DIFFICULTY_PHILOSOPHY section 8.1/8.2, page m55-deep.html)
Page sketches are kept; fields the page leaves open are marked (mine).

| Monster | Glyph | Family, role | Danger min / peak / max | HP | Dmg | Arm | Spd | MP | Ability |
|---|---|---|---|---|---|---|---|---|---|
| Cured husk | `Z` #d8d4c4 | saltbound, brute | 10 / 11 / 16 | 38 | 5 | 3 | 80 | none | none: tanky |
| Brineveil | `v` #9fc4d6 | saltbound, caster | 11 / 12 / 17 | 26 | 3 | 1 | 90 | 6 | Salting |
| Grave-sexton | `Σ` #b08a5c | sextons, brute | 11 / 12 / 17 | 30 | 7 | 1 | 95 | none | none: hits hard |
| Thurifer | `a` #c9b46a | sextons, support | 12 / 13 / 18 | 26 | 3 | 1 | 90 | 6 | Smothering censer |

- Mine: accuracy and evasion (husk acc 3 eva 0, brineveil acc 2 eva 2, sexton acc 3 eva 1, thurifer acc 2 eva 1), weight 3, threat (husk 11, brineveil 11, sexton 12, thurifer 11), and the colors. The page numbers follow the section 8.1 line (+8 to 10 HP and +1 to 2 damage per +3 Danger from 12); I will check the husk and the sexton against it before building.
- Tags: husk and brineveil `undead` (no corpse, like the other dead; they are preserved, not raised, so no chant and no rising); sexton and thurifer `small_folk` (living, leave corpses). Husk and brineveil get `statusResist` like the other deep dead. Never high HP, armor and speed together.
- Glyphs `Z`, `v`, `a`, `Σ` are free among monster glyphs (`Z` and `v` are only status badges today). The Reliquarian shares `Z` with the husk, as Gran Hollowmoss shares `G` with the mosslings, told apart by the boss mark (ETH-254). `Σ` uses the bundled Greek font subset (ETH-254).
- Each def: original `description`, `hint` (the page's Codex hint, kept), an ability sentence, and log lines from the ability, status and zone engines. All text original (clean-room; no wight, wraith or lich).

### Abilities
- `ability.m_salting`: `hexAbility({ name: 'Salting', effect: 'Rubs brine into the nearest adventurer in sight within 5 tiles, so their wounds will not close', status: 'status.salted', turns: 6, range: 5, mp: 2, cooldown: 5, tags: ['debuff', 'ranged'] })`. No damage. The `lacksStatus` use-when means it never stacks on a salted target.
- `ability.m_smothering_censer`: `target: 'tile'`, `range: 5`, `radius: 1`, `mp: 3`, `cooldown: 6`, `abilityTags: ['control', 'area', 'ranged']`, one effect `createZone { name: 'Censer smoke', radius: 1, turns: 5, affects: 'foes', effects: [{ kind: 'applyStatus', status: 'status.queasy', turns: 3 }] }`, `useWhen` foes in sight. It is a ground zone of the engine from ETH-209: adventurers already step out of harmful zones (`cond.in_harmful_zone`, `act.leave_zone`), so the cloud is a positioning tool, not a trap. Queasy (speed x0.85, from ETH-072, already in the Codex) is the page's status.
- The thurifer is `support`, but has no `heal` or `buff`, so with the stock support rules its ability would never be used (Question 2).

### status.salted (new mechanic)
- `STATUS_SALTED`: "Salted", harmful, tag `debuff`, stacking `refresh`, glyph `~` #e6e6df (queasy also uses `~` in another color; I will check the badges read apart, else use `%`). Description: "A wound that will not close: healing received is halved (rounded up, so a heal always restores at least 1). Reapplying refreshes the duration." Hint: "Brine rubbed into every wound, so mending takes half."
- Mechanism: a multiplicative healing stat (Question 1). Bundle: `modifiers: [{ stat: 'healingScale', op: 'mul', value: 0.5 }]`. In `runEffect` the `heal` case computes `amount = scaled(...) + healingReceived` as today, then if the scale is not 1, `Math.max(1, Math.ceil(amount * scale))`. At scale 1 the branch is skipped, so unaffected runs keep identical state hashes. Potions, wells, Renewing, Regenerating and zone heals all go through `runEffect`, so one change covers them. The 1 HP natural regeneration (`src/sim/combat/index.ts:407`) is a separate path and is left alone.
- Codex: statuses are discovered by being afflicted (the existing status probe), so no new probe. Tooltip: the status text plus the stat's own `label` and `description` on the stat sheet. Log: the status engine's "X is salted" and "no longer salted" lines; the heal line already prints the HP actually gained, so a halved heal reads naturally.
- Resist: harmful and not control, so the default `shorten` mode applies; the `STATUSES.all()` sweep in `test/sim/stats.test.ts` covers it.

### Stratum ecology and edge spawns
- `allowTags`: `saltbound`, `sextons` (family keys), `basalt_giant` (the page's edge spawn from above, by monster key). `tagWeights`: `saltbound: 1.5, sextons: 1.5, basalt_giant: 0.3`. Everything else is cut (closed list).
- The page also names `kiln_stoker` (from above) and `barkreaver` (from below) as edges. Neither monster exists yet (ETH-139 and ETH-251 build them); Question 3.
- Danger 10 has only husks and the edge giant, which is thin. Flagged for ETH-166; I do not widen the ecology.
- Floor type `floor.halls_wide` (96x48, 22 rooms, six burial niches; ETH-250).

### The mini-boss: The Reliquarian
- `monster.reliquarian`, glyph `Z` #f0e6c8 (shared with the husk; `boss: true` gives the mark), family sextons, `unique`, `boss`, `handPlaced`, `codexTiers: UNIQUE_KILL_TIERS`, role `caster`, Danger 12 / 13 / 16, threat 22.
- Stats (mine, provisional, ETH-166 tunes): HP 60, damage 6, accuracy 3, evasion 0, armor 3, speed 85, MP 8. Ability: `ability.m_salting`. No other spell; the censer clouds of the lesson come from the two thurifers in his guard. Rules: see Question 4.
- Guard (page): 2 `cured_husk`, 2 `thurifer`, 1 `grave_sexton` (min = max). Codex description carries the lesson: the censer clouds and Salting punish a healer-dependent party; pull him out of the smoke.
- Tier 3 loot comes from the existing `bestiary.mini_boss` hook (a stratum mini-boss is tier 3, `eliteLoot.ts`); I assert it in the new test rather than add code. The boss mark and the `combat.uniques` invariant need nothing new. A `sighting` and a `deathNote` give log flavor, as the other uniques have.

### Tests (fixed seeds, hand-built maps)
- `test/content/saltCatacombs.test.ts` (new, modeled on `buriedVigil.test.ts`): stratum name, flavor, floor type, ecology shape (closed list, 1.5 and 0.3 weights, no zero weights), mini-boss and guard; the four defs and the boss are registered and valid with the stats above; only brineveil, thurifer and the Reliquarian have abilities; `monstersForDanger(10..14, ecology)` brings each from its Danger minimum and holds nothing outside saltbound, sextons and the basalt giant; the boss has the boss flag.
- `test/sim/saltCatacombs.test.ts` (new): Salting puts `status.salted` on the nearest adventurer and not on one that already has it; a salted target's heal of 6 restores 3, a heal of 1 restores 1, an unsalted heal is unchanged and hashes identically; the thurifer lays a censer zone on a group in sight, the zone applies queasy to those inside, it waits out its cooldown and does not lay a second zone where one is active; the Reliquarian salts first and then fights in melee; the mini-boss and its guard stand on the last floor of the stratum on a `floor.halls_wide` stratum run, carrying tier 3 loot.
- Changed tests: `test/content/bestiary.test.ts` count bound (one line; ETH-314 changes it too, so whichever PR merges second rebases); `test/sim/underfold.test.ts` gains the floor type and ecology lines for the Catacombs; `test/sim/corpses.test.ts` no-corpse list gains the husk and the brineveil.
- Guards (ARCHITECTURE section 11.6): no new `Effect` kind (reuses `createZone`, `applyStatus`, `heal`), so no potency case; the new status passes the `STATUSES.all()` resist sweep; the Codex discoverability sweep, the reachability check (ETH-143) and the `combat.abilities` invariant pick up the new defs.

### Harness plan
1. **T0 identity:** `npm run sim -- --seeds 20 --compare m55-wave-3` (the Old Delve, the default dungeon), expecting 0 state-hash diffs: no Old Delve stratum, monster or heal path changes (scale exactly 1 skips the new branch). Hashes and commit go in the Log.
2. **Underfold smoke:** `npm run sim -- --seeds 10 --dungeon underfold --party 2` (default cap 25000) on this branch: no crash, and no stuck or turn-cap runs beyond the placeholder baseline. No T1-T3 tuning (ETH-166).
3. `npm run check`, which includes the ETH-143 reachability test.

### Risks
- **The thurifer's zone action (Question 2)** is the largest unknown: the zone engine exists, but no monster has used it yet, so the AI path for a foe-side zone is untested. I will write the sim test first.
- **Healer AI and salted:** adventurer healers choose heals by `healAmount(def)`, which ignores the scale, so a salted ally may get a weak heal. I will check nobody loops healing a salted ally (the `refreshing` guard in `tacticActions.ts`) and report if so.
- **Thin Danger 10 pool** (flagged for ETH-166).
- **Shared files** with ETH-314 (above).
- STATE_VERSION: no new `RunState` field, no new stratum id, content ids and a stat only, so it stays 58. I will ask before any bump.

## Questions
1. **How should Salted halve healing?** The only heal stat today is `healingReceived`, a flat add that cannot go below 0, so "healing halved" cannot use it.
   - (a) A new multiplicative stat `healingScale` (base 1, min 0); the heal effect rounds up and always restores at least 1. Salted is a `mul 0.5` modifier. A future curse or talent can reuse it. One small change to `runEffect`; unscaled heals keep identical hashes.
   - (b) A special case on the status id inside `runEffect`. Smaller, but a hard-coded status in the heal path.
   - (c) Also halve the 1 HP natural regeneration. It rounds to 1 anyway and would touch the Old Delve's hot path.
   - Recommendation: (a), regeneration unchanged.
2. **How does the thurifer lay its cloud?** Support rules only mend, bolster and ward, so a zone ability would never fire.
   - (a) A new rule action `act.lay_zone` (plus an `isZoneAbility` kind and a Codex behavior line), used by a custom `rules` list on the thurifer only: lay the cloud, then the support rules. No other monster's rules change, so T0 stays identical.
   - (b) Add `act.lay_zone` to the stock `SUPPORT_RULES`. It returns null for monsters without the ability, so it should be inert, but it touches a shared rule list.
   - (c) Make the thurifer a `caster` and add the rule to `CASTER_RULES`. That changes its fall-back-from-melee behavior, and the page says support.
   - Recommendation: (a).
3. **Edge spawns whose monsters do not exist yet.** The page lists `kiln_stoker` (ETH-139) and `barkreaver` (ETH-251) as edge spawns; neither is built.
   - (a) List only `basalt_giant` now, and record on ETH-139 and ETH-251 that each adds its edge key to this stratum's ecology when it lands.
   - (b) List all three keys now. An unknown key in `allowTags` is accepted today but nothing checks it, so a typo would be silent.
   - (c) Leave edges out until the neighbors exist.
   - Recommendation: (a).
4. **How does the Reliquarian fight?** The stock `caster` rules back away from anyone adjacent and keep distance, which makes a 60 HP boss a kiter that is hard to pin down.
   - (a) Role `caster` (for the Codex heading) with its own `rules`: Salting first, then stand and fight, then approach. He stays in the clouds the thurifers lay, which is the page's lesson.
   - (b) The stock caster rules, so he backs off like the Brineveil and the party must chase him through his guard.
   - (c) Role `brute` with Salting through a custom rule, so no Codex "caster" label.
   - Recommendation: (a).

### Answers (Nate, relayed 2026-12-15)
- Size M confirmed, no split.
- Q1 (a): a new multiplicative healing stat; Salted halves heals, rounded up, minimum 1; natural regeneration unchanged. Built as `healingPercent` (base 100, Salted `mul 0.5`) rather than `healingScale` (base 1): stat values are rounded to whole numbers, so 0.5 would round back to 1.
- Q2 (b), against my recommendation: `act.lay_zone` is spliced into the stock `SUPPORT_RULES` (after `act.ward_ally`). It is inert for a support with no zone ability; a test and the T0 proof below cover it.
- Q3 (a): `basalt_giant` is the only edge spawn now; Notes lines added on ETH-139 (`kiln_stoker`) and ETH-251 (`barkreaver`).
- Q4 (a): the Reliquarian keeps the caster label with its own rules (Salting, then stand and fight, then approach).

### What was built (2026-12-15)
- Content: `family.saltbound` and `family.sextons`; `src/content/saltMonsters.ts` (cured husk, Brineveil, Grave-sexton, Thurifer); the Reliquarian in `uniqueMonsters.ts`; `ability.m_salting` (a hex) and `ability.m_smothering_censer` (`zoneAbility`, a tile cloud on foes that applies queasy); `isZoneAbility`; `status.salted`; the Catacombs stratum on `floor.halls_wide` with the page's ecology and guard (the deep encounter profile was already there).
- Engine: stat `healingPercent`, applied in the `heal` effect (skipped at 100, so unsalted heals are unchanged); rule action `act.lay_zone` and its Codex behavior line; a support may now have a cloud ability instead of a heal or buff (`roleAbilityProblems`).
- Deviations that ETH-166 should know: the bestiary test's peak rule is now `peak <= max(12, min + 2)` for every monster (it was `peak <= 12`), so the page's deep monsters can keep their peaks; the reachability test's template count now ignores non-template problems, because an Old Delve alone cannot reach the Underfold's monsters.
- Review fixes (2026-12-15): the Codex Role hint reads "Fights its own way: see Behavior" for a def with custom rules (only the Reliquarian; the Thurifer and lector keep the support hint "mending their wounds", which is not quite true of the Thurifer); a monster zone's hover text says "adventurers" for foes (party zones still say "foes"); an eaten corpse is halved by Salted like any other heal; the behavior line reads "lays a lasting cloud over adventurers"; a fixed-seed test checks the last Catacombs floor (96x48, the Reliquarian, its guard and tier 3 gear).
- Deviations from the spec: the stat is `healingPercent` (above); the thurifer's `act.lay_zone` is not in `PROACTIVE_ACTIONS` (it sits in every support's rules, so listing it would have made every support a threat, which `test/sim/fleeing.test.ts` caught); the bestiary peak rule now allows `max(12, min + 2)` so the page's thurifer peak of 13 stands; the state-hash note below.
- Tests: new `test/content/saltCatacombs.test.ts` and `test/sim/saltCatacombs.test.ts` (cloud, cooldown, no second cloud, out of MP, inert on a lector, Salting, halved heals, the Reliquarian, and a healer with a salted ally that stops healing); changed the bestiary bound (37), corpse list, boss list, Greek-letter reservation (Sigma taken by the Grave-sexton), reachability template count, stat id list and Human Vanguard stat table.
- Harness: see the Log.
