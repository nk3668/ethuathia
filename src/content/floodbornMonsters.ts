/**
 * The Floodborn (ETH-314): three swimmers native to flooded floors. They carry the swimmer tag
 * (ETH-249), so deep water costs them nothing extra, and they may start in it (`canStandOn`).
 * Only existing machinery: an on-hit bleed, a hex ability, and a plain brute.
 */
import { hexAbility } from './monsterAbilities';
import { defineMonster } from './monsters';

export const ABILITY_M_SNARING_LASH = hexAbility({
  id: 'ability.m_snaring_lash',
  name: 'Snaring lash',
  effect: 'Lashes the nearest adventurer in sight within 3 tiles, hobbling them',
  status: 'status.hobbled',
  turns: 4,
  range: 3,
  mp: 2,
  cooldown: 5,
  tags: ['debuff', 'ranged'],
  hint: 'A green whip of water-weed across the shins.',
});

export const MONSTER_SILT_LAMPREY = defineMonster({
  id: 'monster.silt_lamprey',
  family: 'family.floodborn',
  name: 'Silt lamprey',
  description:
    'A flat grey eel-thing with a ring of teeth that latches on and does not let go. It swims, so water never slows it, ' +
    'and it hunts in pairs, quick and ordinary on land. Every bite leaves a wound that keeps bleeding.',
  hint: 'A ripple against the current, a flash of teeth, and the water clouds red.',
  tags: ['beast', 'swimmer'],
  glyph: { ch: 'ζ', color: '#6aa7b5' },
  stats: { hp: 12, damage: 3, accuracy: 2, evasion: 2, armor: 0, speed: 115 },
  role: 'skirmisher',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.bleeding', turns: 3, to: 'other' }] }] },
  danger: { min: 4, peak: 7, max: 11 },
  weight: 5,
  threat: 5,
});

export const MONSTER_REEDWHIP = defineMonster({
  id: 'monster.reedwhip',
  family: 'family.floodborn',
  name: 'Reedwhip',
  description:
    'A thin, green, many-jointed thing like a stand of reeds that grew a spine. It swims, so water never slows it. ' +
    'It lashes from the water, and each lash leaves the feet caught and dragging.',
  hint: 'Reeds that move against the wind, and then a slap at the ankles.',
  tags: ['beast', 'swimmer'],
  glyph: { ch: 'Γ', color: '#8fbf6a' },
  stats: { hp: 16, damage: 2, accuracy: 2, evasion: 1, armor: 0, speed: 90, mp: 4 },
  role: 'caster',
  abilities: [ABILITY_M_SNARING_LASH.id],
  danger: { min: 5, peak: 8, max: 11 },
  weight: 4,
  threat: 4,
});

export const MONSTER_DEEPMAW = defineMonster({
  id: 'monster.deepmaw',
  family: 'family.floodborn',
  name: 'Deepmaw',
  description:
    'A jaw as long as a rowing boat that lies under a black surface and waits. It swims, so water never slows it. ' +
    'It is slow and does not need to be quick: one bite fells a fresh adventurer.',
  hint: 'The whole pond bulges, then the surface opens.',
  tags: ['beast', 'swimmer'],
  glyph: { ch: 'Θ', color: '#3f7fa5' },
  stats: { hp: 88, damage: 17, accuracy: 6, evasion: 0, armor: 4, speed: 80 },
  role: 'brute',
  danger: { min: 16, peak: 21, max: 25 },
  // Rare while the Fathoms' placeholder cap holds it at Danger 12 (ETH-314); ETH-252 lifts the cap and the tiers can go.
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 3,
  threat: 12,
});
