/**
 * The Reaver's Bloodrage tree (ETH-202): fighting hurt, where kills feed the Reaver and wounds make it hit
 * harder. 26 spendable points. Numbers are the design page's first drafts (`#tree-reaver`); ETH-146 tunes them.
 */
import { ABILITY_BLOOD_TITHE } from './classAbilities';
import {
  ABILITY_REAVER_BERSERK,
  ABILITY_REAVER_RECKLESS_SWING,
  ABILITY_REAVER_UNDYING_RAGE,
  reaverBonus,
} from './reaverAbilities';
import { reaverNode } from './reaverNodes';
import { defineTalentTree } from './talents';

export const TREE_REAVER_BLOODRAGE = defineTalentTree({
  id: 'talent_tree.reaver_bloodrage',
  name: 'Bloodrage',
  description: 'Fighting hurt: kills feed the Reaver, and wounds make it hit harder.',
  hint: 'The Reaver’s self-sustain and berserk talent tree.',
  tags: ['offense', 'sustain'],
  classId: 'class.reaver',
  order: 1,
});

const T = TREE_REAVER_BLOODRAGE;
const SWING = ABILITY_REAVER_RECKLESS_SWING.id;
const BERSERK = ABILITY_REAVER_BERSERK.id;
const TITHE = ABILITY_BLOOD_TITHE.id;

// Row 1 (8 points)
export const TALENT_REAVER_RECKLESS_SWING = reaverNode(T, {
  key: 'reckless_swing', name: 'Reckless Swing', kind: 'ability', row: 1, column: 0, tags: ['damage'],
  description: 'Teaches Reckless Swing: a wild weapon blow with 2 less accuracy and 4 more damage. Cooldown 6.',
  grants: [{ kind: 'ability', ability: SWING }],
});
export const TALENT_REAVER_THICK_BLOOD = reaverNode(T, {
  key: 'thick_blood', name: 'Thick Blood', kind: 'passive', row: 1, column: 1, maxRank: 5, tags: ['defense'],
  description: 'Grants +3 maximum HP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 3 }] } }],
});
export const TALENT_REAVER_THIRST = reaverNode(T, {
  key: 'thirst', name: 'Thirst', kind: 'upgrade', row: 1, column: 2, maxRank: 2, tags: ['heal'],
  description: 'Blood Tithe heals 1 more per rank.',
  grants: [{ kind: 'abilityMod', abilities: [TITHE], effectAmountAdd: 1 }],
});

// Row 2 (6 points)
export const TALENT_REAVER_BERSERK = reaverNode(T, {
  key: 'berserk', name: 'Berserk', kind: 'ability', row: 2, column: 0, tags: ['buff'],
  description: 'Teaches Berserk: Hasted and Emboldened (+1 accuracy, +1 damage) for 4 turns. Cooldown 25.',
  grants: [{ kind: 'ability', ability: BERSERK }],
});
export const TALENT_REAVER_PAIN_FUELS = reaverNode(T, {
  key: 'pain_fuels', name: 'Pain Fuels', kind: 'passive', row: 2, column: 1, maxRank: 3, tags: ['offense'],
  description: '+1 damage per rank while below half HP, for plain blows and the Reaver’s damaging abilities.',
  grants: [{ kind: 'bundle', bundle: { conditional: reaverBonus('damage', 1, [{ kind: 'hpBelow', pct: 50, who: 'self' }]) } }],
});
export const TALENT_REAVER_FEAST = reaverNode(T, {
  key: 'feast', name: 'Feast', kind: 'upgrade', row: 2, column: 2, maxRank: 2, tags: ['heal'],
  description: 'Blood Tithe’s cooldown is 1 shorter per rank.',
  grants: [{ kind: 'abilityMod', abilities: [TITHE], cooldownAdd: -1 }],
});

// Row 3 (4 points)
export const TALENT_REAVER_IRON_GUT = reaverNode(T, {
  key: 'iron_gut', name: 'Iron Gut', kind: 'passive', row: 3, column: 0, maxRank: 3, tags: ['defense'],
  description: 'Grants +5% status resistance per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});
export const TALENT_REAVER_WILD_ABANDON = reaverNode(T, {
  key: 'wild_abandon', name: 'Wild Abandon', kind: 'upgrade', row: 3, column: 1, pick: true, requires: ['berserk'], tags: ['buff'],
  description: 'Berserk lasts 2 more turns (a pick-one with Cold Fury).',
  grants: [{ kind: 'abilityMod', abilities: [BERSERK], effectTurnsAdd: 2 }],
});
export const TALENT_REAVER_COLD_FURY = reaverNode(T, {
  key: 'cold_fury', name: 'Cold Fury', kind: 'upgrade', row: 3, column: 2, pick: true, requires: ['berserk'], tags: ['buff'],
  description: 'Berserk also makes the Reaver Steadied for 4 turns, so it cannot be stunned (a pick-one with Wild Abandon).',
  grants: [{ kind: 'abilityMod', abilities: [BERSERK], addEffects: [{ effect: { kind: 'applyStatus', status: 'status.steadied', turns: 4, to: 'self' } }] }],
});

// Row 4 (7 points)
export const TALENT_REAVER_BLOOD_FOR_BLOOD = reaverNode(T, {
  key: 'blood_for_blood', name: 'Blood for Blood', kind: 'upgrade', row: 4, column: 0, maxRank: 3, requires: ['reckless_swing'], tags: ['damage'],
  description: 'Reckless Swing has 1 less cooldown and deals 1 more damage per rank.',
  grants: [{ kind: 'abilityMod', abilities: [SWING], cooldownAdd: -1, strikeDamageAdd: 1 }],
});
export const TALENT_REAVER_SCARRED_HIDE = reaverNode(T, {
  key: 'scarred_hide', name: 'Scarred Hide', kind: 'passive', row: 4, column: 1, tags: ['defense'],
  description: 'Grants +1 armor, so blows land softer.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 1 }] } }],
});
export const TALENT_REAVER_SAVAGERY = reaverNode(T, {
  key: 'savagery', name: 'Savagery', kind: 'passive', row: 4, column: 2, maxRank: 3, tags: ['offense'],
  description: 'Grants +1 accuracy per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] } }],
});

// Row 5 (1 point)
export const TALENT_REAVER_UNDYING_RAGE = reaverNode(T, {
  key: 'undying_rage', name: 'Undying Rage', kind: 'capstone', row: 5, column: 0, tags: ['buff'],
  description:
    'Teaches Undying Rage: when a blow would drop the Reaver to 0 HP, it stays at 1 HP and goes Berserk (Hasted and Emboldened) for 4 turns. Works once on each floor, even while Stunned.',
  grants: [{ kind: 'ability', ability: ABILITY_REAVER_UNDYING_RAGE.id }],
});
