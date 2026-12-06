---
id: ETH-221
title: "The Runeward: melee ward-tank spellcaster class and its three talent trees (Aegis, Sigilcraft, Spellblade)"
type: feature
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-035, ETH-037, ETH-038, ETH-088, ETH-160, ETH-199, ETH-209, ETH-217, ETH-218, ETH-219]
assignee: antigravity
created: 2026-12-06
updated: 2026-12-06
---

## Summary
A melee-range spellcaster tank class (**Runeward**) so the Vanguard is not the guild's only front-line tank, together with its three five-row talent trees (**Aegis**, **Sigilcraft**, and **Spellblade**). Rather than relying on heavy plate and raw HP, the Runeward holds the doorway by weaving damage-absorbing Wards, Fortified armor, Taunts, Guards, and weakening runes while wielding a staff (scaling with Wits) and a shield. When built to tank (Aegis), it has zero damage passives and modest melee damage; trading into Spellblade trades tanking throughput for close-range arcane blows.

## Why
Nate (2026-12-06): requested a new spellcaster class themed around a melee-range tank specialization so Vanguard isn't the only tank, keeping balance in mind so that when it tanks it does not deal heavy damage, while giving it distinct flavor and three full talent trees in M4 Wave 3.

## Class Spec (`class.runeward`)
- **Attributes (36 starting pts, +3.25/lvl average):** `brawn: 5, finesse: 8, wits: 12, grit: 11`
  - Growth: `brawn { min: 1, max: 1, chance: 0.25 }`, `finesse { min: 1, max: 1, chance: 0.5 }`, `wits { min: 1, max: 2 }`, `grit { min: 0, max: 2 }`
- **Proficiencies:** `['staff', 'blunt', 'shield', 'light', 'medium']`
- **Kit & Smithy upgrades (all issued-only, no `loot` field):**
  - `kit: ['item.ashwood_staff', 'item.round_shield']`
  - `kitUpgrade: { weapon: 'item.runed_stave', defense: 'item.sigil_buckler' }`
  - `trinket: 'item.wardstone_band'`
  - `stamp: 'warding'`
- **Class-only Role & Tactics:**
  - `ROLE_AEGIS` (`tactic.aegis`): Tank + `cond.control_ready` -> `act.disable_foe` (`tag: 'control'`), `requires: { classes: ['class.runeward'] }`, `favors: +2 MP`.
  - Good fit bonuses in `tacticsRoles.ts`: `ROLE_TANK` (`+2 MP`), `FOCUS_PROTECT_ALLIES` (`+1 Evasion`).
  - Default tactics: `ROLE_AEGIS`, `RANGE_FRONT_LINE`, `FOCUS_PROTECT_ALLIES`, `habits: []`.
- **Guild Hall Unlock (`upgrade.runeward_training`):**
  - **Warding Charter**, Guild Hall Tier II (`tier: 5, column: 3`), cost `900 Renown`, reveal `reachDepth: 7`.
- **Starting Abilities:**
  - `ability.runic_ward` (**Runic Ward**): `['buff']`, `self`, cd 12, 3 MP — Ward `4 + floor(wits * 0.25)` for 6 turns.
  - `ability.siphon_mend` (**Siphon Mend**): `['heal']`, `self`, cd 22, 3 MP — Heal `3 + floor(wits * 0.25)`.

## Talent Trees (80 spendable points: 27 + 27 + 26)
1. **Aegis (`order: 0`, 27 pts):** Pure ward-tank & party protection (0 damage passives): Beckoning Sigil (Taunt), Layered Chalk, Warded Flesh; Interpose Ward (Ward + Guarded ally), Enduring Shell, Dampening Rune (`trigger.struck` -> Weakened), Deep Reservoir; Sanctuary Shell (Fortified + cleanse 1), Steady Mind, pick-one (`Aegis Vow` party aura vs `Ward of Last Breath` `selfWouldFall` once/floor); Wide Beckon, Thickened Shell, Thrifty Wards; Capstone **Dome of Chalk** (`tile` ally Ward + Fortified ground zone).
2. **Sigilcraft (`order: 1`, 27 pts):** Area denial & spell-disruption: Snare Glyph (Rooted + Chilled), Deep Well, Steady Hand; Null Circle (Silenced + strip 1 buff), Tightened Snare, Warding Chalk, Siphoning Lines; Mire Rune (`tile` foe Chilled + Weakened ground zone), Rune Sense, pick-one (`Wide Circles` vs `Etched in Stone`); Hushing Ink, Exploit Bindings, Swift Scribe; Capstone **Seal of Repulsion** (`enemiesAround` push back + Dazzled + Weakened + light arcane damage).
3. **Spellblade (`order: 2`, 26 pts):** Arcane striker trade-off: Rune Strike (`melee` + Exposed), Carved Stave (`staff`/`blunt` conditional damage), Sharp Sight; Arcane Lash (range 2 damage + Burning), Honed Runes, Battle Temper; Shattering Sweep (radius 1 damage + push back), Ember Etching, pick-one (`Thorns of Chalk` vs `Siphoning Edge`); Spellblade's Tempo (`cutOnKill`), Crackling Follow-up, Wide Sweep; Capstone **Sunder the Ward** (`enemiesAround` radius 2 damage + Exposed + Burning + self Ward).

## Acceptance criteria
- [x] `CLASS_RUNEWARD` defined in `src/content/classes.ts` with attributes, growth, proficiencies, kit, kitUpgrade, trinket, stamp, default tactics, and starting abilities
- [x] Issued-only kit items (`item.runed_stave`, `item.sigil_buckler`, `item.wardstone_band`) in `src/content/kitItems.ts` with no `loot` entry
- [x] `ROLE_AEGIS` (`tactic.aegis`) in `src/content/tacticsClassRoles.ts` and good-fit bonuses in `src/content/tacticsRoles.ts`
- [x] Guild Hall Tier II unlock node `upgrade.runeward_training` (`reachDepth: 7`, `900 Renown`) and Smithy text updates
- [x] Starting abilities (`ability.runic_ward`, `ability.siphon_mend`) and 3 full talent trees (Aegis, Sigilcraft, Spellblade; 44 nodes / 80 spendable points / 13 tree abilities) in `src/content/`
- [x] `docs/design/m4-classes.html` updated with Runeward starting abilities and talent trees
- [x] Codex, tooltip, and log text for every class, item, tactic, ability, and talent
- [x] `npm run check`, `npm run validate:content`, `npm run build`, and 20-seed T0 identity check (`--compare origin/main`) pass; 20-seed solo & 3-party smoke runs verified

## Seams
- `src/content/kitItems.ts`, `src/content/classes.ts`, `src/content/classAbilities.ts`, `src/content/tacticsClassRoles.ts`, `src/content/tacticsRoles.ts`, `src/content/town/guildHall.ts`, `src/content/town/smithy.ts`, `src/content/registries.ts`, `src/content/index.ts`.
- New content files: `src/content/runewardAbilities.ts`, `src/content/runewardTalents.ts`.
- Built purely on `origin/main` engine primitives (`createZone`, `ward`, `guards`, `behavior: 'taunt'`, `removeStatus`, `trigger.struck`, `trigger.hit`, `conditional`, `cutOnKill`, `selfWouldFall`); no `STATE_VERSION` or `SAVE_VERSION` bump required.

## Log
- 2026-12-06: Created and started (`in-progress`) per Nate's request for a melee-range spellcaster tank class and trees in M4 Wave 3 assigned to Antigravity.
- 2026-12-06: Implemented `CLASS_RUNEWARD`, `ROLE_AEGIS`, kit upgrades (`item.runed_stave`, `item.sigil_buckler`, `item.wardstone_band`), Guild Hall Tier II `upgrade.runeward_training` (`Warding Charter`, `reachDepth: 7`, 900 Renown), 2 starting abilities, and 3 talent trees (`Aegis` 27 pts / 0 damage passives, `Sigilcraft` 27 pts, `Spellblade` 26 pts; 44 nodes, 80 pts, 13 tree abilities), plus `test/sim/runeward.test.ts` (23 tests). Verified `npm run check` (187 files, 2358 tests), `npm run validate:content` (0 problems), `npm run build`, T0 identity check (0 deltas, 20/20 matching hashes), and 20-seed smoke runs: solo base 45.0% win (9/20), solo `--talents random:40` 95.0% win (19/20), 3-party (`runeward,lorekeeper,outrider` at `random:40;none;none`) 100.0% win (20/20, 0 deaths). Moved to `pending-review`.
- 2026-12-06: Addressed PR #184 review feedback and merged `origin/main` (#183 `ETH-203`, including the `runCast` `to: 'self'` engine fix in `src/sim/abilities/cast.ts`): added the `ability.rune_strike` conditional modifier entry to `TALENT_RUNEWARD_CARVED_STAVE` (`Crackling Follow-up` already covered both plain blows and `Rune Strike`), split `test/sim/runeward.test.ts` into `test/setup/runewardHelpers.ts`, `test/sim/runewardContent.test.ts`, `test/sim/runewardAegisSigilcraft.test.ts`, and `test/sim/runewardSpellblade.test.ts` with explicit `Carved Stave`, `Crackling Follow-up`, and `Sunder the Ward` lethal-first-foe regression tests, resolved merge conflicts (`src/content/tacticsClassRoles.ts`, `test/meta/libraryTree.test.ts`), and marked `ETH-221` `done`.
