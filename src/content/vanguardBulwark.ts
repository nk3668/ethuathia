/**
 * Vanguard Bulwark talent tree (ETH-200): 11 nodes, 26 spendable points, matching
 * `docs/design/m4-classes.html`.
 */
import { defineTalent, defineTalentTree } from './talents';
import {
  ABILITY_VANGUARD_GUARDIAN,
  ABILITY_VANGUARD_LAST_BASTION,
  ABILITY_VANGUARD_SHIELD_WALL,
  ABILITY_VANGUARD_TAUNT,
  ABILITY_VANGUARD_UNYIELDING,
} from './vanguardAbilities';

const HINT_BULWARK = 'A Vanguard talent in the Bulwark tree.';

export const TREE_VANGUARD_BULWARK = defineTalentTree({
  id: 'talent_tree.vanguard_bulwark',
  name: 'Bulwark',
  description: 'Holding the front: draw blows, take them, cover allies.',
  hint: 'The Vanguard’s tanking talent tree: taunts, guards, and unyielding defense.',
  tags: ['defense', 'tanking'],
  classId: 'class.vanguard',
  order: 0,
});

export const TALENT_VANGUARD_TAUNT = defineTalent({
  id: 'talent.vanguard_taunt',
  name: 'Taunt',
  kind: 'ability',
  description: 'Teaches Taunt: foes within 2 tiles in sight are Taunted for 3 turns.',
  hint: HINT_BULWARK,
  tags: ['control', 'tanking'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 1,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_TAUNT.id }],
});

export const TALENT_VANGUARD_THICK_HIDE = defineTalent({
  id: 'talent.vanguard_thick_hide',
  name: 'Thick Hide',
  kind: 'passive',
  description: 'Grants +3 max HP per rank.',
  hint: HINT_BULWARK,
  tags: ['defense'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 1,
  column: 1,
  maxRank: 5,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 3 }] } }],
});

export const TALENT_VANGUARD_SHIELD_WALL = defineTalent({
  id: 'talent.vanguard_shield_wall',
  name: 'Shield Wall',
  kind: 'ability',
  description: 'Teaches Shield Wall: Fortified (+2 armor) for 5 turns.',
  hint: HINT_BULWARK,
  tags: ['defense', 'buff'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 2,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_SHIELD_WALL.id }],
});

export const TALENT_VANGUARD_WIDE_TAUNT = defineTalent({
  id: 'talent.vanguard_wide_taunt',
  name: 'Wide Taunt',
  kind: 'upgrade',
  description: 'Taunt: +1 radius at ranks 2 and 3, and −2 cooldown per rank.',
  hint: HINT_BULWARK,
  tags: ['control', 'tanking'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 2,
  column: 1,
  maxRank: 3,
  requires: [TALENT_VANGUARD_TAUNT.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_TAUNT.id], radiusByRank: [0, 1, 2], cooldownAdd: -2 }],
});

export const TALENT_VANGUARD_STEADFAST = defineTalent({
  id: 'talent.vanguard_steadfast',
  name: 'Steadfast',
  kind: 'passive',
  description: '+5% status resistance per rank.',
  hint: HINT_BULWARK,
  tags: ['defense'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 2,
  column: 2,
  maxRank: 5,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});

export const TALENT_VANGUARD_GUARDIAN = defineTalent({
  id: 'talent.vanguard_guardian',
  name: 'Guardian',
  kind: 'ability',
  description: 'Teaches Guardian: Guards an adjacent ally for 4 turns so blows aimed at them strike the Vanguard.',
  hint: HINT_BULWARK,
  tags: ['defense', 'buff'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 3,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_GUARDIAN.id }],
});

export const TALENT_VANGUARD_UNYIELDING = defineTalent({
  id: 'talent.vanguard_unyielding',
  name: 'Unyielding',
  kind: 'passive',
  description: 'Once a floor, a blow that would drop the Vanguard to 0 leaves 1 HP. Pick this or Second Breath.',
  hint: HINT_BULWARK,
  tags: ['defense'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 3,
  column: 1,
  exclusiveGroup: 'talent_tree.vanguard_bulwark.row3',
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_UNYIELDING.id }],
});

export const TALENT_VANGUARD_SECOND_BREATH = defineTalent({
  id: 'talent.vanguard_second_breath',
  name: 'Second Breath',
  kind: 'upgrade',
  description: 'Second Wind heals half again as much and its cooldown drops by 10. Pick this or Unyielding.',
  hint: HINT_BULWARK,
  tags: ['heal'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 3,
  column: 2,
  exclusiveGroup: 'talent_tree.vanguard_bulwark.row3',
  grants: [{ kind: 'abilityMod', abilities: ['ability.second_wind'], effectAmountPct: 50, cooldownAdd: -10 }],
});

export const TALENT_VANGUARD_BASTION = defineTalent({
  id: 'talent.vanguard_bastion',
  name: 'Bastion',
  kind: 'upgrade',
  description: 'Shield Wall: +1 armor and +1 turn per rank.',
  hint: HINT_BULWARK,
  tags: ['defense'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 4,
  column: 0,
  maxRank: 3,
  requires: [TALENT_VANGUARD_SHIELD_WALL.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_SHIELD_WALL.id], statusPotencyAdd: 1, effectTurnsAdd: 1 }],
});

export const TALENT_VANGUARD_DRILLED_REFLEXES = defineTalent({
  id: 'talent.vanguard_drilled_reflexes',
  name: 'Drilled Reflexes',
  kind: 'passive',
  description: 'Taunt, Shield Wall and Guardian cooldowns −10% per rank.',
  hint: HINT_BULWARK,
  tags: ['defense', 'tanking'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 4,
  column: 1,
  maxRank: 5,
  grants: [
    {
      kind: 'abilityMod',
      abilities: [ABILITY_VANGUARD_TAUNT.id, ABILITY_VANGUARD_SHIELD_WALL.id, ABILITY_VANGUARD_GUARDIAN.id],
      cooldownPct: -10,
    },
  ],
});

export const TALENT_VANGUARD_LAST_BASTION = defineTalent({
  id: 'talent.vanguard_last_bastion',
  name: 'Last Bastion',
  kind: 'capstone',
  description: 'Teaches Last Bastion: when an ally within 3 would fall, they stay at 1 HP and are Guarded for 3 turns, and the Vanguard gains Shield Wall.',
  hint: HINT_BULWARK,
  tags: ['defense', 'buff'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 5,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_LAST_BASTION.id }],
});

export const VANGUARD_BULWARK_TALENTS = [
  TALENT_VANGUARD_TAUNT,
  TALENT_VANGUARD_THICK_HIDE,
  TALENT_VANGUARD_SHIELD_WALL,
  TALENT_VANGUARD_WIDE_TAUNT,
  TALENT_VANGUARD_STEADFAST,
  TALENT_VANGUARD_GUARDIAN,
  TALENT_VANGUARD_UNYIELDING,
  TALENT_VANGUARD_SECOND_BREATH,
  TALENT_VANGUARD_BASTION,
  TALENT_VANGUARD_DRILLED_REFLEXES,
  TALENT_VANGUARD_LAST_BASTION,
] as const;
