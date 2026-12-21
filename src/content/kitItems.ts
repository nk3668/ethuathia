/**
 * Town-issued starting supplies and Tier-1 class kit pieces (ETH-187, ETH-188). The supplies carry no
 * `loot` entry: they enter runs solely through Guild Hall or Smithy upgrades (`src/content/items.ts`). The
 * Ironshod staff and Trail dirk are also found from floor 3 (ETH-208, since a ranged kit weapon
 * took over the kit upgrade they used to be the only source of), and so is the Banded shield (ETH-211,
 * since the Vanguard's Smithy defense upgrade is now riveted mail, a body armor).
 */
import { defineItem } from './itemTypes';

export { ITEM_FLANGED_MACE } from './starterItems';

/** Issued only by the Guild Hall's Field Rations (ETH-187): never found as loot. */
export const ITEM_FIELD_RATION = defineItem({
  id: 'item.field_ration',
  name: 'Field ration',
  description:
    'Salted meat and a heel of hard bread, wrapped by the hall’s cooks for the trip down. Eaten, it starts Regenerating: 1 HP a turn for ' +
    '10 turns, and a second ration while it lasts only renews the time. Adventurers eat one when hurt with nothing in sight.',
  hint: 'A cloth-wrapped parcel of salted meat and bread, tied with the guild’s green cord.',
  tags: ['healing'],
  glyph: { ch: '%', color: '#b9d68a' },
  category: 'food',
  weight: 1,
  value: 25,
  stack: 10,
  abilityTags: ['heal'],
  bundle: { effects: [{ kind: 'applyStatus', status: 'status.regenerating', turns: 10 }] },
});

// --- Thrown supplies (ETH-195) -----------------------------------------------------------------
// The first control and debuff sources. Issued by a class's `supplies` (the Lorekeeper), never found as loot.

export const ITEM_THUNDERPOD = defineItem({
  id: 'item.thunderpod',
  name: 'Thunderpod',
  description:
    'A brittle seed-case packed with a pinch of flash-powder. Thrown at a foe in sight (up to 5 tiles), it cracks like a thunderclap and Stuns the target for 2 turns: ' +
    'it loses its turns, then is Steadied and cannot be stunned again for a while. It never misses, and is used up.',
  hint: 'A papery black pod that rattles and smells of scorched pepper.',
  tags: [],
  glyph: { ch: '*', color: '#c9a0ff' },
  category: 'flask',
  weight: 1,
  value: 40,
  stack: 5,
  abilityTags: ['control', 'ranged'],
  bundle: { effects: [{ kind: 'applyStatus', status: 'status.stunned', turns: 2, to: 'other' }] },
});

export const ITEM_HOBBLING_TAR = defineItem({
  id: 'item.hobbling_tar',
  name: 'Hobbling tar',
  description:
    'A clay flask of black pitch that never quite sets. Thrown at a foe in sight (up to 5 tiles), it Hobbles the target for 8 turns: it acts at 60% speed. Controllers use it to slow dangerous foes, and pursuers can throw it to catch a retreating zone owner. ' +
    'It never misses, and is used up.',
  hint: 'A stoppered clay jar, sticky at the neck.',
  tags: [],
  glyph: { ch: '*', color: '#6b5a8a' },
  category: 'flask',
  weight: 1,
  value: 30,
  stack: 5,
  abilityTags: ['control', 'debuff', 'ranged'],
  bundle: { effects: [{ kind: 'applyStatus', status: 'status.hobbled', turns: 8, to: 'other' }] },
});

// --- Tier-1 kit pieces (ETH-188) ---------------------------------------------------------------
// Issued by a class's `kitUpgrade` (the Smithy's Artisan Implements and Tailored Attire). They have no
// loot entry: a kit upgrade is the only way to get one, so loot tables are unchanged.

export const ITEM_TRAIL_DIRK = defineItem({
  id: 'item.trail_dirk',
  name: 'Trail dirk',
  description: 'A long, narrow blade with a basket of wire over the grip, forged for riders who fight from the saddle and on foot.',
  hint: 'A slim, wire-hilted blade as long as a forearm.',
  tags: [],
  glyph: { ch: ')', color: '#d3dbe3' },
  category: 'weapon',
  weight: 3,
  value: 35,
  gear: { type: 'dagger' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 2 },
      { stat: 'accuracy', op: 'add', value: 1 },
    ],
  },
  loot: { weight: 0.3, minDepth: 3 },
});

export const ITEM_IRONSHOD_STAFF = defineItem({
  id: 'item.ironshod_staff',
  name: 'Ironshod staff',
  description: 'A staff of dense heartwood, capped in iron at both ends. It carries a scholar’s weight when a blow has to land.',
  hint: 'A dark, straight stave bound in iron at both ends.',
  tags: [],
  glyph: { ch: ')', color: '#cfc3a3', bold: true },
  category: 'weapon',
  weight: 5,
  value: 40,
  gear: { type: 'staff' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 2 },
      { stat: 'evasion', op: 'add', value: 1 },
    ],
  },
  loot: { weight: 0.3, minDepth: 3 },
});

export const ITEM_BEARDED_AXE = defineItem({
  id: 'item.bearded_axe',
  name: 'Bearded axe',
  description: 'A broad axe whose blade hangs low below the haft like a beard. It bites deep and drags a little coming out.',
  hint: 'A wide axe-head with a long, hooked lower edge.',
  tags: [],
  glyph: { ch: ')', color: '#c4ced8', bold: true },
  category: 'weapon',
  weight: 7,
  value: 45,
  gear: { type: 'axe' },
  bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 3 }] },
});

export const ITEM_BANDED_SHIELD = defineItem({
  id: 'item.banded_shield',
  name: 'Banded shield',
  description: 'Layered planks strapped with iron hoops and a deep boss. Heavier than a plain round shield, and harder to get past.',
  hint: 'A broad, iron-hooped wooden board with a deep central boss.',
  tags: [],
  glyph: { ch: '[', color: '#b98f5c', bold: true },
  category: 'armor',
  weight: 8,
  value: 40,
  gear: { type: 'shield' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 2 },
      { stat: 'hp', op: 'add', value: 5 },
    ],
  },
  loot: { weight: 0.3, minDepth: 3 },
});

export const ITEM_RIDGE_BOOTS = defineItem({
  id: 'item.ridge_boots',
  name: 'Ridge boots',
  description: 'Boots of oiled hide with a ridged sole that grips scree and wet stone, built for people who keep moving.',
  hint: 'Tall hide boots with deep ridges cut across the soles.',
  tags: [],
  glyph: { ch: '[', color: '#8a7660' },
  category: 'armor',
  weight: 3,
  value: 30,
  gear: { type: 'boots' },
  bundle: { modifiers: [{ stat: 'evasion', op: 'add', value: 2 }] },
});

export const ITEM_SCRIBES_COAT = defineItem({
  id: 'item.scribes_coat',
  name: 'Scribe’s coat',
  description: 'A long coat of waxed canvas, lined with stiff card between the layers. It is meant to keep ink off, and does turn a blade.',
  hint: 'A long, stiff canvas coat that smells of wax and ink.',
  tags: [],
  glyph: { ch: '[', color: '#a79a82' },
  category: 'armor',
  weight: 9,
  value: 35,
  gear: { type: 'lightArmor' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 1 },
      { stat: 'hp', op: 'add', value: 4 },
      { stat: 'evasion', op: 'add', value: 1 },
    ],
  },
});

export const ITEM_BROW_HELM = defineItem({
  id: 'item.brow_helm',
  name: 'Brow helm',
  description: 'A riveted iron helm with a heavy brow bar and cheek flaps. It makes its wearer look meaner and take a blow better.',
  hint: 'A riveted iron helm with a thick bar across the brow.',
  tags: [],
  glyph: { ch: '[', color: '#9ca8b3', bold: true },
  category: 'armor',
  weight: 4,
  value: 35,
  gear: { type: 'helm' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 2 },
      { stat: 'hp', op: 'add', value: 4 },
    ],
  },
});

export const ITEM_RUNED_STAVE = defineItem({
  id: 'item.runed_stave',
  name: 'Runed stave',
  description:
    'An ashwood stave notched and inlaid with silver ward-marks along the grip. It turns a blow as well as a plain staff and holds a deeper reserve of mana.',
  hint: 'A pale stave etched with thin silver ward-marks along the shaft.',
  tags: [],
  glyph: { ch: ')', color: '#7fd1ff', bold: true },
  category: 'weapon',
  weight: 4,
  value: 40,
  gear: { type: 'staff' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 1 },
      { stat: 'mp', op: 'add', value: 2 },
      { stat: 'evasion', op: 'add', value: 1 },
    ],
  },
});

export const ITEM_SIGIL_BUCKLER = defineItem({
  id: 'item.sigil_buckler',
  name: 'Sigil buckler',
  description:
    'A tight round buckler bound in iron with a pressed ward-sigil across its boss. Built to catch a blade at close quarters while keeping a spark in reserve.',
  hint: 'A compact iron-rimmed buckler stamped with a pale sigil at the boss.',
  tags: [],
  glyph: { ch: '[', color: '#7fd1ff', bold: true },
  category: 'armor',
  weight: 7,
  value: 40,
  gear: { type: 'shield' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 2 },
      { stat: 'hp', op: 'add', value: 5 },
      { stat: 'mp', op: 'add', value: 1 },
    ],
  },
});

export const ITEM_WARDSTONE_BAND = defineItem({
  id: 'item.wardstone_band',
  name: 'Wardstone band',
  description:
    'A silver band set with a flat sliver of pale wardstone. It steadies its bearer’s breath and deepens the pool behind every sigil they draw.',
  hint: 'A cool silver ring holding a cloudy blue-grey stone.',
  tags: [],
  glyph: { ch: '=', color: '#6fb7e8', bold: true },
  category: 'jewelry',
  weight: 0,
  value: 45,
  gear: { type: 'ring' },
  bundle: {
    modifiers: [
      { stat: 'hp', op: 'add', value: 2 },
      { stat: 'mp', op: 'add', value: 2 },
    ],
  },
});

export const ITEM_STEAMBOUND_STAFF = defineItem({
  id: 'item.steambound_staff',
  name: 'Steambound staff',
  description:
    'An ashwood stave bound in copper bands that hum with warm vapor. It turns a strike cleanly and holds a deeper well of mana for mist and flame.',
  hint: 'A pale stave banded in verdigris copper that feels faintly warm to the grip.',
  tags: [],
  glyph: { ch: ')', color: '#78d4c8', bold: true },
  category: 'weapon',
  weight: 4,
  value: 40,
  gear: { type: 'staff' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 1 },
      { stat: 'mp', op: 'add', value: 2 },
      { stat: 'evasion', op: 'add', value: 1 },
    ],
  },
});

export const ITEM_MISTWEAVE_COAT = defineItem({
  id: 'item.mistweave_coat',
  name: 'Mistweave coat',
  description:
    'A supple coat of close-spun grey wool treated against damp and ember alike. Lighter than waxed canvas, it leaves room to step aside while holding a sliver of mana.',
  hint: 'A soft storm-grey coat stitched with pale thread along the cuffs.',
  tags: [],
  glyph: { ch: '[', color: '#78b8c8' },
  category: 'armor',
  weight: 6,
  value: 35,
  gear: { type: 'lightArmor' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 1 },
      { stat: 'hp', op: 'add', value: 4 },
      { stat: 'evasion', op: 'add', value: 1 },
      { stat: 'mp', op: 'add', value: 1 },
    ],
  },
});

export const ITEM_SEA_GLASS_PENDANT = defineItem({
  id: 'item.sea_glass_pendant',
  name: 'Sea-glass pendant',
  description:
    'A shard of river-worn pale green glass wrapped in copper wire on a braided cord. It steadies the wearer’s breath and deepens their reserve of mana.',
  hint: 'A frosted bead of pale green glass hung on copper wire.',
  tags: [],
  glyph: { ch: '"', color: '#6fd1c2', bold: true },
  category: 'jewelry',
  weight: 0,
  value: 45,
  gear: { type: 'amulet' },
  bundle: {
    modifiers: [
      { stat: 'hp', op: 'add', value: 2 },
      { stat: 'mp', op: 'add', value: 3 },
    ],
  },
});
