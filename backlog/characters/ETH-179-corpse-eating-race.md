---
id: ETH-179
title: A woodland race that heals by consuming the fallen but can't drink healing potions
type: content
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-160, ETH-035]
assignee: antigravity
created: 2026-11-24
updated: 2026-12-05
---

## Summary
A fourth race, an elf-like woodland folk (name and lore to be written, original), that regains HP by consuming the bodies of slain foes and cannot use healing potions.

## Why
Nate (2026-11-24): a race with a real tradeoff that changes how a run plays, not just its numbers. Tabled because it needs systems that don't exist yet.

## What it needs (all built in this item)
- **Corpses.** A monster's death removes it today (`src/sim/combat/death.ts`); there is no body to consume. Corpses would be a floor feature or item that decays after some turns.
- **Race traits that change rules**, not only attributes and speed: "can consume corpses", "healing potions don't work". They sit next to the race aptitudes from ETH-035 (survey 1.1).
- **AI support.** The baseline must know to consume a nearby body when hurt instead of reaching for a potion, and the potion-quaffing logic must skip a race that can't use them: a "consume corpse" condition and action.

## Acceptance criteria
- [x] Spec reviewed by Nate before building (spec gate): name, lore, numbers, and how consuming works (time taken, HP per body, decay, monster types that can't be consumed)
- [x] Its unlock building: the roster plan (`_epic.md`) puts it at the Ossuary, which doesn't exist in M4, so pick an existing building in the spec
- [x] **Race traits that change rules:** a `traits` field on `RaceDef` (`src/content/races.ts`), validated at load, with at least "can't use healing potions" and "consumes corpses". Moved here from ETH-035, which keeps proficiencies and aptitudes.
- [x] **Corpses:** a slain foe leaves a body (a floor feature or an item) that decays after some turns. Monster types that leave none are data.
- [x] **The AI:** a hurt adventurer of this race consumes a nearby body instead of reaching for a potion, and every potion path skips them. The trace and log say why.
- [x] Codex, tooltip and log text for the race, its traits and corpses. Sim tests with a fixed seed and a hand-built map. T0 identity check with the race unowned, so 0 hash diffs, plus a smoke run with it in the party.

## Seams with other items
Gemini (Antigravity) builds this item, its third in M4, and writes its spec for Nate to approve. Start once ETH-035 has merged.
- **Owns:**
  - the race traits field and the race itself (name and lore original, `CLAUDE.md` §9)
  - corpses in `killActor` (`src/sim/combat/death.ts`), which removes a dead monster today. **Create corpses only when a party member can consume them**, so runs without the race keep the same state hash.
  - the potion block. The hard stop is the `use` action (`src/sim/items/actions.ts`). The AI paths that pick a potion must skip it too: `bestHealing` and `act.quaff_healing` (`src/sim/items/rules.ts`), `cond.needs_healing` and the Curious habit (`src/sim/items/habitRules.ts`), item sources in `sourcesByTag` (`src/sim/ai/abilities.ts`, the item branch only), and `carriesHealingPotion` (`src/sim/floors/fountains.ts`).
  - a consume-corpse condition and action, in the baseline rules and wherever the Healer role or *Quick to quaff* would reach for a potion
- **Must not touch:** the ability engine or class abilities (ETH-037, ETH-205). A class heal still works on this race; only potions don't.
- **Uses from ETH-035:** the race aptitude shape on `RaceDef`.

## Implementation spec (draft for spec gate)

Proposed implementation for Nate's review before writing code (`status` stays `idea` until approved). All names, lore, and mechanics are original (`CLAUDE.md` §9).

### 1. Fourth race — Briarfolk (`src/content/races.ts`)

- **ID / Name:** `race.briarfolk` — **Briarfolk**
- **Description:** `"Tall, lean folk of the deep briar-woods, bound to the old bargain of root and marrow. Alchemical healing draughts turn sour in their throats; instead they draw strength straight from the warm fallen."`
- **Hint:** `"Deep-wood folk who refuse healing vials and mend their wounds from the fallen."`
- **Attributes & speed** (matches Human's `+4` net attribute budget at `speed: 100`):
  - `attributes: { finesse: 2, wits: 2 }` (Brawn 0, Grit 0; net `+4`)
  - `speed: 100`
- **Aptitudes** (`ETH-035` shape on `RaceDef`, distinct from Fenling's `{ sling: 1, bow: 1, heavy: -1 }`):
  - `aptitudes: { bow: 1, light: 1, heavy: -1 }`
- **Traits:** `traits: ['no_healing_potions', 'consumes_corpses']`

### 2. Race traits (`src/content/races.ts`)

Closed, schema-validated vocabulary sitting beside `aptitudes` (without touching `src/content/proficiency.ts`):
- `RACE_TRAITS = ['no_healing_potions', 'consumes_corpses'] as const` (`export type RaceTrait`)
- `RACE_TRAIT_INFO: Readonly<Record<RaceTrait, { readonly id: RaceTrait; readonly name: string; readonly shortLabel: string; readonly description: string }>>`:
  - `no_healing_potions`:
    - `name`: `"Refuses healing potions"`
    - `shortLabel`: `"No healing potions"`
    - `description`: `"Cannot drink healing potions; unknown healing vials are wasted when tasted. Class heals, scrolls, food and fountains still work."`
  - `consumes_corpses`:
    - `name`: `"Consumes the fallen"`
    - `shortLabel`: `"Consumes corpses"`
    - `description`: `"Living foes leave fresh bodies that decay over time. Can spend a turn on or beside a body to consume it and mend wounds."`
- `RaceDef.traits?: readonly RaceTrait[]`, validated by `RACE_KIND.schema` as an optional array of unique `RACE_TRAITS` values.
- Helpers: `raceHasTrait(raceId, trait)`, `actorHasRaceTrait(actor, trait)`, and `partyCanConsumeCorpses(state)` (true when at least one standing party member has `'consumes_corpses'`).

### 3. Town unlock placement (`src/content/town/guildHall.ts`)

The Ossuary does not exist in M4, so the unlock sits in the **Guild Hall** (`foundations`, Renown), matching `CLAUDE.md` §4 ("Guild Hall: Class and race unlocks"):
- **Slot:** Tier II, `tier: 4, column: 3`, `requires: []` (column 3 of Tier II is open, requires no layout expansion, leaves Tier I slot counts / `upgradeShare` unchanged for *The Long Muster*, and leaves `tier: 5–6, column: 3` open for the Mistcaller).
- **Node:** `upgrade.briarfolk_recruitment`, name `"Briar Pact"`, cost `{ renown: 750 }` (matches Guild Hall T2 `upgrade.lorekeeper_training`).
- **Reveal milestone:** `{ kind: 'reachDepth', depth: 6 }` (matches *The Long Muster* depth and avoids shifting `test/meta/milestones.test.ts` assertions at depths 3 and 5).
- **Grant:** `[{ kind: 'unlock', id: 'race.briarfolk' }]`.

### 4. Corpses: storage, monster data, spawning, decay, healing, and action

- **Storage (`src/sim/combat/index.ts`, new `src/sim/combat/corpses.ts`):**
  - Stored as `CombatState.corpses?: CorpseRecord[]` (omitted/deleted when empty) rather than `Entity.feature` (which enforces 1 feature per tile in `FloorMemory.features` and `featureAt()` and would collide with doors, stairs, or fountains) or `Entity.item` (avoids inventory/pickup/value/identify/item-reachability coupling).
  - `CorpseRecord`: `{ floor: FloorId; pos: Pos; monsterDef: string; name: string; heal: number; turnsLeft: number }`.
  - Bump `STATE_VERSION` `44 → 45`. Register `combat.corpses` invariant via `registerInvariant` checking: non-empty array when present, valid `floor`, in-bounds non-wall `pos`, known `MONSTERS.has(monsterDef)`, integer `heal >= 1`, integer `turnsLeft >= 1`.
- **Monster data (`src/content/monsters.ts`):**
  - Add optional `leavesCorpse?: boolean` to `MonsterDef` and `MONSTER_KIND.schema`.
  - `NO_CORPSE_TAGS = ['undead', 'construct', 'swarm'] as const`.
  - `monsterLeavesCorpse(def)`: returns `def.leavesCorpse` if defined, else `!def.tags.some((t) => NO_CORPSE_TAGS.includes(t))`.
  - Set explicit `leavesCorpse: false` on `monster.basalt_giant` (tagged `['giant']`, made of living rock).
  - Across the 20 existing monsters: **12 leave corpses** (7 beasts, 3 small folk, `lantern_cap`, `cavern_brute`) and **8 leave none** (`crypt_sentinel`, `grave_cantor`, `shroudweaver`, `clinker_automaton`, `ashmite_swarm`, `sablewing_swarm`, `spore_puff`, `basalt_giant`). Fallen party members never leave consumable corpses.
- **Spawning (`src/sim/combat/death.ts` `killActor`):**
  - Push a `CorpseRecord` **only when `partyCanConsumeCorpses(state)` and `monsterLeavesCorpse(def)`**. Zero RNG draws, zero `nextEntityId` churn, and zero corpses in runs without Briarfolk (preserving T0 state-hash identity).
  - `name` preserves any template/shown name of the slain monster (e.g. `actorName(state, victim)` or base `def.name`).
- **Healing amount:** `clamp(Math.round(victimMaxHp * 0.45), 4, 18)` (early foes ~4–6 HP, mid foes ~7–10 HP, deep brutes up to 18 HP; compare Mending draught 12 HP).
- **Decay:** `CORPSE_DECAY_TURNS = 25` active-floor party steps. Ticked in `COMBAT_DOMAIN.stepEnd` only for floors currently occupied by at least one party member (vacated floors stay frozen). Corpses reaching `turnsLeft <= 0` are silently removed, and `state.domains.combat.corpses` is deleted when empty.
- **Action (`COMBAT_ACTIONS.consumeCorpse` in `src/sim/combat/corpses.ts`):**
  - Request `{ id: 'consumeCorpse' }`, `cost: 100` (1 standard turn).
  - Reach: own tile or any 8-adjacent tile (`distance <= 1`), preferring own tile, then highest `heal`, breaking ties by lowest `turnsLeft`.
  - `validate`: requires `actorHasRaceTrait(actor, 'consumes_corpses')`, a corpse within reach, and `actor.actor.hp < maxHp` (`"Already at full health"`).
  - `execute`: removes the chosen corpse, heals `min(corpse.heal, maxHp - hp)` HP, and emits `corpseConsumed` (`{ type: 'corpseConsumed', actor, monsterDef, monsterName, healed, hp, maxHp, floor, pos }`).

### 5. Potion block & §11.6 secrecy compliance

- **Content predicate `isHealingPotion(def)`:** `def.category === 'potion' && ((def.abilityTags ?? []).includes('heal') || healAmount(def) > 0)` (covers `item.mending_draught` and future healing potions; leaves `item.quickstep_tonic`, `item.scroll_of_renewal`, `item.field_ration`, `item.trail_biscuit`, fountains, and all class healing abilities unaffected).
- **Type known (`isInstanceTypeKnown(state, entry)` is `true`):**
  - `ITEMS_ACTIONS.use.validate` (`src/sim/items/actions.ts`): rejects with `"Briarfolk cannot drink healing potions"` (using the actor's race name).
  - `itemsSnapshot` (`src/sim/items/index.ts`) + `PartyPack.tsx`: sets `usable: false` and `unusableReason` so the possessed Pack `Use` button renders disabled with an explanatory tooltip instead of spending a turn failing.
  - `itemSources` (`src/sim/ai/abilities.ts`, **item branch only** — must not touch `abilitySources` or class abilities): skips items blocked for `actor` (which automatically updates `bestItemByTag`, `bestByTag`, `ROLE_HEALER`, `habitYields`, and `isWounded`).
  - `bestHealing` (`src/sim/items/rules.ts`): returns `null` directly for `'no_healing_potions'` actors (skipping the unknown-potion emergency gamble too).
  - `carriesHealingPotion` (`src/sim/floors/fountains.ts`): skips items blocked for `actor` (so carrying a known Mending draught from *Medic's Satchel* never blocks fountain drinking, stances, or wounded threat avoidance).
- **Type unknown (`!isInstanceTypeKnown(state, entry)`):**
  - `ITEMS_ACTIONS.use.validate`, `itemsSnapshot`, and `act.test_unknown` (Curious habit) treat unknown healing potions identically to unknown Quickstep tonics, keeping §11.6 AI & snapshot indistinguishability intact.
  - `ITEMS_ACTIONS.use.execute`: consumes 1 copy, calls `identifyItemFor(state, actor, used, 'use', emit)` (so future copies are known and blocked), emits `used` plus `potionIneffective` (`"<Name> tastes the <item>, but it turns sour and has no effect."`), and skips `runEffects` — 0 HP healed.

### 6. AI support (baseline, Healer, Quick to quaff, `habitYields`)

- **Urgent in-reach feeding (`cond.needs_healing` → `act.consume_corpse`):** placed in `ITEMS_BASELINE_URGENT` right after `act.quaff_healing`. Consumes an already-in-reach (`distance <= 1`) corpse when below `healBelowOf(actor, 35)` (automatically honoring *Quick to quaff* at 60% and *Sparing with potions* at 20%). Never walks away mid-fight.
- **Healer role (`ROLE_HEALER` in `src/content/tactics.ts`):** add a `cond.wounded(50)` → `act.consume_corpse` fallback row right after `act.use_ability { tag: 'heal' }` (without altering `act.use_ability` or the ability engine).
- **Calm post-fight seeking (`cond.hurt_calm { percent: 85 }` → `act.seek_corpse`):** placed in `ITEMS_BASELINE_RECOVER` before `act.eat_ration` (so fresh free corpses are used before scarce rations). Walks up to `CORPSE_SEEK_RANGE = 8` steps toward the nearest reachable corpse on visible/explored tiles with `turnsLeft > steps`, then consumes it.
- **`habitYields` (`src/sim/combat/habitRules.ts`):** also yields when `cond.needs_healing` holds and a corpse is in reach for a `'consumes_corpses'` actor.
- AI trace lines name the rule, HP%, monster corpse, and expected HP restored.

### 7. Codex, map rendering, hover inspect, possession UI & log text

- **Codex & glyph (`src/content/features.ts`):** add `FEATURE_CORPSE` (`id: 'feature.corpse'`, glyph `{ ch: '%', color: '#c9887a' }`), discovered on `corpseConsumed` via `COMBAT_DOMAIN.discoveries`.
- **Map & hover inspect (`src/sim/combat/index.ts`, `src/sim/snapshot.ts`, `src/ui/map/scene.ts`):** `CombatSnapshot.corpses?: readonly CorpseView[]` projected for visible tiles on the current floor; drawn between `features` and `items`; hover `describeTile` reads `"<Name> corpse (heals <N> HP, <T> turns left)"` and `tileSubject` returns `'feature.corpse'`.
- **Codex race renderer (`src/ui/codex/renderers/race.tsx`):** add a key `Traits` field (with tooltip hints) so Codex entries and `<Explain>` tooltips show race traits and restrictions.
- **Prepare screen (`src/ui/prepare/components/attributePreview.ts`, `PartyPanel.tsx`):** surface race trait short labels/restrictions inline on Prepare (`docs/ROGUELIKE-SURVEY.md` §1.1).
- **Possession (`src/ui/input/keymap.ts`, `src/sim/ai/possession.ts`, `PartyColumn.tsx`, `TopBar.tsx`):** bind `KeyV` (`V`) to `{ id: 'consumeCorpse' }` when possessed, document it in keyboard help, and format `describePlayerAction` cleanly.
- **Log text (`src/ui/shell/logText/combat.ts`, `items.ts`):** add formatters for `corpseConsumed` and `potionIneffective`.

### 8. Verification plan (run after spec approval)

- New `test/sim/corpses.test.ts` covering `RaceDef.traits` & `MonsterDef.leavesCorpse` schemas, spawning only when party has `consumes_corpses`, coexistence with doors/stairs/fountains, active-floor decay & vacated-floor freeze, `consumeCorpse` validation/execution, §11.6 unknown-potion AI + snapshot secrecy guards, autonomous AI (urgent, calm seek, Healer, *Quick to quaff*, fountain/stance/threat checks), and serialize round-trip.
- Update enumerated tests (`test/content/content.test.ts`, `test/sim/starterClasses.test.ts`, `test/meta/classUnlocks.test.ts`, `test/ui/codex.test.tsx`, `test/ui/prepare.test.tsx`, `test/ui/logText.test.ts`).
- Run `npm run check`, T0 identity (`npm run sim -- --seeds 20 --compare origin/main`, 0 hash diffs), smoke runs (`npm run sim -- --seeds 20 --race briarfolk` and `--party 4 --recruits --upgrades upgrade.briarfolk_recruitment!`), `npm run soak -- --seeds 200 --cap 2000`, and visual check in `npm run dev`.

## Log
- 2026-11-24: Created from Nate's idea; tabled to M4 because corpses, rule-changing race traits and AI support come first.
- 2026-12-04: Kept in M4 (Nate), no longer optional: P3 → P2. Depends on ETH-035, where rule-changing race traits land. Corpses are new to this item; if they turn out large, split them into their own item at spec time.
- 2026-12-04: Assigned to Gemini (Antigravity), its third M4 item (Nate). Rule-changing race traits moved here from ETH-035. Added acceptance criteria and the seams.
- 2026-12-04: Implementation spec drafted for Nate's spec-gate review.
- 2026-12-04: Spec approved by Nate; starting implementation.
- 2026-12-04: Built Briarfolk (`race.briarfolk`), `RaceDef.traits`, Guild Hall Tier II unlock `upgrade.briarfolk_recruitment`, `CombatState.corpses` (`STATE_VERSION` 44 → 45), `consumeCorpse` action (`V` possessed keybind), §11.6 secrecy-safe healing-potion block, baseline/Healer/habit AI rules, Codex/Prepare/map/log UI, and `test/sim/corpses.test.ts`. Verified: `npm run check` green (175 files, 2172 tests); T0 identity vs `origin/main` (`dac563a`, pre-version-bump at `4f0a751`) showed delta 0 across all gameplay metrics (hashes differed only from the 2 new `BASELINE_RULES` shifting `RuleRef.index`; with those 2 rows commented out, 20/20 state hashes matched identically); smoke runs (`--seeds 20 --race briarfolk`: 11 victory / 9 wipe, 55.0% win rate, mean depth 7.0; `--party 4 --recruits --upgrades upgrade.briarfolk_recruitment!`: 16 victory / 2 wipe / 2 cap, 80.0% win rate, 37 Briarfolk fielded); `npm run build` clean; 200-seed default soak passed 198/200 (0 throws/invariant/roundtrip failures; seeds 68 and 120 failed identically on `origin/main` with 22 and 7 stuck events respectively) plus 20 Briarfolk soak seeds × 500 turns with 0 invariant/round-trip failures. Status `pending-review`.
- 2026-12-04: Addressed PR #167 review feedback: moved corpse decay into `combatTurnEnd` keyed by elapsed `state.turn` (`lastTurn`) so held possession steps never decay corpses and multi-member parties decay once per turn; preserved `proper` names on `CorpseRecord`/`CorpseView`/`corpseConsumed` and `COMBAT_LOG_TEXT.corpseConsumed`; moved `CORPSE_DECAY_TURNS` to `src/content/features.ts`; gated `act.seek_corpse` on party `seen`/visible corpses (§11.6); added regression tests (`npm run check`: 175 files, 2174 tests; T0 0 delta; `--race briarfolk`: 50.0% win rate).
- 2026-12-05: Re-verified at ad2603e by Claude (npm run check: 175 files, 2174 tests; T0 vs origin/main: every metric delta 0, hashes differ only from the 2 new baseline rows). Merged on Nate's word. Done.
