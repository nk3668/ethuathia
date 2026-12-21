/**
 * Ranged weapons (ETH-208): slings and bows. A kit or loot weapon whose gear type has a `range`
 * (`GEAR_TYPE_INFO`) is shot, not swung; the type also says whether it is two-handed. Both scale with
 * Finesse. The Tier-1 pieces are issued by a class's `kitUpgrade.ranged` (the Smithy's Artisan
 * Implements) and also lie in the dungeon from floor 3; the plain ones from floor 1.
 */
import { defineItem } from './itemTypes';

export const ITEM_SLING = defineItem({
  id: 'item.sling',
  name: 'Sling',
  description:
    'A looped cord and a leather pouch for hurling stones. It shoots up to 4 tiles at a foe in sight, never runs out of stones, and leaves a hand free for a shield. ' +
    'Against a foe in reach it is at −2 accuracy.',
  hint: 'A plaited cord with a leather cup, worn smooth by use.',
  tags: [],
  glyph: { ch: '}', color: '#c9b48a' },
  category: 'weapon',
  weight: 1,
  value: 12,
  gear: { type: 'sling' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 1 },
      { stat: 'accuracy', op: 'add', value: 1 },
    ],
  },
  loot: { weight: 1, maxDepth: 13 },
});

export const ITEM_SHORTBOW = defineItem({
  id: 'item.shortbow',
  name: 'Shortbow',
  description:
    'A bow of seasoned yew, short enough to draw in a corridor. It shoots up to 6 tiles at a foe in sight and never runs out of arrows, ' +
    'but takes both hands, so no shield. Against a foe in reach it is at −2 accuracy.',
  hint: 'A short, strongly bent bow of pale wood.',
  tags: [],
  glyph: { ch: '}', color: '#d3b27a', bold: true },
  category: 'weapon',
  weight: 3,
  value: 30,
  gear: { type: 'shortbow' },
  bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 2 }] },
  loot: { weight: 1, maxDepth: 13 },
});

export const ITEM_STITCHED_SLING = defineItem({
  id: 'item.stitched_sling',
  name: 'Stitched sling',
  description: 'A sling of double-stitched hide with a weighted pouch. It throws harder and truer than a plain cord, at the same 4 tiles.',
  hint: 'A neat, double-stitched sling with a heavy pouch.',
  tags: [],
  glyph: { ch: '}', color: '#d9c79c' },
  category: 'weapon',
  weight: 1,
  value: 35,
  gear: { type: 'sling' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 2 },
      { stat: 'accuracy', op: 'add', value: 1 },
    ],
  },
  loot: { weight: 0.3, minDepth: 3 },
});

export const ITEM_RECURVE_SHORTBOW = defineItem({
  id: 'item.recurve_shortbow',
  name: 'Recurve shortbow',
  description: 'A shortbow whose tips curve away from the archer, storing more of the draw. It hits harder than a plain bow, at the same 6 tiles, and takes both hands.',
  hint: 'A shortbow with tips that curl forward like horns.',
  tags: [],
  glyph: { ch: '}', color: '#e0c48c', bold: true },
  category: 'weapon',
  weight: 3,
  value: 50,
  gear: { type: 'shortbow' },
  bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 3 }] },
  loot: { weight: 0.3, minDepth: 3 },
});
