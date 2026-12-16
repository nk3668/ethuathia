/**
 * The Black Fathoms' monsters (ETH-252): three Fathomkin (deep-water beasts) and two Tidewrights (living ritualists).
 * All are swimmers, so deep water costs them nothing and they start in it. Only the Dread-psalmist has an ability
 * (Drowning dread); the crab clamps on a hit and the school bleeds, as passive bundles. Design: docs/design/m55-deep.html.
 */
import { hexAbility } from './monsterAbilities';
import { defineMonster } from './monsters';

export const ABILITY_M_DROWNING_DREAD = hexAbility({
  id: 'ability.m_drowning_dread',
  name: 'Drowning dread',
  effect: 'Chants from the water at the nearest adventurer in sight within 5 tiles, so they are Feared and run from the singer',
  status: 'status.feared',
  turns: 3,
  range: 5,
  mp: 2,
  cooldown: 6,
  tags: ['control', 'ranged'],
  skipBlocked: true,
  hint: 'A low chant from under the water, and the cold certainty of going under.',
});

export const MONSTER_ANVIL_CRAB = defineMonster({
  id: 'monster.anvil_crab',
  family: 'family.fathomkin',
  name: 'Anvil crab',
  description:
    'A shell like a blacksmith’s block that clacks as it comes. It swims, so water never slows it, and it has no spell: ' +
    'only a claw that clamps on whatever it hits and hobbles it for a moment. Slow and well plated, it is beaten by patience ' +
    'and by staying out of its reach.',
  hint: 'A shell like a blacksmith’s block that clacks as it comes. Patience beats it.',
  tags: ['beast', 'swimmer'],
  glyph: { ch: 'Q', color: '#8fa3ad' },
  stats: { hp: 56, damage: 7, accuracy: 3, evasion: 0, armor: 5, speed: 70 },
  role: 'brute',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.hobbled', turns: 2, to: 'other' }] }] },
  danger: { min: 16, peak: 17, max: 23 },
  weight: 3,
  threat: 17,
});

export const MONSTER_NEEDLEFIN_SCHOOL = defineMonster({
  id: 'monster.needlefin_school',
  family: 'family.fathomkin',
  name: 'Needlefin school',
  description:
    'A thousand silver slivers that move as one. Each fin is nothing, but the school is quick, comes in a cloud and every ' +
    'bite keeps bleeding. It swims, so water never slows it, and it has no spell: surround and bite is the whole of it.',
  hint: 'A thousand silver slivers that move as one.',
  tags: ['beast', 'swarm', 'swimmer'],
  glyph: { ch: 'ι', color: '#cfe3ee' },
  stats: { hp: 22, damage: 5, accuracy: 2, evasion: 3, armor: 0, speed: 120 },
  role: 'swarm',
  sharesTile: true,
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.bleeding', turns: 3, to: 'other' }] }] },
  danger: { min: 16, peak: 18, max: 24 },
  weight: 4,
  threat: 12,
});

export const MONSTER_HARPOONER = defineMonster({
  id: 'monster.harpooner',
  family: 'family.tidewrights',
  name: 'Harpooner',
  description:
    'A lean, living fisher of the lake with a bone-tipped pole, a thrown arm and a very steady hand. It swims as easily as ' +
    'it walks. It has no tricks at all, and one thrust of the pole is among the hardest blows in the Underfold.',
  hint: 'A bone-tipped pole, a thrown arm and a very steady hand.',
  tags: ['small_folk', 'swimmer'],
  glyph: { ch: 'Ψ', color: '#c9b27a' },
  stats: { hp: 40, damage: 10, accuracy: 4, evasion: 1, armor: 2, speed: 100 },
  role: 'brute',
  danger: { min: 17, peak: 18, max: 24 },
  weight: 3,
  threat: 18,
});

export const MONSTER_TRENCH_GULPER = defineMonster({
  id: 'monster.trench_gulper',
  family: 'family.fathomkin',
  name: 'Trench-gulper',
  description:
    'Mostly mouth. It surfaces beside whoever is wading, bites and goes under again, faster than any adventurer and far ' +
    'faster than the slow Deepmaw. It swims, so water never slows it, and it has no spell. It falls back when it is hurt; ' +
    'catch it in a corridor, or pull it onto dry ground.',
  hint: 'Mostly mouth. It surfaces beside the one who is wading and goes under again.',
  tags: ['beast', 'swimmer'],
  glyph: { ch: 'ρ', color: '#2d6f8a' },
  stats: { hp: 40, damage: 8, accuracy: 3, evasion: 2, armor: 0, speed: 125 },
  role: 'skirmisher',
  danger: { min: 17, peak: 19, max: 25 },
  weight: 3,
  threat: 14,
});

export const MONSTER_DREAD_PSALMIST = defineMonster({
  id: 'monster.dread_psalmist',
  family: 'family.tidewrights',
  name: 'Dread-psalmist',
  description:
    'A living ritualist who sings from beneath the water. Its Drowning dread frightens one adventurer, who then runs from ' +
    'it for a few turns instead of fighting; it does no damage and slows or snuffs nothing. While the chant recovers it ' +
    'backs away and keeps its distance. It swims, so water never slows it. Kill the singer, or keep the party together.',
  hint: 'A low chant from beneath the water, and a sudden wish to be anywhere else.',
  tags: ['small_folk', 'swimmer'],
  glyph: { ch: 'Φ', color: '#b58fd0' },
  stats: { hp: 34, damage: 3, accuracy: 2, evasion: 1, armor: 1, speed: 90, mp: 6 },
  role: 'caster',
  abilities: [ABILITY_M_DROWNING_DREAD.id],
  danger: { min: 18, peak: 19, max: 25 },
  weight: 3,
  threat: 14,
});
