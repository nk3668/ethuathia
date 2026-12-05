---
id: ETH-035
title: Class equipment proficiencies and race aptitudes
type: feature
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-033, ETH-043, ETH-208]
created: 2026-11-17
updated: 2026-12-04
---

## Summary
Classes set which weapon and armor types they use well. Races add aptitudes, such as good with bows or bad with heavy armor.

## Why
Makes class and race choices matter for gear. See `CLAUDE.md` §5.

## Acceptance criteria
- [x] Proficiencies and aptitudes are data on class and race defs, validated at load
- [x] Using a non-proficient item applies a visible penalty, shown in the tooltip
- [x] Auto-equip prefers proficient gear and the trace says why

## Spec decisions (Nate, 2026-12-04)
1. The rule as drawn: half the bonuses (rounded down), full drawbacks, four levels (Gifted, Trained, Untrained, Unfit).
2. The class and race table as drawn, with `axe` kept as its own family.
3. The Range pick beats proficiency, and the trace says so.
4. The armor gap (the AI never wears mixed gear, no plate in loot, the Vanguard kit has no body armor) becomes its own M4 item, ETH-211. Not part of this build.
5. Builder note: the penalty follows the caller's view (true values in combat, known values for the AI and tooltip), see section 3.

## Spec (draft for Nate)

**The rule, in one sentence:** gear an adventurer is not trained with gives half of its bonuses, rounded down; its drawbacks stay in full. A race can make a gear family harder or easier on top of that.

### 1. Data shape
- **Gear families** (`src/content/proficiency.ts`, new): `GEAR_FAMILIES` and `GEAR_FAMILY_INFO` (label, one-line description, `kind: 'weapon' | 'armor'`). `GearTypeInfo` gets an optional `family`. Types without one (helm, gloves, boots, amulet, ring) are worn by everyone, so jewelry and small armor never need a proficiency.

| Family | Gear types | Kind |
|---|---|---|
| `blade` | sword, dagger | weapon |
| `axe` | axe | weapon |
| `blunt` | mace | weapon |
| `staff` | staff | weapon |
| `sling` | sling | weapon |
| `bow` | shortbow | weapon |
| `shield` | shield | armor |
| `light` / `medium` / `heavy` | lightArmor / mediumArmor / heavyArmor | armor |

  Single-type families are deliberate: a future crossbow joins `bow` and a javelin joins `sling` as content, with no new rule. (Alternative for Nate: merge `axe` into `blunt`; see question 5.)
- **Class:** `ClassDef.proficiencies: readonly GearFamily[]`, required, validated: a non-empty list, no duplicates, known families.
- **Race:** `RaceDef.aptitudes?: Partial<Record<GearFamily, 1 | -1>>` (`1` gifted, `-1` poor). Validated: known families. **ETH-179 adds its `traits` field next to it** and needs nothing else from here.
- **One function** answers "how trained": `trainingLevel(adventurer, family)` returns `{ level, parts }` where `parts` is a list of `{ source, label, step }`. Today the sources are the class (trained `0`, otherwise `-1`) and the race aptitude (`±1`). Level = sum, clamped to `-2..+1`. A future source (a talent node that grants a family, a heirloom) adds one more part, which is the extension point for M4 talents too. Monsters and anything with no `adventurer` part are always trained.

| Level | Name | Effect on that gear |
|---|---|---|
| +1 | Gifted | Full bonuses, and +1 Accuracy (weapons) or +1 Evasion (armor) |
| 0 | Trained | Full bonuses |
| −1 | Untrained | Half of each bonus, rounded down |
| −2 | Unfit | No bonuses at all |

  So a poor aptitude on a trained family makes it untrained, a gifted one on an untrained family makes it trained, and the ladder never needs a second rule.
- **Content checks** (`check` on class and race kinds, plus the existing content guard): every class `kit`, `kitUpgrade.*`, `trinket` item is trained for its class (family in `proficiencies` or no family); every loot-table weapon and armor family is trained by at least one class (so loot is never dead); the Codex lists each class's families.

### 2. The table
| Class | Trained families | Why |
|---|---|---|
| Vanguard | blade, blunt, shield, light, medium, heavy | Shield-and-plate tank (design page); its Brawn weapons are mace and sword. Not axe (Reaver's), not ranged or staff. |
| Reaver | axe, blade, blunt, light, medium | Melee damage: every melee weapon, but no shield (the Vanguard's identity) and no plate. |
| Outrider | blade, bow, sling, light | A ranged scout in light gear; a dagger or sword for close work. No shield, no mail. |
| Lorekeeper | staff, sling, light | The caster and healer: staff, sling, cloth. Matches its kit. |
| Mistcaller (ETH-198, not in content yet) | staff, sling, light | Same as the Lorekeeper; ETH-198 adds the line. |

| Race | Aptitudes | Why |
|---|---|---|
| Human | none | "No great gift, no great failing." |
| Stonekin | heavy gifted, bow poor | Quarried frames carry plate; stubby, slow hands with a bow. |
| Fenling | sling gifted, bow gifted, heavy poor | Small and sharp-eyed; plate is too big for them. |

Gifted and poor are rare on purpose (two or three per race), so the Codex line stays short. Note these change some kits: a Fenling Outrider's shortbow gets +1 Accuracy, a Stonekin Outrider's shortbow (+2 damage) drops to +1 damage, and a Stonekin Vanguard gets nothing it can use yet (no plate in loot). See question 4.

### 3. The penalty and its size
- **Implementation:** a derived item property, `prop.training`, in `src/sim/items/` next to weapon scaling (ETH-082). For a wearer who is untrained, it adds one bundle that takes off the lost share of the item's **positive flat (`add`) modifiers**, credited to "Not trained with Swords" (and "Fenling: poor with heavy armor" for a race part). For a gifted wearer it adds the +1. Because `getStat`, `compareGear` and the tooltip all read `gearBundleParts`, **one mechanism** feeds combat, auto-equip and the tooltip, and the tooltip's stat parts show the line.
- **What it touches:** the def's modifiers and enchantment and affix modifiers, **following the caller's view** (`knownOnly`, as `gearBundleParts` is threaded today): in combat (`getStat`, the true values) the true bonuses are halved, hidden enchantments included; for the AI and the tooltip (`knownOnly`) only the known ones are halved. So identifying an item never changes how hard it really hits, and nothing leaks. Negative modifiers (mail's −1 Evasion) stay. Weapon scaling (the attribute-based damage) is **not** penalized: a Lorekeeper with an axe already pays by using Brawn 5 instead of Wits.
- **Never worse than nothing:** halving only shrinks bonuses, so an untrained item never hurts more than the item's own drawbacks; at worst (Unfit, or +1 items at Untrained) it is exactly nothing and the AI leaves it in the pack.
- **Combat math check** (hit chance 0.7 + 0.05 × (accuracy − evasion); damage 1–3 plus damage; armor subtracts, minimum 1):

| Case | Trained | Untrained | Change |
|---|---|---|---|
| Hatchet (+2 damage), Brawn 11 | damage ~ +2 | +1 | about −0.5 expected damage per hit (of about 2.8 per blow, so −18%) |
| Sling (+1 damage, +1 accuracy) | +1 / +1 | 0 / 0 | −5% hit chance, −1 damage |
| Round shield (+1 armor) | 1 | 0 | one armor, worth +11 to +18 wins per 100 (ETH-182), so untrained shields are a real loss |
| Riveted mail (+2 armor, −1 evasion) | 2 / −1 | 1 / −1 | one armor and keeps the drawback; stays mixed, so the baseline would not wear it either way |
| Gifted +1 Accuracy | n/a | n/a | +5% hit chance, about +3 wins per 100 (a Finesse point is about 3.5) |

  Halving is blunt for `+1` items (they give nothing untrained), which makes the rule easy to state and gives classes a reason to keep their own gear. The Gifted bonus is deliberately small, because armor and Finesse are strong levers.

### 4. Auto-equip
- `compareGear` already sums `gearBundleParts` for the wearer, so **no change to the comparison**: an untrained item competes with its penalized numbers. A trained item wins ties (`same` is not `better`); an untrained one replaces it only if it is at least as good in every stat and better in one **after** the penalty. Example: an untrained axe (+2 damage, shows as +1) never replaces a trained mace (+1).
- **New held reason** in `evaluateUpgrade` (`UpgradeVerdict.held`, so it surfaces through `heldUpgradeNotes`): when an item would be `better` on its raw numbers but is not after the penalty, the verdict says `keeps its Oak cudgel: not trained with axes (the Hatchet would give +1 Damage, not +2)`. This needs a `trained: false` switch on `gearBundleParts` for one extra raw comparison, only run when the penalized one says no and the item is untrained for the wearer (rare, so no cost on the normal path).
- **Equip trace** (`act.equip_upgrade`): when an untrained item is put on because it is still clearly better, the detail adds `(untrained with axes: half its bonuses)`. A trained, gifted or neutral item adds nothing.
- **ETH-208 interaction.** `weaponChoice` / `bestWieldSwap` make a swap to the Range pick's kind an upgrade whatever the stats, because the player chose that pick. Keep that: **the pick wins over proficiency.** A Back line Vanguard who finds a sling takes it up beside the shield. The trace says it: `taking up the Sling in place of the Oak cudgel (Back line); untrained with slings: half its bonuses`. Among several ranged weapons the existing `compareGear` already prefers the one it is trained with. Never a bow over a shield stays as is. See question 1.

### 5. Kits
Checked against `kitItems.ts`, `starterItems.ts`, `rangedItems.ts`:

| Class | Kit and Smithy upgrades | Trained? |
|---|---|---|
| Vanguard | oak cudgel (blunt), round shield, banded shield, flanged mace | yes |
| Reaver | iron hatchet, bearded axe (axe), iron cap, brow helm (no family) | yes |
| Outrider | shortbow, recurve shortbow (bow), skinning knife, trail dirk (blade), soft boots, ridge boots | yes |
| Lorekeeper | sling, stitched sling (sling), ashwood staff, ironshod staff (staff), quilted jerkin, scribes' coat (light) | yes |

All stay proficient with no change. The content check enforces it for future classes. Trinkets (rings and amulets) have no family. **Observation:** the Vanguard kit has no body armor, so its three body-armor families are used only by loot, and the loot is only medium mail (see Findings below).

### 6. Text
- **Item tooltip** (party card and the Codex item entry, `src/ui/codex/renderers/item.tsx`): a line under the stats, `Sword: trained` / `Not trained with swords: half its bonuses (Damage +2 shows as +1)` / `Fenling, poor with heavy armor: half its bonuses`. Both kinds of line begin with a word (`Trained`, `Untrained`, `Gifted`, `Unfit`), so no color alone. In a Codex item entry (no wearer) it lists `Trained: Vanguard, Reaver`.
- **Stat tooltip**: the penalty is a normal part of `getStat`, labeled `Not trained with swords`.
- **Codex:** a `Trained with` field on each class and an `Aptitudes` field on each race (`Gifted: heavy armor. Poor: bows.`), plus a short explainer entry for the four levels, since every number has a tooltip.
- **Log and trace:** the equip detail and held reasons from section 4. A held reason appears in the AI log once, like the other `held` notes.

### 7. Balance and T0 plan
- **T0 can't be identical with the feature on:** every adventurer's loot choices and the Fenling and Stonekin ranged kits change. Plan: **(a)** run T0 (20 seeds) with the feature off by a temporary local patch that makes every class train every family and removes race aptitudes (the same way ETH-182 patched in attribute bonuses; reverted, not shipped), expecting 0 hash diffs against main, which proves the plumbing changed nothing else. **(b)** A smoke run with it on, 50 seeds, one class at a time with `--jobs 3`, Human first. No new shipped switch.
- **What the smoke run should show:** for Human parties the per-class win rate within noise (about ±8 points at 100 seeds, so a 50-seed smoke only catches a collapse), because every kit piece is trained; only found gear differs. Fenling and Stonekin: Fenling Outrider and Lorekeeper slightly better (+1 Accuracy with the kit ranged weapon), Stonekin Outrider slightly worse. Report the death-cause shifts and how often an untrained item is worn, then pass the T1 and T2 pass to the M4 balance capstone (ETH-146), per `CLAUDE.md` §9.

### 8. Tests and files
| File | Change | Size |
|---|---|---|
| `src/content/proficiency.ts` (new) | families, info, `trainingLevel`, ladder constants | ~90 lines |
| `src/content/itemTypes.ts` | `family` on `GearTypeInfo` and each type | +20 |
| `src/content/classes.ts`, `races.ts` | `proficiencies`, `aptitudes`, schemas, kit checks | +60 |
| `src/sim/items/training.ts` (new), `properties.ts` | the derived property `prop.training`, `knownOnly` handling | ~110 |
| `src/sim/items/equipment.ts`, `rules.ts` | held reason, raw comparison switch, trace text | +60 |
| `src/ui` (item tooltip, Codex class, race, items; explainer) | text per section 6 | ~100 |
| `test/content`, `test/sim/items` | families cover every gear type; kits trained; ladder arithmetic; halving and `+1 → 0`; unidentified items don't leak; compare with a hand-built map: trained mace vs untrained axe, untrained clearly better, held trace, Range-pick swap trace; stat tooltip part; a poor and a gifted race part | ~250 |

Total about 700 lines in about 10 files.

### 9. Open questions for Nate
1. **Does the Range pick beat proficiency?** Recommend yes (the pick is the player's call, as retreat is), shown in the trace. Alternative: an untrained ranged weapon is taken up only when it gives something after the penalty.
2. **Halve, or a flat −1?** Recommend halve (rounded down): never worse than nothing and one sentence. A flat −1 Accuracy is simpler but can make an item worse than empty hands.
3. **Is Unfit (poor aptitude on an untrained family: no bonuses) needed?** Recommend keep: it makes a race matter without a new rule. Alternative: aptitudes only improve (gifted), never hurt, and drop the Poor rows.
4. **Race aptitudes that touch kits** (Fenling ranged +1 Accuracy, Stonekin bow half)? Recommend keep for flavor, small effect; alternatives are to keep races to families outside every class kit, or make Human the only race with none.
5. **Fold `axe` into `blunt`** (fewer families, the Vanguard gets axes for free)? Recommend keep them separate so the Reaver keeps something of its own.
6. **Gifted bonus size:** +1 Accuracy or Evasion, about +3 wins per 100? Recommend yes, small and measured in the smoke run.

### 10. Findings and things I'd flag (not in scope)
- **The baseline never wears mail.** `compareGear` of riveted mail (+2 armor, −1 evasion) against nothing is `mixed`, so `act.equip_upgrade` never puts it on, whoever the wearer. This makes medium and heavy armor families moot for the AI today. Fixing it needs a stat weighing, which is its own design (the file header says tradeoffs are for the player). It also means the Vanguard's armor proficiencies only show when a player possesses or a later item with no drawback arrives.
- **No heavy armor item exists** (`heavyArmor` is a gear type with no def), so the Stonekin's gifted heavy armor and the Vanguard's heavy training have nothing to act on until content adds plate.
- **The Vanguard kit has no body armor**, which is odd for a plate-and-shield tank; the Smithy `defense` upgrade swaps in the shield, not body armor.

## Notes
- **Where it plugs in:** gear types are `GEAR_TYPES` and `GEAR_TYPE_INFO` (`src/content/itemTypes.ts`). Auto-equip is `compareGear`, `evaluateUpgrade` and `bestUpgrade` (`src/sim/items/equipment.ts`). The trace detail is built in `act.equip_upgrade` (`src/sim/items/rules.ts`). There is no proficiency code yet.
- **Race traits that change rules** ("can't use healing potions", "consumes corpses") are not part of this item. They moved to ETH-179 (Gemini), which builds on the race aptitude shape added here. Keep that shape easy to extend.
- Check the class kits and the Smithy's Tier-1 kit upgrades (ETH-188) stay proficient for their class.
- Cover the ranged weapon types from ETH-208 (sling, shortbow), which lands first.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-24: Moved from M2 to M4 in the backlog reorganization by theme.
- 2026-12-04: M4 plan with Nate: rule-changing race traits moved to ETH-179. Added notes on where it plugs in.
- 2026-12-04: Depends on ETH-208, so proficiencies cover the new ranged weapon types.
- 2026-12-04: Started (wave 2 of M4, now that ETH-208 is merged), branch `eth-035-proficiencies`. A Sonnet agent writes the spec first for Nate's spec gate.
- 2026-12-04: Spec drafted for Nate's spec gate (the Spec section above); nothing built yet.
- 2026-12-04: Nate approved the spec (decisions above). Built: `src/content/proficiency.ts` (ladder), `GearTypeInfo.family`, `ClassDef.proficiencies`, `RaceDef.aptitudes`, the derived `prop.training` (`src/sim/items/training.ts`, follows the caller's view: true values in combat, known values for the AI), auto-equip tie-break to the better-trained item, the held reason and equip trace text, snapshot `training` line, Codex class, race and item fields, tests in `test/sim/training.test.ts`. T0 (feature neutralised by a temporary local patch, not committed): 20 seeds default party, 20 seeds Fenling Outrider, 20 seeds `--recruits` all 0 hash diffs against main. Smoke (50 seeds each, against main): see the PR. Status pending-review.
- 2026-12-04: Review fixes on PR #163. The penalty now sums each stat's modifiers first and halves only a positive net, so a curse or negative enchantment is never punished twice. The training hold is marked (`UpgradeVerdict.heldFor: 'training'`) so Field Salvage Kit still salvages plain untrained gear while the trace keeps its text. `compareGear` takes `skipTraining` per side: the held check weighs the candidate as if trained against what the worn item really gives, and its text names the real level and sources (`trainingShortfall`). `verdict.training` is set only when the item is put on, `trainingPenalty` returns nothing at level 0 or above, and the lootable-family check moved into `checkContent` (`untrainedLootProblems`). Tests: secrecy with an untrained wearer, net-bonus and Unfit/poor-aptitude wording, Gifted armor, salvage, and the tests whose titles did not match what they asserted. T0 again (feature neutralised by a temporary local patch, not committed): 20 seeds, 0 hash diffs against main. Status stays pending-review.
- 2026-12-04: Review fixes verified by Claude: `npm run check` green (2131 tests); T0 with training neutralized gives all 20 seeds identical to main. Merged (PR #163) on Nate's go-ahead. Done.
