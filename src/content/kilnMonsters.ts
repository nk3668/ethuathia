/**
 * The Ash Kilns' monsters (ETH-139): a Delver brute and a Construct caster that join the Old Delve's Delvers,
 * Constructs and Giants. Only the Cinder-flue has an ability; the stoker is tanky, per the variety rule.
 * Design: docs/design/m55-deep.html.
 */
import { CASTER_RULES, defineMonster } from './monsters';

export const MONSTER_KILN_STOKER = defineMonster({
  id: 'monster.kiln_stoker',
  family: 'family.delvers',
  name: 'Kiln-stoker',
  description:
    'A hand in a scorched leather apron with a long iron rake, who has fed the kilns so long that heat no longer troubles ' +
    'it. It has no trick and no spell, only a slow, steady swing and an apron that blades skid off. Outlast it.',
  hint: 'A hand in a scorched apron with a long iron rake. Blades skid off the leather.',
  tags: ['small_folk'],
  glyph: { ch: 'N', color: '#d9824a' },
  stats: { hp: 28, damage: 5, accuracy: 3, evasion: 0, armor: 3, speed: 85 },
  role: 'brute',
  danger: { min: 7, peak: 11, max: 15 },
  weight: 4,
  threat: 10,
});

export const MONSTER_CINDER_FLUE = defineMonster({
  id: 'monster.cinder_flue',
  family: 'family.constructs',
  name: 'Cinder-flue',
  description:
    'A brass flue on iron legs that still draws. Its Gout of cinders sets a small patch of floor alight, and anyone standing ' +
    'in it burns until they step out. A burn is not a bolt: step clear, then run it down. It has little else to hit with, ' +
    'and its fuel runs out. Kilnmaster Orsolt is fed by his own flues while any lives.',
  hint: 'A brass flue on iron legs that still draws, and a cough of sparks across the floor.',
  tags: ['construct'],
  restless: true,
  glyph: { ch: 'O', color: '#e07b39' },
  stats: { hp: 22, damage: 3, accuracy: 2, evasion: 0, armor: 2, speed: 80, mp: 6 },
  role: 'caster',
  // Lay the patch first, then the stock caster rules (back away, attack, keep distance).
  rules: [{ condition: { id: 'cond.enemy_visible' }, action: { id: 'act.lay_zone' } }, ...CASTER_RULES],
  abilities: ['ability.m_gout_of_cinders'],
  danger: { min: 8, peak: 11, max: 15 },
  weight: 3,
  threat: 10,
});
