/**
 * The Chandlery's Wickfolk and The Last Chandler (ETH-414). Starting numbers sit beside the Lampless
 * Galleries' monsters of the same Danger (ETH-378 tunes them). Three reach Danger 12 because the Old
 * Delve's return surge draws from the local stratum up to there.
 * Wax is not living flesh, so none of them leaves a body to eat (ETH-179).
 */
import { defineMonster, UNIQUE_KILL_TIERS } from './monsters';

export const MONSTER_TAPER = defineMonster({
  id: 'monster.taper',
  family: 'family.wickfolk',
  name: 'Taper',
  description:
    'A thin finger-length of wax on two soft legs, its wick still alight. One is a nuisance. They never come as one.',
  hint: 'A row of little flames bobbing along at ankle height.',
  tags: ['wax'],
  glyph: { ch: 'γ', color: '#f2e3a8' },
  stats: { hp: 6, damage: 1, accuracy: 1, evasion: 2, armor: 0, speed: 115 },
  role: 'swarm',
  danger: { min: 4, peak: 5, max: 10 },
  weight: 6,
  threat: 3,
  leavesCorpse: false,
  sharesTile: true,
});

export const MONSTER_TALLOWMAN = defineMonster({
  id: 'monster.tallowman',
  family: 'family.wickfolk',
  name: 'Tallowman',
  description:
    'A heavy, slumping man of rendered tallow that walks slowly and hits like a sack of stones. Where it falls it ' +
    'spreads into a pool of burning tallow, so step back from what you have killed.',
  hint: 'A slow, wet tread and the reek of an old fat lamp.',
  tags: ['wax'],
  glyph: { ch: 'θ', color: '#e6c98a' },
  stats: { hp: 18, damage: 3, accuracy: 1, evasion: 0, armor: 1, speed: 75 },
  role: 'brute',
  onDeath: { name: 'Burning tallow', radius: 1, turns: 4, effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 2 }] },
  danger: { min: 4, peak: 6, max: 12 },
  weight: 4,
  threat: 7,
  leavesCorpse: false,
});

export const MONSTER_SNUFFER = defineMonster({
  id: 'monster.snuffer',
  family: 'family.wickfolk',
  name: 'Snuffer',
  description:
    'A tall, narrow figure of grey wax with a brass cap for a hand. It will not suffer another flame: it reaches ' +
    'across the room and pinches one adventurer’s light down to almost nothing.',
  hint: 'A soft hiss, the kind a wick makes between two fingers.',
  tags: ['wax'],
  glyph: { ch: 'λ', color: '#a9a0c8' },
  stats: { hp: 11, damage: 1, accuracy: 2, evasion: 1, armor: 0, speed: 95, mp: 6 },
  role: 'caster',
  abilities: ['ability.m_pinch_wick'],
  danger: { min: 5, peak: 7, max: 12 },
  weight: 4,
  threat: 6,
  leavesCorpse: false,
});

export const MONSTER_DIPPER = defineMonster({
  id: 'monster.dipper',
  family: 'family.wickfolk',
  name: 'Dipper',
  description:
    'A squat thing of layered wax that carries its own melting pot and a long ladle. It pours a fresh coat over ' +
    'whichever of its kin is fighting, and it has only so much wax in the pot.',
  hint: 'The knock of a ladle on a pot, and something setting with a small crackle.',
  tags: ['wax'],
  glyph: { ch: 'δ', color: '#f0c070' },
  stats: { hp: 12, damage: 1, accuracy: 1, evasion: 1, armor: 0, speed: 95, mp: 9 },
  role: 'support',
  abilities: ['ability.m_wax_coat'],
  danger: { min: 5, peak: 6, max: 12 },
  weight: 3,
  threat: 6,
  leavesCorpse: false,
});

export const MONSTER_LAST_CHANDLER = defineMonster({
  id: 'monster.last_chandler',
  family: 'family.wickfolk',
  name: 'The Last Chandler',
  description:
    'The candle-maker who never left the vats, now more wax than anything else, and slow under the weight of it. ' +
    'Cut it below half and the wax runs off: the flame climbs, and what is left hits harder and moves far faster, ' +
    'with little to turn a blade.',
  hint: 'One tall flame at the far end of the vats, burning without a candle under it.',
  tags: ['wax'],
  glyph: { ch: 'ψ', color: '#ffd36b' },
  stats: { hp: 44, damage: 5, accuracy: 3, evasion: 0, armor: 5, speed: 75 },
  role: 'brute',
  bundle: {
    triggers: [{ on: 'trigger.turn_start', belowHpPct: 50, effects: [{ kind: 'applyStatus', status: 'status.guttering', turns: 2, to: 'self' }] }],
  },
  danger: { min: 5, peak: 7, max: 11 },
  weight: 1,
  threat: 14,
  leavesCorpse: false,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});
