/**
 * The Pale Orchard's Duskwings and The Orchard Queen (ETH-416). Starting numbers sit beside the Petrified Grove's
 * and the Deepkin's monsters of the same Danger (ETH-378 tunes them).
 */
import { BRUTE_RULES, defineMonster, UNIQUE_KILL_TIERS } from './monsters';

export const MONSTER_ASHWING_CLOUD = defineMonster({
  id: 'monster.ashwing_cloud',
  family: 'family.duskwings',
  name: 'Ashwing cloud',
  description:
    'A churn of small grey moths that fill the air and the eyes. Its touch leaves dust that Dazzles, and several clouds ' +
    'blind for longer. One that is hatched in a fight pays no XP, Trophies or loot.',
  hint: 'Grey wings in the lantern light, too many to count.',
  tags: ['swarm'],
  glyph: { ch: 'ν', color: '#cfc8b8' },
  stats: { hp: 24, damage: 5, accuracy: 4, evasion: 3, armor: 0, speed: 110 },
  role: 'swarm',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.dazzled', turns: 2, to: 'other' }] }] },
  danger: { min: 15, peak: 18, max: 22 },
  weight: 5,
  threat: 8,
  sharesTile: true,
  leavesCorpse: false,
});

export const MONSTER_SILKBINDER = defineMonster({
  id: 'monster.silkbinder',
  family: 'family.duskwings',
  name: 'Silkbinder',
  description:
    'A long, pale moth-thing that spins from its forelimbs. Its Silk snare Roots whoever it reaches, and the rest of the ' +
    'orchard closes in while they are held. It has little to strike with, so go to it, or break it from a distance.',
  hint: 'Fine threads strung between the trunks, freshly laid.',
  tags: ['beast'],
  glyph: { ch: 'α', color: '#e8e4f4' },
  stats: { hp: 40, damage: 6, accuracy: 4, evasion: 2, armor: 1, speed: 95, mp: 8 },
  role: 'caster',
  abilities: ['ability.m_silk_snare'],
  danger: { min: 16, peak: 18, max: 23 },
  weight: 3,
  threat: 10,
});

export const MONSTER_HUSK_NURSE = defineMonster({
  id: 'monster.husk_nurse',
  family: 'family.duskwings',
  name: 'Husk nurse',
  description:
    'A swollen keeper hung about with dry husks. With an adventurer in sight she splits one and an Ashwing cloud comes out, ' +
    'two at most, and those pay nothing. Reach her early, before the air fills.',
  hint: 'A papery creaking, as of something carried that is not yet awake.',
  tags: ['beast'],
  glyph: { ch: 'ñ', color: '#b9d3a8' },
  stats: { hp: 44, damage: 5, accuracy: 3, evasion: 1, armor: 2, speed: 85, mp: 8 },
  role: 'support',
  // Hatches first, then keeps behind her allies as a support does.
  rules: [
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.hatch' } },
    { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.fall_back' } },
    { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.hang_back' } },
    { condition: { id: 'cond.always' }, action: { id: 'act.wander' } },
  ],
  abilities: ['ability.m_hatch'],
  danger: { min: 16, peak: 19, max: 23 },
  weight: 2,
  threat: 12,
});

export const MONSTER_ORCHARD_DROVER = defineMonster({
  id: 'monster.orchard_drover',
  family: 'family.duskwings',
  name: 'Orchard drover',
  description:
    'A broad, dust-caked herder with a crook taller than a man. It drives its own on, leaving an ally that is fighting ' +
    'Hasted, then wades in with the crook. It is slow and hard to hurt.',
  hint: 'The knock of a long staff on stone, and something answering it.',
  tags: ['beast'],
  glyph: { ch: '£', color: '#e0a86a' },
  stats: { hp: 64, damage: 11, accuracy: 5, evasion: 0, armor: 4, speed: 85, mp: 6 },
  role: 'brute',
  rules: [{ condition: { id: 'cond.enemy_visible' }, action: { id: 'act.bolster_ally' } }, ...BRUTE_RULES],
  abilities: ['ability.m_drive_on'],
  danger: { min: 16, peak: 19, max: 24 },
  weight: 3,
  threat: 12,
});

export const MONSTER_ORCHARD_QUEEN = defineMonster({
  id: 'monster.orchard_queen',
  family: 'family.duskwings',
  name: 'The Orchard Queen',
  description:
    'The oldest of the moths, broad as a doorway, who sits among the fruit. While any Ashwing cloud of her own lives she ' +
    'is Veiled in its dust and hard to hit. Her nurse is what raises the clouds, so kill the nurse early or clear the air.',
  hint: 'A slow, heavy beat of wings under the highest branches.',
  tags: ['beast'],
  glyph: { ch: 'Å', color: '#f0d8ec' },
  stats: { hp: 185, damage: 19, accuracy: 7, evasion: 2, armor: 5, speed: 95 },
  role: 'brute',
  bundle: {
    triggers: [
      {
        on: 'trigger.turn_start',
        whileGroupAlive: ['monster.ashwing_cloud'],
        effects: [{ kind: 'applyStatus', status: 'status.veiled', turns: 2, to: 'self' }],
      },
    ],
  },
  danger: { min: 18, peak: 19, max: 22 },
  weight: 1,
  threat: 28,
  leavesCorpse: false,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

