/**
 * Runeward talent trees (ETH-221): Aegis (27 pts), Sigilcraft (27 pts), and Spellblade (26 pts),
 * totaling 44 nodes, 80 spendable points, and 13 tree abilities.
 */
import { defineTalent, defineTalentTree } from './talents';
import {
  ABILITY_RUNEWARD_ARCANE_LASH,
  ABILITY_RUNEWARD_BECKONING_SIGIL,
  ABILITY_RUNEWARD_DOME_OF_CHALK,
  ABILITY_RUNEWARD_INTERPOSE_WARD,
  ABILITY_RUNEWARD_MIRE_RUNE,
  ABILITY_RUNEWARD_NULL_CIRCLE,
  ABILITY_RUNEWARD_RUNE_STRIKE,
  ABILITY_RUNEWARD_SANCTUARY_SHELL,
  ABILITY_RUNEWARD_SEAL_OF_REPULSION,
  ABILITY_RUNEWARD_SHATTERING_SWEEP,
  ABILITY_RUNEWARD_SNARE_GLYPH,
  ABILITY_RUNEWARD_SUNDER_THE_WARD,
  ABILITY_RUNEWARD_WARD_OF_LAST_BREATH,
} from './runewardAbilities';

const HINT_AEGIS = 'Spend Mastery points in the Aegis tree once Training Grounds is open.';
const HINT_SIGILCRAFT = 'Spend Mastery points in the Sigilcraft tree once Training Grounds is open.';
const HINT_SPELLBLADE = 'Spend Mastery points in the Spellblade tree once Training Grounds is open.';

// --- Trees --------------------------------------------------------------------------------------

export const TREE_RUNEWARD_AEGIS = defineTalentTree({
  id: 'talent_tree.runeward_aegis',
  name: 'Aegis',
  description: 'Holding the doorway with wards, armor and interposition — low damage, high staying power.',
  tags: ['defense', 'ward'],
  classId: 'class.runeward',
  order: 0,
});

export const TREE_RUNEWARD_SIGILCRAFT = defineTalentTree({
  id: 'talent_tree.runeward_sigilcraft',
  name: 'Sigilcraft',
  description: 'Runes that bind, silence and slow the room to control the pace of every fight.',
  tags: ['control', 'debuff'],
  classId: 'class.runeward',
  order: 1,
});

export const TREE_RUNEWARD_SPELLBLADE = defineTalentTree({
  id: 'talent_tree.runeward_spellblade',
  name: 'Spellblade',
  description: 'Trading ward-craft for close-range arcane blows, burning marks and brisk tempo.',
  tags: ['offense', 'damage'],
  classId: 'class.runeward',
  order: 2,
});

// --- Aegis nodes (15 nodes, 27 spendable points; 0 damage passives) -----------------------------

export const TALENT_RUNEWARD_BECKONING_SIGIL = defineTalent({
  id: 'talent.runeward_beckoning_sigil', name: 'Beckoning Sigil', kind: 'ability',
  description: 'Teaches Beckoning Sigil, taunting nearby foes for 3 turns so they focus on the Runeward.', hint: HINT_AEGIS,
  tags: ['control'], tree: TREE_RUNEWARD_AEGIS.id, row: 1, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_BECKONING_SIGIL.id }],
});

export const TALENT_RUNEWARD_LAYERED_CHALK = defineTalent({
  id: 'talent.runeward_layered_chalk', name: 'Layered Chalk', kind: 'upgrade',
  description: 'Thickens the starting ward: Runic Ward absorbs 2 more damage per rank.', hint: HINT_AEGIS,
  tags: ['defense', 'ward'], tree: TREE_RUNEWARD_AEGIS.id, row: 1, column: 1, maxRank: 3,
  grants: [{ kind: 'abilityMod', abilities: ['ability.runic_ward'], effectAmountAdd: 2 }],
});

export const TALENT_RUNEWARD_WARDED_FLESH = defineTalent({
  id: 'talent.runeward_warded_flesh', name: 'Warded Flesh', kind: 'passive',
  description: 'Reinforces body and spirit beneath chalk lines: +2 max HP and +3% Status Resist per rank.', hint: HINT_AEGIS,
  tags: ['defense'], tree: TREE_RUNEWARD_AEGIS.id, row: 1, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }, { stat: 'statusResist', op: 'add', value: 3 }] } }],
});

export const TALENT_RUNEWARD_INTERPOSE_WARD = defineTalent({
  id: 'talent.runeward_interpose_ward', name: 'Interpose Ward', kind: 'ability',
  description: 'Teaches Interpose Ward, wrapping a wounded companion in a Ward and Guarding them from blows.', hint: HINT_AEGIS,
  tags: ['buff', 'party'], tree: TREE_RUNEWARD_AEGIS.id, row: 2, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_INTERPOSE_WARD.id }],
});

export const TALENT_RUNEWARD_ENDURING_SHELL = defineTalent({
  id: 'talent.runeward_enduring_shell', name: 'Enduring Shell', kind: 'upgrade',
  description: 'Runic Ward lasts +1 turn longer and recovers 1 turn faster per rank.', hint: HINT_AEGIS,
  tags: ['defense', 'ward'], tree: TREE_RUNEWARD_AEGIS.id, row: 2, column: 1, maxRank: 3,
  requires: [TALENT_RUNEWARD_LAYERED_CHALK.id],
  grants: [{ kind: 'abilityMod', abilities: ['ability.runic_ward'], effectTurnsAdd: 1, cooldownAdd: -1 }],
});

export const TALENT_RUNEWARD_DAMPENING_RUNE = defineTalent({
  id: 'talent.runeward_dampening_rune', name: 'Dampening Rune', kind: 'passive',
  description: 'Etches a draining counter-sigil: when struck in melee, the attacker becomes Weakened for 2 turns.', hint: HINT_AEGIS,
  tags: ['defense', 'debuff'], tree: TREE_RUNEWARD_AEGIS.id, row: 2, column: 2,
  requires: [TALENT_RUNEWARD_WARDED_FLESH.id],
  grants: [{ kind: 'bundle', bundle: { triggers: [{ on: 'trigger.struck', effects: [{ kind: 'applyStatus', status: 'status.weakened', turns: 2, to: 'other' }] }] } }],
});

export const TALENT_RUNEWARD_DEEP_RESERVOIR = defineTalent({
  id: 'talent.runeward_deep_reservoir', name: 'Deep Reservoir', kind: 'passive',
  description: 'Holds more breath for prolonged ward-weaving: +2 max MP per rank.', hint: HINT_AEGIS,
  tags: ['defense'], tree: TREE_RUNEWARD_AEGIS.id, row: 2, column: 3, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 2 }] } }],
});

export const TALENT_RUNEWARD_SANCTUARY_SHELL = defineTalent({
  id: 'talent.runeward_sanctuary_shell', name: 'Sanctuary Shell', kind: 'ability',
  description: 'Teaches Sanctuary Shell, fortifying armor (+2) for 5 turns and washing away 1 harmful status.', hint: HINT_AEGIS,
  tags: ['buff', 'defense'], tree: TREE_RUNEWARD_AEGIS.id, row: 3, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_SANCTUARY_SHELL.id }],
});

export const TALENT_RUNEWARD_STEADY_MIND = defineTalent({
  id: 'talent.runeward_steady_mind', name: 'Steady Mind', kind: 'passive',
  description: 'Keeps focus under siege: +1 max HP and +5% Status Resist per rank.', hint: HINT_AEGIS,
  tags: ['defense'], tree: TREE_RUNEWARD_AEGIS.id, row: 3, column: 1, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 1 }, { stat: 'statusResist', op: 'add', value: 5 }] } }],
});

export const TALENT_RUNEWARD_AEGIS_VOW = defineTalent({
  id: 'talent.runeward_aegis_vow', name: 'Aegis Vow', kind: 'passive',
  description: 'Shares a protective ward across the company: +2 max HP and +5% Status Resist for the party. Pick this or Ward of Last Breath.', hint: HINT_AEGIS,
  tags: ['defense', 'party'], tree: TREE_RUNEWARD_AEGIS.id, row: 3, column: 2,
  exclusiveGroup: 'talent_tree.runeward_aegis.row3',
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }, { stat: 'statusResist', op: 'add', value: 5 }] } }],
});

export const TALENT_RUNEWARD_WARD_OF_LAST_BREATH = defineTalent({
  id: 'talent.runeward_ward_of_last_breath', name: 'Ward of Last Breath', kind: 'ability',
  description: 'Teaches Ward of Last Breath, surviving a lethal blow once per floor at 1 HP with a protective Ward. Pick this or Aegis Vow.', hint: HINT_AEGIS,
  tags: ['buff', 'defense'], tree: TREE_RUNEWARD_AEGIS.id, row: 3, column: 3,
  exclusiveGroup: 'talent_tree.runeward_aegis.row3',
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_WARD_OF_LAST_BREATH.id }],
});

export const TALENT_RUNEWARD_WIDE_BECKON = defineTalent({
  id: 'talent.runeward_wide_beckon', name: 'Wide Beckon', kind: 'upgrade',
  description: 'Shortens Beckoning Sigil cooldown by 2 turns per rank, and adds +1 radius at rank 2.', hint: HINT_AEGIS,
  tags: ['control', 'area'], tree: TREE_RUNEWARD_AEGIS.id, row: 4, column: 0, maxRank: 2,
  requires: [TALENT_RUNEWARD_BECKONING_SIGIL.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_BECKONING_SIGIL.id], cooldownAdd: -2, radiusByRank: [0, 1] }],
});

export const TALENT_RUNEWARD_THICKENED_SHELL = defineTalent({
  id: 'talent.runeward_thickened_shell', name: 'Thickened Shell', kind: 'upgrade',
  description: 'Sanctuary Shell grants +1 armor potency and lasts +1 turn longer per rank.', hint: HINT_AEGIS,
  tags: ['buff', 'defense'], tree: TREE_RUNEWARD_AEGIS.id, row: 4, column: 1, maxRank: 2,
  requires: [TALENT_RUNEWARD_SANCTUARY_SHELL.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_SANCTUARY_SHELL.id], statusPotencyAdd: 1, effectTurnsAdd: 1 }],
});

export const TALENT_RUNEWARD_THRIFTY_WARDS = defineTalent({
  id: 'talent.runeward_thrifty_wards', name: 'Thrifty Wards', kind: 'upgrade',
  description: 'Per rank, Runic Ward and Interpose Ward absorb 2 more, Siphon Mend restores 2 more HP, and all three recover 10% faster.', hint: HINT_AEGIS,
  tags: ['defense', 'ward'], tree: TREE_RUNEWARD_AEGIS.id, row: 4, column: 2, maxRank: 2,
  requires: [TALENT_RUNEWARD_INTERPOSE_WARD.id],
  grants: [{ kind: 'abilityMod', abilities: ['ability.runic_ward', ABILITY_RUNEWARD_INTERPOSE_WARD.id, 'ability.siphon_mend'], cooldownPct: -10, effectAmountAdd: 2, amountKinds: ['ward', 'heal'] }],
});

export const TALENT_RUNEWARD_DOME_OF_CHALK = defineTalent({
  id: 'talent.runeward_dome_of_chalk', name: 'Dome of Chalk', kind: 'capstone',
  description: 'Teaches Dome of Chalk, inscribing a lasting sanctuary zone that wards and fortifies allies inside each turn.', hint: HINT_AEGIS,
  tags: ['buff', 'area'], tree: TREE_RUNEWARD_AEGIS.id, row: 5, column: 1,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_DOME_OF_CHALK.id }],
});

// --- Sigilcraft nodes (15 nodes, 27 spendable points) ------------------------------------------

export const TALENT_RUNEWARD_SNARE_GLYPH = defineTalent({
  id: 'talent.runeward_snare_glyph', name: 'Snare Glyph', kind: 'ability',
  description: 'Teaches Snare Glyph, rooting and chilling a distant foe for 3 turns.', hint: HINT_SIGILCRAFT,
  tags: ['control', 'debuff'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 1, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_SNARE_GLYPH.id }],
});

export const TALENT_RUNEWARD_DEEP_WELL = defineTalent({
  id: 'talent.runeward_deep_well', name: 'Deep Well', kind: 'passive',
  description: 'Widens the inner chalk reserve: +2 max MP per rank.', hint: HINT_SIGILCRAFT,
  tags: ['support'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 1, column: 1, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 2 }] } }],
});

export const TALENT_RUNEWARD_STEADY_HAND = defineTalent({
  id: 'talent.runeward_steady_hand', name: 'Steady Hand', kind: 'passive',
  description: 'Fine brushwork sharpens eye and grip: +1 Accuracy and +3% Identify per rank.', hint: HINT_SIGILCRAFT,
  tags: ['utility'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 1, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }, { stat: 'identify', op: 'add', value: 3 }] } }],
});

export const TALENT_RUNEWARD_NULL_CIRCLE = defineTalent({
  id: 'talent.runeward_null_circle', name: 'Null Circle', kind: 'ability',
  description: 'Teaches Null Circle, silencing enemies in a 1-tile splash and stripping 1 helpful status.', hint: HINT_SIGILCRAFT,
  tags: ['control', 'debuff'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 2, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_NULL_CIRCLE.id }],
});

export const TALENT_RUNEWARD_TIGHTENED_SNARE = defineTalent({
  id: 'talent.runeward_tightened_snare', name: 'Tightened Snare', kind: 'upgrade',
  description: 'Snare Glyph holds +1 turn longer and recovers 1 turn faster per rank.', hint: HINT_SIGILCRAFT,
  tags: ['control'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 2, column: 1, maxRank: 3,
  requires: [TALENT_RUNEWARD_SNARE_GLYPH.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_SNARE_GLYPH.id], effectTurnsAdd: 1, cooldownAdd: -1 }],
});

export const TALENT_RUNEWARD_WARDING_CHALK = defineTalent({
  id: 'talent.runeward_warding_chalk', name: 'Warding Chalk', kind: 'passive',
  description: 'Lines pockets and sleeves with protective dust: +2 max HP and +5% Status Resist per rank.', hint: HINT_SIGILCRAFT,
  tags: ['defense'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 2, column: 2, maxRank: 2,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }, { stat: 'statusResist', op: 'add', value: 5 }] } }],
});

export const TALENT_RUNEWARD_SIPHONING_LINES = defineTalent({
  id: 'talent.runeward_siphoning_lines', name: 'Siphoning Lines', kind: 'upgrade',
  description: 'Siphon Mend restores +2 more HP and recovers 1 turn faster per rank. Its damage is unchanged.', hint: HINT_SIGILCRAFT,
  tags: ['heal'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 2, column: 3, maxRank: 2,
  grants: [{ kind: 'abilityMod', abilities: ['ability.siphon_mend'], effectAmountAdd: 2, amountKinds: ['heal'], cooldownAdd: -1 }],
});

export const TALENT_RUNEWARD_MIRE_RUNE = defineTalent({
  id: 'talent.runeward_mire_rune', name: 'Mire Rune', kind: 'ability',
  description: 'Teaches Mire Rune, scribing a lasting ground zone that chills and weakens foes inside each turn.', hint: HINT_SIGILCRAFT,
  tags: ['control', 'area'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 3, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_MIRE_RUNE.id }],
});

export const TALENT_RUNEWARD_RUNE_SENSE = defineTalent({
  id: 'talent.runeward_rune_sense', name: 'Rune Sense', kind: 'passive',
  description: 'Reads hidden sigils and incoming lunges early: +1 Evasion and +4% Trap Spotting per rank.', hint: HINT_SIGILCRAFT,
  tags: ['defense', 'utility'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 3, column: 1, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'evasion', op: 'add', value: 1 }, { stat: 'trapSpot', op: 'add', value: 4 }] } }],
});

export const TALENT_RUNEWARD_WIDE_CIRCLES = defineTalent({
  id: 'talent.runeward_wide_circles', name: 'Wide Circles', kind: 'upgrade',
  description: 'Expands Null Circle and Mire Rune by +1 radius. Pick this or Etched in Stone.', hint: HINT_SIGILCRAFT,
  tags: ['control', 'area'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 3, column: 2,
  exclusiveGroup: 'talent_tree.runeward_sigilcraft.row3',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_NULL_CIRCLE.id, ABILITY_RUNEWARD_MIRE_RUNE.id], radiusAdd: 1 }],
});

export const TALENT_RUNEWARD_ETCHED_IN_STONE = defineTalent({
  id: 'talent.runeward_etched_in_stone', name: 'Etched in Stone', kind: 'upgrade',
  description: 'Null Circle and Mire Rune last +3 turns longer and cost 1 less MP. Pick this or Wide Circles.', hint: HINT_SIGILCRAFT,
  tags: ['control'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 3, column: 3,
  exclusiveGroup: 'talent_tree.runeward_sigilcraft.row3',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_NULL_CIRCLE.id, ABILITY_RUNEWARD_MIRE_RUNE.id], effectTurnsAdd: 3, mpAdd: -1 }],
});

export const TALENT_RUNEWARD_HUSHING_INK = defineTalent({
  id: 'talent.runeward_hushing_ink', name: 'Hushing Ink', kind: 'upgrade',
  description: 'Null Circle lasts +1 turn longer and recovers 2 turns faster per rank.', hint: HINT_SIGILCRAFT,
  tags: ['control'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 4, column: 0, maxRank: 2,
  requires: [TALENT_RUNEWARD_NULL_CIRCLE.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_NULL_CIRCLE.id], effectTurnsAdd: 1, cooldownAdd: -2 }],
});

export const TALENT_RUNEWARD_EXPLOIT_BINDINGS = defineTalent({
  id: 'talent.runeward_exploit_bindings', name: 'Exploit Bindings', kind: 'passive',
  description: 'Strikes cleanly into snared targets: +1 Accuracy and +1 Damage per rank against Rooted, Chilled, Weakened or Silenced foes.', hint: HINT_SIGILCRAFT,
  tags: ['offense', 'control'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 4, column: 1, maxRank: 2,
  grants: [
    {
      kind: 'bundle',
      bundle: {
        conditional: [
          {
            stat: 'accuracy',
            op: 'add',
            value: 1,
            when: [{ kind: 'status', statuses: ['status.rooted', 'status.chilled', 'status.weakened', 'status.silenced'] }],
          },
          {
            stat: 'damage',
            op: 'add',
            value: 1,
            when: [{ kind: 'status', statuses: ['status.rooted', 'status.chilled', 'status.weakened', 'status.silenced'] }],
          },
        ],
      },
    },
  ],
});

export const TALENT_RUNEWARD_SWIFT_SCRIBE = defineTalent({
  id: 'talent.runeward_swift_scribe', name: 'Swift Scribe', kind: 'upgrade',
  description: 'Snare Glyph, Null Circle and Mire Rune recover 12% faster per rank.', hint: HINT_SIGILCRAFT,
  tags: ['control'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 4, column: 2, maxRank: 2,
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_SNARE_GLYPH.id, ABILITY_RUNEWARD_NULL_CIRCLE.id, ABILITY_RUNEWARD_MIRE_RUNE.id], cooldownPct: -12 }],
});

export const TALENT_RUNEWARD_SEAL_OF_REPULSION = defineTalent({
  id: 'talent.runeward_seal_of_repulsion', name: 'Seal of Repulsion', kind: 'capstone',
  description: 'Teaches Seal of Repulsion, blasting nearby foes back 2 tiles while dazzling, weakening and damaging them.', hint: HINT_SIGILCRAFT,
  tags: ['control', 'area'], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 5, column: 1,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_SEAL_OF_REPULSION.id }],
});

// --- Spellblade nodes (14 nodes, 26 spendable points) ------------------------------------------

export const TALENT_RUNEWARD_RUNE_STRIKE = defineTalent({
  id: 'talent.runeward_rune_strike', name: 'Rune Strike', kind: 'ability',
  description: 'Teaches Rune Strike, a melee blow (+2 damage) that leaves the target Exposed on a hit.', hint: HINT_SPELLBLADE,
  tags: ['damage', 'debuff'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 1, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_RUNE_STRIKE.id }],
});

export const TALENT_RUNEWARD_CARVED_STAVE = defineTalent({
  id: 'talent.runeward_carved_stave', name: 'Carved Stave', kind: 'passive',
  description: 'Weights rune-scribed staves and maces for close blows: +1 Damage per rank when wielding a staff or blunt weapon.', hint: HINT_SPELLBLADE,
  tags: ['offense'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 1, column: 1, maxRank: 3,
  grants: [
    {
      kind: 'bundle',
      bundle: {
        conditional: [
          { stat: 'damage', op: 'add', value: 1, when: [{ kind: 'weapon', families: ['staff', 'blunt'] }] },
          {
            stat: 'damage',
            op: 'add',
            value: 1,
            abilities: [ABILITY_RUNEWARD_RUNE_STRIKE.id],
            when: [{ kind: 'weapon', families: ['staff', 'blunt'] }],
          },
        ],
      },
    },
  ],
});

export const TALENT_RUNEWARD_SHARP_SIGHT = defineTalent({
  id: 'talent.runeward_sharp_sight', name: 'Sharp Sight', kind: 'passive',
  description: 'Spots gaps in plate and scale: +1 Accuracy per rank.', hint: HINT_SPELLBLADE,
  tags: ['offense'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 1, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] } }],
});

export const TALENT_RUNEWARD_ARCANE_LASH = defineTalent({
  id: 'talent.runeward_arcane_lash', name: 'Arcane Lash', kind: 'ability',
  description: 'Teaches Arcane Lash, striking a foe within 2 tiles with rune fire and leaving it Burning.', hint: HINT_SPELLBLADE,
  tags: ['damage', 'debuff'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 2, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_ARCANE_LASH.id }],
});

export const TALENT_RUNEWARD_HONED_RUNES = defineTalent({
  id: 'talent.runeward_honed_runes', name: 'Honed Runes', kind: 'upgrade',
  description: 'Rune Strike deals +1 strike damage and recovers 1 turn faster per rank.', hint: HINT_SPELLBLADE,
  tags: ['damage'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 2, column: 1, maxRank: 3,
  requires: [TALENT_RUNEWARD_RUNE_STRIKE.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_RUNE_STRIKE.id], strikeDamageAdd: 1, cooldownAdd: -1 }],
});

export const TALENT_RUNEWARD_BATTLE_TEMPER = defineTalent({
  id: 'talent.runeward_battle_temper', name: 'Battle Temper', kind: 'passive',
  description: 'Builds endurance for frontline spellcasting: +2 max HP and +1 max MP per rank.', hint: HINT_SPELLBLADE,
  tags: ['defense', 'offense'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 2, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }, { stat: 'mp', op: 'add', value: 1 }] } }],
});

export const TALENT_RUNEWARD_SHATTERING_SWEEP = defineTalent({
  id: 'talent.runeward_shattering_sweep', name: 'Shattering Sweep', kind: 'ability',
  description: 'Teaches Shattering Sweep, damaging adjacent foes and pushing them back 1 tile.', hint: HINT_SPELLBLADE,
  tags: ['damage', 'area'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 3, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_SHATTERING_SWEEP.id }],
});

export const TALENT_RUNEWARD_EMBER_ETCHING = defineTalent({
  id: 'talent.runeward_ember_etching', name: 'Ember Etching', kind: 'upgrade',
  description: 'Arcane Lash deals +1 damage and burns +1 turn longer per rank.', hint: HINT_SPELLBLADE,
  tags: ['damage', 'debuff'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 3, column: 1, maxRank: 3,
  requires: [TALENT_RUNEWARD_ARCANE_LASH.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_ARCANE_LASH.id], effectAmountAdd: 1, effectTurnsAdd: 1 }],
});

export const TALENT_RUNEWARD_THORNS_OF_CHALK = defineTalent({
  id: 'talent.runeward_thorns_of_chalk', name: 'Thorns of Chalk', kind: 'passive',
  description: 'Answers melee hits with ember-chalk: when struck, the attacker is left Burning for 2 turns. Pick this or Siphoning Edge.', hint: HINT_SPELLBLADE,
  tags: ['damage', 'debuff'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 3, column: 2,
  exclusiveGroup: 'talent_tree.runeward_spellblade.row3',
  grants: [{ kind: 'bundle', bundle: { triggers: [{ on: 'trigger.struck', effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 2, to: 'other' }] }] } }],
});

export const TALENT_RUNEWARD_SIPHONING_EDGE = defineTalent({
  id: 'talent.runeward_siphoning_edge', name: 'Siphoning Edge', kind: 'passive',
  description: 'Draws a spark of vigor from every landed blow, healing 1 HP on hit. Pick this or Thorns of Chalk.', hint: HINT_SPELLBLADE,
  tags: ['heal', 'offense'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 3, column: 3,
  exclusiveGroup: 'talent_tree.runeward_spellblade.row3',
  grants: [{ kind: 'bundle', bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'heal', amount: 1, to: 'self' }] }] } }],
});

export const TALENT_RUNEWARD_SPELLBLADES_TEMPO = defineTalent({
  id: 'talent.runeward_spellblades_tempo', name: "Spellblade's Tempo", kind: 'passive',
  description: 'Each kill cuts Rune Strike and Arcane Lash cooldowns by 2 turns per rank.', hint: HINT_SPELLBLADE,
  tags: ['offense'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 4, column: 0, maxRank: 2,
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_RUNE_STRIKE.id, ABILITY_RUNEWARD_ARCANE_LASH.id], cutOnKill: 2 }],
});

export const TALENT_RUNEWARD_CRACKLING_FOLLOW_UP = defineTalent({
  id: 'talent.runeward_crackling_follow_up', name: 'Crackling Follow-up', kind: 'passive',
  description: 'Punishes seared or open armor: +1 damage per rank with plain blows and Rune Strike against Exposed or Burning foes.', hint: HINT_SPELLBLADE,
  tags: ['offense'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 4, column: 1, maxRank: 2,
  grants: [
    {
      kind: 'bundle',
      bundle: {
        conditional: [
          { stat: 'damage', op: 'add', value: 1, when: [{ kind: 'status', statuses: ['status.exposed', 'status.burning'] }] },
          {
            stat: 'damage',
            op: 'add',
            value: 1,
            abilities: [ABILITY_RUNEWARD_RUNE_STRIKE.id],
            when: [{ kind: 'status', statuses: ['status.exposed', 'status.burning'] }],
          },
        ],
      },
    },
  ],
});

export const TALENT_RUNEWARD_WIDE_SWEEP = defineTalent({
  id: 'talent.runeward_wide_sweep', name: 'Wide Sweep', kind: 'upgrade',
  description: 'Shattering Sweep deals +2 damage and recovers 2 turns faster per rank.', hint: HINT_SPELLBLADE,
  tags: ['damage', 'area'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 4, column: 2, maxRank: 2,
  requires: [TALENT_RUNEWARD_SHATTERING_SWEEP.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RUNEWARD_SHATTERING_SWEEP.id], effectAmountAdd: 2, cooldownAdd: -2 }],
});

export const TALENT_RUNEWARD_SUNDER_THE_WARD = defineTalent({
  id: 'talent.runeward_sunder_the_ward', name: 'Sunder the Ward', kind: 'capstone',
  description: 'Teaches Sunder the Ward, blasting nearby foes with arcane fire, exposing and burning them while raising a self Ward.', hint: HINT_SPELLBLADE,
  tags: ['damage', 'area'], tree: TREE_RUNEWARD_SPELLBLADE.id, row: 5, column: 1,
  grants: [{ kind: 'ability', ability: ABILITY_RUNEWARD_SUNDER_THE_WARD.id }],
});
