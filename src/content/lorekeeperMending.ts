/**
 * The Lorekeeper's Mending tree (ETH-203): the guild's best healer. Steady heals, mending over time,
 * wards. 24 spendable points; the capstone, Call Back (resurrection), is a locked placeholder until
 * ETH-173 builds it (Nate, 2026-12-06). Numbers are first drafts for ETH-146 (design page,
 * `docs/design/m4-classes.html`, `#tree-lorekeeper`).
 */
import { ABILITY_MEND, ABILITY_MENDING_CIRCLE } from './classAbilities';
import { ABILITY_RENEW, ABILITY_SANCTUARY_WARD, RENEWING_SCALE } from './lorekeeperAbilities';
import { lorekeeperNode } from './lorekeeperNodes';
import { defineTalentTree } from './talents';

export const TREE_LOREKEEPER_MENDING = defineTalentTree({
  id: 'talent_tree.lorekeeper_mending',
  name: 'Mending',
  description: 'The guild’s best healer: steady heals, mending over time, wards, and one day calling the fallen back.',
  hint: 'The Lorekeeper’s healing talent tree.',
  tags: ['healing', 'support'],
  classId: 'class.lorekeeper',
  order: 0,
});

const T = TREE_LOREKEEPER_MENDING;
const MEND = ABILITY_MEND.id;
const CIRCLE = ABILITY_MENDING_CIRCLE.id;

export const TALENT_LOREKEEPER_RENEW = lorekeeperNode(T, {
  key: 'renew', name: 'Renew', kind: 'ability', row: 1, column: 0, tags: ['heal'],
  description: 'Teaches Renew: an ally in sight within 5 tiles is Renewing for 8 turns, healing 2 HP a turn at Wits 13. 3 MP, cooldown 8.',
  grants: [{ kind: 'ability', ability: ABILITY_RENEW.id }],
});
export const TALENT_LOREKEEPER_GENTLE_HANDS = lorekeeperNode(T, {
  key: 'gentle_hands', name: 'Gentle Hands', kind: 'upgrade', row: 1, column: 1, maxRank: 3, tags: ['heal'],
  description: 'Mend heals 2 more per rank.',
  grants: [{ kind: 'abilityMod', abilities: [MEND], effectAmountAdd: 2 }],
});
export const TALENT_LOREKEEPER_HALE = lorekeeperNode(T, {
  key: 'hale', name: 'Hale', kind: 'passive', row: 1, column: 2, maxRank: 3, tags: ['defense'],
  description: 'Grants +2 max HP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }] } }],
});

export const TALENT_LOREKEEPER_SANCTUARY_WARD = lorekeeperNode(T, {
  key: 'sanctuary_ward', name: 'Sanctuary Ward', kind: 'ability', row: 2, column: 0, tags: ['buff'],
  description: 'Teaches Sanctuary Ward: an ally in sight within 5 tiles gets a Ward that absorbs 5 plus half of Wits damage for 8 turns. 4 MP, cooldown 18.',
  grants: [{ kind: 'ability', ability: ABILITY_SANCTUARY_WARD.id }],
});
export const TALENT_LOREKEEPER_WIDE_CIRCLE = lorekeeperNode(T, {
  key: 'wide_circle', name: 'Wide Circle', kind: 'upgrade', row: 2, column: 1, maxRank: 2, tags: ['heal'],
  description: 'Mending Circle: +1 radius per rank (3, then 4, then 5).',
  grants: [{ kind: 'abilityMod', abilities: [CIRCLE], radiusAdd: 1 }],
});
export const TALENT_LOREKEEPER_SWIFT_MENDING = lorekeeperNode(T, {
  key: 'swift_mending', name: 'Swift Mending', kind: 'upgrade', row: 2, column: 2, maxRank: 3, tags: ['heal'],
  description: 'Mend: −1 cooldown per rank.',
  grants: [{ kind: 'abilityMod', abilities: [MEND], cooldownAdd: -1 }],
});
export const TALENT_LOREKEEPER_PATIENT_HEALER = lorekeeperNode(T, {
  key: 'patient_healer', name: 'Patient Healer', kind: 'upgrade', row: 2, column: 3, maxRank: 2, tags: ['heal'],
  description: 'Mending Circle: −3 cooldown per rank.',
  grants: [{ kind: 'abilityMod', abilities: [CIRCLE], cooldownAdd: -3 }],
});

export const TALENT_LOREKEEPER_SERENE = lorekeeperNode(T, {
  key: 'serene', name: 'Serene', kind: 'passive', row: 3, column: 0, maxRank: 3, tags: ['defense'],
  description: 'Grants +5% status resistance per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});
export const TALENT_LOREKEEPER_CIRCLE_OF_RENEWAL = lorekeeperNode(T, {
  key: 'circle_of_renewal', name: 'Circle of Renewal', kind: 'upgrade', row: 3, column: 1, pick: true, tags: ['heal'],
  description: 'Mending Circle also leaves everyone in it Renewing for 4 turns (a pick-one with Triage).',
  grants: [
    {
      kind: 'abilityMod',
      abilities: [CIRCLE],
      addEffects: [{ effect: { kind: 'applyStatus', status: 'status.renewing', turns: 4, to: 'other' }, scale: RENEWING_SCALE }],
    },
  ],
});
export const TALENT_LOREKEEPER_TRIAGE = lorekeeperNode(T, {
  key: 'triage', name: 'Triage', kind: 'upgrade', row: 3, column: 2, pick: true, tags: ['heal'],
  description: 'Mend heals half again as much on an ally below 25% HP (a pick-one with Circle of Renewal).',
  grants: [{ kind: 'bundle', bundle: { conditional: [{ stat: 'healing', op: 'mul', value: 1.5, abilities: [MEND], when: [{ kind: 'hpBelow', pct: 25 }] }] } }],
});

export const TALENT_LOREKEEPER_BULWARK_OF_FAITH = lorekeeperNode(T, {
  key: 'bulwark_of_faith', name: 'Bulwark of Faith', kind: 'upgrade', row: 4, column: 0, maxRank: 3, requires: ['sanctuary_ward'], tags: ['buff'],
  description: 'Sanctuary Ward absorbs 2 more damage per rank.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_SANCTUARY_WARD.id], effectAmountAdd: 2 }],
});
export const TALENT_LOREKEEPER_ABIDING_RENEWAL = lorekeeperNode(T, {
  key: 'abiding_renewal', name: 'Abiding Renewal', kind: 'upgrade', row: 4, column: 1, maxRank: 2, requires: ['renew'], tags: ['heal'],
  description: 'Renew lasts 3 more turns per rank.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_RENEW.id], effectTurnsAdd: 3 }],
});

/** The capstone slot, held until ETH-173 builds resurrection: visible, locked, grants nothing. */
export const TALENT_LOREKEEPER_CALL_BACK = lorekeeperNode(T, {
  key: 'call_back', name: 'Call Back', kind: 'capstone', row: 5, column: 0, tags: ['heal'],
  locked: 'Arrives with ETH-173 (resurrection).',
  description:
    'The Mending capstone: calls a fallen ally back to this floor at a third of their HP, once a floor, for 12 MP and a reagent. Locked: it arrives with ETH-173 and cannot be bought yet.',
  grants: [],
});
