/**
 * The Lorekeeper's Insight tree (ETH-203): a utility tree (Nate, 2026-12-05). MP well spent, items
 * read at a glance, and help that lands before the blow. 25 spendable points.
 */
import { ABILITY_MEND, ABILITY_MENDING_CIRCLE } from './classAbilities';
import { ABILITY_CLARITY, ABILITY_FORESIGHT, ABILITY_MOMENT_OF_CLARITY, ABILITY_UNRAVEL } from './lorekeeperAbilities';
import { lorekeeperNode } from './lorekeeperNodes';
import { defineTalentTree } from './talents';

export const TREE_LOREKEEPER_INSIGHT = defineTalentTree({
  id: 'talent_tree.lorekeeper_insight',
  name: 'Insight',
  description: 'Knowing things: MP well spent, items read at a glance, and help that lands before the blow.',
  hint: 'The Lorekeeper’s utility talent tree.',
  tags: ['utility', 'support'],
  classId: 'class.lorekeeper',
  order: 2,
});

const T = TREE_LOREKEEPER_INSIGHT;
const FORESIGHT = ABILITY_FORESIGHT.id;

export const TALENT_LOREKEEPER_CLARITY = lorekeeperNode(T, {
  key: 'clarity', name: 'Clarity', kind: 'ability', row: 1, column: 0, tags: ['buff'],
  description: 'Teaches Clarity: recovers 4 plus a quarter of Wits MP (7 at Wits 13). Cooldown 30, no MP cost.',
  grants: [{ kind: 'ability', ability: ABILITY_CLARITY.id }],
});
export const TALENT_LOREKEEPER_STUDIED_MIND = lorekeeperNode(T, {
  key: 'studied_mind', name: 'Studied Mind', kind: 'passive', row: 1, column: 1, maxRank: 5,
  description: 'Grants +2 max MP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 2 }] } }],
});
export const TALENT_LOREKEEPER_LORE_OF_THINGS = lorekeeperNode(T, {
  key: 'lore_of_things', name: 'Lore of Things', kind: 'passive', row: 1, column: 2, maxRank: 3, tags: ['utility'],
  description: 'Grants +20% identify chance per rank, so more items are known when picked up or taken from a chest.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'identify', op: 'add', value: 20 }] } }],
});

export const TALENT_LOREKEEPER_FORESIGHT = lorekeeperNode(T, {
  key: 'foresight', name: 'Foresight', kind: 'ability', row: 2, column: 0, tags: ['buff'],
  description: 'Teaches Foresight: an ally in sight within 5 tiles is Foreseen (+2 evasion) for 5 turns. 3 MP, cooldown 15.',
  grants: [{ kind: 'ability', ability: FORESIGHT }],
});
export const TALENT_LOREKEEPER_EFFICIENT_CASTING = lorekeeperNode(T, {
  key: 'efficient_casting', name: 'Efficient Casting', kind: 'upgrade', row: 2, column: 1, maxRank: 2, tags: ['heal'],
  description: 'Mend and Mending Circle cost 1 less MP per rank.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_MEND.id, ABILITY_MENDING_CIRCLE.id], mpAdd: -1 }],
});
export const TALENT_LOREKEEPER_MEASURED_BREATH = lorekeeperNode(T, {
  key: 'measured_breath', name: 'Measured Breath', kind: 'passive', row: 2, column: 2, maxRank: 2,
  description: 'In a fight, MP comes back one turn sooner per rank (every 7 turns, then every 6).',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'mpRecovery', op: 'add', value: 1 }] } }],
});

export const TALENT_LOREKEEPER_UNRAVEL = lorekeeperNode(T, {
  key: 'unravel', name: 'Unravel', kind: 'ability', row: 3, column: 0, tags: ['debuff'],
  description:
    'Teaches Unravel: strips Emboldened, Hasted, Warded, Fortified, Regenerating and Inspired from a foe in sight within 6 tiles. 3 MP, cooldown 15.',
  grants: [{ kind: 'ability', ability: ABILITY_UNRAVEL.id }],
});
export const TALENT_LOREKEEPER_SCHOLARS_CALM = lorekeeperNode(T, {
  key: 'scholars_calm', name: 'Scholar’s Calm', kind: 'passive', row: 3, column: 1, maxRank: 3, tags: ['defense'],
  description: 'Grants +5% status resistance per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});
export const TALENT_LOREKEEPER_SECOND_SIGHT = lorekeeperNode(T, {
  key: 'second_sight', name: 'Second Sight', kind: 'upgrade', row: 3, column: 2, pick: true, requires: ['foresight'], tags: ['buff'],
  description: 'Foresight also leaves the ally Guided (+2 accuracy) for 5 turns (a pick-one with Long Sight).',
  grants: [{ kind: 'abilityMod', abilities: [FORESIGHT], addEffects: [{ effect: { kind: 'applyStatus', status: 'status.guided', turns: 5, to: 'other' } }] }],
});
export const TALENT_LOREKEEPER_LONG_SIGHT = lorekeeperNode(T, {
  key: 'long_sight', name: 'Long Sight', kind: 'upgrade', row: 3, column: 3, pick: true, requires: ['foresight'], tags: ['buff'],
  description: 'Foresight reaches an ally within 8 tiles and lasts 3 more turns (a pick-one with Second Sight).',
  grants: [{ kind: 'abilityMod', abilities: [FORESIGHT], rangeAdd: 3, effectTurnsAdd: 3 }],
});

export const TALENT_LOREKEEPER_RECALL = lorekeeperNode(T, {
  key: 'recall', name: 'Recall', kind: 'upgrade', row: 4, column: 0, maxRank: 2, requires: ['clarity'], tags: ['buff'],
  description: 'Clarity: −6 cooldown per rank.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_CLARITY.id], cooldownAdd: -6 }],
});
export const TALENT_LOREKEEPER_KEEN_ANALYSIS = lorekeeperNode(T, {
  key: 'keen_analysis', name: 'Keen Analysis', kind: 'upgrade', row: 4, column: 1, maxRank: 3, requires: ['unravel'], tags: ['debuff'],
  description: 'Unravel also leaves the foe Exposed for 2 turns per rank.',
  grants: [
    {
      kind: 'abilityMod',
      abilities: [ABILITY_UNRAVEL.id],
      addEffects: [{ effect: { kind: 'applyStatus', status: 'status.exposed', turns: 2, to: 'other' }, perRank: true }],
    },
  ],
});

export const TALENT_LOREKEEPER_MOMENT_OF_CLARITY = lorekeeperNode(T, {
  key: 'moment_of_clarity', name: 'Moment of Clarity', kind: 'capstone', row: 5, column: 0, tags: ['buff', 'area'],
  description:
    'Teaches Moment of Clarity: every ally within 4 tiles has every other ability cooldown cut by 6 turns and regains 4 MP. Cooldown 60, no MP cost.',
  grants: [{ kind: 'ability', ability: ABILITY_MOMENT_OF_CLARITY.id }],
});
