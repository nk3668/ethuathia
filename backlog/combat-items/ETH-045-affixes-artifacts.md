---
id: ETH-045
title: Light affixes and named artifacts
type: feature
status: in-progress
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
- [ ] Affixes are data (bundles), each with a value range
- [ ] Magic items roll 1–2 affixes; names reflect them
- [ ] Artifacts are unique per run and have Codex entries
- [ ] The AI's item value score accounts for affixes

## Notes
- None yet.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-19: Added ETH-118 (item properties) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: wave 1.
- 2026-12-08: Started (in-progress). Spec written below; waiting on Nate's answers to the Questions before building.

## Spec

### What already exists (read this first)
`ENCHANTMENTS` (`src/content/enchantments.ts`, ETH-044) already holds **special enchantments**: bundle per rank, `prefix` / `suffix`, `appliesTo`, `weight`, `minDepth` / `maxDepth`, `minLevel..maxLevel` (the value range), `valuePerLevel`, rolled onto an item as `enchantments: [{ id, level }]` (`prop.enchantments`) with name parts, hidden-until-identified, Codex renderer, stacking and value already working. Floor loot rolls at most one (12% rising to 25%). That is an affix system in all but name. So ETH-045 does **not** add a parallel `affixes` field (the ETH-118 / ARCHITECTURE "planned kind" predates ETH-044). It builds on it; see Question 1 for the alternative.

### Affix data model (default: affixes are the special enchantments)
- An **affix** is an `EnchantmentDef` with `kind: 'special'`. Its **value range** is `minLevel..maxLevel` ranks of the one-rank `bundle` (modifiers scale linearly, triggers fire at `potency = rank`), exactly as now. Its slot is **prefix** if it has `prefix`, **suffix** if it has `suffix` (the schema allows both; the build forbids both on a new affix, so slot is unambiguous).
- Add optional `tier` fields to `EnchantmentDef` only where needed: reuse `minDepth` / `maxDepth` for depth bands and add `rankDepth?: number` (depth from which the top rank can roll; today hard-coded in `loot.ts` as depth 5). No other schema change. Strict schema and `defShape('enchant')` stay.
- **Pool growth (content only):** about 8 new affixes using stats in `WEIGHED_STATS` (armor, evasion, accuracy, damage, hp, mp) or triggers on statuses and effects that already exist, so the baseline's `gearValue` can weigh them and nothing needs a new mechanic. Working list (final numbers at build): *Brutal* (weapon, +1 Damage), *Stalwart* (armor, +1 Armor on shields and body armor), *Hardy* (armor and jewelry, +3 Max HP), *Mystic* (jewelry and staff, +2 Max MP), *of Embers* (weapon, on hit burns 3 turns, `status.burning`), *of Gashing* (weapon, on hit bleeds, `status.bleeding`), *Thorned* (armor, `trigger.struck` damages the attacker if the trigger system allows `to: other` there; otherwise dropped), *of Vigor* (jewelry, regen 1 HP via a `heal` trigger on hit or a Max HP bundle). New affixes enter with `weight` set so they are on in play, but T0 runs with them at `weight: 0` (see T0 plan).
- **Tiers by depth:** two bands, no new field: shallow affixes (`maxDepth` 4 or open) and deep ones (`minDepth` 4+). Higher ranks gate on `rankDepth`.

### Roll rules
- **Magic item** = a gear item that carries at least one affix (`enchantments` non-empty). Plain `+N`, blessed and cursed items are not "magic" for this item's purposes (they stay as ETH-044 made them).
- New function `rollAffixes(def, depth, rng, quality)` in `src/sim/items/loot.ts` (or a new `src/sim/items/affixes.ts` if loot.ts passes ~400 lines), drawing only from the loot stream:
  - `quality = { count: 1 | 2, chance, rankBonus?, artifactChance? }` is a `LootQuality`. `rollItemProperties(def, depth, rng, risk, quality?)` gets an optional fifth parameter. With `quality` absent (all floor loot today), the code path and the **number and order of draws are exactly today's**, so floor loot is T0-identical.
  - Two affixes: one prefix and one suffix, distinct ids, both eligible for the def at the depth, never two with the same stat (a `stat` key derived from the first modifier / trigger kind; at most one per stat). A def with only one eligible slot gets one.
  - Cursed items roll no affixes (a curse keeps its penalty simple); blessed items may.
- Floor loot keeps its current single-affix roll (12% to 25%). It does **not** get 2-affix rolls: that is what elites, mini-bosses and bosses add (ETH-052 and ETH-041 pass `quality = { count: 2, chance: 1, rankBonus: 1, artifactChance }`). Hook only: this item ships `LootQuality`, `rollLootItem(state, rng, depth, quality)` and a test that calls it with a better quality; it builds no elite, no mini-boss and no drop wiring.
- Armed Warbands (`risk.ts` `armedGear`) keeps stripping `enchantments`; unchanged.

### Naming
- `itemName` is unchanged for affixes: "Keen Arming sword of Draining", ranks as roman numerals above 1. With two affixes the order is prefix, base, suffix, after the `+N` and blessing parts (ETH-118 default).
- **Artifacts** show their own name instead: `ItemNamePart` gains optional `replace?: string`. When a visible part has `replace`, `itemName` returns that name alone ("Emberbrand"); the base type and every other part show in the tooltip. Hidden until identified (see below).

### Identification and secrecy (ETH-142)
- All gear already starts `identified: false`, whatever it rolled, so an affixed item, a plain item and an artifact are indistinguishable in the snapshot flag, the name (the base def's name, no parts), the `stateNote` text and every event. Affixes need nothing new for this.
- **Artifacts must not leak through their def.** An artifact is **not** a unique item def (a distinct def id on the floor or in a pickup event would tell the party it is special). It is an ordinary base def (`item.iron_hatchet`, ...) plus `artifact: 'artifact.x'` on the instance, `identified: false`. Nothing about the floor item, `itemSeen`, pickup or drop events, or the AI's choices changes until it is identified.
- `hasHiddenProperties` (identify.ts) adds `artifact`. `itemIdentified` / `equipped` events already carry `enchantments` ids for the Codex; they gain an optional `artifact` id (a secret-bearing field, covered below).
- Identification (Wits on pickup, wearing it, a Scroll of Identify) reveals the artifact and logs it: "Mira's hatchet is Emberbrand!" (a Discovery log line, highlighted). The party also keeps the usual blind-wear reveal; an artifact is never cursed, so wearing it blind is safe.
- `hiddenGearMargin` (hiddenValue.ts) stays def-and-depth-only. Artifacts are rare and never cursed, so they add nothing to the expected hidden value (documented in the file comment). Affix rolls are already in it via `specialEnchantmentsFor`; the new affixes join it automatically because it enumerates `ENCHANTMENTS` through that function. Its `meanLevel` uses the rank-5 constant: switch it to read `rankDepth` so the margin and the roll can't drift.

### Artifacts
- New content kind `artifact` (`src/content/artifacts.ts`, registry `ARTIFACTS`, ids `artifact.*`, listed in `CONTENT_KINDS` and `HINT_REQUIRED_KINDS`): `{ ...defShape('artifact') (name, description = flavor text, hint), base: item def id (gear), bundle: Bundle (fixed, hand-written), enchant?: number, enchantments?: { id, level }[] (fixed affixes), value: number (added worth), minDepth, maxDepth?, weight }`. Refs checked at load: `base` is a gear item, `enchantments` fit the base and rank range, the bundle refs resolve (`bundleRefs`).
- New item property `prop.artifact` (`src/sim/items/artifact.ts`): field `artifact?: string` on `ItemInstance`, schema `z.string()` that must be an `artifact.*` id (the invariant `items.properties` also checks the def matches `base`), `bundleParts` = the artifact's own `bundle`, credited to the artifact id with the artifact's name as label; `value` = `+def.value`; `name` = `{ replace: name }`; `hidden: (_v, known) => !known`; `stacks: 'never'`. Registered in `ITEM_PROPERTY_LIST` **first**, so its parts come with `enchant`, blessing and affixes in a stable order. `enchant` and `enchantments` are stored on the instance by `makeArtifact(def)` (not re-derived), so every existing path (value, stats, Codex ids, comparison) already handles them.
- **Starter set (6, original names; numbers provisional, tuned in the M5 capstone):**
  1. *Emberbrand* (`item.iron_hatchet`, depth 3+): +1 Damage, on hit burns 3 turns, +1 enchant. "Forged by someone in a hurry, and it shows."
  2. *Wardwall* (`item.round_shield`, depth 3+): +3 Armor, +10% Status Resistance.
  3. *Quietstep* (`item.soft_boots`, depth 2+): +3 Evasion, +1 Accuracy.
  4. *The Long Patience* (`item.ashwood_staff`, depth 4+): +6 Max MP, +1 Damage. "Every apprentice who carried it left it a little warmer."
  5. *Hollowgrace* (`item.hearthstone_amulet`, depth 3+): +8 Max HP, on being struck heals 1.
  6. *Carrion Crown* (`item.iron_cap`, depth 5+): +2 Armor, +2 Accuracy, a cursed-looking name that is not cursed.
  Each uses only stats and triggers that exist. The build verifies every base def exists in `starterItems.ts` / `kitItems.ts` and that nothing else needs a new mechanic.
- **Unique per run, order-independent.** Floors are generated lazily and "the order floors are reached in never changes what lies on them", so uniqueness cannot use a mutable "already placed" list. Each artifact's floor is a pure function of the run seed: `artifactFloor(seed, def)` draws from `Rng.seeded(seed, 'items/artifact/' + id)`: one per-run existence roll (`ARTIFACT_RUN_CHANCE`, provisional 0.5), then walks depths `minDepth..maxDepth` rolling `ARTIFACT_FLOOR_CHANCE` (provisional 0.25, rising with `weight`) and takes the first hit, else none. No state, no migration, same answer on any visit. A generation step `gen.artifacts` (after `gen.loot`, in the shipped floor types) places an artifact whose floor equals the draft's depth on a free tile, drawing from a **separate stream** (`Rng.seeded(seed, 'items/artifact/place/' + floor)`), never the loot stream, so ordinary loot on that floor is unchanged. Placement itself only needs the draft's depth and the run seed, which the step reads from `FloorDraft` (it gains `seed: number`, default 0 for tests).
- **Later (ETH-052 / ETH-041 / ETH-109):** a drop wants the same uniqueness. `rollArtifact(seed, rng, depth, claimed)` picks one the floor plan has not claimed (`artifactFloor` is not set to this floor's depth, and not in `state.domains.items.artifactsDropped`). **This item adds `artifactsDropped: string[]` to the items domain state only when ETH-052 needs it** (a `STATE_VERSION` bump with a migration), so this item leaves state untouched. The function and its test ship now with `claimed` as a parameter. Ethan's Apology (ETH-109) is one more `ARTIFACTS` entry with `weight: 0` (never floor-placed, dropped by its unique).
- **Codex:** a renderer for `ARTIFACTS` (order after Enchantments): base item, fixed stats and triggers (`bundleStatsText` and the enchantment renderer's trigger text, shared), depth range, flavor. Undiscovered shows its hint ("Something famous is said to lie in the Delve."). Discovered when identified: `itemIdentified` / `equipped` events with `artifact: id` mark it `seen` / `used` in `src/sim/items/index.ts` `discoveriesOf` (next to the enchantment marks). New affixes need no new renderer: they are `ENCHANTMENTS`. The Codex `probesByKind` in `test/ui/codex.test.tsx` gains `artifact` and the guard checks every artifact is discoverable.
- **Tooltips:** `itemStateNote` gets the artifact line when identified ("Artifact: <flavor>. Only one exists per run."); `gearStatsText` already shows each property part, so the artifact's bundle appears with its name as the label. Unidentified items keep the one generic note.
- **Logs:** one Discovery line at identification ("Mira's hatchet is Emberbrand!"); the existing "gains X" lines for affixes. No Combat log changes (a trigger's effect already logs).

### AI value score
- `unitValue` already runs every property's `value`, so affix value (`valuePerLevel × rank`) and the artifact's `value` enter pickup, drop-first and sale priority only once identified (unchanged secrecy rule: unidentified items count at the def's base value).
- `compareGear` and `weighTotals` weigh any affix whose changed stats are in `WEIGHED_STATS`; a trigger-only affix (Venomous, of Embers) changes no weighed stat, so the pair is not `mixed` and the item is simply **not an upgrade by stats**. To make trigger affixes count, add `valuePerLevel`-based **tiebreak**: in `act.equip_upgrade` when stats tie within `GEAR_VALUE_EPSILON`, an identified item with higher `unitValue` than the worn one wins. Small change in `src/sim/items/equipment.ts` and `gearValue.ts`; the trace line names the affixes ("Emberbrand over Iron hatchet: worth 190 vs 30"). **This changes baseline decisions, so it is balance-affecting and goes behind the T0 check** (it only fires on items with trigger affixes, which are the new content). If the build shows this is bigger than one small function, it becomes a follow-up idea instead (side work rule).
- Hidden gear stays gated by `hiddenGearMargin` exactly as ETH-142 designed; nothing here lets the AI see what an unidentified item holds.

### T0 identity plan
- New affixes registered with `weight: 0` in the T0 run (set by a temporary local edit, not committed), `gen.artifacts` omitted from the floor types (or `ARTIFACT_RUN_CHANCE` 0), and the tiebreak behind the same check, then `npm run sim -- --seeds 20 --compare origin/main`: expect **0 hash diffs**. A diff means a draw order moved: find it before going on.
- Then restore the shipped weights and the step, and run a **smoke run** (`npm run sim -- --seeds 20`) with them on, checking only that runs finish, nothing throws, invariants pass and at least one artifact and one two-affix item appear across the seeds (counted by a one-off script). No T1+ numbers: the M5 capstone (ETH-166) owns balance.
- New affix weights / rank gates and the artifact chances are listed as tunables in the ETH-166 handoff note in this file's Log.

### Files expected to touch
- `src/content/enchantments.ts` (new affixes, `rankDepth`), `src/content/artifacts.ts` (new), `src/content/registries.ts`, `src/content/index.ts`, `src/content/floors.ts` (add `gen.artifacts` to the floor types).
- `src/sim/items/instance.ts` (`artifact?: string`), `artifact.ts` (new: `PROP_ARTIFACT`, `makeArtifact`, `artifactFloor`, `GEN_ARTIFACTS`, `rollArtifact`), `properties.ts` (register, `replace` on `ItemNamePart`, problems), `name.ts`, `loot.ts` (`LootQuality`, `rollAffixes`), `hiddenValue.ts` (`rankDepth`), `identify.ts` (`hasHiddenProperties`), `enchant.ts` (`itemStateNote`), `index.ts` (event fields, `discoveriesOf`, the gen step registration), `equipment.ts` / `gearValue.ts` (tiebreak), `src/sim/gen/types.ts` and `generate.ts` (`FloorDraft.seed`).
- `src/ui/codex/renderers/artifact.tsx` (new), `src/ui/logText.ts` (artifact line and non-spoiling guard).
- `docs/ARCHITECTURE.md` (Item properties: artifact kind, name `replace`; Planned kinds line), `docs/DIFFICULTY_PHILOSOPHY.md` only to name the new tunables, `backlog/` item and `INDEX.md`.
- Add an `artifact` entry to the sim serialization: **no `STATE_VERSION` bump** (new optional field nothing present in old saves sets; no new state).

### Tests
- `test/sim/affixes.test.ts`: `rollAffixes` is seeded and deterministic; one prefix plus one suffix, never two of one slot or stat; cursed items roll none; `quality` absent leaves the draw count and results identical to a stored baseline for 200 rolls; rank gate by `rankDepth`; item names ("Keen Arming sword of Draining", roman ranks).
- `test/sim/artifacts.test.ts`: `artifactFloor` is a pure function of the seed (same answer in any visit order, in different generation orders of the floors); at most one placement per artifact per run across 100 seeds; the placed item is an ordinary base def with `identified: false`; `makeArtifact` passes `propertyProblems`; the artifact never stacks; its bundle shows in `getStat` with the artifact's label, in `compareGear`, `unitValue` (identified only) and `itemName` (`replace`, hidden until identified); save/load round-trips it; `rollArtifact` skips claimed ones; a hand-built better `LootQuality` yields two affixes and an artifact chance.
- `test/sim/identifySecrecy.test.ts` extended: gear with an artifact, with two affixes and plain gear look identical (flag, name, `stateNote`, events), and the baseline's equip choice is identical when only the hidden artifact or affixes change.
- `test/ui/codex.test.tsx`: artifact discoverability probe; `test/ui/logText.test.ts`: the non-spoiling sweep with `artifact` in an unidentified event gives no Codex link and no real name.
- `test/content/`: every artifact's base exists and fits, every fixed enchantment fits and is in range; content-reachability (ETH-143) knows `gen.artifacts` can place each artifact with `weight > 0`.

### ARCHITECTURE §11.6 guard extensions
- **ItemPropertyKind (canonical value):** `prop.artifact` registered in `CANONICAL_REJECTED` (`''`, a non-`artifact.` string, `false`) in `test/sim/itemProperties.test.ts`.
- **Secret-bearing events and logs:** `artifact` (and the existing `enchantments`) on unidentified events through `describeEvent`, `highlightWhen`, `discoveriesOf`, `CHRONICLE_TRACKER`: no `{ ref }`, no real name, no highlight, no discovery.
- **AI indistinguishability:** the `enchantIdentify.test.ts` mutation test also mutates `artifact` on `identified: false` items; `chooseRule` output must not change.
- **Codex discoverability:** new `artifact` kind in `probesByKind`.
- **Content kind and hints:** `artifact` in `CONTENT_KINDS` and `HINT_REQUIRED_KINDS`; the existing hint check covers it.
- **`{ min?, max? }` range configs:** none added (`gen.artifacts` params are scalar chances; if one gains a count range, it uses `clampRange` with the `{ max: 0 }` test).
- **`Effect['kind']` / `ItemPropertyKind` count guards:** no new `Effect` kinds are planned.

## Questions
1. **Build on special enchantments or add a separate `affixes` field?** The special enchantments already are affixes (prefix/suffix, depth, weight, rank range, hidden, Codex), so a parallel system would double the Codex pages, the secrecy surface and the `hiddenGearMargin` code.
   - (recommended) Reuse them: affixes are special enchantments, the pool grows by about 8, "magic" means 1-2 of them, and 045 adds 2-affix rolls, artifacts and the elite hook. The Codex keeps one "Enchantments" group; the in-game words "affix" and "enchantment" stay the same thing.
   - Separate kind `affix` and field `affixes`, leaving the 5 specials as "enchantments" (matches the ETH-118 note, but two overlapping systems, and the Smithy stamps and Cursed Hoards already use the old one).
   - Reuse, but rename "special enchantments" to "affixes" everywhere in the UI text and Codex.
2. **Where do artifacts come from in this item?** Elites and mini-bosses (the drop source in `CLAUDE.md` §6) don't exist until ETH-052.
   - (recommended) Ship a floor-placed artifact too (`gen.artifacts`, about 1 artifact in 2 runs, on floors 2 to 6), so they are playable and testable now and the M5 capstone can tune them; elites add a second source later.
   - Hook only: artifacts exist as data and `rollArtifact`, but nothing places them until ETH-052 (no gameplay effect from this item, T0 trivially 0 diffs).
   - Placed on a special floor feature (a "cache" container) instead of the open floor, so the party goes to it: needs a feature def and is more work (belongs with the vault and grave items).
3. **Do trigger-only affixes (Venomous, of Embers, Emberbrand) count in the AI's equip choice?** Today they change no weighed stat, so the baseline treats them as no upgrade and never equips them over plain gear.
   - (recommended) Add the small tiebreak above (higher identified worth wins when stats tie). The trace names it. Behavior change only for items with these affixes.
   - Leave it: the player can still equip them by possession and Tactics later; artifacts are mostly stat-based so they still win on stats.
   - Give trigger affixes a fixed stat equivalent in `BASE_GEAR_WEIGHTS` terms (e.g. 'on-hit poison = 1.5 damage'), authored per affix in data: more precise, more tuning numbers.
4. **How big and how deep is the starter artifact set, and may artifacts be unidentified-safe?** Artifacts are never cursed and show as ordinary gear until identified.
   - (recommended) The 6 above, one gear slot each (hatchet, shield, boots, staff, amulet, cap), all identified by the normal rules (hidden until identified); carrying one out sells for its worth in Trophies like any item.
   - A smaller set of 4 (drop Quietstep and Carrion Crown) so the M5 capstone has less to tune.
   - Make artifacts auto-identified on pickup (the party can see it is special): simpler and more rewarding, but it breaks the "every gear item looks alike" secrecy rule and lets the AI treat them differently.
