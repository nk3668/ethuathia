/**
 * The Mistcaller's Pyre tree (ETH-204): fire — burning foes, bursts that catch a crowd, and
 * flames that scare. 25 spendable points across 13 nodes; numbers are first drafts for ETH-146
 * (design page, `docs/design/m4-classes.html`, `#tree-mistcaller`).
 */
import { ABILITY_EMBER_BOLT } from './classAbilities';
import {
  ABILITY_MISTCALLER_FIREBURST,
  ABILITY_MISTCALLER_INFERNO,
  ABILITY_MISTCALLER_KINDLE,
  ABILITY_MISTCALLER_SEARING_BRAND,
} from './mistcallerAbilities';
import { mistcallerNode } from './mistcallerNodes';
import { defineTalentTree } from './talents';

export const TREE_MISTCALLER_PYRE = defineTalentTree({
  id: 'talent_tree.mistcaller_pyre',
  name: 'Pyre',
  description: 'Fire: burning foes, bursts that catch a crowd, and flames that scare.',
  hint: 'The Mistcaller’s fire damage and fear talent tree.',
  tags: ['offense', 'debuff'],
  classId: 'class.mistcaller',
  order: 1,
});

const T = TREE_MISTCALLER_PYRE;
const BOLT = ABILITY_EMBER_BOLT.id;
const KINDLE = ABILITY_MISTCALLER_KINDLE.id;
const FIREBURST = ABILITY_MISTCALLER_FIREBURST.id;
const BRAND = ABILITY_MISTCALLER_SEARING_BRAND.id;
const INFERNO = ABILITY_MISTCALLER_INFERNO.id;
const BURNING = 'status.burning';
const FEARED = 'status.feared';

// Row 1 (7 points)
export const TALENT_MISTCALLER_KINDLE = mistcallerNode(T, {
  key: 'kindle',
  name: 'Kindle',
  kind: 'ability',
  row: 1,
  column: 0,
  tags: ['offense', 'debuff'],
  description: 'Teaches Kindle: leaves a foe within 6 tiles Burning (fire damage each turn) for 4 turns. 3 MP, cooldown 6.',
  grants: [{ kind: 'ability', ability: KINDLE }],
});
export const TALENT_MISTCALLER_EMBER_FOCUS = mistcallerNode(T, {
  key: 'ember_focus',
  name: 'Ember Focus',
  kind: 'upgrade',
  row: 1,
  column: 1,
  maxRank: 3,
  tags: ['offense'],
  description: 'Ember Bolt deals 1 more damage per rank.',
  grants: [{ kind: 'abilityMod', abilities: [BOLT], effectAmountAdd: 1 }],
});
export const TALENT_MISTCALLER_STOKED = mistcallerNode(T, {
  key: 'stoked',
  name: 'Stoked',
  kind: 'upgrade',
  row: 1,
  column: 2,
  maxRank: 3,
  requires: ['kindle'],
  tags: ['offense', 'debuff'],
  description: 'Kindle’s Burning deals 1 more fire damage a turn per rank (3, then 4, then 5).',
  grants: [{ kind: 'abilityMod', abilities: [KINDLE], statusPotencyAdd: 0.5, potencyStatuses: [BURNING] }],
});

// Row 2 (6 points)
export const TALENT_MISTCALLER_FIREBURST = mistcallerNode(T, {
  key: 'fireburst',
  name: 'Fireburst',
  kind: 'ability',
  row: 2,
  column: 0,
  tags: ['offense', 'area'],
  description: 'Teaches Fireburst: deals 4 plus a third of Wits fire damage and 2 turns of Burning to a foe and those within 1 tile. 6 MP, cooldown 14.',
  grants: [{ kind: 'ability', ability: FIREBURST }],
});
export const TALENT_MISTCALLER_WILDFIRE = mistcallerNode(T, {
  key: 'wildfire',
  name: 'Wildfire',
  kind: 'upgrade',
  row: 2,
  column: 1,
  maxRank: 2,
  requires: ['fireburst'],
  tags: ['offense', 'area'],
  description: 'Fireburst: −2 cooldown per rank, and +1 radius at rank 2.',
  grants: [{ kind: 'abilityMod', abilities: [FIREBURST], cooldownAdd: -2, radiusByRank: [0, 1] }],
});
export const TALENT_MISTCALLER_KINDLED_WILL = mistcallerNode(T, {
  key: 'kindled_will',
  name: 'Kindled Will',
  kind: 'passive',
  row: 2,
  column: 2,
  maxRank: 3,
  tags: ['defense'],
  description: 'Grants +5% status resistance per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});

// Row 3 (7 points spendable; pick-one between Fuel the Blaze and Quick Kindling)
export const TALENT_MISTCALLER_SEARING_BRAND = mistcallerNode(T, {
  key: 'searing_brand',
  name: 'Searing Brand',
  kind: 'ability',
  row: 3,
  column: 0,
  tags: ['control', 'debuff'],
  description: 'Teaches Searing Brand: leaves a foe within 5 tiles Feared for 3 turns and Burning for 2 turns. 3 MP, cooldown 15.',
  grants: [{ kind: 'ability', ability: BRAND }],
});
export const TALENT_MISTCALLER_ASHEN_SKIN = mistcallerNode(T, {
  key: 'ashen_skin',
  name: 'Ashen Skin',
  kind: 'passive',
  row: 3,
  column: 1,
  maxRank: 5,
  tags: ['defense'],
  description: 'Grants +2 max HP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }] } }],
});
export const TALENT_MISTCALLER_FUEL_THE_BLAZE = mistcallerNode(T, {
  key: 'fuel_the_blaze',
  name: 'Fuel the Blaze',
  kind: 'upgrade',
  row: 3,
  column: 2,
  pick: true,
  tags: ['offense'],
  description: 'Ember Bolt deals 3 more damage against a Burning foe. Pick this or Quick Kindling.',
  grants: [
    {
      kind: 'bundle',
      bundle: {
        conditional: [{ stat: 'damage', op: 'add', value: 3, abilities: [BOLT], when: [{ kind: 'status', statuses: [BURNING] }] }],
      },
    },
  ],
});
export const TALENT_MISTCALLER_QUICK_KINDLING = mistcallerNode(T, {
  key: 'quick_kindling',
  name: 'Quick Kindling',
  kind: 'upgrade',
  row: 3,
  column: 3,
  pick: true,
  requires: ['kindle'],
  tags: ['offense', 'debuff'],
  description: 'Kindle costs 1 less MP and has −2 cooldown. Pick this or Fuel the Blaze.',
  grants: [{ kind: 'abilityMod', abilities: [KINDLE], mpAdd: -1, cooldownAdd: -2 }],
});

// Row 4 (4 points)
export const TALENT_MISTCALLER_LINGERING_EMBERS = mistcallerNode(T, {
  key: 'lingering_embers',
  name: 'Lingering Embers',
  kind: 'upgrade',
  row: 4,
  column: 0,
  maxRank: 2,
  requires: ['kindle'],
  tags: ['debuff'],
  description: 'Burning from the Mistcaller’s spells lasts 1 more turn per rank.',
  grants: [{ kind: 'abilityMod', abilities: [KINDLE, FIREBURST, BRAND, INFERNO], effectTurnsAdd: 1, turnsStatuses: [BURNING] }],
});
export const TALENT_MISTCALLER_TERROR_OF_FLAME = mistcallerNode(T, {
  key: 'terror_of_flame',
  name: 'Terror of Flame',
  kind: 'upgrade',
  row: 4,
  column: 1,
  maxRank: 2,
  requires: ['searing_brand'],
  tags: ['control'],
  description: 'Searing Brand’s Feared lasts 1 more turn per rank.',
  grants: [{ kind: 'abilityMod', abilities: [BRAND], effectTurnsAdd: 1, turnsStatuses: [FEARED] }],
});

// Row 5 (1 point)
export const TALENT_MISTCALLER_INFERNO = mistcallerNode(T, {
  key: 'inferno',
  name: 'Inferno',
  kind: 'capstone',
  row: 5,
  column: 0,
  tags: ['offense', 'area'],
  description:
    'The Pyre capstone. Deals 8 plus half of Wits fire damage (ignoring armor) and leaves Burning for 4 turns on a foe and every foe within 2 tiles. 10 MP, cooldown 45.',
  grants: [{ kind: 'ability', ability: INFERNO }],
});
