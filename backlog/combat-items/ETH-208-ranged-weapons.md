---
id: ETH-208
title: Ranged weapons - slings and bows in the main hand, and a shot the Back line uses from the first floor
type: feature
status: in-progress
priority: P1
milestone: M4
epic: combat-items
size: M
depends_on: [ETH-043, ETH-176, ETH-193]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
Adventurers can wield a ranged weapon (a sling, a shortbow, later more) in the main hand and shoot foes they can see from a distance. The Back line and Keep away ranges finally have something to do from the rear at level 1 on floor 1, before any ability or spell. Class kits give the Back-line classes one.

## Why
Nate (2026-12-04): "Backline on the first floor or level 1 need to have something to do from the rear if they don't have spells/abilities available!" Today adventurers fight only in melee: there are no bows, wands or thrown weapons, only throwing flasks (`src/content/kitItems.ts`), so the Back line range (ETH-193) has no attack. Class abilities (ETH-205, ETH-198) add a few ranged spells and shots, but they have cooldowns and MP; a ranged weapon is the basic attack that is always there. See `CLAUDE.md` §5.2 (Range).

## Decided (Nate, 2026-12-04)
- **Ranged weapons go in the main hand**, in place of a melee weapon (not a separate slot). Choosing a bow is a real trade: it is weaker up close, and a two-handed bow leaves no hand for a shield.
- **No ammunition.** Shots are unlimited.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): the base types and numbers, the up-close rule, the auto-equip rule and the kits. See the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html), "Ranged weapons").
- [ ] **Base types** in `GEAR_TYPES` / `GEAR_TYPE_INFO` (`src/content/itemTypes.ts`), both main hand and scaling with Finesse: a **sling** (one-handed, so a shield still fits; short range, weak) and a **shortbow** (two-handed: it also takes the off hand; longer range). "Two-handed" is a new gear-type flag that blocks the off hand, enforced by equipping and shown in the tooltips. Room for more (a crossbow, javelins) as content.
- [ ] **A shot action** using the same hit and damage rolls as melee (`hitChance`, `rollDamage`, armor). Line of fire is sight plus range, as monster bolts use (`canSee`, `src/sim/combat/roles.ts`). Deterministic with the sim RNG, and the same for a possessed adventurer.
- [ ] **Up close:** a ranged weapon still works against an adjacent foe, at a penalty set in the spec (default: a point-blank shot at −2 accuracy). Back line and Keep away step back first when they can. No weapon swapping in this item.
- [ ] **The AI shoots** with no per-weapon code: an adventurer wielding a ranged weapon shoots a foe in range, picked by their Focus. Back line, Keep away and Close support hold their distance and shoot. The trace and log say why ("Mira shoots the gloam rat (Back line)").
- [ ] **Auto-equip** (`compareGear`, `evaluateUpgrade`, `src/sim/items/equipment.ts`) never trades a ranged weapon for a melee one, or the reverse, on raw stats. It keeps the kind that fits the adventurer's Range pick (Back line and Keep away: ranged; Front line: melee; Close support and neutral: what they hold), and the trace explains it.
- [ ] **Kits:** the Back-line classes start with a ranged weapon (`ClassDef.kit`, ETH-176). The default to confirm in the spec: the **Lorekeeper** wields a sling instead of its staff (the staff's +2 MP moves to its trinket, so it keeps its MP), and the **Outrider** a shortbow instead of its knife. The Smithy's Tier-1 kit upgrades (ETH-188) get a ranged piece to match. Ranged weapons also appear in the dungeon from floor 1, so an off-class Back-line pick can arm itself.
- [ ] Party cards, the pack and the Prepare preview show a ranged weapon's range and that it is two-handed. Codex, tooltip and log text for the types, the two-handed rule and every new item.
- [ ] Sim tests with a fixed seed and a hand-built map: Back line shoots and holds distance, a point-blank shot takes the penalty, no shot through walls, a two-handed bow unequips the shield, and auto-equip keeps a bow on a Back-line adventurer. T0 identity check with the kits unchanged (new items unowned), so 0 hash diffs apart from any version bump; a 20-seed smoke run with the kits on, recording the class spread.

## Seams with other items
- **ETH-206** (ability bar and possessed casting) adds the possessed *Fire* command through its target picker, next to *Throw*. This item keeps the shot a normal `ActionRequest`.
- **ETH-035** (proficiencies) adds sling and bow proficiencies and aptitudes for the new types.
- **ETH-205:** the Outrider's *Aimed Shot* uses the equipped bow, so it builds on this item.
- **ETH-038** may move the Outrider's default range to Back line once it carries a bow.
- **ETH-037** abilities can name "uses the wielded weapon" for their damage; keep the shot's damage roll reusable.

## Spec (draft for Nate)

Written 2026-12-04 from the code on `main` (a90665b). Numbers use a Human at level 1 (every attribute +1) against floor-1 foes. Rolls: hit chance 0.7 + 0.05 × (accuracy − evasion), clamped 5–95%; damage 1–3 plus the `damage` stat, minus armor, at least 1; `damage` and `accuracy` are rounded to whole numbers in combat. A weapon's `scalesWith` attribute replaces Brawn in the damage formula: (attribute − 3) × 0.2. Accuracy is (Finesse − 5) × 0.3 plus gear.

> **Correction to the item and the design page.** The Ashwood staff has no MP: its bundle is Damage +1, Evasion +1. The Lorekeeper's MP comes from Wits, and its Hearthstone amulet (the trinket) already carries +2 MP. The "+2 MP" only appears when the Smithy's *Enchant* kit perk puts the staff at +1 (the Channeled base enchantment). So there is no MP to move: the Lorekeeper's level-1 MP (13) is unchanged by the swap. What it loses is that Smithy bonus (question 4).

### 1. Base types and numbers
New fields on `GearTypeInfo`: `range?: number` (tiles; its presence means "ranged weapon") and `twoHanded?: true`. Both new gear types are main hand and `scalesWith: 'finesse'`. Range belongs to the type; an item cannot change it. A shot is also limited by sight (8 by default; the Gloom Omen shortens it), so the effective range is min(range, sight).

| Item (def) | Type | Hands | Range | Damage | Accuracy | Weight | Value | Loot |
|---|---|---|---|---|---|---|---|---|
| Sling (`item.sling`) | sling | one | 4 | +1 | +1 | 1 | 12 | weight 1, from floor 1 |
| Shortbow (`item.shortbow`) | shortbow | two | 6 | +2 | 0 | 3 | 30 | weight 1, from floor 1 |
| Stitched sling (`item.stitched_sling`, Lorekeeper Tier-1) | sling | one | 4 | +2 | +1 | 1 | 35 | weight 0.3, from floor 3 |
| Recurve shortbow (`item.recurve_shortbow`, Outrider Tier-1) | shortbow | two | 6 | +3 | 0 | 3 | 50 | weight 0.3, from floor 3 |

Compared with the melee weapons at floor 1 (expected damage per swing against a gloam rat, evasion 1, armor 0; mean roll 2):

| Wielder | Weapon | Acc | Dmg | Hit | Per swing |
|---|---|---|---|---|---|
| Outrider (Finesse 15) | Skinning knife (today) | 4 | 3 | 85% | 4.25 |
| Outrider | Shortbow at range | 3 | 4 | 80% | 4.8 |
| Outrider | Shortbow point-blank (−2) | 1 | 4 | 70% | 4.2 |
| Lorekeeper (Finesse 9, Wits 13) | Ashwood staff (today, scales with Wits) | 1 | 3 | 70% | 3.5 |
| Lorekeeper | Sling at range | 2 | 2 | 75% | 3.0 |
| Lorekeeper | Sling point-blank | 0 | 2 | 65% | 2.6 |
| Vanguard (Brawn 12, Finesse 10) | Oak cudgel / iron hatchet | 2 | 3 / 4 | 75% | 3.75 / 4.5 |
| Vanguard (picks a bow up) | Shortbow at range | 2 | 3 | 75% | 3.75 |

So a bow in good Finesse hands is a little better than the knife at range and about equal to it point-blank, and it costs the shield. A sling is a weaker staff for the Lorekeeper (about 15% less per swing, and no +1 Evasion), bought with distance; the Back line does not want to be hit anyway. These are starting values; tuning is for the capstone.

### 2. Two-handed
- **Model:** `twoHanded` on the gear type (as the item decided), read through `isTwoHanded(def)` in `itemTypes.ts`. The off hand slot stays; a two-handed weapon in `mainHand` simply requires it empty.
- **Equipping a bow over a shield** (`equip`, `src/sim/items/actions.ts`): the shield goes to the pack and an `unequipped` event for the off hand is emitted before the `equipped` one. If the shield is cursed, `validate` refuses ("the cursed X in your off hand can't be removed").
- **Equipping a shield while a two-hander is wielded:** `validate` refuses with "the Shortbow takes both hands: take it off first". It never swaps the bow out silently.
- **Invariant** (`src/sim/items/index.ts`): a worn two-handed main-hand weapon with anything in the off hand is a problem line. `kitProblems` also rejects a kit that pairs a two-hander with an off-hand item.
- **Auto-equip** (`evaluateUpgrade`, `equipment.ts`): the AI never takes a two-hander while an off-hand item is worn (held note: "keeps its shield"), and never takes a shield while wielding one (slot `null`). Taking a bow over a shield is a possessed or manual choice. A one-handed sling always fits, which is how a shield-bearer with a Back-line pick arms itself.

### 3. The shot action
- **Request:** `{ id: 'shoot', target: EntityId }` (`ShootRequest` in new `src/sim/combat/shoot.ts`, added to `CombatRequest`). Energy cost 100, the same as `attack`.
- **Validate:** a ranged weapon in the main hand; the target is a living hostile; 1 ≤ distance ≤ range (Chebyshev, as `distance`); `canSee(state, actor, target)` (sight plus field of view, which walls and closed doors block). Creatures in between do not block, as for monster bolts, and there is no friendly fire.
- **Rolls:** `strike` (today private in `combat/index.ts`) moves to new `src/sim/combat/strike.ts` and is exported with options `{ ranged?: boolean; weapon?: string; accuracyPenalty?: number }`. It calls the same `hitChance`, `rollDamage` and `afterArmor`, then the same triggers and death. ETH-037 abilities that say "uses the wielded weapon" call `strike` with a bonus. `index.ts` is 590 lines now, so this extraction comes first, as its own commit on green (`docs/ARCHITECTURE.md` §10.1).
- **Point-blank:** `POINT_BLANK_PENALTY = 2` (applied to the accuracy fed to `hitChance`, not a stat change), used when the target is adjacent. An `attack` request from an adventurer who wields a ranged weapon resolves as a point-blank shot (same `strike`, same log wording), so `act.attack_adjacent`, `bump` and the possessed attack key need no change and a bow is never swung as a club. A `shoot` at distance 1 is the same thing.
- **Events:** no new event type. `attacked` and `missed` gain an optional `weapon?: string` (the item def) next to `ranged`; the death record keeps `ranged: true`. Optional fields mean no state-shape change.
- **Log lines** (`src/ui/shell/logText/combat.ts`): "Mira shoots the gloam rat with Shortbow for 4 (2/6 HP left)." / "Mira shoots at the gloam rat and misses." / point-blank: "Mira shoots the gloam rat at point-blank range (−2 accuracy) for 4." Monsters keep the bolt wording.
- **Trace** (`detail`): "shooting the gloam rat (4 tiles, Back line)"; at point-blank: "shooting the gloam rat point-blank (Back line, nothing to step back to)". The `ruleFired` event names `act.shoot`.

### 4. AI
No per-weapon code: one rule action reads "does the main-hand item's type have a range", never an item id.
- **New `act.shoot`** (`src/sim/combat/shoot.ts`, `idle: true` like `act.attack_adjacent`, so stuck detection leaves it alone). It picks from enemies in sight at distance 2..range with a line of fire, using `chooseTarget(ctx, candidates, 'strike')` (so Weakest means least HP, and Casters, Ranged, Melee and Protect work as for melee, with the same fallback note in the trace). Nothing in line: `null`.
- **Baseline row:** `act.shoot` goes right after `cond.enemy_adjacent → act.attack_adjacent` in `BASELINE_RULES` (`src/sim/ai/engine.ts`), before the caster rush. Order is then: flee, hold range (steps back), attack adjacent (point-blank), shoot, rush caster.
- **Back line / Keep away / Close support:** `act.hold_range` keeps its step-back branches (they run first, so a bowman backs off before it shoots when a tile is free). Its final "hold, wait" branch changes to return `null` when `canShootNow(ctx)` is true, so the adventurer falls through to `act.shoot` instead of waiting. Cornered, it shoots; an adjacent foe is shot point-blank by `act.attack_adjacent`. No other change to `hold_range`.
- **Front line with a bow:** engage 1, so `hold_range` is silent; it shoots what comes into range and sight, and shoots point-blank when something is adjacent. It does not close in on purpose (the baseline has no approach row for adventurers).
- **Monsters:** unchanged. `shoot` is refused for them (no weapon).
- The flee rule sits above shooting, so a fleeing adventurer runs as today.

### 5. Auto-equip by Range pick
Lives in `evaluateUpgrade` (`src/sim/items/equipment.ts`), which `upgradeSlot` and `bestUpgrade` both use, as a "kind" check before `cmp` for the main hand. A weapon's kind is `ranged` (its type has a `range`) or `melee`. The wielder's preference comes from its Range pick's `engage` (`engageDistance`): Back line (4) and Keep away (6) prefer ranged; Front line (1) and Close support (2) hold what they have.
- Candidate and worn weapon are the same kind: the existing `compareGear` decides.
- Candidate is melee, worn is ranged: never.
- Candidate is ranged, worn is melee: only for engage ≥ 4, and then regardless of raw stats (kind outweighs stats). The melee weapon stays in the pack. A melee weapon never replaces a ranged one, so there is no swap loop.
- Candidate is ranged and nothing is wielded: an upgrade, as today.
- The held note and `gate` text name the rule ("Back line: keeps its Sling over the hatchet").
It reads only the def and the Range option, never hidden properties, so the secrecy guards are unaffected.
- **Note on "Front line: melee":** the item says a Front line pick keeps melee. The Outrider's default is neutral, which is Front line, and it will start with a bow. This spec reads the rule as "never adopts ranged": a Front line holder of a ranged weapon keeps it. Question 2.

### 6. Kits and loot
- **Lorekeeper:** `kit: ['item.sling', 'item.quilted_jerkin']`; `kitUpgrade.weapon: 'item.stitched_sling'`. The Ashwood staff stays in the loot table as a rare find.
- **Outrider:** `kit: ['item.shortbow', 'item.soft_boots']`; `kitUpgrade.weapon: 'item.recurve_shortbow'`.
- **Smithy Tier-1 piece:** the Artisan Implements node (`upgrade.artisan_implements`) already swaps each class's main hand for its `kitUpgrade.weapon`, so the ranged piece is that field. Its description text (staff to ironshod staff, knife to trail dirk) is rewritten. The Ironshod staff and Trail dirk lose their only source; they get a loot entry (weight 0.3, from floor 3) so the ETH-143 reachability check still passes (question 5).
- **Smithy Enchant perk:** a +1 sling or bow takes the weapon category's Honed (+1 Damage), since slings and bows have no base enchantment of their own. The Lorekeeper no longer gets +2 Max MP from it (question 4).
- **Loot:** sling and shortbow with `loot: { weight: 1 }` (floor 1 and up), the weight of the cudgel and the knife (the hatchet is 1.5; most other gear 0.5). No new table. They roll enchantment and curses like any weapon.

### 7. UI and text
No colour alone: every ranged cue is words, and any glyph or tag ("2H") is paired with text.
- **Party card / pack** (`src/ui/shell/PartyPack.tsx`, `PartyColumn.tsx`): the worn main hand reads "Shortbow (ranged, 6 tiles, two-handed)"; the off hand row reads "Taken by the Shortbow (two-handed)" when applicable. The intent line already carries the trace ("shooting the gloam rat, 4 tiles").
- **Prepare preview** (`PartyPanel.tsx` `kitText`) and the class Codex page (`class.tsx`, `kitLine`) list kit items by name, so they need no code beyond the new names and the item tooltip.
- **Tooltips and Codex** (`src/ui/codex/renderers/item.tsx`, `gearFields`): new fields "Range" ("Shoots up to 6 tiles at a foe in sight; no ammunition. Needs a clear line of sight; allies don't block it"), "Hands" ("Two-handed: takes the off hand as well, so no shield") and the point-blank rule ("Against an adjacent foe: −2 accuracy"). The `GEAR_TYPE_INFO` descriptions carry the same text. The `shoot` action gets an action description (`ACTIONS`), as `throw` has.
- **The pack's Equip button** tooltip says "Replaces your shield" when it would.
- **Tactics panel:** the Back line and Keep away descriptions get one sentence: "With a ranged weapon it shoots from there."
- Each new item gets a `hint` and `description`.

### 8. State and saves
- No `RunState` shape change: events gain an optional field, the action is a new request id, items are new defs. **No `STATE_VERSION` bump** (42 stays).
- Kits are issued at run start from `ClassDef.kit`; the meta save (`SAVE_VERSION` 2) stores the roster and upgrades, not kit items, so no meta migration. Saved runs in progress keep what they hold (the old defs stay registered, which is also why the Ironshod staff and Trail dirk stay).
- **Guards to extend (§11.6):** the Codex reachability check (`test/ui/codex.test.tsx`: four new item defs, all reachable by loot or kit); the AI indistinguishability test (`test/sim/enchantIdentify.test.ts`: an unidentified sling and shortbow with mutated hidden fields give the same `chooseRule`); the secrecy sweeps (`identifySecrecy.test.ts`) iterate every gear def, so confirm they include the new ones; the `logText` non-spoiling sweep for the new `weapon` field. No new `Effect` kind, `ItemPropertyKind` or `{ min?, max? }` range.

### 9. Tests and checks
Sim tests, fixed seed, hand-built map (new `test/sim/rangedWeapons.test.ts`, plus additions to `equipment.test.ts` and `classKit.test.ts`):
1. A Back-line adventurer with a sling shoots a foe at 4 and holds its distance (trace names `act.shoot`; a step back when the foe comes to 2).
2. Point-blank: the same foe adjacent takes a shot at −2 accuracy (assert the hit chance used, and the log wording).
3. No shot through a wall or a closed door, none beyond range or sight; a shot passes over a creature in between.
4. A shortbow over a shield moves the shield to the pack; a shield cannot go on over a bow; a cursed shield blocks the bow; the invariant catches a hand-built violation.
5. Auto-equip: Back line adopts a found sling over its melee weapon and never trades a ranged weapon for a better melee one; Front line keeps its bow; no flapping.
6. Focus picks the shot target (Weakest; Casters with a fallback note).
7. A possessed `attack` bump and `shoot` give the same result as the AI's with the same seed.
8. Kit tests: the Lorekeeper wields the sling with 13 MP at level 1 (unchanged); the Tier-1 swap gives the stitched sling and the recurve bow; content validation rejects a two-hander kit with a shield.
9. Update the tests that name the staff and knife as kit: `test/meta/smithyKit.test.ts`, `test/sim/starterClasses.test.ts`, `test/sim/weaponScaling.test.ts`.

**T0 and smoke (`DIFFICULTY_PHILOSOPHY.md` §9):** built in two commits so the identity check means something.
- *Commit A:* the gear flags, the `shoot` action, `act.shoot`, the auto-equip rule and the four item defs **without** `loot` entries, kits unchanged. With nobody holding a ranged weapon `act.shoot` returns `null` and `act.hold_range` behaves as before. `npm run sim -- --seeds 20 --compare origin/main`: expect 0 hash diffs. Caveat: the new baseline row shifts the `index` of every rule after it in the stored trace (`RuleRef`). If the state hash covers it, T0 shows diffs for that reason alone. Then record that, as the philosophy doc allows for a baseline AI change, and check that the diffs are only that (for example by comparing outcomes, not hashes).
- *Commit B:* loot entries and the two class kits. A 20-seed smoke run with them on (a mixed party with `--classes class.lorekeeper,class.outrider,class.vanguard,class.reaver`, and the default party), recording per-class win rate and depth, stalls, stuck runs and shots per run. Tuning waits for the M4 capstone.
Then `npm run check`.

### 10. Files to change (rough size)
| File | Change | Lines |
|---|---|---|
| `src/content/itemTypes.ts` (278) | `sling`, `shortbow`, `range`, `twoHanded`, `isTwoHanded`, `isRanged`, validation (a ranged type is a main-hand weapon) | +30 |
| `src/content/rangedItems.ts` (new) | the four item defs; a new file so `starterItems.ts` (423) does not grow | +90 |
| `src/content/classes.ts` (~345) | kits and `kitUpgrade` for 2 classes; `kitProblems` two-handed check | +15 |
| `src/content/town/smithy.ts` | Artisan Implements description | +2 |
| `src/content/tactics.ts`, `tacticsRoles.ts` | one sentence on Back line and Keep away | +2 |
| `src/sim/combat/strike.ts` (new) | `strike` extracted from `index.ts`, accuracy penalty and weapon option | +90 |
| `src/sim/combat/index.ts` (590) | loses `strike`; adds the request type, `attack` delegating, event fields. Net should shrink; must not grow | about −30 |
| `src/sim/combat/shoot.ts` (new) | `ShootRequest`, action, `act.shoot`, `canShootNow` | +130 |
| `src/sim/combat/tacticRoles.ts` (241) | `hold_range` guard | +5 |
| `src/sim/ai/engine.ts` (464, already past 400) | one baseline row | +2 |
| `src/sim/items/equipment.ts` (340) | kind check in `evaluateUpgrade`, two-handed handling | +40 (about 380) |
| `src/sim/items/actions.ts` (294) | `equip` validate and execute for two-handed | +25 |
| `src/sim/items/index.ts` | invariant | +8 |
| `src/ui/shell/logText/combat.ts` (163), `PartyPack.tsx` (150), `codex/renderers/item.tsx` (142) | wording and fields | +60 total |
| tests | section 9 | +350 (new file) and edits |
| `docs/ARCHITECTURE.md` | combat contract: `shoot`, `strike`, point-blank, two-handed | +20 |

No file is expected to pass 400 lines except those already past it; `equipment.ts` nears it, and `index.ts` must stay at or below 590.

### 11. Open questions for Nate
1. **Point-blank penalty:** −2 accuracy (recommended; it cuts a bow's hit chance by 10 points and leaves its damage, so it is about equal to a knife up close). Alternative: also −1 damage. Recommend −2 accuracy only.
2. **Front line with a bow** (the Outrider's neutral default): it shoots what comes into range and fires point-blank when adjacent, and is not forced to a melee weapon. Alternative: set the Outrider's default range to Back line now (ETH-038 may do it later). Recommend leaving it neutral here and deciding in ETH-038, since the Outrider is also the Scout.
3. **A shield-bearer and a found bow:** the AI never takes a two-hander over a shield; a one-handed sling is the route. Alternative: let a Back-line pick drop the shield. Recommend the first (no silent armor loss).
4. **Lorekeeper and the Smithy Enchant perk:** the staff never had MP; the Enchant perk gave +2 Max MP (Channeled), and a sling gets Honed (+1 damage) instead. Options: (a) accept it; (b) give slings and bows their own base enchantment (say +1 Accuracy); (c) give the Lorekeeper's trinket more. Recommend (a) now and a note for the capstone.
5. **Orphaned Tier-1 items** (Ironshod staff, Trail dirk): give them a loot entry (recommended, from floor 3, weight 0.3) rather than delete them, or keep them for the Mistcaller (ETH-198).
6. **Starting numbers** in section 1 (sling +1/+1 range 4, bow +2/0 range 6): tuned at the capstone.
7. **`attack` by a ranged wielder resolves as a point-blank shot** (recommended: one path, and possession works unchanged) versus a melee bash with the bow. Recommend the shot.
8. **Range counts tiles Chebyshev and creatures in the line of fire do not block** (as with bolts). Alternative: a creature in between blocks the shot. Recommend the bolt rule.

## Notes
- A sidearm (a melee weapon carried in the pack and swapped in when a foe closes) is a possible later habit; it is out of scope here.
- Monsters keep their bolts; this item doesn't change monsters.

## Log
- 2026-12-04: Created from Nate's request during M4 planning. P1 and in wave 1, since the Back line needs it before the abilities arrive.
- 2026-12-04: Nate chose ranged weapons in the main hand (not a separate slot) and no ammunition. Rewritten for it: two-handed bows, a point-blank penalty, an auto-equip rule by Range pick, and kit swaps for the Lorekeeper and Outrider.
- 2026-12-04: Started (wave 1 of M4), branch `eth-208-ranged-weapons`. A Sonnet agent writes the implementation spec first for Nate's spec gate.
