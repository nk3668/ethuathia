/**
 * The Mistcaller's Wellspring tree (ETH-204): water that heals — rain over time, cleansing,
 * and springs on the ground. 25 spendable points across 13 nodes; numbers are first drafts for ETH-146
 * (design page, `docs/design/m4-classes.html`, `#tree-mistcaller`).
 */
import { ABILITY_SPRING_RAIN } from './classAbilities';
import {
  ABILITY_MISTCALLER_FONT_OF_LIFE,
  ABILITY_MISTCALLER_PURIFY,
  ABILITY_MISTCALLER_TIDE_OF_RENEWAL,
  ABILITY_MISTCALLER_WELLSPRING,
} from './mistcallerAbilities';
import { mistcallerNode } from './mistcallerNodes';
import { defineTalentTree } from './talents';

export const TREE_MISTCALLER_WELLSPRING = defineTalentTree({
  id: 'talent_tree.mistcaller_wellspring',
  name: 'Wellspring',
  description: 'Water that heals: rain over time, cleansing, and springs on the ground.',
  hint: 'The Mistcaller’s healing-over-time and cleansing talent tree.',
  tags: ['healing', 'support'],
  classId: 'class.mistcaller',
  order: 0,
});

const T = TREE_MISTCALLER_WELLSPRING;
const RAIN = ABILITY_SPRING_RAIN.id;
const TIDE = ABILITY_MISTCALLER_TIDE_OF_RENEWAL.id;
const SPRING = ABILITY_MISTCALLER_WELLSPRING.id;

// Row 1 (9 points)
export const TALENT_MISTCALLER_PURIFY = mistcallerNode(T, {
  key: 'purify',
  name: 'Purify',
  kind: 'ability',
  row: 1,
  column: 0,
  tags: ['heal'],
  description: 'Teaches Purify: washes away Poisoned, Burning, Bleeding and Chilled from an ally within 5 tiles and heals 3 HP. 3 MP, cooldown 12.',
  grants: [{ kind: 'ability', ability: ABILITY_MISTCALLER_PURIFY.id }],
});
export const TALENT_MISTCALLER_CLEAR_WATER = mistcallerNode(T, {
  key: 'clear_water',
  name: 'Clear Water',
  kind: 'upgrade',
  row: 1,
  column: 1,
  maxRank: 3,
  tags: ['heal'],
  description: 'Spring Rain heals 1 more HP a turn per rank.',
  grants: [{ kind: 'abilityMod', abilities: [RAIN], statusPotencyAdd: 1 }],
});
export const TALENT_MISTCALLER_STILL_WATERS = mistcallerNode(T, {
  key: 'still_waters',
  name: 'Still Waters',
  kind: 'passive',
  row: 1,
  column: 2,
  maxRank: 5,
  tags: ['support'],
  description: 'Grants +2 max MP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 2 }] } }],
});

// Row 2 (5 points)
export const TALENT_MISTCALLER_TIDE_OF_RENEWAL = mistcallerNode(T, {
  key: 'tide_of_renewal',
  name: 'Tide of Renewal',
  kind: 'ability',
  row: 2,
  column: 0,
  tags: ['heal', 'area'],
  description: 'Teaches Tide of Renewal: leaves every ally within 3 tiles Renewing (1 a turn, scaled by Wits) for 6 turns. 5 MP, cooldown 20.',
  grants: [{ kind: 'ability', ability: TIDE }],
});
export const TALENT_MISTCALLER_RISING_TIDE = mistcallerNode(T, {
  key: 'rising_tide',
  name: 'Rising Tide',
  kind: 'upgrade',
  row: 2,
  column: 1,
  maxRank: 2,
  requires: ['tide_of_renewal'],
  tags: ['heal', 'area'],
  description: 'Tide of Renewal: +1 radius per rank (3, then 4, then 5).',
  grants: [{ kind: 'abilityMod', abilities: [TIDE], radiusAdd: 1 }],
});
export const TALENT_MISTCALLER_GENTLE_CURRENT = mistcallerNode(T, {
  key: 'gentle_current',
  name: 'Gentle Current',
  kind: 'upgrade',
  row: 2,
  column: 2,
  maxRank: 2,
  tags: ['heal'],
  description: 'Spring Rain: −1 cooldown per rank.',
  grants: [{ kind: 'abilityMod', abilities: [RAIN], cooldownAdd: -1 }],
});

// Row 3 (5 points spendable; pick-one between Deep Spring and Cleansing Spring)
export const TALENT_MISTCALLER_WELLSPRING = mistcallerNode(T, {
  key: 'wellspring',
  name: 'Wellspring',
  kind: 'ability',
  row: 3,
  column: 0,
  tags: ['heal', 'area'],
  description: 'Teaches Wellspring: places a ground spring for 10 turns that heals allies within 1 tile for 2 HP a turn. 6 MP, cooldown 30.',
  grants: [{ kind: 'ability', ability: SPRING }],
});
export const TALENT_MISTCALLER_SERENITY = mistcallerNode(T, {
  key: 'serenity',
  name: 'Serenity',
  kind: 'passive',
  row: 3,
  column: 1,
  maxRank: 3,
  tags: ['defense'],
  description: 'Grants +5% status resistance per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});
export const TALENT_MISTCALLER_DEEP_SPRING = mistcallerNode(T, {
  key: 'deep_spring',
  name: 'Deep Spring',
  kind: 'upgrade',
  row: 3,
  column: 2,
  pick: true,
  requires: ['wellspring'],
  tags: ['heal'],
  description: 'Wellspring lasts 6 more turns (16 in all). Pick this or Cleansing Spring.',
  grants: [{ kind: 'abilityMod', abilities: [SPRING], effectTurnsAdd: 6 }],
});
export const TALENT_MISTCALLER_CLEANSING_SPRING = mistcallerNode(T, {
  key: 'cleansing_spring',
  name: 'Cleansing Spring',
  kind: 'upgrade',
  row: 3,
  column: 3,
  pick: true,
  requires: ['wellspring'],
  tags: ['heal'],
  description: 'Wellspring also washes away one harmful status a turn from allies inside it. Pick this or Deep Spring.',
  grants: [{ kind: 'abilityMod', abilities: [SPRING], addZoneEffects: [{ kind: 'removeStatus', which: 'harmful', max: 1 }] }],
});

// Row 4 (5 points)
export const TALENT_MISTCALLER_OVERFLOWING = mistcallerNode(T, {
  key: 'overflowing',
  name: 'Overflowing',
  kind: 'upgrade',
  row: 4,
  column: 0,
  maxRank: 3,
  requires: ['tide_of_renewal'],
  tags: ['heal'],
  description: 'Tide of Renewal heals 1 more HP a turn per rank.',
  grants: [{ kind: 'abilityMod', abilities: [TIDE], statusPotencyAdd: 1 }],
});
export const TALENT_MISTCALLER_LASTING_RAIN = mistcallerNode(T, {
  key: 'lasting_rain',
  name: 'Lasting Rain',
  kind: 'upgrade',
  row: 4,
  column: 1,
  maxRank: 2,
  tags: ['heal'],
  description: 'Spring Rain lasts 2 more turns per rank.',
  grants: [{ kind: 'abilityMod', abilities: [RAIN], effectTurnsAdd: 2 }],
});

// Row 5 (1 point)
export const TALENT_MISTCALLER_FONT_OF_LIFE = mistcallerNode(T, {
  key: 'font_of_life',
  name: 'Font of Life',
  kind: 'capstone',
  row: 5,
  column: 0,
  tags: ['heal', 'area'],
  description:
    'The Wellspring capstone. Heals every ally in sight for 10 plus half of Wits at once, and leaves them Renewing for 6 turns. 10 MP, cooldown 60.',
  grants: [{ kind: 'ability', ability: ABILITY_MISTCALLER_FONT_OF_LIFE.id }],
});
