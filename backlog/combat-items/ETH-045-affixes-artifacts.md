---
id: ETH-045
title: Light affixes and named artifacts
type: feature
status: done
priority: P1
milestone: M5
epic: combat-items
size: M
depends_on: [ETH-044, ETH-118]
created: 2026-11-17
updated: 2026-12-08
---

## Summary
Magic items roll one or two affixes from a small pool, and rare named artifacts have fixed, hand-written properties.

## Why
Loot variety without heavy loot-sorting for the AI. See the gear decision in `CLAUDE.md` §5.3.

## Acceptance criteria
- [x] Affixes are data (bundles), each with a value range
- [x] Magic items roll 1–2 affixes; names reflect them
- [x] Artifacts are unique per run and have Codex entries
- [x] The AI's item value score accounts for affixes

## Notes
- None yet.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-19: Added ETH-118 (item properties) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: wave 1.
- 2026-12-08: Started (in-progress). Spec written below; waiting on Nate's answers to the Questions before building.
- 2026-12-08: Built (not pushed): affixes, artifacts, caches, Cautious/Delve avoidance, worth tiebreak, Codex and log text, tests. T0 (affix chance 0, no artifacts) shows 0 hash diffs over 20 seeds.
- 2026-12-08: Done. Review fixes landed (reachability-aware cache skirting, worth tiebreak on stripped stats with a trace line, one artifact roll per run, fork-safe cache floor, guards and content checks). T0 (chances 0): 0 hash diffs over 20 seeds. Smoke (20 seeds x 10 floors): 9 caches (about 45% of runs), 39 affixed of 292 gear, only 1 with two affixes. Notes for ETH-166: tune the cache rate, 2-affix rarity (1 in 292) and guard strength.
- 2026-12-08: Nate answered: separate affix system, artifacts in guarded caches, worth tiebreak, all 6 artifacts. Spec revised (Decisions); one new question (AI and caches) is open.

## Spec

Revised 2026-12-08 after Nate's answers (Decisions below): affixes are their own system, and artifacts sit in guarded caches.

### Context from the code
- `ENCHANTMENTS` (ETH-044) already holds five "special enchantments" (Keen, Venomous, of Draining, Nimble, of Warding): prefix or suffix, ranks, depth gates, weights, `prop.enchantments`. Floor loot rolls at most one (12% to 25%), the Smithy stamps and Cursed Hoards use them. **They stay exactly as they are.** Affixes are a second, separate system that sits beside them.
- ETH-118's registry (`ITEM_PROPERTIES`) lets a new kind own a field, and `ITEM_PROPERTY_LIST` order sets the order of bundles, value and name parts.
- All gear already starts `identified: false` whatever it rolled (ETH-142), so a new hidden property leaks nothing as long as it rides that flag.
- Features today: door, stairs, fountain, corpse, ground zone. There is no chest, container or trap mechanic, so the cache below is built from a marker feature, a normal floor item and a placed monster group.

### Affixes: data model
- New content kind `affix` (`src/content/affixes.ts`, registry `AFFIXES`, ids `affix.*`, added to `CONTENT_KINDS` and `HINT_REQUIRED_KINDS`, with a strict zod schema and `bundleRefs` checks):
  - `...defShape('affix')` (name, description, hint, tags).
  - `slot: 'prefix' | 'suffix'` and `word: string` (the name part: "Brutal", "of Embers"). The word is what `itemName` shows; `name` is the Codex title.
  - `appliesTo: EnchantTarget[]` (reuse the type: weapon, armor, jewelry or a `GearType`) and `enchantmentFits`-style matching (`affixFits(def, gearDef)`).
  - `bundle: Bundle`: the effect of **one point of roll** (modifiers scale linearly, triggers fire at `potency = roll`, the same `scaleBundle` the enchantments use).
  - `tiers: { minDepth: number; min: number; max: number }[]`: the **value range by depth**. The roll is uniform in `min..max` of the deepest tier whose `minDepth` is at most the floor depth. At least one tier, strictly increasing `minDepth`, `1 <= min <= max <= 10`.
  - `weight` (loot weight, 0 = never rolled randomly) and `valuePerPoint` (worth per roll point, signed).
- **Duplicate-stat rule, derived (no new field):** `bundleKeys(bundle)` = the set of `mod:<stat>` for each modifier and `trig:<event>:<effect kind or status>` for each trigger. Two sources "overlap" when their key sets intersect. An item never carries two overlapping affixes, and never an affix that overlaps one of its special enchantments or the stat of its base `+N` enchantment (Honed is `mod:damage`, so Brutal can't join a weapon with Honed). A roll that finds no non-overlapping candidate just rolls fewer affixes.
- Starter pool, about 10, numbers provisional (tuned in the M5 capstone), each using a stat in `WEIGHED_STATS` or an existing status or trigger: *Brutal* (weapon, damage +1 per point, 1..1 shallow then 1..2 from depth 5), *Stalwart* (armor and shield, armor), *Hardy* (armor and jewelry, Max HP +3 per point), *Mystic* (jewelry and staff, Max MP +2 per point), *Precise* (weapon and ring, accuracy), *Fleet-footed* (boots and armor, evasion), *of Embers* (weapon, on hit burns), *of Gashing* (weapon, on hit bleeds), *of the Bear* (armor and jewelry, Max HP and armor mix), *of Mending* (jewelry, a small heal trigger on being struck if the trigger system supports it; dropped if not). The build checks each against the existing stats and triggers and drops any that would need a new mechanic.
- **Item field:** `affixes?: ItemAffix[]` on `ItemInstance`, `ItemAffix = { id: string; roll: number }`, owned by new property `prop.affixes` (`src/sim/items/affixes.ts`). Schema: a non-empty array of at most 2, each `id` an `affix.*` id and `roll` a positive integer; no duplicate ids, at most one prefix and one suffix (checked by invariant `items.properties`, with the def-fit and roll-within-tier-range check next to `enchantmentProblems`). `stacks: 'equal'`.
- Registry position: after `enchant` and `blessing`, **before** `enchantments`, so bundles, value and name parts order as `+N`, blessing, affixes, special enchantments.
- Bundles: one `ItemBundle` per affix, source the affix id, label "Brutal 2 (Arming sword)", potency `roll` (unscaled bundle, like enchantments, so `getStat` and triggers both scale once). Value: `+roll * valuePerPoint` per affix, only once identified (`isItemIdentified`), as the others do.

### Affixes: rolling and "magic items"
- A **magic item** is gear with at least one affix. Cursed gear never rolls affixes (a curse stays simple); blessed gear can.
- `rollAffixes(def, depth, rng, quality, existing)` (in `affixes.ts`): picks `count` affixes by weight from those eligible at `depth` for `def`, skipping overlaps with `existing` (the already-rolled `enchant` base, blessing and special enchantments) and with each other, preferring one prefix plus one suffix when `count` is 2. `LootQuality = { count: 1 | 2; rankBonus?: number; artifactChance?: number }` is the hook for ETH-052 / ETH-041: elites and mini-bosses ask for `count: 2` and a rank bonus (raises the roll within the tier range, never above its `max`). **This item ships `LootQuality`, `rollAffixes` and a test calling it with a better quality. It builds no elite, no mini-boss and no drop wiring.**
- **Floor loot** (`gen.loot`): a new step param `affixChance` (default `AFFIX_FLOOR_CHANCE`, provisional 0.15, 0 turns affixes off) gives each eligible gear item one affix (a second only from depth `AFFIX_SECOND_DEPTH`, provisional 5, at 20%).
- **Own RNG stream, so T0 stays exact:** `rollAffixes` for floor loot draws from `Rng.seeded(seed, 'items/affix/' + floorId + '/' + n)`, `n` the item's index in the floor's loot, **never** from the loot stream. Nothing already rolled (enchant, blessing, specials, identified flag, quantities, positions) moves. This needs `FloorDraft.seed` (new, number, default 0 for tests, set by `planFloor`; the build confirms where the seed is available). With `affixChance: 0` no extra stream is even created.
- Armed Warbands (`risk.ts` `armedGear`) stays as is: it deletes blessing and enchantments, and now also `affixes`.

### Coexisting with special enchantments and naming
- An item can have both. Specials roll first, exactly as today, then affixes roll around them (overlaps excluded). The cap is 1 base enchantment, 1 blessing, at most 1 special (floor loot today) and 2 affixes.
- **Name order** follows registry order: `+N`, blessing, affix prefix, special prefix, base name, affix suffix, special suffix. "+2 blessed Brutal Keen Arming sword of Embers". When more than one suffix part appears, `itemName` joins them as "of Embers and Draining" (a later part starting with "of " loses that word). Today at most one part carries a suffix, so nothing existing renders differently. Hidden until identified like every other part; unidentified shows only the base name.
- `ItemNamePart` also gains `replace?: string` for artifacts (below).

### Identification and secrecy (reuse the existing path)
- Affixes ride `identified: false`: gear gets the flag whatever it rolled (ETH-142), so affixed, plain and artifact items are identical in the snapshot flag, name, `stateNote` and every event until identified. `PROP_AFFIXES.hidden = (_v, known) => !known`.
- `hasHiddenProperties` adds `affixes` and `artifact`. `itemIdentified` and `equipped` events gain optional `affixes?: string[]` (next to `enchantments`), and `artifact?: string` (both secret-bearing: covered by the guards below).
- `hiddenGearMargin` (hiddenValue.ts) stays def-and-depth-only: it adds `AFFIX_FLOOR_CHANCE x E[affix points]` computed from the same `AFFIXES` pool and tier ranges (weights, mean roll x `valuePerPoint` over the base enchantment's `valuePerLevel`), the way it does for specials, so a change to the affix numbers moves the margin with it. Artifacts add nothing (cache-only, never cursed).
- `itemStateNote` when identified gets one line per affix ("Brutal 2: +2 Damage"), the same non-spoiling rule as specials.

### Artifacts
- New content kind `artifact` (`src/content/artifacts.ts`, `ARTIFACTS`, `artifact.*`, in `CONTENT_KINDS` and `HINT_REQUIRED_KINDS`): `{ defShape('artifact') (name; description = flavor; hint), base: gear item def id, bundle: Bundle (fixed and hand-written, may be empty), enchant?: number, affixes?: { id, roll }[] (fixed, any roll within the affix's tier max), enchantments?: { id, level }[], value: number, minDepth, maxDepth?, weight }`. Refs checked at load: `base` is gear, fixed affixes and enchantments fit the base and ranges, the bundle's refs resolve.
- New property `prop.artifact` (`src/sim/items/artifact.ts`): field `artifact?: string` (an `artifact.*` id whose `base` equals the instance's def, checked by the invariant). `bundleParts` = the artifact's own bundle (source the artifact id, label its name); `value` = `+def.value` once identified; `name` = `{ replace: artifact name }`, so an identified artifact shows only its name ("Emberbrand"), with everything else in the tooltip; `hidden` until identified; `stacks: 'never'`. First in the registry. `makeArtifact(def)` builds the instance and stores fixed `enchant`, `affixes` and `enchantments` on it (so every existing path already handles them), plus `identified: false`, never `blessing`.
- An artifact is **not** a unique item def: it is an ordinary base def plus `artifact`. A cache item, a pickup event or a sighting shows an ordinary unidentified weapon or armor.
- **Starter set (6, original, provisional numbers):** *Emberbrand* (iron hatchet, depth 3+: +1 Damage, on hit burns 3 turns, as its own bundle rather than an *of Embers* affix), *Wardwall* (round shield, 3+: +3 Armor, +10% Status Resistance), *Quietstep* (soft boots, 2+: +3 Evasion, +1 Accuracy), *The Long Patience* (ashwood staff, 4+: +6 Max MP, +1 Damage), *Hollowgrace* (hearthstone amulet, 3+: +8 Max HP, a heal of 1 on being struck), *Carrion Crown* (iron cap, 5+: +2 Armor, +2 Accuracy; a grim name, not cursed). Flavor text for each is one or two lines written at build. Each uses only existing stats and triggers.
- **Unique per run, order-independent:** `artifactFloor(seed, def)` is a pure function of the run seed. It draws from `Rng.seeded(seed, 'items/artifact/' + id)`: a per-run existence roll (`ARTIFACT_RUN_CHANCE`, provisional 0.5), then for each depth `minDepth..maxDepth` a floor roll (`ARTIFACT_FLOOR_CHANCE`, provisional 0.25) and takes the first hit. `cacheArtifactFor(seed, depth)` returns the first artifact in registry order whose floor equals `depth` (so at most one cache per floor; a displaced artifact simply doesn't exist that run). No state, no migration, the same answer on any visit order.
- **Later (ETH-052 / ETH-041 / ETH-109):** drops reuse `makeArtifact` through `rollArtifact(seed, rng, depth, claimed)`, which skips any artifact the seed has reserved for a cache and any in `claimed`. This item ships it with `claimed` as a parameter and does **not** add `artifactsDropped` to state (ETH-052 adds it with a `STATE_VERSION` bump when it needs it). Ethan's Apology (ETH-109) is one more `ARTIFACTS` entry with `weight: 0`.

### The cache (where artifacts are found)
- **What it is:** a **marker feature plus a normal floor item plus a monster group**, all existing mechanics. `feature.cache` ("Guarded cache", glyph a bold `&` in the treasure gold color, `states: { guarded, open }` with `open` a dim `&`, so the map and tests show it) in `src/content/features.ts`. The artifact sits on the cache's tile as an ordinary floor item, picked up by the normal pickup rules. The feature carries no behavior of its own: a new entity feature part `{ kind: 'cache', open: boolean }` (like `fountain`'s part), set to `open` when the item is taken (`itemPicked` handler in the items domain; otherwise purely cosmetic). The build confirms a feature and an item may share a tile (a fountain tile never holds items today); if not, the marker takes the adjacent free tile and the Codex line says "beside the cache".
- **How it is guarded:** `gen.caches` (after `gen.loot` and `gen.monsters` in the shipped floor types) picks a floor room that is neither the arrival room nor the stairs-down room, places the marker on a random free tile in it, then places a **guard group** in that room: the same threat-budget encounter builder `gen.monsters` uses for room encounters, at `CACHE_GUARD_BUDGET_MUL` (provisional 1.5) times the floor's room budget, from the floor's danger band, with `risk.budgetMul` applied. If `gen.monsters` doesn't export its encounter builder, the build first factors it out in its own commit (refactor on green). No new monster behavior: they stand in the room like any room encounter and fight when the party is seen. Later, ETH-? sleeping monsters (M5) can put the group to sleep; no hook is needed now.
- **Frequency and floors:** one cache holds one artifact, at most one per floor and about 1 in 2 runs overall, on floors 2 to 6 through each artifact's `minDepth` and `maxDepth` (provisional, tuned in the capstone).
- **Separate RNG stream (T0):** cache existence and floor come from `artifactFloor` (the seed alone); the room, tile and guard group draw from `Rng.seeded(seed, 'items/cache/' + floorId)`, never the layout or loot streams. The step adds entities only on floors with a cache, so with `gen.caches` absent or `ARTIFACT_RUN_CHANCE` at 0, no byte of any floor or save changes.
- **The AI treats it as ordinary loot, on purpose.** There is no new explore target and no new rule: the baseline already explores every room (the guards are fought like any encounter), and picks up gear it sees by its normal pickup rule. *Treasure hunter* detours to the visible item as for any item, *Plunder* clears the floor, and *Delve* skips it (the tradeoff stays in the player's tactics). It never reads the feature kind or the item's artifact field when deciding, so the unidentified artifact is weighed like any unidentified gear (`hiddenGearMargin`). Question 1 below asks whether to change this.
- **Text:**
  - Map tooltip: "Guarded cache: something valuable is stashed here, and something is guarding it." (no mention of an artifact in the tile tooltip.)
  - Codex: a `feature.cache` entry (the feature renderer already exists; discovered when the cache is seen, via the existing feature-sighting probe the build confirms) saying "Every cache holds one named artifact and a pack set to guard it."
  - Log: a Discovery line the first time a cache is seen on a floor ("Mira spots a guarded cache."), a normal pickup line when the item is taken, and the identification line when it is identified ("Mira's hatchet is Emberbrand!"). Combat lines are the guards' usual ones.

### Codex
- **Affixes:** renderer `src/ui/codex/renderers/affix.tsx`, label "Affixes", order right after Enchantments, grouped "Prefixes" and "Suffixes": applies to, effect per point, roll range by depth tier, worth per point, hint. Discovered through `itemIdentified` and `equipped` events with `affixes` ids (`discoveriesOf`, `seen` / `used` marks beside the enchantment ones in `src/sim/items/index.ts`).
- **Artifacts:** renderer `artifact.tsx`, label "Artifacts": base item, fixed stats and triggers (shared helpers with the enchantment renderer: move `effectSummary` and `triggerSummary` to a shared file), flavor, depth range. Undiscovered: its hint ("Something famous is said to lie in the Delve."). Discovered when identified.
- Both kinds are added to `probesByKind` in `test/ui/codex.test.tsx` so no entry can stay stuck at `???`.

### AI value
- `unitValue` runs every property's `value`, so affixes and artifacts affect pickup, drop-first and sale priority (once identified; unidentified gear counts at the def's base value, as now).
- `compareGear` and `weighTotals` weigh any affix whose changed stats are in `WEIGHED_STATS`. All starter modifier affixes are chosen from those stats.
- **Worth tiebreak (Nate: yes):** trigger-only affixes (of Embers, of Gashing) change no weighed stat, so by stats they are no upgrade. In `act.equip_upgrade`, when the stat weighing ties within `GEAR_VALUE_EPSILON` and both items are identified, the higher `unitValue` wins; the trace line names the parts ("Emberbrand over Iron hatchet: worth 190 vs 30"). Balance-affecting (decisions change), so it is covered by T0 and the smoke run, and falls back to a follow-up idea if it grows beyond one small function.
- Hidden gear is still gated by `hiddenGearMargin` only: nothing here lets the AI see an unidentified item's affixes.

### T0 identity plan
- T0 run: `affixChance: 0` on `gen.loot` (temporary local edit, not committed), `gen.caches` omitted from the floor types, the worth tiebreak switched off, then `npm run sim -- --seeds 20 --compare origin/main`: expect **0 hash diffs**. The new affix defs sit in the pool but nothing rolls them, and the specials' pool is untouched, so no draw moves. A diff means a stream was shared by accident: find it first.
- Then restore the shipped values and run a **smoke run** (`npm run sim -- --seeds 20`): runs finish, invariants pass, no exceptions, and a one-off count across the seeds shows at least one affixed item and one cache seen. No T1+ numbers: the M5 capstone (ETH-166) owns balance; the new tunables go in that item's handoff note: `AFFIX_FLOOR_CHANCE`, `AFFIX_SECOND_DEPTH`, the affix tiers and weights, `ARTIFACT_RUN_CHANCE`, `ARTIFACT_FLOOR_CHANCE`, `CACHE_GUARD_BUDGET_MUL`.

### Files expected to touch
- Content: `src/content/affixes.ts` (new), `artifacts.ts` (new), `features.ts` (`feature.cache`), `registries.ts`, `index.ts`, `floors.ts` (`gen.caches` in the shipped floor types, `affixChance` stays the step default).
- Sim: `src/sim/items/instance.ts` (`affixes`, `artifact`), `affixes.ts` (new: `PROP_AFFIXES`, `rollAffixes`, `LootQuality`, `bundleKeys`), `artifact.ts` (new: `PROP_ARTIFACT`, `makeArtifact`, `artifactFloor`, `cacheArtifactFor`, `rollArtifact`), `caches.ts` (new: `gen.caches`, cache part handling), `properties.ts` (register both, `replace` in `ItemNamePart`, problems), `name.ts` (suffix join and `replace`), `loot.ts` (affix roll call, `armedGear`), `hiddenValue.ts`, `identify.ts`, `enchant.ts` (`itemStateNote`), `index.ts` (event fields, `discoveriesOf`, pickup handler for the cache part), `equipment.ts` and `gearValue.ts` (tiebreak), `src/sim/gen/types.ts` and `generate.ts` (`FloorDraft.seed`), `src/sim/combat/monsters.ts` (export the encounter builder if needed), entity feature-part type, serialization schema and snapshot for the `cache` part.
- UI: `src/ui/codex/renderers/affix.tsx`, `artifact.tsx` (new), the shared effect-text helper, map glyph for `feature.cache` (`docs/VISUAL-DESIGN.md` glyph table updated), `src/ui/logText.ts`.
- Docs: `docs/ARCHITECTURE.md` (Item properties: `affixes` and `artifact` kinds, name `replace`, the cache), `docs/VISUAL-DESIGN.md` (cache glyph), this item and `backlog/INDEX.md`.
- `STATE_VERSION`: no bump planned (new optional item fields and a new feature-part kind appear only in new runs, and no existing save contains them); the build confirms against the serialize schema and bumps with a migration if the schema rejects an unknown part kind on load of older data.

### Tests
- `test/sim/affixes.test.ts`: tier ranges by depth; rolls are seeded and deterministic; at most one prefix and one suffix; no overlap with another affix, a special enchantment or the base enchantment's stat (property test over every def and depth); cursed gear rolls none; `LootQuality` better quality gives two affixes and a higher roll within the tier cap; item names, including both special and affix and the "of A and B" join; save/load and `canStack`.
- `test/sim/artifacts.test.ts`: `artifactFloor` and `cacheArtifactFor` are pure (same result in any generation order); at most one cache per floor and one placement per artifact across 100 seeds; `makeArtifact` passes `propertyProblems`; never stacks; the bundle shows in `getStat` under the artifact label, in `compareGear`, `unitValue` (identified only) and `itemName` (`replace`, hidden until identified); round-trips a save; `rollArtifact` skips reserved and claimed.
- `test/sim/caches.test.ts` (hand-built map): `gen.caches` places the marker and item in a non-start non-stairs room with a guard group at the multiplied budget; no cache when no room qualifies; with `ARTIFACT_RUN_CHANCE` 0 the generated floor is byte-identical to one without the step; the loot and layout streams are untouched; the marker flips to `open` on pickup; a run with a cache reaches its pickup under the baseline (fixed seed).
- `test/sim/identifySecrecy.test.ts` extended: affixed gear, an artifact and plain gear look identical (flag, name, `stateNote`, events), and the baseline's equip and pickup choices are identical when only the hidden affixes or artifact differ. `enchantIdentify.test.ts` mutation test also mutates `affixes` and `artifact` on `identified: false` items.
- `test/ui/codex.test.tsx`: affix, artifact and `feature.cache` discoverability; `test/ui/logText.test.ts`: the non-spoiling sweep with `affixes` and `artifact` in unidentified events (no Codex link, no real name, no highlight, no discovery); `test/content/`: affix tiers valid and every affix fits at least one loot gear def, every artifact's base and fixed parts fit; content reachability (ETH-143) knows `gen.caches` can place each `weight > 0` artifact and `gen.loot` can roll each `weight > 0` affix.

### ARCHITECTURE §11.6 guard extensions
- **ItemPropertyKind canonical value:** `prop.affixes` (`[]`, `{}`, `[{ id: '', roll: 0 }]`) and `prop.artifact` (`''`, a non-`artifact.` string, `false`) added to `CANONICAL_REJECTED` in `test/sim/itemProperties.test.ts`.
- **AI indistinguishability:** the mutation test above.
- **Secret-bearing events and logs:** `affixes` and `artifact` through `describeEvent`, `highlightWhen`, `discoveriesOf`, `CHRONICLE_TRACKER`.
- **Identified-flag secrecy:** the `identified: false` rule covers affixed items rolled in `gen.loot` and `makeArtifact` (artifacts in the sweep that rolls every def and depth).
- **Codex discoverability:** `affix` and `artifact` in `probesByKind`.
- **`{ min?, max? }` ranges:** an affix tier's `min..max` is required on both ends and `1 <= min <= max`, not a configurable optional range, so `clampRange` does not apply; the schema refine and a unit test cover `min > max`. `gen.caches` params are scalar. No new `Effect` kinds.

## Decisions (Nate, 2026-12-08)
1. **Affixes are a separate system**, not special enchantments renamed or reused. The five specials, their Smithy stamps and Cursed Hoards are untouched. An item can carry both, with the overlap rule above.
2. **Artifacts sit in guarded caches** (marker feature, floor item, placed guard group), not scattered on the floor. The drop hook stays for ETH-052 (`rollArtifact`, `LootQuality`).
3. **Worth tiebreak: yes.** A higher identified worth wins an equip tie when stats can't separate two items.
4. **All six starter artifacts**, hidden until identified like other gear.

5. **Cache AI (Nate):** no baseline pull toward a cache. *Cautious* and *Delve* steer around a seen cache's room: its unexplored ground stops counting as frontier and its tiles cost extra to path through, unless nothing else is left to explore and the stairs down are unknown (then it is the only way on and they go through). Built as the `avoidCache` stance param plus a frontier filter and path penalty, not a rule row (a row would pre-empt the baseline's heal and equip errands). The explore action credits the stance (`Resolved.option`), so the trace reads "Cautious: avoiding the guarded cache; ..." and the hit count rises. The AI reads only the visible cache marker and room, never the artifact; the §11.6 guards cover it.
