/**
 * The Mistcaller's Undertow tree (ETH-204): water that binds — roots, chill, a shield of water
 * and the pull of the tide. 25 spendable points across 13 nodes; numbers are first drafts for ETH-146
 * (design page, `docs/design/m4-classes.html`, `#tree-mistcaller`).
 */
import {
  ABILITY_MISTCALLER_CHILL_MIST,
  ABILITY_MISTCALLER_GRASPING_TIDE,
  ABILITY_MISTCALLER_RIPTIDE,
  ABILITY_MISTCALLER_WATER_SHIELD,
} from './mistcallerAbilities';
import { mistcallerNode } from './mistcallerNodes';
import { defineTalentTree } from './talents';

export const TREE_MISTCALLER_UNDERTOW = defineTalentTree({
  id: 'talent_tree.mistcaller_undertow',
  name: 'Undertow',
  description: 'Water that binds: roots, chill, a shield of water and the pull of the tide.',
  hint: 'The Mistcaller’s water control and protection talent tree.',
  tags: ['control', 'defense'],
  classId: 'class.mistcaller',
  order: 2,
});

const T = TREE_MISTCALLER_UNDERTOW;
const GRASP = ABILITY_MISTCALLER_GRASPING_TIDE.id;
const SHIELD = ABILITY_MISTCALLER_WATER_SHIELD.id;
const CHILL = ABILITY_MISTCALLER_CHILL_MIST.id;
const RIPTIDE = ABILITY_MISTCALLER_RIPTIDE.id;

// Row 1 (6 points)
export const TALENT_MISTCALLER_GRASPING_TIDE = mistcallerNode(T, {
  key: 'grasping_tide',
  name: 'Grasping Tide',
  kind: 'ability',
  row: 1,
  column: 0,
  tags: ['control'],
  description: 'Teaches Grasping Tide: leaves a foe within 5 tiles Rooted for 3 turns so it cannot move. 3 MP, cooldown 12.',
  grants: [{ kind: 'ability', ability: GRASP }],
});
export const TALENT_MISTCALLER_RIVERBORN = mistcallerNode(T, {
  key: 'riverborn',
  name: 'Riverborn',
  kind: 'passive',
  row: 1,
  column: 1,
  maxRank: 3,
  tags: ['defense'],
  description: 'Grants +1 evasion per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'evasion', op: 'add', value: 1 }] } }],
});
export const TALENT_MISTCALLER_UNDERTOW_PULL = mistcallerNode(T, {
  key: 'undertow_pull',
  name: 'Undertow Pull',
  kind: 'upgrade',
  row: 1,
  column: 2,
  maxRank: 2,
  requires: ['grasping_tide'],
  tags: ['control'],
  description: 'Grasping Tide: Rooted lasts 1 more turn per rank.',
  grants: [{ kind: 'abilityMod', abilities: [GRASP], effectTurnsAdd: 1, turnsStatuses: ['status.rooted'] }],
});

// Row 2 (6 points)
export const TALENT_MISTCALLER_WATER_SHIELD = mistcallerNode(T, {
  key: 'water_shield',
  name: 'Water Shield',
  kind: 'ability',
  row: 2,
  column: 0,
  tags: ['buff'],
  description: 'Teaches Water Shield: wraps an ally within 5 tiles in a Ward that absorbs 4 plus a third of Wits for 8 turns. 4 MP, cooldown 18.',
  grants: [{ kind: 'ability', ability: SHIELD }],
});
export const TALENT_MISTCALLER_BRACING_COLD = mistcallerNode(T, {
  key: 'bracing_cold',
  name: 'Bracing Cold',
  kind: 'upgrade',
  row: 2,
  column: 1,
  maxRank: 2,
  requires: ['water_shield'],
  tags: ['buff'],
  description: 'Water Shield absorbs 2 more damage per rank.',
  grants: [{ kind: 'abilityMod', abilities: [SHIELD], effectAmountAdd: 2 }],
});
export const TALENT_MISTCALLER_TIDECALLER = mistcallerNode(T, {
  key: 'tidecaller',
  name: 'Tidecaller',
  kind: 'passive',
  row: 2,
  column: 2,
  maxRank: 3,
  tags: ['defense'],
  description: 'Grants +5% status resistance per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});

// Row 3 (7 points spendable; pick-one between Drowning Grip and Shield of Ice)
export const TALENT_MISTCALLER_CHILL_MIST = mistcallerNode(T, {
  key: 'chill_mist',
  name: 'Chill Mist',
  kind: 'ability',
  row: 3,
  column: 0,
  tags: ['control', 'area'],
  description: 'Teaches Chill Mist: leaves a foe within 6 tiles and those within 1 tile Chilled (speed ×0.7) for 4 turns. 5 MP, cooldown 16.',
  grants: [{ kind: 'ability', ability: CHILL }],
});
export const TALENT_MISTCALLER_COLD_BLOOD = mistcallerNode(T, {
  key: 'cold_blood',
  name: 'Cold Blood',
  kind: 'passive',
  row: 3,
  column: 1,
  maxRank: 5,
  tags: ['defense'],
  description: 'Grants +2 max HP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }] } }],
});
export const TALENT_MISTCALLER_DROWNING_GRIP = mistcallerNode(T, {
  key: 'drowning_grip',
  name: 'Drowning Grip',
  kind: 'upgrade',
  row: 3,
  column: 2,
  pick: true,
  requires: ['grasping_tide'],
  tags: ['control'],
  description: 'Grasping Tide also leaves the foe Chilled for 3 turns. Pick this or Shield of Ice.',
  grants: [
    {
      kind: 'abilityMod',
      abilities: [GRASP],
      addEffects: [{ effect: { kind: 'applyStatus', status: 'status.chilled', turns: 3, to: 'other' } }],
    },
  ],
});
export const TALENT_MISTCALLER_SHIELD_OF_ICE = mistcallerNode(T, {
  key: 'shield_of_ice',
  name: 'Shield of Ice',
  kind: 'upgrade',
  row: 3,
  column: 3,
  pick: true,
  requires: ['water_shield'],
  tags: ['buff'],
  description: 'Water Shield also leaves the ally Fortified (+1 armor) for 8 turns, as long as the Ward can last. Pick this or Drowning Grip.',
  grants: [
    {
      kind: 'abilityMod',
      abilities: [SHIELD],
      addEffects: [{ effect: { kind: 'applyStatus', status: 'status.fortified', turns: 8, to: 'other' } }],
    },
  ],
});

// Row 4 (5 points)
export const TALENT_MISTCALLER_SPREADING_MIST = mistcallerNode(T, {
  key: 'spreading_mist',
  name: 'Spreading Mist',
  kind: 'upgrade',
  row: 4,
  column: 0,
  maxRank: 2,
  requires: ['chill_mist'],
  tags: ['control', 'area'],
  description: 'Chill Mist: +1 turn per rank, and +1 radius at rank 2.',
  grants: [{ kind: 'abilityMod', abilities: [CHILL], effectTurnsAdd: 1, radiusByRank: [0, 1] }],
});
export const TALENT_MISTCALLER_STILLWATER = mistcallerNode(T, {
  key: 'stillwater',
  name: 'Stillwater',
  kind: 'upgrade',
  row: 4,
  column: 1,
  maxRank: 3,
  requires: ['water_shield'],
  tags: ['buff'],
  description: 'Water Shield: −2 cooldown per rank.',
  grants: [{ kind: 'abilityMod', abilities: [SHIELD], cooldownAdd: -2 }],
});

// Row 5 (1 point)
export const TALENT_MISTCALLER_RIPTIDE = mistcallerNode(T, {
  key: 'riptide',
  name: 'Riptide',
  kind: 'capstone',
  row: 5,
  column: 0,
  tags: ['control', 'area'],
  description:
    'The Undertow capstone. Pushes every foe within 3 tiles back 2 tiles and leaves them Chilled for 4 turns. 10 MP, cooldown 50.',
  grants: [{ kind: 'ability', ability: RIPTIDE }],
});
