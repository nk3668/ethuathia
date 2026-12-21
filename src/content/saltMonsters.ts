/**
 * The Salt Catacombs' monsters (ETH-140): two Saltbound (the preserved dead) and two Sextons (the living
 * keepers). Only the Brineveil (Salting) and the Thurifer (a smothering censer) have abilities; the husk is
 * tanky and the sexton hits hard, per the variety rule. Design: docs/design/m55-deep.html.
 */
import { defineMonster } from './monsters';

export const MONSTER_CURED_HUSK = defineMonster({
  id: 'monster.cured_husk',
  family: 'family.saltbound',
  name: 'Cured husk',
  description:
    'A body cured in brine and stacked in a niche a hundred years ago, crusted white and hard as a board. It has not rotted ' +
    'and does not mean to start. It has no chant and no spell, only a slow, heavy step and a great deal of salt-hard flesh.',
  hint: 'A salt-hard body that has not rotted in a hundred years and does not mean to start.',
  tags: ['undead'],
  glyph: { ch: 'Z', color: '#d8d4c4' },
  stats: { hp: 48, damage: 8, accuracy: 3, evasion: 0, armor: 4, speed: 80 },
  role: 'brute',
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 40 }] },
  danger: { min: 11, peak: 14, max: 19 },
  weight: 3,
  threat: 9,
});

export const MONSTER_BRINEVEIL = defineMonster({
  id: 'monster.brineveil',
  family: 'family.saltbound',
  name: 'Brineveil',
  description:
    'A veiled shape that weeps salt as it drifts between the niches. Its Salting rubs brine into one adventurer’s wounds, ' +
    'so that mending them takes half. It has little body to strike and counters the party’s healer, not its health.',
  hint: 'A veiled shape that weeps salt, and a sting like brine in an open cut.',
  tags: ['undead'],
  glyph: { ch: 'v', color: '#9fc4d6' },
  stats: { hp: 34, damage: 6, accuracy: 3, evasion: 2, armor: 2, speed: 90, mp: 6 },
  role: 'caster',
  abilities: ['ability.m_salting'],
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 40 }] },
  danger: { min: 12, peak: 15, max: 20 },
  weight: 3,
  threat: 9,
});

export const MONSTER_GRAVE_SEXTON = defineMonster({
  id: 'monster.grave_sexton',
  family: 'family.sextons',
  name: 'Grave-sexton',
  description:
    'A keeper of the catacombs with a gravedigger’s spade and no patience for trespassers. It has no tricks at all, and ' +
    'one swing of the spade is among the hardest blows in the Underfold.',
  hint: 'A keeper with a gravedigger’s spade and no patience for trespassers.',
  tags: ['small_folk'],
  glyph: { ch: 'Σ', color: '#b08a5c' },
  stats: { hp: 42, damage: 10, accuracy: 4, evasion: 1, armor: 2, speed: 95 },
  role: 'brute',
  danger: { min: 12, peak: 15, max: 20 },
  weight: 3,
  threat: 10,
});

export const MONSTER_THURIFER = defineMonster({
  id: 'monster.thurifer',
  family: 'family.sextons',
  name: 'Thurifer',
  description:
    'A keeper who swings a censer on a chain. Its smothering censer lays a cloud of incense that turns the stomach of ' +
    'everyone inside it and slows them. After swinging its heavy censer, the Thurifer is Hobbled for its next two turns, giving pursuers time to close in. It stays behind its kin.',
  hint: 'The chink of a censer chain, and a sweet smoke that turns the stomach.',
  tags: ['small_folk'],
  glyph: { ch: 'a', color: '#c9b46a' },
  stats: { hp: 34, damage: 6, accuracy: 3, evasion: 1, armor: 2, speed: 90, mp: 6 },
  role: 'support',
  abilities: ['ability.m_smothering_censer'],
  danger: { min: 13, peak: 16, max: 20 },
  weight: 3,
  threat: 9,
});
