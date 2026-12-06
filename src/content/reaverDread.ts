/**
 * The Reaver's Dread tree (ETH-202): fear as a weapon, with foes that flee, falter and hit softer. 25
 * spendable points. The Menace node also unlocks the Dreadbringer role (Nate, 2026-12-06). Numbers are the
 * design page's first drafts (`#tree-reaver`); ETH-146 tunes them.
 */
import {
  ABILITY_REAVER_BELLOW,
  ABILITY_REAVER_COWING_BLOW,
  ABILITY_REAVER_HARBINGER,
  ABILITY_REAVER_MENACE,
  reaverBonus,
} from './reaverAbilities';
import { reaverNode } from './reaverNodes';
import { STATUS_SHAKEN } from './reaverStatuses';
import { ROLE_DREADBRINGER } from './tacticsClassRoles';
import { defineTalentTree } from './talents';

export const TREE_REAVER_DREAD = defineTalentTree({
  id: 'talent_tree.reaver_dread',
  name: 'Dread',
  description: 'Fear as a weapon: foes that flee, falter and hit softer.',
  hint: 'The Reaver’s fear and intimidation talent tree.',
  tags: ['control', 'debuff'],
  classId: 'class.reaver',
  order: 2,
});

const T = TREE_REAVER_DREAD;
const MENACE = ABILITY_REAVER_MENACE.id;
const BELLOW = ABILITY_REAVER_BELLOW.id;
const COWING = ABILITY_REAVER_COWING_BLOW.id;
const FEARED = 'status.feared';
const WEAKENED = 'status.weakened';

// Row 1 (7 points)
export const TALENT_REAVER_MENACE = reaverNode(T, {
  key: 'menace', name: 'Menace', kind: 'ability', row: 1, column: 0, tags: ['debuff'],
  description:
    'Teaches Menace: a foe in sight within 4 tiles is Weakened (deals less damage) for 5 turns. Cooldown 10. Also unlocks the Dreadbringer role, which frightens before it charges.',
  grants: [
    { kind: 'ability', ability: MENACE },
    { kind: 'tactic', tactic: ROLE_DREADBRINGER.id },
  ],
});
export const TALENT_REAVER_HEAVY_ARM = reaverNode(T, {
  key: 'heavy_arm', name: 'Heavy Arm', kind: 'passive', row: 1, column: 1, maxRank: 3, tags: ['offense'],
  description: 'Grants +1 damage per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 1 }] } }],
});
export const TALENT_REAVER_HARD_EYES = reaverNode(T, {
  key: 'hard_eyes', name: 'Hard Eyes', kind: 'passive', row: 1, column: 2, maxRank: 3, tags: ['defense'],
  description: 'Grants +5% status resistance per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});

// Row 2 (5 points)
export const TALENT_REAVER_BELLOW = reaverNode(T, {
  key: 'bellow', name: 'Bellow', kind: 'ability', row: 2, column: 0, tags: ['control', 'area'],
  description: 'Teaches Bellow: every foe within 2 tiles is Feared (flees from the Reaver) for 3 turns. Cooldown 20.',
  grants: [{ kind: 'ability', ability: BELLOW }],
});
export const TALENT_REAVER_WITHERING_GLARE = reaverNode(T, {
  key: 'withering_glare', name: 'Withering Glare', kind: 'upgrade', row: 2, column: 1, maxRank: 2, requires: ['menace'], tags: ['debuff'],
  description: 'Menace’s Weakened takes off 1 more damage per rank (3, then 4).',
  grants: [{ kind: 'abilityMod', abilities: [MENACE], statusPotencyAdd: 0.5, potencyStatuses: [WEAKENED] }],
});
export const TALENT_REAVER_CARRYING_VOICE = reaverNode(T, {
  key: 'carrying_voice', name: 'Carrying Voice', kind: 'upgrade', row: 2, column: 2, maxRank: 2, requires: ['bellow'], tags: ['control'],
  description: 'Bellow has 3 less cooldown per rank, and reaches 1 tile further at rank 2.',
  grants: [{ kind: 'abilityMod', abilities: [BELLOW], cooldownAdd: -3, radiusByRank: [0, 1] }],
});

// Row 3 (7 points)
export const TALENT_REAVER_COWING_BLOW = reaverNode(T, {
  key: 'cowing_blow', name: 'Cowing Blow', kind: 'ability', row: 3, column: 0, tags: ['damage', 'control'],
  description: 'Teaches Cowing Blow: a weapon blow that leaves the foe Feared for 2 turns on a hit. Cooldown 12.',
  grants: [{ kind: 'ability', ability: COWING }],
});
export const TALENT_REAVER_THICK_NECK = reaverNode(T, {
  key: 'thick_neck', name: 'Thick Neck', kind: 'passive', row: 3, column: 1, maxRank: 5, tags: ['defense'],
  description: 'Grants +3 maximum HP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 3 }] } }],
});
export const TALENT_REAVER_ROUT = reaverNode(T, {
  key: 'rout', name: 'Rout', kind: 'passive', row: 3, column: 2, pick: true, tags: ['offense'],
  description: '+2 damage against Feared foes, for plain blows and the Reaver’s damaging abilities (a pick-one with Hollowed).',
  grants: [{ kind: 'bundle', bundle: { conditional: reaverBonus('damage', 2, [{ kind: 'status', statuses: [FEARED] }]) } }],
});
export const TALENT_REAVER_HOLLOWED = reaverNode(T, {
  key: 'hollowed', name: 'Hollowed', kind: 'upgrade', row: 3, column: 3, pick: true, requires: ['menace'], tags: ['debuff'],
  description: `Menace also leaves the foe ${STATUS_SHAKEN.name} (−1 accuracy) for 5 turns (a pick-one with Rout).`,
  grants: [{ kind: 'abilityMod', abilities: [MENACE], addEffects: [{ effect: { kind: 'applyStatus', status: STATUS_SHAKEN.id, turns: 5, to: 'other' } }] }],
});

// Row 4 (5 points)
export const TALENT_REAVER_LINGERING_DREAD = reaverNode(T, {
  key: 'lingering_dread', name: 'Lingering Dread', kind: 'upgrade', row: 4, column: 0, maxRank: 3, requires: ['bellow'], tags: ['control'],
  description: 'The Feared from Bellow and Cowing Blow lasts 1 more turn per rank.',
  grants: [{ kind: 'abilityMod', abilities: [BELLOW, COWING], effectTurnsAdd: 1 }],
});
export const TALENT_REAVER_PREY_ON_FEAR = reaverNode(T, {
  key: 'prey_on_fear', name: 'Prey on Fear', kind: 'passive', row: 4, column: 1, maxRank: 2, tags: ['offense'],
  description: '+1 accuracy per rank against Feared or Weakened foes, for plain blows and the Reaver’s weapon abilities.',
  grants: [{ kind: 'bundle', bundle: { conditional: reaverBonus('accuracy', 1, [{ kind: 'status', statuses: [FEARED, WEAKENED] }]) } }],
});

// Row 5 (1 point)
export const TALENT_REAVER_HARBINGER = reaverNode(T, {
  key: 'harbinger', name: 'Harbinger', kind: 'capstone', row: 5, column: 0, tags: ['control', 'area'],
  description: 'Teaches Harbinger: every foe within 3 tiles is Feared for 4 turns and Weakened for 6. Cooldown 50.',
  grants: [{ kind: 'ability', ability: ABILITY_REAVER_HARBINGER.id }],
});
