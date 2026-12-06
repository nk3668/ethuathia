/**
 * The Lorekeeper's Hexcraft tree (ETH-203): curses that hush the casters, sap the strong and slow
 * the swarm. 25 spendable points. The Frailty node also unlocks the Hexer role (Nate, 2026-12-06).
 */
import { ABILITY_FRAILTY, ABILITY_HUSH, ABILITY_LEADEN_LIMBS, ABILITY_UNMAKING } from './lorekeeperAbilities';
import { lorekeeperNode } from './lorekeeperNodes';
import { defineTalentTree } from './talents';

export const TREE_LOREKEEPER_HEXCRAFT = defineTalentTree({
  id: 'talent_tree.lorekeeper_hexcraft',
  name: 'Hexcraft',
  description: 'Curses: hush the casters, sap the strong, slow the swarm.',
  hint: 'The Lorekeeper’s control and debuff talent tree.',
  tags: ['control', 'debuff'],
  classId: 'class.lorekeeper',
  order: 1,
});

const T = TREE_LOREKEEPER_HEXCRAFT;
const FRAILTY = ABILITY_FRAILTY.id;
const HUSH = ABILITY_HUSH.id;
const LEADEN = ABILITY_LEADEN_LIMBS.id;

export const TALENT_LOREKEEPER_FRAILTY = lorekeeperNode(T, {
  key: 'frailty', name: 'Frailty', kind: 'ability', row: 1, column: 0, tags: ['debuff'],
  description:
    'Teaches Frailty: a foe in sight within 6 tiles is Weakened and Exposed for 5 turns. 2 MP, cooldown 10. Also unlocks the Hexer role, which curses and silences before it fights.',
  grants: [
    { kind: 'ability', ability: FRAILTY },
    { kind: 'tactic', tactic: 'tactic.hexer' },
  ],
});
export const TALENT_LOREKEEPER_STEADY_GAZE = lorekeeperNode(T, {
  key: 'steady_gaze', name: 'Steady Gaze', kind: 'passive', row: 1, column: 1, maxRank: 3,
  description: 'Grants +1 accuracy per rank (the sling lands more often).',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] } }],
});
export const TALENT_LOREKEEPER_BITTER_WORDS = lorekeeperNode(T, {
  key: 'bitter_words', name: 'Bitter Words', kind: 'upgrade', row: 1, column: 2, maxRank: 2, requires: ['frailty'], tags: ['debuff'],
  description: 'Frailty lasts 2 more turns per rank.',
  grants: [{ kind: 'abilityMod', abilities: [FRAILTY], effectTurnsAdd: 2 }],
});

export const TALENT_LOREKEEPER_HUSH = lorekeeperNode(T, {
  key: 'hush', name: 'Hush', kind: 'ability', row: 2, column: 0, tags: ['control'],
  description: 'Teaches Hush: a caster in sight within 6 tiles is Silenced for 3 turns (no abilities or monster powers). 3 MP, cooldown 14.',
  grants: [{ kind: 'ability', ability: HUSH }],
});
export const TALENT_LOREKEEPER_DEEP_SILENCE = lorekeeperNode(T, {
  key: 'deep_silence', name: 'Deep Silence', kind: 'upgrade', row: 2, column: 1, maxRank: 2, requires: ['hush'], tags: ['control'],
  description: 'Hush lasts 1 more turn per rank.',
  grants: [{ kind: 'abilityMod', abilities: [HUSH], effectTurnsAdd: 1 }],
});
export const TALENT_LOREKEEPER_TWISTED_INK = lorekeeperNode(T, {
  key: 'twisted_ink', name: 'Twisted Ink', kind: 'upgrade', row: 2, column: 2, maxRank: 2, requires: ['frailty'], tags: ['debuff'],
  description: 'Frailty’s Weakened takes off 1 more damage per rank (3, then 4).',
  grants: [{ kind: 'abilityMod', abilities: [FRAILTY], statusPotencyAdd: 0.5, potencyStatuses: ['status.weakened'] }],
});

export const TALENT_LOREKEEPER_LEADEN_LIMBS = lorekeeperNode(T, {
  key: 'leaden_limbs', name: 'Leaden Limbs', kind: 'ability', row: 3, column: 0, tags: ['control', 'area'],
  description: 'Teaches Leaden Limbs: a foe in sight within 6 tiles and every foe within 1 tile of it are Chilled (acting more slowly) for 4 turns. 5 MP, cooldown 18.',
  grants: [{ kind: 'ability', ability: LEADEN }],
});
export const TALENT_LOREKEEPER_WARDED_MIND = lorekeeperNode(T, {
  key: 'warded_mind', name: 'Warded Mind', kind: 'passive', row: 3, column: 1, maxRank: 3, tags: ['defense'],
  description: 'Grants +5% status resistance per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});
export const TALENT_LOREKEEPER_QUICK_CURSE = lorekeeperNode(T, {
  key: 'quick_curse', name: 'Quick Curse', kind: 'upgrade', row: 3, column: 2, pick: true, tags: ['debuff'],
  description: 'Frailty and Hush cost 1 less MP (a pick-one with Long Curse).',
  grants: [{ kind: 'abilityMod', abilities: [FRAILTY, HUSH], mpAdd: -1 }],
});
export const TALENT_LOREKEEPER_LONG_CURSE = lorekeeperNode(T, {
  key: 'long_curse', name: 'Long Curse', kind: 'upgrade', row: 3, column: 3, pick: true, tags: ['debuff'],
  description: 'Frailty and Hush last 2 more turns (a pick-one with Quick Curse).',
  grants: [{ kind: 'abilityMod', abilities: [FRAILTY, HUSH], effectTurnsAdd: 2 }],
});

export const TALENT_LOREKEEPER_CREEPING_COLD = lorekeeperNode(T, {
  key: 'creeping_cold', name: 'Creeping Cold', kind: 'upgrade', row: 4, column: 0, maxRank: 3, requires: ['leaden_limbs'], tags: ['control'],
  description: 'Leaden Limbs lasts 1 more turn per rank, and reaches 1 tile further at rank 3.',
  grants: [{ kind: 'abilityMod', abilities: [LEADEN], effectTurnsAdd: 1, radiusByRank: [0, 0, 1] }],
});
export const TALENT_LOREKEEPER_SPREADING_CURSE = lorekeeperNode(T, {
  key: 'spreading_curse', name: 'Spreading Curse', kind: 'upgrade', row: 4, column: 1, maxRank: 2, requires: ['frailty'], tags: ['debuff'],
  description: 'Frailty: −2 cooldown per rank; at rank 2 it also curses every foe within 1 tile of the target.',
  grants: [{ kind: 'abilityMod', abilities: [FRAILTY], cooldownAdd: -2, radiusByRank: [0, 1] }],
});
export const TALENT_LOREKEEPER_MALICE = lorekeeperNode(T, {
  key: 'malice', name: 'Malice', kind: 'passive', row: 4, column: 2, maxRank: 3, tags: ['damage'],
  description: '+1 damage per rank against Weakened, Chilled or Silenced foes (plain blows, such as the sling).',
  grants: [
    { kind: 'bundle', bundle: { conditional: [{ stat: 'damage', op: 'add', value: 1, when: [{ kind: 'status', statuses: ['status.weakened', 'status.chilled', 'status.silenced'] }] }] } },
  ],
});

export const TALENT_LOREKEEPER_UNMAKING = lorekeeperNode(T, {
  key: 'unmaking', name: 'Unmaking', kind: 'capstone', row: 5, column: 0, tags: ['debuff', 'area'],
  description: 'Teaches Unmaking: a foe in sight within 6 tiles and every foe within 2 tiles of it are Silenced for 3 turns, and Weakened and Exposed for 6. 8 MP, cooldown 45.',
  grants: [{ kind: 'ability', ability: ABILITY_UNMAKING.id }],
});
