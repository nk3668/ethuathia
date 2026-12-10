---
id: ETH-052
title: Elite monsters and mini-bosses with better loot
type: feature
status: done
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-041, ETH-045, ETH-117, ETH-228, ETH-229]
created: 2026-11-17
updated: 2026-12-09
---

## Summary
Elite monsters can appear on any floor with a name prefix and 1–2 traits (e.g. "Venomous", "Swift"). A mini-boss appears every 3 floors (default), often guarding the stairs down. Both drop magic items from a better loot table.

## Why
Regular peaks of danger and reward between floors. See `CLAUDE.md` §6.

## Acceptance criteria
- [x] Elite traits are data (bundles of modifiers, triggers and ETH-228 abilities) with Codex and tooltip text; an elite's name shows its prefix
- [x] A mini-boss is placed on the last floor of each stratum (ETH-229), guarding the stairs down: a unique (ETH-041) or an elite version of the stratum's family leader
- [x] Elites and mini-bosses drop from a better loot table: more affixes, higher rolls, more enchantment, and a chance of an artifact
- [x] Log lines on engaging and killing an elite or mini-boss
- [x] Elite frequency is a run parameter, so an Omen can raise it later

## Notes
- Mini-bosses can reuse named uniques or be elite versions of the floor's family leader.
- **For ETH-166 (farmability):** Nate chose that return-trip respawn and surge elites also carry gear (against the recommendation). They never roll an artifact, but the tier 1 to 3 gear is farmable on the way out; if the surge becomes a loot farm, tune it there.
- **For ETH-238:** only tier 2 and above elites and bosses trigger the rally. Done after ETH-238 merged: `isRallyFoe` in `src/sim/combat/boss.ts` is `isBoss || eliteTier >= 2`, reading `eliteTier(entity)` from `src/sim/combat/elite.ts`.
- Left for later (each needs a mechanic we lack): Splitting, Gravebound, Warded, Rallying traits.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-19: Added ETH-117 (monster templates) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-11-24: Removed ETH-067 from depends_on (elites are M5, Omens M6). The Elite Spawns Omen criterion moved to ETH-067.
- 2026-12-08: M5 planning: wave 3. Mini-bosses move from every 3 floors to the last floor of each stratum (Nate). Depends on ETH-228 and ETH-229.
- 2026-12-09: Started (Wave 6, branch eth-052-elites-better-loot). Spec and questions written; waiting for the go-ahead.
- 2026-12-09: Answers from Nate: (1) elites carry gear at `eliteBonus` 0, yes; (2) mini-boss table kept, tuned in ETH-166; (3) respawn and surge elites DO drop gear (against my recommendation; farmability noted for ETH-166); (4) only tier 2+ elites and bosses trigger ETH-238's rally. Renamed Thorned to Barbed (clash with the ETH-130 enchantment) and Lampless to Dimming (clash with the Lampless Galleries stratum).
- 2026-12-09: Built (Wave 6). `npm run check` green, T0 and smoke done. See Result.
- 2026-12-09: Rebased onto m5-wave-6 (294765c, after ETH-238 and ETH-153): no conflicts. `isBossDef` (new, `boss.ts`) replaces `isMiniBossDef`, so the boss flag is the one source of truth for chronicle and log text. `isElite` now means a non-boss monster with `eliteTier` 1 or more; `isRallyFoe` is `isBoss || eliteTier >= 2` (`RALLY_MIN_ELITE_TIER`). Rally option, formation and Codex text now say "a boss or a tier 2+ elite". `bossRally` tests: a tier 1 (Venomous) elite starts no rally, a tier 2 (Frenzied) elite and a boss do.
- 2026-12-09: After the rebase: `npm run check` green (251 files, 2986 tests). T0 (20 seeds, new traits unregistered, loot tables carrying nothing, new chronicle rules off): state hashes identical to m5-wave-6 (20 of 20). Smoke, everything on, 20 seeds: eliteBonus 0 win 90% (base 100%), eliteBonus 0.2 win 85%; no balance conclusion (ETH-166).

## Spec

### What exists already, and what is left
- **Elites exist as templates (ETH-117, ETH-134).** A monster with one or two non-Omen templates (`rollTemplates`, at most `MAX_TEMPLATES` = 2) is the elite. The name already reads "Venomous gloam rat" (`monsterDisplayName`), the Old Delve rolls them per floor through `dungeon.encounters.templateRamp` (0% on Danger 1-2, 3% at Danger 3, +3% a step, cap 30%), and the Codex template renderer already shows the trait. Nine templates exist (Venomous, Swift, Hulking, Hexspitting, Ironclad, Knitflesh, Dazzling, Relentless, and the Omen-only Armed). So this item does **not** add a parallel elite system: an elite is a templated monster, and `isElite(entity)` is a one-line helper over `templatesOf`.
- **Mini-bosses exist (ETH-041).** `bestiary.mini_boss` already puts a unique on the last floor of each stratum by the stairs down (or by the relic on the bottom floor). **That acceptance criterion is already met**; what remains for them is the better loot and the log lines.
- **The loot hooks are waiting.** `MonsterOverlay.lootTier` and `carries`, `monsterLootTier(entity)`, `LootQuality` in `items/affixes.ts`, `rollAffixes(..., rankBonus)` and `rollArtifact(seed, rng, depth, claimed)` all exist and are used by nothing: **nothing reads a template's `lootTier` yet**, and no monster but a rare unique or an Omen carrier drops anything. Normal monsters never drop gear today.
- **Left to build:** (1) the better loot table and its hook, (2) more traits, (3) log and Codex text for engaging and killing an elite or mini-boss, (4) the elite-frequency run parameter, (5) the `isElite` helper and the contract guards.

### Elite traits
Content in a new `src/content/eliteTemplates.ts` (so `monsterTemplates.ts` stays near 320 lines). Existing templates stay as they are. They are `MonsterTemplateDef`s, validated by `MONSTER_TEMPLATE_KIND`, with Codex text from the existing renderer. Seven new ones (original names), per Nate's rule that traits are thematic, varied, and mostly plain stat or gear-style, with no new ability (Hexspitting is already one):

| Trait (prefix) | Kind | What it does | Fits (`families`) | Loot tier |
|---|---|---|---|---|
| Thorned | on-struck trigger | Whoever strikes it in melee takes 1 damage back (`trigger.struck`, `damage` to the attacker). | any | 1 |
| Mossbound | stat | Hide grown over with moss: HP x1.5, +1 armor, a little slower (-5 speed). Tanky, no ability. | fungus, vermin, beast | 1 |
| Brutal | stat | Heavy-handed: +2 damage, -1 accuracy. Hits hard, no ability. | beast, giant, delvers, restless dead | 1 |
| Slippery | stat | Hard to pin down: +2 evasion, +10% speed. | small folk, vermin, tunnel beasts | 1 |
| Frenzied | conditional stat | Below half HP it hits harder and faster (`conditional` bundle, `hpBelow` 50% on self): +2 damage, +20% speed. | any | 2 |
| Lampless | on-hit trigger | Every hit it lands snuffs the light around its target for 3 turns (`status.snuffed`, which Lamp-eater moth already uses). | delvers, tunnel beasts, restless dead | 2 |
| Hoarding | loot | Plain stats, but it carries one extra find: always at least tier 2 loot, plus an extra item roll. | any | 2 |

(Family keys are checked against `ecologyTagsOf` at implementation and adjusted to the real keys.) With the existing eight that is 15 rollable traits: 6 plain stat, 4 on-hit or on-struck, 2 conditional or regenerating, 1 ability, 1 loot-only. Left out because each needs a mechanic we lack, to be filed as `idea` items and not built here: Splitting (spawn copies on death), Gravebound (rise once), Warded (absorb the first hit) and Rallying (buff allies on first sight; see Coordination).

### Where elites roll, and the frequency parameter
- **Rolling stays where it is.** Floor plans: `populateEncounters` through `templateChanceFor(dungeon, danger, fallback, risk)`; respawn waves and the surge keep their own streams. No new draw site, so existing seeds keep their elites.
- **Frequency is a run parameter: `RunConfig.eliteBonus?: number`** (absent or 0 = today, default 0; clamped to [0, 0.5]). It is added to the result of `computeTemplateChance` after the ramp, only when the ramp's own result is above 0, so Danger 1-2 stays free of elites. At 0 no arithmetic changes and no draw moves, so T0 is identical. The *Elite Spawns* Omen (M6, ETH-067) writes this one number. It is separate from Stalker's Ledger's `risk.templateShift` (which shifts the Danger the ramp reads), which stays as it is.
- Trait choice, 1 or 2 traits, and each trait's `weight` are unchanged.

### The better loot table
A rule in a new `src/sim/combat/eliteLoot.ts`, its table as typed content in `src/content/eliteLoot.ts` (validated at load).
- **Tiers.** A monster's tier is `monsterLootTier(entity)`: the highest `lootTier` of its templates (existing), and 3 for a stratum mini-boss. Tier 0 = plain, nothing changes.
- **Table (provisional; tuned in ETH-166, not here):**

| Tier | Source | Chance it carries gear | Gear | Affixes (`rollAffixes`) | rankBonus | Enchant | Artifact chance |
|---|---|---|---|---|---|---|---|
| 1 | a one-trait elite of tier 1 | 50% | 1 weapon or armor | 1 | 0 | normal loot roll, never cursed | 0 |
| 2 | Knitflesh, Relentless, Frenzied, Lampless, Hoarding, or any with two traits | 80% | 1 weapon or armor, rolled 1 floor deeper | 1, a second at depth 5+ (as floor gear) | 1 | at least +1 | 5% |
| 3 | mini-boss | 100% | 2 items: a weapon or armor, and one more find | 2 | 2 | at least +2 where the item allows, plus one special enchantment (ETH-130) at depth 5+ | 30% |

  Hoarding adds one extra find on top of its tier. Weapons and armor because floors and the Smithy already give consumables; elites are where good gear comes from (`DIFFICULTY_PHILOSOPHY.md` §9, principle 9).
- **How the roll works.** A floor plan hook `bestiary.elite_loot` (registered after `combat.risk`) walks `plan.spawns` and, for each spawn whose templates give tier >= 1, rolls and sets `overlay.carries` and `overlay.lootTier`. Everything draws from **its own loot sub-stream**, `seedState(seed, 'loot/<floorId>/elite')`, in spawn order (ETH-243: never the layout, spawn or combat stream, so adding or tuning this moves no wall, spawn or fight). The base item comes from `lootTable(depth + extra)` filtered to weapons and armor; properties from `rollItemProperties` with the enchant floor applied after and any curse stripped (as `armedGear` does), affixes from `rollAffixes` with the tier's `rankBonus`. Items stay unidentified like all gear (`secretGear`, ETH-142).
- **Mini-boss.** The same function is called from `bestiary.mini_boss` placement, with tier 3 and its own sub-stream `loot/<floorId>/boss`. The boss's overlay gets `lootTier: 3` and `carries`. Placement draws on `ctx.rng` are untouched.
- **Artifacts, once per run.** Floors are built lazily and in any order, so uniqueness cannot depend on what was built before (like `artifactFloor`). Each artifact gets a **drop depth** that is a pure function of the seed (`Rng.seeded(seed, 'items/artifact/drop/<id>')`, within its depth range); a floor's `claimed` list for `rollArtifact` is every artifact whose drop depth is another depth. `rollArtifact` already skips the run's cache artifact. So an artifact can drop from an elite or boss only on its own drop depth, once per run; a floor where none fits drops none.
- **Where the drop is.** `killActor` already drops `overlay.carries` where the monster dies, unidentified, with the `died.drops` list. No death code changes.
- **What gets no loot.** Respawn-wave and return-surge elites carry no gear (they would be farmable; the trip home is danger, not reward). The Stalker's Ledger and Deep Surge finds are untouched and still stack. See Q3.
- **Off switch.** Loot tiers do not depend on `eliteBonus`: at 0 the existing ramp still rolls elites and they now carry gear. That changes a run's items (not its layout), so T0 compares **layout and spawns** (state hash with `carries` and `lootTier` excluded); see Verification.

### Naming, log text, Codex and tooltips
- **Name:** unchanged: "Venomous gloam rat"; a mini-boss by its own name. Map hover shows "Elite: Venomous, Swift" with each trait's tooltip.
- **On engaging (first sighting):** the `monsterSighted` line gets a clause for an elite: "Mira spots a venomous gloam rat, an elite (its bite poisons)." (the first sentence of each trait's description). New highlight and chronicle kind `eliteSighted` (priority just below `oodSighted`'s 35), so it shows in run highlights and gets a map marker (`ROGUELIKE-SURVEY.md`). A mini-boss already has its sighting line from ETH-041.
- **On killing:** the `died` line already appends drops ("The venomous gloam rat dies, dropping a Notched axe."). New `eliteSlain` / `bossSlain` lines ("Mira fells the elite venomous gloam rat." / "Foreman Dunmarrow is dead; the stairs are clear.") with highlights. The run summary's kill list tags elites.
- **Codex:** the template renderer already lists each trait. Added: a "Better loot" row on each template and on mini-bosses (tier text, e.g. "carries gear with 1 affix"), "Elites of this kind: Venomous, Hulking..." on a monster entry once one is met, and one line explaining the tiers. Tooltips on every trait, the elite tag and the loot tier row.
- All text is original.

### Save compatibility
- `RunConfig.eliteBonus` is optional, so a state without it replays unchanged: **no STATE_VERSION bump expected** (stays 53). The loot is `MonsterOverlay.carries` and `lootTier`, fields that already exist, are serialized and validated (`overlayProblems`). The drop depth is derived, not stored. Floors already built in an old save keep their monsters; floors built later roll loot. I will tell you before touching `STATE_VERSION` if that changes.

### Files
- New: `src/content/eliteTemplates.ts`, `src/content/eliteLoot.ts`, `src/sim/combat/eliteLoot.ts`, `src/sim/combat/elite.ts` (`isElite`, `eliteTier`).
- Edited: `src/sim/combat/ood.ts` (`eliteBonus`), `src/sim/combat/miniBoss.ts` (loot call), `src/sim/items/artifact.ts` (drop depth and `claimed` helper), `src/sim/state.ts` (`RunConfig.eliteBonus`), the combat domain and `domains.ts` (register the hook), `src/ui/shell/logText/combat.ts` (+ highlight ids), Codex renderers `template.tsx` and `monster.tsx`, `src/content/index.ts`, `docs/ARCHITECTURE.md` (§11.6 guards, loot section), `docs/design/m5-foes.html` (record the final trait set and loot table; update the README row in the same change).

### Tests (fixed seeds, hand-built maps where possible)
- `test/sim/elites.test.ts`: schema of every new template (refs, families exist); `isElite`; `eliteBonus` 0 leaves `computeTemplateChance` exactly as before, a bonus raises it only where the ramp is above 0, clamps at 0.5; naming ("Frenzied cave rat").
- `test/sim/eliteLoot.test.ts`: on a hand-built floor with hand-set elites, the hook gives tiers 1 / 2 / 3 the specified counts, affix counts, rank bonuses and never-cursed items; a tier 0 monster is untouched and **no RNG is drawn** for it; the loot stream is separate (changing the table moves no spawn position); the same seed gives the same loot in any floor build order; over 200 seeds no artifact drops on two depths in one run and never the cache artifact; the mini-boss on a built stratum floor carries tier 3 gear; killing an elite drops its `carries` unidentified and lists it in `died.drops`.
- Each trait on a hand-built map (Thorned hurts the striker, Frenzied crosses its HP line, Lampless snuffs on hit, Slippery's evasion shows in the stat breakdown).
- Log and Codex text tests (sighting, slain, drops, tier row); contract and property guards: every new template reachable by `rollTemplates` for some Old Delve monster (extends ETH-143), every `lootTier` has a table row, no dead trait. Extend `docs/ARCHITECTURE.md` §11.6 for the new `Effect`-using templates and the `{ min?, max? }` config (`eliteBonus`, tier table).

### Verification plan
- `npm run check` green before calling it done.
- **T0 identity (20 seeds, `npm run sim -- --seeds 20`):** (a) loot hook off (empty tier table) and `eliteBonus` 0: state hashes identical to `m5-wave-6`; (b) hook on, `eliteBonus` 0: floor layouts, spawn positions and monster sets identical, only `carries` and `lootTier` differ.
- **Smoke:** 20 seeds, hook on, `eliteBonus` 0.2 (a loud setting): elites appear from Danger 3 and never on Danger 1-2, elites and bosses drop gear, no artifact twice in a run, every run ends normally. Report turns and win-rate deltas without balance conclusions (T1+ waits for ETH-166).

### Coordination with ETH-238
- ETH-238 sets `MonsterDef.boss` on the three mini-boss defs and adds the rally tactic on `cond.tough_foe_sighted`. I do not touch `toughReason` in `foodRules.ts` and add only `isElite` / `eliteTier` in a new file, so the items do not collide. My boss-loot rule keys on "stratum mini-boss placement", not on the flag, so it works before and after ETH-238. `toughReason` already returns "a marked foe" for any templated monster. See Q4.

## Questions
1. **Do elites carry gear at `eliteBonus` 0?** The Old Delve already rolls templated monsters at 3-30% from Danger 3, so carried gear makes every run's loot better even with the new parameter at 0. Recommendation: yes. The parameter changes how *often*; the loot changes what an elite *is*, which is the item's point. T0 separates layout from loot as above.
2. **How good is the tier-3 mini-boss table?** My proposal (2 items, 2 affixes, rank +2, a special enchantment at depth 5+, 30% artifact) is a first guess, weighed against "Smithy kits are modest, the best gear is found". Recommendation: keep it as the starting point and tune in ETH-166; say if you want it tamer or louder.
3. **Do return-trip surge and respawn-wave elites drop gear?** Recommendation: no (farmable, and the trip home is danger, not reward). The Omen carried finds still apply.
4. **Should elites count as tough foes for ETH-238's rally?** Recommendation: yes for tier 2 and 3 elites (and any mini-boss, by ETH-238's flag), no for tier-1 elites, since gathering for every Swift rat would slow runs. I expose `eliteTier(entity)` for ETH-238 to read and do not touch the tactic.

## Result (Phase 2)
- Built as specced, with these differences: elite loot rolls from one stream per monster (`loot/<floor>/elite/<n>`, `/boss`, `/wave<w>/<n>`) rather than one per floor; the mini-boss gets an overlay only when it carries something; Frenzied is damage-only (conditional modifiers cannot touch speed); the chronicle moments for elites fire at tier 2 and up (tier 1 elites would flood the highlights), the log lines say "an elite" at every tier.
- Frequency: `RunConfig.eliteBonus` (0 to 0.5; `FloorRisk.eliteBonus` carries it into floor builds, `surgeTemplateChance` into the surge). The headless harness has no flag for it; a temporary env hook was used for the smoke run and removed.
- Mini-boss loot hooks into `placeMiniBoss`; elites into floor plan hook `bestiary.elite_loot`; waves into `respawnFloor` and `surgeFloor`.
- Artifacts: `artifactDropDepth` (one depth per artifact per seed) and `artifactsClaimedOffDepth`; a floor's elites and boss share a claimed list, so a floor never drops one twice, and no run drops one twice.
- No STATE_VERSION change (stays 53): `eliteBonus` is optional and the loot uses existing overlay fields.
- **T0 (20 seeds)**: with the seven traits removed, loot tables set to carry nothing and the new chronicle rules off, state hashes are identical to `m5-wave-6` (20 of 20). With the loot on (traits still off) hashes differ as expected (carried gear changes the run) and spawn totals shift only through run length.
- **Smoke**: all content on, 50 seeds, eliteBonus 0: win 92% (base 96%), deaths per run 0.08 (base 0.04), mean party level 12.06 (12.48), no stuck or invariant failures; 20 seeds at eliteBonus 0.2: 17 wins, 3 wipes. Within the noise of a single-party baseline; no balance conclusion (ETH-166).
- Existing tests adjusted: `townOmens` (elites carry loot with no Omen on), `bestiary` (15 rollable templates), `chronicle` (3 new kinds, `died` rule), `uniques` (the died line says "a mini-boss").
