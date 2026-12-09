/**
 * The Lampless Galleries' new monsters (ETH-236): a Delver warband (sapper, pickman), the old
 * mine's own timber machine, and two tunnel beasts. Only the sapper and the moth have abilities;
 * the rest are tanky, fast or hit hard, per the M5 variety rule (docs/design/m5-foes.html).
 */
import { defineMonster } from './monsters';

export const MONSTER_DELVER_SAPPER = defineMonster({
  id: 'monster.delver_sapper',
  family: 'family.delvers',
  name: 'Delver sapper',
  description:
    'A soot-faced miner with a satchel of blasting powder over each shoulder. It lobs a charge into the thick of ' +
    'a party, then has to sit and pack another, and it has no sling to fall back on.',
  hint: 'A fizzing fuse arcing over a warband’s heads, then a flat crack against the stone.',
  tags: ['small_folk'],
  glyph: { ch: 'q', color: '#d99a5b' },
  stats: { hp: 12, damage: 1, accuracy: 2, evasion: 1, armor: 0, speed: 95, mp: 6 },
  role: 'caster',
  abilities: ['ability.m_satchel_charge'],
  danger: { min: 5, peak: 6, max: 10 },
  weight: 4,
  threat: 5,
  sharesTile: true,
});

export const MONSTER_DELVER_PICKMAN = defineMonster({
  id: 'monster.delver_pickman',
  family: 'family.delvers',
  name: 'Delver pickman',
  description:
    'A miner in a cracked leather coat with a pick made for hard rock. Every swing lands like a falling beam, ' +
    'and there is little between the miner and a counterblow.',
  hint: 'The ring of a pick on stone, then the same sound closer.',
  tags: ['small_folk'],
  glyph: { ch: 'P', color: '#b48ad0' },
  stats: { hp: 10, damage: 4, accuracy: 2, evasion: 0, armor: 0, speed: 100 },
  role: 'brute',
  danger: { min: 5, peak: 6, max: 10 },
  weight: 5,
  threat: 6,
  sharesTile: true,
});

export const MONSTER_SHORING_POST_BRACE = defineMonster({
  id: 'monster.shoring_post_brace',
  family: 'family.constructs',
  name: 'Shoring-post brace',
  description:
    'Pit props and cross-beams bound into a walking brace by rusted chain, still holding up a roof that fell long ' +
    'ago. It is slow and its blows are weak, but blades skid off the timber. Outlast it.',
  hint: 'Creaking timber and a dragging chain in a gallery with no roof left to hold.',
  tags: ['construct'],
  restless: true,
  glyph: { ch: 'M', color: '#a67c4e' },
  stats: { hp: 24, damage: 2, accuracy: 1, evasion: 0, armor: 4, speed: 75 },
  role: 'brute',
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 50 }] },
  danger: { min: 6, peak: 7, max: 11 },
  weight: 3,
  threat: 7,
});

export const MONSTER_SEAM_CRAWLER = defineMonster({
  id: 'monster.seam_crawler',
  family: 'family.tunnel_beasts',
  name: 'Seam-crawler',
  description:
    'A long, many-legged hunter that lives in the cracks between strata. It bites, slips back into the rock, and ' +
    'returns, and every bite leaves a wound that keeps bleeding.',
  hint: 'A dry scrabble inside the wall, then a bite and a trail of dark drops.',
  tags: ['beast'],
  glyph: { ch: 'x', color: '#7fb0a0' },
  stats: { hp: 12, damage: 2, accuracy: 2, evasion: 2, armor: 0, speed: 115 },
  role: 'skirmisher',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.bleeding', turns: 3, to: 'other' }] }] },
  danger: { min: 5, peak: 7, max: 11 },
  weight: 5,
  threat: 6,
});

export const MONSTER_LAMP_EATER_MOTH = defineMonster({
  id: 'monster.lamp_eater_moth',
  family: 'family.tunnel_beasts',
  name: 'Lamp-eater moth',
  description:
    'A pale, dusty moth as broad as a hand that feeds on lamplight. It drifts out of reach and snuffs the glow ' +
    'around one adventurer, leaving them seeing only a small circle of dark. It barely scratches anyone itself.',
  hint: 'Lanterns guttering one by one in a gallery with no draught.',
  tags: ['beast'],
  glyph: { ch: 'm', color: '#e8e2b0' },
  stats: { hp: 10, damage: 1, accuracy: 2, evasion: 2, armor: 0, speed: 100, mp: 4 },
  role: 'caster',
  abilities: ['ability.m_snuff_light'],
  danger: { min: 6, peak: 7, max: 11 },
  weight: 4,
  threat: 6,
});
