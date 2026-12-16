---
id: ETH-251
title: "Stratum 5: The Petrified Grove (vast caves, Danger 13 to 17)"
type: content
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-232, ETH-140, ETH-254]
created: 2026-12-10
updated: 2026-12-15
---

## Summary
Stratum 5 of The Underfold, **The Petrified Grove**: `floor.caves_vast` (100x50), floors 13 to 17, Danger 13 to 17; new families Rootkin and Sapfeeders. Monsters: Heartwood sentry (`Y`), Barkreaver (`R`), Thornsower (`j`, Sow thornseed ground patch), Pollen-mites (`μ`). Mini-boss: Old Ironbole (`Y`, regenerates until burned; guard 2 barkreavers, 2 thornsowers). Deep encounter profile: budget 1.8.

## Why
Part of the second dungeon (ETH-230); families, stat sketches, Codex hints and the guard are on [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html).

## Acceptance criteria
- [x] The stratum def replaces the placeholder in `dungeon.underfold` with the floor type, ecology, edge spawns (grave-sexton above, anvil crab below) and encounter profile from the page.
- [x] Four new monsters with hint, description and Codex text, on the ability engine where the page gives an ability; the mini-boss with tier 3 loot and the boss mark.
- [x] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [x] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- Page label "231e". Size L: split (monsters and boss) or confirm size M before starting, then set `ready`. Depends on ETH-140 for the edge-spawn monsters.
- Edge spawn (ETH-140, Nate 2026-12-15): when `barkreaver` lands here, add it to the Salt Catacombs ecology (`STRATUM_SALT_CATACOMBS` in `src/content/underfoldStrata.ts`: `allowTags` and `tagWeights` 0.3), as the design page lists it as an edge spawn from below. Done in this item.
- **For whichever of ETH-251 and ETH-315 merges second (Nate, 2026-12-15):** ETH-315's new `deepkin` family (six shared deep wanderers) appears in the Grove at 0.3. This branch does not have the family, so it is NOT in `STRATUM_PETRIFIED_GROVE.ecology` here; the second merger adds `deepkin: 0.3` to `allowTags` and `tagWeights`, and combines the bestiary bound (this item 40 to 44, ETH-315 40 to 46, combined 50).
- For ETH-252: when the anvil crab lands, add its monster key to the Grove ecology (the page's edge spawn from below).

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-14: Nate reserved Greek μ for Pollen-mites in ETH-254. Lowercase z means asleep.
- 2026-12-15: Replanned to M5.5 Wave 4 (waves now hold two items that build in parallel; Nate).
- 2026-12-15: Started (in-progress), M5.5 Wave 4 with ETH-315, on branch `eth-251-petrified-grove` (worktree `.claude/worktrees/eth-251`, cut from `m55-wave-4`). Spec and questions written; waiting for Nate's go-ahead before building. Finding: the deep profile and `floor.caves_vast` already exist; recommend size M, no split.
- 2026-12-15: Nate approved all four recommendations (Q1 a, Q2 a, Q3 a, Q4 b; see Answers). Built. `npm run check` green on the final tree (283 files, 3505 tests; the headless, soak, runSummary and workerHost tests timed out under full-suite load and passed alone). T0 (20 seeds, Old Delve, vs a0fc593): all 20 state hashes identical, no spawn change, every metric delta 0. Underfold smoke (10 seeds, party 2, vs a0fc593): 10 victories, 0 turn-cap hits, stuck events 57 to 50 (10 of 10 runs still trigger it, as before); spawns: pollen_mites 793, barkreaver 326 (204 Grove, 122 Catacombs), thornsower 317, heartwood_sentry 135, old_ironbole 10 (one per run). Pollen-mites spawn far more than the other three (swarm, weight 4): flagged for ETH-166.

## Spec

### Size decision
Recommend confirming **M**, no split. The deep encounter profile (budget 1.8, ramp 0.5, sleep 0.2, ood 0.065) is already on `STRATUM_PETRIFIED_GROVE` from ETH-230, so this item keeps it and does not build it; `floor.caves_vast` (100x50) exists from ETH-232. What is left is two families, four monsters, one boss, one small content-schema step (a trigger that is off while a status is on), one small step for a damaging cloud, and a role rule. It is the same shape as ETH-140, which Nate confirmed as M. A split (A: stratum, monsters, thornseed; B: Old Ironbole and `unlessStatus`) would only help if B could start alone, but Ironbole needs the Rootkin family and the stratum `miniBoss` hook sits in the same const, so B would wait for A: B would move to Wave 5 and push ETH-252 (which needs ETH-251) back with it. One lane, one worktree, no split.

### Files and defs that change
- `src/content/underfoldStrata.ts`: only `STRATUM_PETRIFIED_GROVE` (and one line in `STRATUM_SALT_CATACOMBS` for the barkreaver edge). ETH-315 edits strata 6 and 7 here; I do not touch those, so the second PR to merge needs only a trivial rebase. Header comment gets one line for the Grove.
- `src/content/families.ts`: `family.rootkin` ("Rootkin", stone-hearted wood-folk) and `family.sapfeeders` ("Sapfeeders", things that drink from living and dead wood). Family keys `rootkin`, `sapfeeders`.
- New `src/content/groveMonsters.ts` (pattern of `saltMonsters.ts`): the four monsters. Old Ironbole goes in `src/content/uniqueMonsters.ts` with the other bosses. Both are imported from `src/content/index.ts`.
- `src/content/monsterAbilities.ts`: `ability.m_sow_thornseed` (a zone ability with a damaging tick, see below).
- `src/content/bundles.ts`: an optional `unlessStatus` on `Trigger` (schema, type, status ref check), and `src/sim/stats/effects.ts` `fireTrigger` skips such a trigger while the holder has one of the listed statuses. Optional field, so every existing def and every unaffected run hashes identically.
- `src/content/monsters.ts`: `roleAbilityProblems` also accepts a zone ability for a `caster` (Question 2).
- Codex text for the trigger ("regrows N HP each turn unless burning") where triggers are described for monsters (found at build time in `src/ui/codex/`).
- `docs/design/m55-deep.html` only where a number or name departs from it (and the artifact copy with it).
- Shared with ETH-315, kept to one localized line each: `test/content/bestiary.test.ts` count bound (40 non-hand-placed monsters now, bound `<= 40`, so it becomes `<= 44` here) and the `backlog/INDEX.md` row. Second to merge rebases.

### Stratum def
- `floorType: FLOOR_CAVES_VAST.id` (`floor.caves_vast`, 100x50; replaces `underfoldPlaceholderFloorId({ w: 100, h: 50 })`).
- `ecology.allowTags: ['rootkin', 'sapfeeders', 'grave_sexton']`, `tagWeights: { rootkin: 1.5, sapfeeders: 1.5, grave_sexton: 0.3 }`. Closed list, so the placeholder families (fungi, giants, tunnel_beasts, mossfolk) go.
- Edge spawns: `grave_sexton` (above) is built and listed now, by monster key as the Catacombs lists `basalt_giant`. `anvil_crab` (below) is built by ETH-252: I add a Notes line on ETH-252 that it adds its edge key to the Grove ecology when it lands (same pattern as ETH-140 Q3).
- `encounters`: unchanged (deep profile, budget 1.8).
- `dangerCap`: **removed**. The Grove's own pool covers Danger 13 to 17 with no empty Danger: 13 sentry, mites, grave-sexton (thin); 14 adds the barkreaver; 15 and up adds the thornsower. The cap must go for the Grove to work at all (cap 12 would hide every Rootkin def, whose Danger starts at 13). Nothing is left for ETH-315 on stratum 5; it does not touch this def. `test/sim/underfold.test.ts` line 91 (`toBe(12)` for the Grove) flips to `toBeUndefined()`; the Fathoms line stays for ETH-252 and ETH-315.
- **Barkreaver into the Catacombs:** `STRATUM_SALT_CATACOMBS.ecology` gets `'barkreaver'` in `allowTags` and `barkreaver: 0.3` in `tagWeights` (item Notes); update its stale header comment. `test/content/saltCatacombs.test.ts` ecology and no-outsider assertions gain `monster.barkreaver`. With the page's Danger 14 to 22 band it only reaches the last Catacombs floor (floors 10 to 14); see Question 4.

### The four monsters (DIFFICULTY_PHILOSOPHY section 8.1/8.2; page m55-deep.html)
Page sketches kept; fields the page leaves open are marked (mine).

| Monster | Glyph | Family, role | Danger min / peak / max | HP | Dmg | Arm | Spd | MP | Ability |
|---|---|---|---|---|---|---|---|---|---|
| Heartwood sentry | `Y` | rootkin, brute | 13 / 14 / 20 | 46 | 6 | 5 | 70 | none | none: tanky |
| Barkreaver | `R` | rootkin, brute | 14 / 16 / 22 | 36 | 9 | 1 | 95 | none | none: hits hard |
| Thornsower | `j` | rootkin, caster | 15 / 16 / 22 | 30 | 3 | 1 | 90 | 6 (mine) | Sow thornseed |
| Pollen-mites | `μ` | sapfeeders, swarm | 13 / 15 / 20 | 18 | 4 | 0 | 110 | none | none: swarm; bites bleed (passive) |

- Mine: accuracy and evasion (sentry acc 3 eva 0; barkreaver acc 3 eva 1; thornsower acc 2 eva 1; mites acc 2 eva 3 per the page), weight (3; mites 4 as a swarm), threat (sentry 12, barkreaver 13, thornsower 12, mites 11), colors (sentry `#8a7a5c`, barkreaver `#a0643c`, thornsower `#7a9a4c`, mites `#d4c060`). Armor 5 plus HP 46 plus speed 70 stays inside "never high HP, armor and speed together" because the sentry is slow. All four peaks fit the bestiary's `max(12, min + 2)` rule.
- Abilities, per Nate's rule: only the Thornsower has one. The sentry is tanky, the barkreaver hits hard, the mites are a swarm. The mites' bleed is a passive bundle trigger (`trigger.hit` applies `status.bleeding` to the target for 3 turns; it stacks to 5), like the other passive riders: no ability, no MP.
- Tags and corpses: the three Rootkin leave **no corpse** (`leavesCorpse: false`: petrified wood, as the basalt giant); the mites carry the existing `swarm` tag, which already means no corpse. So the corpse count (`test/sim/corpses.test.ts`, 28) is unchanged. Briarfolk's corpse-eating gets nothing from the Grove: noted for ETH-166, no action. A new content tag only if `monsterTagProblems` needs one (build-time check).
- Glyphs: `Y`, `R`, `j` are unused among monsters. `μ` is the Pollen-mites' reserved Greek letter (ETH-254, Nate 2026-12-14) and is in `GREEK_PROBE` (`src/ui/map/theme.ts`), so both bundled Greek weights (400 and 700, `src/ui/fonts.css`, JetBrains Mono Greek subset) cover it; the existing reservation test already checks each reserved letter is in both subsets, and I add `μ` to its "taken" list as `Σ` joined it. Lowercase `z` (asleep) is not used.
- Each def: original `description`, `hint` (the page's Codex hint, kept), an ability sentence where one exists. All names and text original (clean-room: no ent, treant or dryad).

### Thornsower: Sow thornseed
- `ability.m_sow_thornseed`: `target: 'tile'`, `range: 5`, `radius: 1`, `mp: 3`, `cooldown: 6` (the page's cooldown), `abilityTags: ['control', 'area', 'ranged']`, `createZone { name: 'Thornseed patch', radius: 1, turns: 6, affects: 'foes', effects: [{ kind: 'damage', amount: 2 }] }` (`damage` is already a zone tick kind), `useWhen` foes in sight. Built by extending the existing `zoneAbility` helper with an optional damage tick (the Salt Catacombs' censer stays status-only). No new `Effect` kind, so no new potency case.
- AI: adventurers already step out of harmful zones and route around them (`cond.in_harmful_zone`, `act.leave_zone`, `penalizeHarmfulZones` in `zoneAi.ts`), so the patch zones the party out of the thornsower's pocket without trapping anyone. Kill credit for a death in the patch goes to the sower (ETH-261 fixed zone kill credit; a test pins it).
- Role and rules (Question 2): `caster` in the Codex, with its own `rules`: Sow thornseed first, then the stock caster rules (back away, attack, keep distance).
- Text: the zone engine's existing "lays a ..." and damage log lines name the patch; Codex behavior line via the existing `act.lay_zone` text; the patch's hover text already says who it hurts.

### Old Ironbole (mini-boss)
- `monster.old_ironbole` in `uniqueMonsters.ts`: glyph `Y` #c9b07a (shared with the sentry, told apart by the boss mark, as the Reliquarian shares `Z`), family rootkin, `unique`, `boss`, `handPlaced`, `codexTiers: UNIQUE_KILL_TIERS`, role `brute` (no spell), Danger 15 / 16 / 19 (mine; the stratum is 13 to 17 and the guard thornsowers start at 15), threat 28 (mine), `leavesCorpse: false`.
- Stats (mine, provisional, ETH-166 tunes): HP 110, damage 8, accuracy 3, evasion 0, armor 4, speed 75, no MP, no ability, no `statusResist` (so fire lands).
- **Regeneration until burned:** `bundle.triggers: [{ on: 'trigger.turn_start', unlessStatus: ['status.burning'], effects: [{ kind: 'heal', amount: 4 }] }]`. Detection is the status itself: `fireTrigger` finds the trigger, sees `status.burning` on the holder and skips it, so one burning blow (3 turns, refreshing) stops the regrowth, and burning adds 2 damage a turn; when the burn lapses it resumes. Not `status.renewing`: that is a duration status with caster-scaled potency, and a permanent boss status would need another engine path (Question 1).
- **Can the party burn it?** Yes, but not every party. Fire comes from the Mistcaller's burning abilities (`mistcallerAbilities.ts`, `mistcallerPyre.ts`), the Runeward's (`runewardAbilities.ts`, `runewardTalents.ts`), the `of Embers` weapon affix and an artifact (`affixes.ts`, `artifacts.ts`). There is no thrown fire flask or oil item today. A party with no fire still wins by raw damage if its damage per turn beats the 4 HP regrowth; the heal is kept low (4 against 110 HP) so it is a soft check, not a wall, and the page's lesson "bring fire, or be outlasted" holds. If it should be a hard gate, that needs a fire item, which would be a new `idea` item, not this one.
- Codex: the description carries the lesson (it mends itself every turn until something sets it burning), plus a Codex line for the trigger; the engine already logs bundle heals.
- Guard (page): 2 `barkreaver`, 2 `thornsower` (min = max), via `STRATUM_PETRIFIED_GROVE.miniBoss`. Tier 3 loot from the existing `bestiary.mini_boss` hook (asserted in a test, as ETH-140 did); the boss mark and the `combat.uniques` invariant need nothing new. `sighting` and `deathNote` log flavor as the other uniques have.

### Reachability and guards
- ETH-143 reachability: all four monsters through the Grove ecology, Ironbole through `miniBoss`; the barkreaver also through the Catacombs. The dangerCap reachability test (`test/content/reachability.test.ts` line 22) keeps working: with the cap removed nothing hides the Rootkin defs.
- Section 11.6: no new `Effect` kind. The `Trigger` gains an optional field, pinned by a unit test (a trigger with `unlessStatus` is skipped only while the status is on, and its status id is a checked ref). The `STATUSES` and Codex discoverability sweeps and the `combat.abilities` invariant pick up the new defs; no `ItemPropertyKind` or range config is added.
- Bestiary: count bound `<= 44`; corpse count stays 28; boss list gains Ironbole; Greek reservation list gains `μ`.
- STATE_VERSION: no new `RunState` field, no new stratum id, content ids only: **stays 58**. I will ask before any bump.

### Tests (fixed seeds, hand-built maps)
- `test/content/petrifiedGrove.test.ts` (new, modeled on `saltCatacombs.test.ts`): stratum name, floor type, ecology shape (closed list, 1.5 and 0.3 weights, no zero weights), mini-boss and guard, `dangerCap` undefined; the four defs and the boss registered with the stats above; only the thornsower has an ability; `monstersForDanger(13..17, ecology)` is never empty, brings each monster from its Danger minimum and holds nothing outside rootkin, sapfeeders and the grave-sexton; the Catacombs ecology holds the barkreaver at 0.3.
- `test/sim/petrifiedGrove.test.ts` (new): the thornsower lays a thornseed patch on a group in sight, the patch damages those inside each turn, adventurers step out, it waits out its cooldown and does not lay a second where one is active, and a death in the patch is credited to the sower; the pollen-mites' hit applies bleeding; Old Ironbole heals 4 a turn, stops healing while burning (status set directly, and by an `of Embers` hit) and resumes when the burn lapses; the last Grove floor (100x50, `floor.caves_vast`) holds Ironbole, its guard and tier 3 gear on a fixed seed.
- Changed: `test/sim/underfold.test.ts` (Grove cap and floor type), `test/content/saltCatacombs.test.ts` (barkreaver edge), `bestiary.test.ts` (bound), the Greek reservation test (`μ`).

### Harness plan
1. **T0 identity:** `npm run sim -- --seeds 20 --compare m55-wave-4` (the Old Delve), expecting 0 state-hash diffs: no Old Delve stratum, monster, rule list or heal path changes (the optional trigger field and the role check change nothing an Old Delve run reaches). Hashes and commit go in the Log.
2. **Underfold smoke:** `npm run sim -- --seeds 10 --dungeon underfold --party 2` on this branch, with the spawn report (each Grove monster, the guard and Ironbole spawn; Danger 13 has monsters; no crash, stuck or turn-cap beyond the placeholder baseline). No T1-T3 tuning (ETH-166).
3. `npm run check` (includes ETH-143 reachability).

### Risks
- **Thornsower on `caster` rules:** the zone path for a caster is new (the Thurifer is support). A sim test is written first.
- **Thin Danger 13:** sentry, mites and the 0.3 grave-sexton only. Flagged for ETH-166 (Question 4 offers one fix).
- **Regeneration balance:** 4 HP a turn on 110 HP is a guess; ETH-166 tunes it.
- **Shared files** with ETH-315 (above); the second to merge rebases.

### Optional thematic ideas (not in scope)
- A thrown oil flask or torch item so every party can burn Ironbole (a new `idea` item if wanted).

## Questions
1. **How does "regenerates until burned" work?**
   - (a) A new optional `unlessStatus` field on `Trigger`; Ironbole's bundle heals 4 at turn start unless `status.burning`. Small, content-only, no saved-state change, same bundle-heal path the basalt giant uses.
   - (b) Give Ironbole a permanent `status.renewing` that burning removes. Matches the page's wording, but needs a permanent-status path and a removal hook (more engine, saved status state).
   - (c) A custom monster rule that refreshes a short Renewing each turn unless burning. No schema change, but it spends Ironbole's turns and shows as an AI action.
   - Recommendation: (a).
2. **How does the Thornsower (a caster) lay its patch?** `roleAbilityProblems` demands a bolt, blast or hex from a caster, and the stock caster rules have no zone rule.
   - (a) Keep role `caster`, let `roleAbilityProblems` accept a zone ability for casters, and give the Thornsower its own `rules`: lay the patch first, then the stock caster rules. Only this def changes, so T0 is untouched.
   - (b) Make it `support` like the Thurifer: it then hangs back and tries to mend and bolster (inert), and the Codex says support, against the page.
   - (c) Add `act.lay_zone` to the stock `CASTER_RULES`: inert for other casters, but it moves the saved rule index, so every Old Delve state hash changes (as ETH-140 found).
   - Recommendation: (a).
3. **What does Thornseed do to those standing in it?**
   - (a) A damage tick of 2 HP a turn for 6 turns, radius 1 (the page's "wounds anyone standing in it"), reusing the zone `damage` tick. It stops when you step out.
   - (b) Apply `status.bleeding` in the patch. Reuses a Codex status, but the bleed follows you out and stacks to 5, harsher than the page.
   - (c) A new slowing status (thorns snag the feet). More new content and a second control effect on a 3-damage caster.
   - Recommendation: (a).
4. **Danger 13 and the barkreaver's reach.** The page puts the barkreaver at Danger 14, so Grove floor 13 holds only sentry, mites and a 0.3 grave-sexton, and in the Catacombs (10 to 14) the barkreaver can appear only on the last floor.
   - (a) Keep the page: barkreaver 14 / 16 / 22. Flag the thin Danger 13 for ETH-166.
   - (b) Lower its minimum to 13 (13 / 16 / 22): a fuller Danger 13, and it reaches the last two Catacombs floors. A small departure from the page, which I would update.
   - (c) Add a fifth Danger 13 monster: scope creep, not recommended.
   - Recommendation: (b).

### Answers (Nate, relayed 2026-12-15)
- Size M confirmed, no split.
- Q1 (a): optional `unlessStatus` on `Trigger`; Old Ironbole's heal skips while `status.burning`.
- Q2 (a): the Thornsower keeps the caster role; `roleAbilityProblems` accepts a zone ability for casters; its own rule list (lay the patch, then the stock caster rules); `CASTER_RULES` untouched.
- Q3 (a): a 2 damage per turn tick while standing in the patch, which stops on stepping out.
- Q4 (b): Barkreaver Danger 13 / 16 / 22; `docs/design/m55-deep.html` updated with the departure (the claude.ai artifact copy still needs republishing).

### What was built (2026-12-15)
- Content: `family.rootkin`, `family.sapfeeders`; `src/content/groveMonsters.ts` (Heartwood sentry, Barkreaver, Thornsower, Pollen-mites); Old Ironbole in `uniqueMonsters.ts` (HP 110, regrowth 4 a turn unless burning); `ability.m_sow_thornseed` (a zone ability, 2 damage a turn, 6 turns, radius 1, 3 MP, cooldown 6); the Grove stratum on `floor.caves_vast` with its ecology, guard and no `dangerCap`; barkreaver edge in the Catacombs ecology.
- Engine: `Trigger.unlessStatus` (type, schema, status refs, `fireTrigger`); `zoneAbility` takes an optional damage tick; `roleAbilityProblems` lets a caster carry a zone ability.
- Deviations: the Heartwood sentry's speed of 70 (the page) is below the bestiary test's old floor of 75, so the floor is now 70. Rootkin and Ironbole leave no corpse (corpse-leaver count stays 28; the no-corpse list grows). The Greek reservation test's taken list gains the mites' letter.
- Tests: new `test/content/petrifiedGrove.test.ts` and `test/sim/petrifiedGrove.test.ts`; changed `bestiary` (bound 44, speed floor 70), `buriedVigil`, `corpses`, `underfold`, `saltCatacombs`, `bossRally` (boss list) and `rankMarks` (taken list).
- 2026-12-15: Review fixes (fresh reviewer): the Casters and Ranged focus now see a role-caster with a zone ability (`casterZones` in `monsterPowers.ts`); `act.keep_distance` holds range for a zone caster while its zone recovers or it lacks MP (the Thornsower no longer bounces in and out; the Codex description now says it backs away while its seeds recover); a new `regrowthHeld` event and log line when burning stops Old Ironbole's regrowth; the Codex Traits row reads "unless Burning"; `ZoneSpec` is a union that requires a status with its turns or a damage tick; the lay-a-zone action and Codex text say "zone" or "cloud or patch"; the page's Ironbole line and `docs/VISUAL-DESIGN.md` updated. Tests rewritten or added (real adjacency, step-out while live, zone death credit, Embers hit through combat, focus kind, Codex text). `npm run check` green (the soak test timed out under load and passed alone); T0 (20 seeds vs a0fc593) 20 of 20 hashes identical, no spawn change.
- 2026-12-15: Follow-up: a zone caster holds range only while its zone recovers and it can pay for another; monster MP never regenerates (only a restoreMp effect gives it back), so with too little it falls through to the stock caster rules and fights when cornered. Check green (3510 tests); T0 20 of 20 identical.
- 2026-12-15: Done. Verified by the orchestrator: `npm run check` green (3510 tests), T0 20 seeds vs a0fc593 all hashes identical. Fresh-context Claude review done and fixed (Codex and Gemini out). Size confirmed M at spec. PR into `m55-wave-4`.
