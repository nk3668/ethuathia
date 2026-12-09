/**
 * The Buried Vigil's new monsters (ETH-237): five of the restless dead. Only the shade (a hex) and
 * the lector (a ward) have abilities; the warden is tanky, the axeman hits hard and the choir is a
 * swarm, per the M5 variety rule (docs/design/m5-foes.html).
 */
import { defineMonster } from './monsters';

export const MONSTER_VIGIL_WARDEN = defineMonster({
  id: 'monster.vigil_warden',
  family: 'family.restless_dead',
  name: 'Vigil warden',
  description:
    'An armored guard, long dead, that never left its post. Plate fused to bone, a halberd in both hands, and no ' +
    'hurry at all. Blades skid off it; the way past is patience.',
  hint: 'A slow tread of iron on stone and the scrape of a halberd shaft.',
  tags: ['undead'],
  glyph: { ch: 'A', color: '#7f93ad' },
  stats: { hp: 26, damage: 3, accuracy: 2, evasion: 0, armor: 4, speed: 75 },
  role: 'brute',
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 40 }] },
  danger: { min: 8, peak: 9, max: 14 },
  weight: 3,
  threat: 9,
});

export const MONSTER_CAIRN_AXEMAN = defineMonster({
  id: 'monster.cairn_axeman',
  family: 'family.restless_dead',
  name: 'Cairn-axeman',
  description:
    'A dead soldier who carries a great axe and no shield, as if the last thing he learned was not to defend. ' +
    'One swing is the hardest blow in the Old Delve, and he has little to stop the answer.',
  hint: 'A single heavy stroke echoing through the hall, and the silence after.',
  tags: ['undead'],
  glyph: { ch: 'X', color: '#c9824a' },
  stats: { hp: 14, damage: 5, accuracy: 3, evasion: 0, armor: 0, speed: 95 },
  role: 'brute',
  danger: { min: 8, peak: 10, max: 15 },
  weight: 3,
  threat: 10,
});

export const MONSTER_WEEPING_SHADE = defineMonster({
  id: 'monster.weeping_shade',
  family: 'family.restless_dead',
  name: 'Weeping shade',
  description:
    'A grieving shape that drifts between the pillars, keening for the vigil it failed to keep. Its chill of regret ' +
    'sets one adventurer’s aim wide. It has almost no body to strike, and only a few chills in it.',
  hint: 'A thin keening from the dark and a cold that sets your sword hand shaking.',
  tags: ['undead'],
  glyph: { ch: 's', color: '#9fb8d6' },
  stats: { hp: 13, damage: 1, accuracy: 2, evasion: 3, armor: 0, speed: 100, mp: 6 },
  role: 'caster',
  abilities: ['ability.m_regret_chill'],
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 40 }] },
  danger: { min: 8, peak: 10, max: 16 },
  weight: 3,
  threat: 9,
});

export const MONSTER_VIGIL_LECTOR = defineMonster({
  id: 'monster.vigil_lector',
  family: 'family.restless_dead',
  name: 'Vigil lector',
  description:
    'A hooded reader who chants the vigil’s rites over the other dead. It does not mend them. It closes a ward ' +
    'around one at a time, and the party has to silence the chant to get through.',
  hint: 'A flat, endless chanting behind a guardian, and a pale light that closes around it.',
  tags: ['undead'],
  glyph: { ch: 'L', color: '#d6c98a' },
  stats: { hp: 15, damage: 1, accuracy: 1, evasion: 1, armor: 1, speed: 95, mp: 8 },
  role: 'support',
  abilities: ['ability.m_warding_rite'],
  danger: { min: 9, peak: 10, max: 16 },
  weight: 3,
  threat: 9,
  sharesTile: true,
});

export const MONSTER_RATTLING_CHOIR = defineMonster({
  id: 'monster.rattling_choir',
  family: 'family.restless_dead',
  name: 'Rattling choir',
  description:
    'A drifting flock of skulls, jaws clicking in unison as though the vigil still sang. Each is brittle, and ' +
    'there are always more of them than you counted.',
  hint: 'A dry clicking, many voices in step, circling in the dark.',
  tags: ['undead', 'swarm'],
  glyph: { ch: 'c', color: '#cfd4d9' },
  stats: { hp: 6, damage: 2, accuracy: 2, evasion: 2, armor: 0, speed: 105 },
  role: 'swarm',
  danger: { min: 7, peak: 9, max: 14 },
  weight: 5,
  threat: 6,
  sharesTile: true,
});
