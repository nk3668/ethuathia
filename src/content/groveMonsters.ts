/**
 * The Petrified Grove's monsters (ETH-251): three Rootkin (wood-folk) and the Sapfeeders' Pollen-mites. Only the
 * Thornsower has an ability; the sentry is tanky, the barkreaver hits hard and the mites are a swarm, per the
 * variety rule. Rootkin are wood and leave no corpse. Design: docs/design/m55-deep.html.
 */
import { CASTER_RULES, defineMonster } from './monsters';

export const MONSTER_HEARTWOOD_SENTRY = defineMonster({
  id: 'monster.heartwood_sentry',
  family: 'family.rootkin',
  name: 'Heartwood sentry',
  description:
    'A standing trunk that took a man’s shape long ago and has kept it. It has no spell and no trick, only a slow, heavy ' +
    'tread and a hide of petrified heartwood that rings the axe off it. Patience and a heavy blow beat it.',
  hint: 'A standing trunk that took a man’s shape long ago. Slow, and axes ring off it.',
  tags: ['giant'],
  glyph: { ch: 'Y', color: '#8a7a5c' },
  stats: { hp: 46, damage: 6, accuracy: 3, evasion: 0, armor: 5, speed: 70 },
  role: 'brute',
  danger: { min: 13, peak: 14, max: 20 },
  weight: 3,
  threat: 12,
  leavesCorpse: false,
});

export const MONSTER_BARKREAVER = defineMonster({
  id: 'monster.barkreaver',
  family: 'family.rootkin',
  name: 'Barkreaver',
  description:
    'A bent hulk with one arm grown into a hooked limb, quick to swing. It has no tricks at all, and one swipe of the ' +
    'hook is among the hardest blows in the Underfold.',
  hint: 'A bent hulk with one arm grown into a hooked limb, quick to swing.',
  tags: ['giant'],
  glyph: { ch: 'R', color: '#a0643c' },
  stats: { hp: 36, damage: 9, accuracy: 3, evasion: 1, armor: 1, speed: 95 },
  role: 'brute',
  danger: { min: 13, peak: 16, max: 22 },
  weight: 3,
  threat: 13,
  leavesCorpse: false,
});

export const MONSTER_THORNSOWER = defineMonster({
  id: 'monster.thornsower',
  family: 'family.rootkin',
  name: 'Thornsower',
  description:
    'A slight rootkin with a hollow in its chest, from which it scatters seeds. Its Sow thornseed raises a patch of thorns ' +
    'that wounds anyone standing in it, and it uses the patch to zone the party out of its pocket. While its seeds recover ' +
    'it backs away and holds its distance; with no seeds left (its MP never comes back) it closes in and strikes. Step out ' +
    'of the thorns and run it down: it has little body to strike with.',
  hint: 'Scatters seeds from a hollow in its chest, and the ground bristles where they land.',
  tags: ['giant'],
  glyph: { ch: 'j', color: '#7a9a4c' },
  stats: { hp: 30, damage: 3, accuracy: 2, evasion: 1, armor: 1, speed: 90, mp: 6 },
  role: 'caster',
  // Lay the patch first, then the stock caster rules (back away, attack, keep distance).
  rules: [{ condition: { id: 'cond.enemy_visible' }, action: { id: 'act.lay_zone' } }, ...CASTER_RULES],
  abilities: ['ability.m_sow_thornseed'],
  danger: { min: 15, peak: 16, max: 22 },
  weight: 3,
  threat: 12,
  leavesCorpse: false,
});

export const MONSTER_POLLEN_MITES = defineMonster({
  id: 'monster.pollen_mites',
  family: 'family.sapfeeders',
  name: 'Pollen-mites',
  description:
    'A drifting haze that turns out to be a crowd. Each mite is nothing, but they come in clouds, and their bites keep ' +
    'bleeding after they have gone. They have no spell; surround-and-bite is the whole of it.',
  hint: 'A drifting haze that turns out to be a crowd.',
  tags: ['swarm'],
  glyph: { ch: 'μ', color: '#d4c060' },
  stats: { hp: 18, damage: 4, accuracy: 2, evasion: 3, armor: 0, speed: 110 },
  role: 'swarm',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.bleeding', turns: 3, to: 'other' }] }] },
  danger: { min: 13, peak: 15, max: 20 },
  weight: 4,
  threat: 11,
});
