/**
 * More elite traits (ETH-052): monster templates (ETH-117) rolled like the first ones. Most are plain
 * stat or gear-style changes, a few react to a blow, and none adds an ability of its own. Each
 * names the families it fits so a trait never lands on a monster it makes no sense on. Every name
 * and description here is original.
 */
import { defineMonsterTemplate } from './monsterTemplates';

/** The id of the trait whose bearer always carries one extra find (read by the elite loot rule). */
export const HOARDING_TEMPLATE_ID = 'template.hoarding';

export const TEMPLATE_BARBED = defineMonsterTemplate({
  id: 'template.barbed',
  name: 'Barbed',
  description: 'Spurs, quills or shards of bone stand out from its hide: anyone who strikes it in melee takes 1 damage back.',
  hint: 'A hide so thick with points that every blow costs the one who lands it.',
  tags: ['trait'],
  prefix: 'Barbed',
  bundle: { triggers: [{ on: 'trigger.struck', adjacentOnly: true, effects: [{ kind: 'damage', amount: 1, to: 'other' }] }] },
  threatMul: 1.5,
  lootTier: 1,
  weight: 3,
  glyphTint: '#d4a373',
});

export const TEMPLATE_MOSSBOUND = defineMonsterTemplate({
  id: 'template.mossbound',
  name: 'Mossbound',
  description: 'Thick moss has grown over its hide and into its joints: half again the HP and a point of armor, though it moves a little slower.',
  hint: 'A green, damp pelt that swallows the sound of a blade.',
  tags: ['trait'],
  prefix: 'Mossbound',
  stats: { mul: { hp: 1.5 }, add: { armor: 1, speed: -5 } },
  threatMul: 1.6,
  lootTier: 1,
  weight: 3,
  glyphTint: '#6fa05a',
  families: ['fungus', 'mossfolk', 'vermin', 'beast'],
});

export const TEMPLATE_BRUTAL = defineMonsterTemplate({
  id: 'template.brutal',
  name: 'Brutal',
  description: 'Heavy-handed and careless: every blow lands 2 harder, though it misses more often.',
  hint: 'Wild, overhand swings that dent stone and crack shields.',
  tags: ['trait'],
  prefix: 'Brutal',
  stats: { add: { damage: 2, accuracy: -1 } },
  threatMul: 1.6,
  lootTier: 1,
  weight: 3,
  glyphTint: '#c94f4f',
  families: ['beast', 'giant', 'delvers', 'restless_dead'],
});

export const TEMPLATE_SLIPPERY = defineMonsterTemplate({
  id: 'template.slippery',
  name: 'Slippery',
  description: 'Lithe and hard to pin down: 2 more evasion and a tenth faster on its feet.',
  hint: 'A shape that is never quite where the blade falls.',
  tags: ['trait'],
  prefix: 'Slippery',
  stats: { add: { evasion: 2 }, mul: { speed: 1.1 } },
  threatMul: 1.5,
  lootTier: 1,
  weight: 3,
  glyphTint: '#5fd1c4',
  families: ['small_folk', 'vermin', 'tunnel_beasts'],
});

export const TEMPLATE_FRENZIED = defineMonsterTemplate({
  id: 'template.frenzied',
  name: 'Frenzied',
  description: 'Pain drives it wild: once it is below half its HP its blows land 2 harder.',
  hint: 'A creature that only grows more savage as it is hurt.',
  tags: ['trait'],
  prefix: 'Frenzied',
  bundle: { conditional: [{ stat: 'damage', op: 'add', value: 2, when: [{ kind: 'hpBelow', pct: 50, who: 'self' }] }] },
  threatMul: 1.8,
  lootTier: 2,
  weight: 2,
  glyphTint: '#ff7a59',
});

export const TEMPLATE_DIMMING = defineMonsterTemplate({
  id: 'template.dimming',
  name: 'Dimming',
  description: 'A pall of dead air clings to it: every hit it lands snuffs the light around its target for 3 turns, shrinking their sight.',
  hint: 'Torches gutter wherever it has struck.',
  tags: ['trait'],
  prefix: 'Dimming',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.snuffed', turns: 3, to: 'other' }] }] },
  threatMul: 1.8,
  lootTier: 2,
  weight: 2,
  glyphTint: '#8d8fb5',
  families: ['delvers', 'tunnel_beasts', 'restless_dead'],
});

export const TEMPLATE_HOARDING = defineMonsterTemplate({
  id: HOARDING_TEMPLATE_ID,
  name: 'Hoarding',
  description: 'It has been stuffing its lair with other people’s belongings, and it carries the best of them: an extra find on top of whatever else it drops.',
  hint: 'Pockets, packs and a gait that clinks.',
  tags: ['trait'],
  prefix: 'Hoarding',
  threatMul: 1.5,
  lootTier: 2,
  weight: 2,
  glyphTint: '#e8c547',
});
