/**
 * Food found in the dungeon (ETH-054). Eating one grants a short buff of one effect type; there is no
 * hunger and never a penalty for not eating. Same-type buffs renew rather than stack
 * (`src/content/foodStatuses.ts`). The trail biscuit and the field ration live in `starterItems.ts` and
 * `kitItems.ts`. The loot weights and durations are tunables for the foes-and-loot balance pass (ETH-166).
 */
import { defineItem } from './itemTypes';
import type { ItemDef } from './itemTypes';

/** How long a meal's stat buff lasts, in the eater's turns. */
export const FOOD_BUFF_TURNS = 60;

interface FoodSpec {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly hint: string;
  readonly glyph: ItemDef['glyph'];
  readonly value: number;
  readonly effects: readonly { status: string; turns: number; potency?: number }[];
  readonly loot: NonNullable<ItemDef['loot']>;
  readonly heals?: boolean;
}

function defineFood(spec: FoodSpec): ItemDef {
  const { effects, heals, ...rest } = spec;
  return defineItem({
    ...rest,
    tags: [],
    category: 'food',
    weight: 1,
    stack: 10,
    abilityTags: heals === true ? ['heal', 'buff'] : ['buff'],
    bundle: { effects: effects.map((e) => ({ kind: 'applyStatus' as const, ...e })) },
  });
}

export const ITEM_PEPPERED_JERKY = defineFood({
  id: 'item.peppered_jerky',
  name: 'Peppered jerky',
  description:
    'Strips of dried meat rolled in cracked pepper. Eaten, it makes the eater Hearty for 60 turns: +1 damage. A second meal of that kind only renews the time.',
  hint: 'Dark, stiff strips with a peppery smell.',
  glyph: { ch: '%', color: '#c47b4e' },
  value: 8,
  effects: [{ status: 'status.hearty', turns: FOOD_BUFF_TURNS }],
  loot: { weight: 4, minDepth: 2, qty: { min: 1, max: 2 } },
});

export const ITEM_MARROW_PIE = defineFood({
  id: 'item.marrow_pie',
  name: 'Marrow pie',
  description:
    'A palm-sized pie of bone marrow and barley, heavy as a stone. Eaten, it makes the eater Thick-skinned for 60 turns: +1 armor. A second meal of that kind only renews the time.',
  hint: 'A squat, greasy pie in a crust of coarse flour.',
  glyph: { ch: '%', color: '#b08a5a' },
  value: 8,
  effects: [{ status: 'status.thick_skinned', turns: FOOD_BUFF_TURNS }],
  loot: { weight: 3, minDepth: 2 },
});

export const ITEM_BITTERROOT_CHEW = defineFood({
  id: 'item.bitterroot_chew',
  name: 'Bitterroot chew',
  description:
    'A knob of pale root that tastes of soap and calm. Eaten, it makes the eater Steady-nerved for 60 turns: shrugs off 20% more of harmful statuses. A second meal of that kind only renews the time.',
  hint: 'A fibrous pale root, bitter even to smell.',
  glyph: { ch: '%', color: '#9fc7a8' },
  value: 8,
  effects: [{ status: 'status.steady_nerved', turns: FOOD_BUFF_TURNS }],
  loot: { weight: 3, minDepth: 3 },
});

export const ITEM_SAFFRON_FLATBREAD = defineFood({
  id: 'item.saffron_flatbread',
  name: 'Saffron flatbread',
  description:
    'Thin bread stained yellow and sharp with spice. Eaten, it makes the eater Light-footed for 60 turns: +2 evasion. A second meal of that kind only renews the time.',
  hint: 'A golden, brittle round that stains the fingers.',
  glyph: { ch: '%', color: '#f0d77a' },
  value: 10,
  effects: [{ status: 'status.light_footed', turns: FOOD_BUFF_TURNS }],
  loot: { weight: 2.5, minDepth: 3 },
});

export const ITEM_HONEY_CAKE = defineFood({
  id: 'item.honey_cake',
  name: 'Honey cake',
  description:
    'A dense cake soaked in dark honey. Eaten, it starts Regenerating at double strength (2 HP a turn) for 8 turns. It beats a ration while it lasts, and a ration eaten after it does not weaken it.',
  hint: 'A sticky amber slab wrapped in a leaf.',
  glyph: { ch: '%', color: '#e8b24a' },
  value: 14,
  heals: true,
  effects: [{ status: 'status.regenerating', turns: 8, potency: 2 }],
  loot: { weight: 2, minDepth: 4 },
});

export const ITEM_HUNTERS_FEAST = defineFood({
  id: 'item.hunters_feast',
  name: 'Hunter’s feast',
  description:
    'A whole spit-roasted hen with herbs, the kind of meal a party remembers. Eaten, it makes the eater Hearty at double strength (+2 damage) and Thick-skinned (+1 armor) for 60 turns. Different kinds of meal stack; the same kind only renews.',
  hint: 'A fat roast bird bound in twine, still smelling of smoke.',
  glyph: { ch: '%', color: '#d9863a' },
  value: 20,
  effects: [
    { status: 'status.hearty', turns: FOOD_BUFF_TURNS, potency: 2 },
    { status: 'status.thick_skinned', turns: FOOD_BUFF_TURNS },
  ],
  loot: { weight: 1, minDepth: 5 },
});
