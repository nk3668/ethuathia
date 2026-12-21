/**
 * The Mycelial Warren's two new Fungi (ETH-138): a tanky heap with no ability and a caster that hobbles.
 * Only existing machinery: a plain brute and a hex ability on `status.hobbled`. The Elder Brightcap, the
 * stratum's mini-boss, lives in `uniqueMonsters.ts`.
 */
import { hexAbility } from './monsterAbilities';
import { defineMonster } from './monsters';

export const ABILITY_M_BINDING_THREAD = hexAbility({
  id: 'ability.m_binding_thread',
  name: 'Binding thread',
  effect: 'Casts a pale thread at the nearest adventurer in sight within 4 tiles, hobbling them',
  status: 'status.hobbled',
  turns: 3,
  range: 4,
  mp: 2,
  cooldown: 6,
  tags: ['debuff', 'ranged'],
  hint: 'A pale thread snaps taut around the ankle, and every step after drags.',
});

export const MONSTER_MULCH_WALLOW = defineMonster({
  id: 'monster.mulch_wallow',
  family: 'family.fungi',
  name: 'Mulch-wallow',
  description:
    'A heap of rotting fruiting-bodies that rolls toward the light and does not stop for blades. It is slow and feeble ' +
    'in its blows, but the soft mass takes a great deal of cutting before it gives.',
  hint: 'A heap of rotting caps that rolls toward the light and does not stop for blades.',
  tags: ['fungus'],
  glyph: { ch: 'o', color: '#8a7a52' },
  stats: { hp: 14, damage: 2, accuracy: 1, evasion: 0, armor: 2, speed: 80 },
  role: 'brute',
  danger: { min: 2, peak: 4, max: 7 },
  weight: 4,
  threat: 3,
});

export const MONSTER_THREADLURKER = defineMonster({
  id: 'monster.threadlurker',
  family: 'family.fungi',
  name: 'Threadlurker',
  description:
    'A pale, many-stalked fungus that spins fine threads across the passage. It lurks at the edge of the light and casts one at an ' +
    'adventurer, so the foot is caught and every step drags. It does no harm beyond that, and with no thread left it only flails.',
  hint: 'Pale threads across the passage, and the sense of a foot already caught.',
  tags: ['fungus'],
  glyph: { ch: 'y', color: '#c4cfd9' },
  stats: { hp: 10, damage: 2, accuracy: 1, evasion: 0, armor: 0, speed: 90, mp: 4 },
  // A skirmisher, not a caster: no squad with a caster slot is open below Danger 4, and the skirmisher squads spawn from Danger 1
  // (Nate, 2026-12-16). Its own rules, because the stock skirmisher list never casts: the thread first, then a plain fight.
  role: 'skirmisher',
  rules: [
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.hex_foe' } },
    { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.approach_enemy' } },
    { condition: { id: 'cond.always' }, action: { id: 'act.wander' } },
  ],
  abilities: [ABILITY_M_BINDING_THREAD.id],
  danger: { min: 2, peak: 4, max: 8 },
  weight: 4,
  threat: 4,
});
