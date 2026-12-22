/**
 * Deep Underfold equipment bases (ETH-166): Tier II (`minDepth: 14`, Strata 4–5) and Tier III
 * (`minDepth: 19`, Strata 6–7) gear so loot progression keeps climbing through floor 25 instead of
 * flatlining at floor 5. Appended at the END of `src/content/items.ts` so Old Delve (`depth <= 12`)
 * registration order, appearance maps and loot tables stay identical.
 */
import { defineItem } from './itemTypes';

// --- Tier II (minDepth 14: Salt Catacombs & Petrified Grove) ----------------------------------

export const ITEM_KILNFORGED_MAUL = defineItem({
  id: 'item.kilnforged_maul',
  name: 'Kilnforged maul',
  description: 'A dense, slag-tempered head on an ash handle. Heavy to bring around, but it cracks shell and stone alike.',
  hint: 'A heavy maul darkened by long heat.',
  tags: [],
  glyph: { ch: ')', color: '#c48356', bold: true },
  category: 'weapon',
  weight: 9,
  value: 110,
  gear: { type: 'mace' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 4 },
      { stat: 'accuracy', op: 'add', value: -1 },
    ],
  },
  loot: { weight: 0.45, minDepth: 14 },
});

export const ITEM_BRINE_SABRE = defineItem({
  id: 'item.brine_sabre',
  name: 'Brine sabre',
  description: 'A curved blade etched matte by salt damp yet keen as the day it left the grindstone.',
  hint: 'A narrow curved sword frosted faint white along the spine.',
  tags: [],
  glyph: { ch: ')', color: '#b4d6e4', bold: true },
  category: 'weapon',
  weight: 5,
  value: 115,
  gear: { type: 'sword' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 4 },
      { stat: 'accuracy', op: 'add', value: 2 },
    ],
  },
  loot: { weight: 0.45, minDepth: 14 },
});

export const ITEM_HEARTWOOD_AXE = defineItem({
  id: 'item.heartwood_axe',
  name: 'Heartwood axe',
  description: 'Iron banded onto a shaft of petrified wood that neither warps nor splinters under a heavy blow.',
  hint: 'A thick-bearded axe hafted in stone-hard timber.',
  tags: [],
  glyph: { ch: ')', color: '#9c8b68', bold: true },
  category: 'weapon',
  weight: 7,
  value: 115,
  gear: { type: 'axe' },
  bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 5 }] },
  loot: { weight: 0.45, minDepth: 14 },
});

export const ITEM_REED_STILETTO = defineItem({
  id: 'item.reed_stiletto',
  name: 'Reed stiletto',
  description: 'A needle-thin dagger built to slip straight through the seams of salt-hard hide and plate.',
  hint: 'A slender, wicked point no wider than a reed.',
  tags: [],
  glyph: { ch: ')', color: '#9fc59e', bold: true },
  category: 'weapon',
  weight: 2,
  value: 100,
  gear: { type: 'dagger' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 3 },
      { stat: 'accuracy', op: 'add', value: 3 },
      { stat: 'evasion', op: 'add', value: 1 },
    ],
  },
  loot: { weight: 0.4, minDepth: 14 },
});

export const ITEM_SALT_RUNED_STAFF = defineItem({
  id: 'item.salt_runed_staff',
  name: 'Salt-runed staff',
  description: 'A tall stave banded with carved salt crystals that hold a deep charge and turn aside clumsy blows.',
  hint: 'A long pale staff ringed with crusted white bands.',
  tags: [],
  glyph: { ch: ')', color: '#d9e3e8', bold: true },
  category: 'weapon',
  weight: 4,
  value: 120,
  gear: { type: 'staff' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 4 },
      { stat: 'mp', op: 'add', value: 6 },
      { stat: 'evasion', op: 'add', value: 1 },
    ],
  },
  loot: { weight: 0.4, minDepth: 14 },
});

export const ITEM_YEW_WARBOW = defineItem({
  id: 'item.yew_warbow',
  name: 'Yew warbow',
  description: 'A heavy two-handed bow braced with horn tips, throwing arrows hard enough to pin armor to bone.',
  hint: 'A thick, long-limbed bow backed with dark horn.',
  tags: [],
  glyph: { ch: '}', color: '#c8a567', bold: true },
  category: 'weapon',
  weight: 4,
  value: 120,
  gear: { type: 'shortbow' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 5 },
      { stat: 'accuracy', op: 'add', value: 1 },
    ],
  },
  loot: { weight: 0.4, minDepth: 14 },
});

export const ITEM_BRAIDED_SLING = defineItem({
  id: 'item.braided_sling',
  name: 'Braided sling',
  description: 'Three cords of waxed sinew plaited tight round a leaded cup, firing fast and flat across wide chambers.',
  hint: 'A tight-braided sling with a dark, heavy pouch.',
  tags: [],
  glyph: { ch: '}', color: '#c9be9e', bold: true },
  category: 'weapon',
  weight: 1,
  value: 95,
  gear: { type: 'sling' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 4 },
      { stat: 'accuracy', op: 'add', value: 2 },
    ],
  },
  loot: { weight: 0.35, minDepth: 14 },
});

export const ITEM_SALTPLATE_COAT = defineItem({
  id: 'item.saltplate_coat',
  name: 'Saltplate coat',
  description: 'Overlapping scales cured hard in brine over thick wool. Tougher than riveted mail and lighter than full plate.',
  hint: 'Pale scale-armor sewn over heavy linen.',
  tags: [],
  glyph: { ch: '[', color: '#cfd9df', bold: true },
  category: 'armor',
  weight: 15,
  value: 130,
  gear: { type: 'mediumArmor' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 4 },
      { stat: 'hp', op: 'add', value: 12 },
      { stat: 'evasion', op: 'add', value: -1 },
    ],
  },
  loot: { weight: 0.45, minDepth: 14 },
});

export const ITEM_IRONBOLE_PLATE = defineItem({
  id: 'item.ironbole_plate',
  name: 'Ironbole plate',
  description: 'Laminated iron backed with petrified bark plates. Few claws or clubs bite straight through it.',
  hint: 'Thick dark plates strapped over grey petrified wood.',
  tags: [],
  glyph: { ch: '[', color: '#9c8f78', bold: true },
  category: 'armor',
  weight: 22,
  value: 150,
  gear: { type: 'heavyArmor' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 5 },
      { stat: 'hp', op: 'add', value: 20 },
      { stat: 'evasion', op: 'add', value: -2 },
    ],
  },
  loot: { weight: 0.4, minDepth: 14 },
});

export const ITEM_SPOREWEAVE_JERKIN = defineItem({
  id: 'item.sporeweave_jerkin',
  name: 'Sporeweave jerkin',
  description: 'Supple felt woven from dense mycelial threads that cushions heavy impacts without slowing a step.',
  hint: 'A soft, springy coat spun from pale cavern fibre.',
  tags: [],
  glyph: { ch: '[', color: '#a8ba8e', bold: true },
  category: 'armor',
  weight: 8,
  value: 115,
  gear: { type: 'lightArmor' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 2 },
      { stat: 'hp', op: 'add', value: 10 },
      { stat: 'evasion', op: 'add', value: 2 },
    ],
  },
  loot: { weight: 0.4, minDepth: 14 },
});

export const ITEM_CATACOMB_KITE = defineItem({
  id: 'item.catacomb_kite',
  name: 'Catacomb kite',
  description: 'A long iron-rimmed shield built to hold narrow burial aisles against heavy blows.',
  hint: 'A tall, tapering shield rimmed with worn iron.',
  tags: [],
  glyph: { ch: '[', color: '#b5b8bf', bold: true },
  category: 'armor',
  weight: 9,
  value: 110,
  gear: { type: 'shield' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 4 },
      { stat: 'hp', op: 'add', value: 10 },
    ],
  },
  loot: { weight: 0.4, minDepth: 14 },
});

export const ITEM_BRINEGLASS_BAND = defineItem({
  id: 'item.brineglass_band',
  name: 'Brineglass band',
  description: 'A thick ring of sea-green glass sealed in silver. Its wearer strikes sharper and stays upright longer.',
  hint: 'A silver band holding a cloudy green sliver of glass.',
  tags: [],
  glyph: { ch: '=', color: '#78c4c9', bold: true },
  category: 'jewelry',
  weight: 0,
  value: 105,
  gear: { type: 'ring' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 2 },
      { stat: 'accuracy', op: 'add', value: 2 },
      { stat: 'hp', op: 'add', value: 6 },
    ],
  },
  loot: { weight: 0.45, minDepth: 14 },
});

export const ITEM_ROOT_TALISMAN = defineItem({
  id: 'item.root_talisman',
  name: 'Root talisman',
  description: 'A knot of stone-turned roots hung on wire. It steadies both blood and breath against deep-floor hexes.',
  hint: 'A small tangled knot of pale stone roots on a cord.',
  tags: [],
  glyph: { ch: '"', color: '#8fa868', bold: true },
  category: 'jewelry',
  weight: 0,
  value: 115,
  gear: { type: 'amulet' },
  bundle: {
    modifiers: [
      { stat: 'hp', op: 'add', value: 12 },
      { stat: 'mp', op: 'add', value: 4 },
      { stat: 'statusResist', op: 'add', value: 10 },
    ],
  },
  loot: { weight: 0.45, minDepth: 14 },
});

export const ITEM_CATACOMB_SALLET = defineItem({
  id: 'item.catacomb_sallet',
  name: 'Catacomb sallet',
  description: 'A low, close helm made for stooping under burial arches, with a long tail that covers the neck.',
  hint: 'A rounded helm with a swept tail, dusted with old lime.',
  tags: [],
  glyph: { ch: '[', color: '#c2bba6', bold: true },
  category: 'armor',
  weight: 4,
  value: 100,
  gear: { type: 'helm' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 2 },
      { stat: 'hp', op: 'add', value: 6 },
    ],
  },
  loot: { weight: 0.4, minDepth: 14 },
});

export const ITEM_BRINEHIDE_GLOVES = defineItem({
  id: 'item.brinehide_gloves',
  name: 'Brinehide gloves',
  description: 'Hide cured in the salt pools until it turned supple and pebbled. A wet grip holds as firm as a dry one.',
  hint: 'Pale, pebbled gloves that still smell of salt.',
  tags: [],
  glyph: { ch: '[', color: '#9fbcc0', bold: true },
  category: 'armor',
  weight: 1,
  value: 95,
  gear: { type: 'gloves' },
  bundle: {
    modifiers: [
      { stat: 'accuracy', op: 'add', value: 2 },
      { stat: 'damage', op: 'add', value: 1 },
    ],
  },
  loot: { weight: 0.4, minDepth: 14 },
});

export const ITEM_ROOTSOLE_BOOTS = defineItem({
  id: 'item.rootsole_boots',
  name: 'Rootsole boots',
  description: 'Boots soled with shavings of petrified root, which bite into slick stone and do not wear down.',
  hint: 'Heavy-laced boots with ridged soles the color of old wood.',
  tags: [],
  glyph: { ch: '[', color: '#a09072', bold: true },
  category: 'armor',
  weight: 3,
  value: 95,
  gear: { type: 'boots' },
  bundle: {
    modifiers: [
      { stat: 'evasion', op: 'add', value: 2 },
      { stat: 'hp', op: 'add', value: 4 },
    ],
  },
  loot: { weight: 0.4, minDepth: 14 },
});

// --- Tier III (minDepth 19: Black Fathoms & Hollow Court) -------------------------------------

export const ITEM_OATHBREAKER_GREATSWORD = defineItem({
  id: 'item.oathbreaker_greatsword',
  name: 'Oathbreaker greatsword',
  description: 'A broad, straight sword drawn from the Court armories. Long enough and heavy enough to cleave a sworn shield.',
  hint: 'A tall, unmarked blade forged for the deep zealots.',
  tags: [],
  glyph: { ch: ')', color: '#e6dcc0', bold: true },
  category: 'weapon',
  weight: 8,
  value: 195,
  gear: { type: 'sword' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 6 },
      { stat: 'accuracy', op: 'add', value: 2 },
    ],
  },
  loot: { weight: 0.4, minDepth: 19 },
});

export const ITEM_FATHOM_CLEAVER = defineItem({
  id: 'item.fathom_cleaver',
  name: 'Fathom cleaver',
  description: 'A broad iron-grey axe weighted forward for brutal downward strokes through wet hide and shell.',
  hint: 'A salt-dark axe head shaped like a breaking fin.',
  tags: [],
  glyph: { ch: ')', color: '#6ea2b8', bold: true },
  category: 'weapon',
  weight: 9,
  value: 205,
  gear: { type: 'axe' },
  bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 7 }] },
  loot: { weight: 0.4, minDepth: 19 },
});

export const ITEM_CITADEL_WARHAMMER = defineItem({
  id: 'item.citadel_warhammer',
  name: 'Citadel warhammer',
  description: 'A flanged steel hammer balanced with a short parrying spike that lends guard as well as reach.',
  hint: 'A cold steel hammer crowned with tight rectangular lugs.',
  tags: [],
  glyph: { ch: ')', color: '#d0d5dd', bold: true },
  category: 'weapon',
  weight: 10,
  value: 200,
  gear: { type: 'mace' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 6 },
      { stat: 'armor', op: 'add', value: 1 },
    ],
  },
  loot: { weight: 0.4, minDepth: 19 },
});

export const ITEM_UMBRAL_DIRK = defineItem({
  id: 'item.umbral_dirk',
  name: 'Umbral dirk',
  description: 'A blackened dagger that drinks lantern light, turning its wielder into a flicker at the edge of sight.',
  hint: 'A matte-black blade that catches no glint at all.',
  tags: [],
  glyph: { ch: ')', color: '#8e7fb5', bold: true },
  category: 'weapon',
  weight: 2,
  value: 185,
  gear: { type: 'dagger' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 5 },
      { stat: 'accuracy', op: 'add', value: 3 },
      { stat: 'evasion', op: 'add', value: 2 },
    ],
  },
  loot: { weight: 0.35, minDepth: 19 },
});

export const ITEM_ABYSSAL_CROZIER = defineItem({
  id: 'item.abyssal_crozier',
  name: 'Abyssal crozier',
  description: 'A crooked stave wound with lead and pale shell, humming quietly with deep-water resonance.',
  hint: 'A tall crooked staff wrapped in lead wire.',
  tags: [],
  glyph: { ch: ')', color: '#9ec4d9', bold: true },
  category: 'weapon',
  weight: 5,
  value: 210,
  gear: { type: 'staff' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 5 },
      { stat: 'mp', op: 'add', value: 10 },
      { stat: 'evasion', op: 'add', value: 2 },
    ],
  },
  loot: { weight: 0.35, minDepth: 19 },
});

export const ITEM_TIDEBONE_BOW = defineItem({
  id: 'item.tidebone_bow',
  name: 'Tidebone bow',
  description: 'A stiff composite bow laminated from pale lake-beast rib and dark horn. Every arrow hits like a thrown spear.',
  hint: 'A pale curved bow inlaid with ribbed bone.',
  tags: [],
  glyph: { ch: '}', color: '#d8e3e8', bold: true },
  category: 'weapon',
  weight: 4,
  value: 200,
  gear: { type: 'shortbow' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 7 },
      { stat: 'accuracy', op: 'add', value: 2 },
    ],
  },
  loot: { weight: 0.35, minDepth: 19 },
});

export const ITEM_VOWPLATE_HAUBERK = defineItem({
  id: 'item.vowplate_hauberk',
  name: 'Vowplate hauberk',
  description: 'Layered Court steel stamped with faded oaths. Built to stop the heaviest blows below the world.',
  hint: 'Heavy pale steel plates overlapping from throat to knee.',
  tags: [],
  glyph: { ch: '[', color: '#dad2b8', bold: true },
  category: 'armor',
  weight: 24,
  value: 240,
  gear: { type: 'heavyArmor' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 7 },
      { stat: 'hp', op: 'add', value: 28 },
      { stat: 'evasion', op: 'add', value: -2 },
    ],
  },
  loot: { weight: 0.35, minDepth: 19 },
});

export const ITEM_FATHOM_SCALE = defineItem({
  id: 'item.fathom_scale',
  name: 'Fathom scale',
  description: 'Sleek overlapping plates shed by deep-lake beasts. Turns heavy blows while letting the wearer move freely.',
  hint: 'Dark blue-grey scales laced tight over oiled leather.',
  tags: [],
  glyph: { ch: '[', color: '#5897b0', bold: true },
  category: 'armor',
  weight: 14,
  value: 220,
  gear: { type: 'mediumArmor' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 5 },
      { stat: 'hp', op: 'add', value: 18 },
      { stat: 'evasion', op: 'add', value: 1 },
    ],
  },
  loot: { weight: 0.4, minDepth: 19 },
});

export const ITEM_DUSK_MANTLE = defineItem({
  id: 'item.dusk_mantle',
  name: 'Dusk mantle',
  description: 'A hooded cloak cut from shadow-dyed cloth that confuses aim and softens every glancing strike.',
  hint: 'A dark cloak that seems to lose its edge in dim light.',
  tags: [],
  glyph: { ch: '[', color: '#7b6f9e', bold: true },
  category: 'armor',
  weight: 6,
  value: 195,
  gear: { type: 'lightArmor' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 3 },
      { stat: 'hp', op: 'add', value: 14 },
      { stat: 'evasion', op: 'add', value: 4 },
    ],
  },
  loot: { weight: 0.35, minDepth: 19 },
});

export const ITEM_OATH_TOWER_SHIELD = defineItem({
  id: 'item.oath_tower_shield',
  name: 'Oath tower shield',
  description: 'A slab of riveted steel meant for holding a breach alone against zealots and deep horrors.',
  hint: 'A tall flat steel shield scarred by many blows.',
  tags: [],
  glyph: { ch: '[', color: '#d0cbb8', bold: true },
  category: 'armor',
  weight: 12,
  value: 190,
  gear: { type: 'shield' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 5 },
      { stat: 'hp', op: 'add', value: 15 },
      { stat: 'statusResist', op: 'add', value: 10 },
    ],
  },
  loot: { weight: 0.35, minDepth: 19 },
});

export const ITEM_SEAL_SIGNET = defineItem({
  id: 'item.seal_signet',
  name: 'Seal signet',
  description: 'A heavy silver signet bearing the broken crest of the order that locked the Underfold shut.',
  hint: 'A broad silver ring carved with a snapped seal.',
  tags: [],
  glyph: { ch: '=', color: '#e0d6b0', bold: true },
  category: 'jewelry',
  weight: 0,
  value: 175,
  gear: { type: 'ring' },
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 3 },
      { stat: 'accuracy', op: 'add', value: 3 },
      { stat: 'hp', op: 'add', value: 8 },
    ],
  },
  loot: { weight: 0.4, minDepth: 19 },
});

export const ITEM_COURT_MEDALLION = defineItem({
  id: 'item.court_medallion',
  name: 'Court medallion',
  description: 'An iron-and-ivory medallion carried by senior seal-keepers, guarding both body and mind against dread.',
  hint: 'A pale ivory disc framed in dark iron.',
  tags: [],
  glyph: { ch: '"', color: '#ece3c8', bold: true },
  category: 'jewelry',
  weight: 0,
  value: 185,
  gear: { type: 'amulet' },
  bundle: {
    modifiers: [
      { stat: 'hp', op: 'add', value: 16 },
      { stat: 'mp', op: 'add', value: 6 },
      { stat: 'statusResist', op: 'add', value: 15 },
    ],
  },
  loot: { weight: 0.4, minDepth: 19 },
});

export const ITEM_OATHWATCH_HELM = defineItem({
  id: 'item.oathwatch_helm',
  name: 'Oathwatch helm',
  description: 'The full helm of those who stood watch over the sealed court, its brow cut with a vow worn nearly smooth.',
  hint: 'A tall steel helm with faded lettering across the brow.',
  tags: [],
  glyph: { ch: '[', color: '#d6cfa9', bold: true },
  category: 'armor',
  weight: 5,
  value: 175,
  gear: { type: 'helm' },
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 3 },
      { stat: 'hp', op: 'add', value: 10 },
    ],
  },
  loot: { weight: 0.35, minDepth: 19 },
});

export const ITEM_FATHOM_GAUNTLETS = defineItem({
  id: 'item.fathom_gauntlets',
  name: 'Fathom gauntlets',
  description: 'Jointed plates the black of deep water, ridged along the knuckles and lined with oiled skin.',
  hint: 'Dark jointed gauntlets, cold to the touch.',
  tags: [],
  glyph: { ch: '[', color: '#6f94b8', bold: true },
  category: 'armor',
  weight: 2,
  value: 170,
  gear: { type: 'gloves' },
  bundle: {
    modifiers: [
      { stat: 'accuracy', op: 'add', value: 3 },
      { stat: 'damage', op: 'add', value: 2 },
    ],
  },
  loot: { weight: 0.35, minDepth: 19 },
});

export const ITEM_DUSK_TREADS = defineItem({
  id: 'item.dusk_treads',
  name: 'Dusk treads',
  description: 'Soft boots of shadow-dyed leather that land without a scuff, leaving a foe to guess where the next step falls.',
  hint: 'Dim grey boots that are hard to keep your eye on.',
  tags: [],
  glyph: { ch: '[', color: '#8a7fae', bold: true },
  category: 'armor',
  weight: 2,
  value: 170,
  gear: { type: 'boots' },
  bundle: {
    modifiers: [
      { stat: 'evasion', op: 'add', value: 4 },
      { stat: 'hp', op: 'add', value: 6 },
    ],
  },
  loot: { weight: 0.35, minDepth: 19 },
});
