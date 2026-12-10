/**
 * The Smithy (CLAUDE.md §4): starting gear kits, starting enchantment and identification
 * knowledge, paid in Trophies. It opens with its building quest, *The Cold Anvil* (ETH-093,
 * `buildingQuests.ts`): bring the guild's anvil back from floor 3 and walk out.
 *
 * Tiers I and II of the approved town-tree page (ETH-159). Rows 1 to 3 are open once the Smithy is;
 * rows 4 to 6 open with the tier quest *Star-Iron* (ETH-170): bring star-iron back from floor 5.
 * Maker's Marks, the class-tier kit pick, Forge Stamps, Apprentice Trinket and Field Salvage Kit
 * (ETH-188) and the two Omen unlocks (ETH-186, at the end of the file) fill out the grid alongside
 * the Smithy's core nodes.
 *
 * ETH-161 tripled the costs and priced the Reinforced Wagon as a milestone (docs/DIFFICULTY_PHILOSOPHY.md, Town pacing).
 */
import { CONTRACT_COLD_ANVIL, CONTRACT_STAR_IRON } from '../buildingQuests';
import { ITEM_SCROLL_OF_IDENTIFY, ITEM_SCROLL_OF_UNCURSING } from '../items';
import { OMEN_ARMED_WARBANDS, OMEN_CURSED_HOARDS } from '../townOmens';
import { defineBuilding, defineUpgrade } from '../upgrades';

/** The first node row that the *Star-Iron* quest opens (Tier II). */
export const SMITHY_TIER_TWO_ROW = 4;

export const BUILDING_SMITHY = defineBuilding({
  id: 'building.smithy',
  name: 'Smithy',
  description:
    'A forge at the edge of town that works what the dungeon gives up. Its upgrades send ' +
    'adventurers down with better gear and teach them what they carry.',
  tags: ['town'],
  kind: 'foundations',
  unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: CONTRACT_COLD_ANVIL.id }, exited: true },
  tierGates: [
    {
      fromTier: SMITHY_TIER_TWO_ROW,
      unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: CONTRACT_STAR_IRON.id }, exited: true },
      name: 'Smithy Tier II',
    },
  ],
});

const building = BUILDING_SMITHY.id;

// --- Tier I ----------------------------------------------------------------------------------

export const UPGRADE_FITTED_STRAPS = defineUpgrade({
  id: 'upgrade.fitted_straps',
  name: 'Fitted Straps',
  description: 'The saddler cuts every pack to its wearer. Each adventurer can carry more before the load slows them.',
  tags: ['party', 'numeric'],
  building,
  tier: 1,
  column: 0,
  cost: { trophies: 75 },
  requires: [],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'carry', op: 'add', value: 2 }] } }],
});

export const UPGRADE_MAKERS_MARKS = defineUpgrade({
  id: 'upgrade.makers_marks',
  name: 'Maker’s Marks',
  description:
    'The smiths teach the party to read a maker’s stamp and the wear on an edge. Each rank adds 8% to the chance an adventurer ' +
    'works out what an unknown item is when picking it up. Every item gets one try, and one that stays unknown still has to ' +
    'be identified another way.',
  tags: ['identify', 'numeric'],
  building,
  tier: 1,
  column: 1,
  cost: { trophies: 105 },
  requires: [],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'identify', op: 'add', value: 8 }] } }],
});

export const UPGRADE_APPRAISERS_EYE = defineUpgrade({
  id: 'upgrade.appraisers_eye',
  name: 'Appraiser’s Eye',
  description:
    'The smiths teach the party to read the colour and smell of every draught. All potion kinds are known from the first ' +
    'turn. Which copies are blessed, cursed or otherwise special still has to be found out.',
  tags: ['identify', 'capability'],
  building,
  tier: 2,
  column: 2,
  cost: { trophies: 450 },
  requires: [UPGRADE_FITTED_STRAPS.id],
  grants: [{ kind: 'start', start: { perk: 'know', category: 'potion' } }],
});

export const UPGRADE_ARTISAN_IMPLEMENTS = defineUpgrade({
  id: 'upgrade.artisan_implements',
  name: 'Artisan Implements',
  description:
    'The smiths forge each trade its proper tool. Every adventurer’s starting main-hand item is replaced by their class’s own ' +
    'Tier-1 piece: an oak cudgel becomes a flanged mace, a skinning knife a trail dirk, a staff an ironshod staff, a runed stave or a steambound staff, ' +
    'a hatchet a bearded axe, and a class that carries a ranged weapon gets its Tier-1 version too: a sling becomes a stitched sling ' +
    'and a shortbow a recurve shortbow. Kit pieces are never sold.',
  tags: ['kit', 'capability'],
  building,
  tier: 2,
  column: 0,
  cost: { trophies: 360 },
  requires: [UPGRADE_FITTED_STRAPS.id],
  exclusiveGroup: 'smithy.tier2',
  grants: [{ kind: 'start', start: { perk: 'tier', piece: 'weapon' } }],
});

export const UPGRADE_TAILORED_ATTIRE = defineUpgrade({
  id: 'upgrade.tailored_attire',
  name: 'Tailored Attire',
  description:
    'Fitted by the guild tailors. Every adventurer’s starting defensive piece is replaced by their class’s own Tier-1 piece: ' +
    'riveted mail, a sigil buckler, ridge boots, a scribe’s coat, a mistweave coat or a brow helm. Kit pieces are never sold.',
  tags: ['kit', 'capability'],
  building,
  tier: 2,
  column: 1,
  cost: { trophies: 360 },
  requires: [UPGRADE_FITTED_STRAPS.id],
  exclusiveGroup: 'smithy.tier2',
  grants: [{ kind: 'start', start: { perk: 'tier', piece: 'defense' } }],
});

export const UPGRADE_REINFORCED_WAGON = defineUpgrade({
  id: 'upgrade.reinforced_wagon',
  name: 'Reinforced Wagon',
  description: 'Iron bands and a deeper bed. The expedition wagon has room for one more adventurer.',
  tags: ['party'],
  building,
  tier: 3,
  column: 0,
  cost: { trophies: 2400 },
  requires: [],
  grants: [{ kind: 'capacity', key: 'partySize', amount: 1 }],
});

export const UPGRADE_REAVER_TRAINING = defineUpgrade({
  id: 'upgrade.reaver_training',
  name: 'Ironmonger Contract',
  description: 'The smiths take on a hard-handed pupil and a heavy axe. Reavers can be recruited, and a random recruit may be one.',
  tags: ['roster', 'class'],
  building,
  tier: 3,
  column: 1,
  cost: { trophies: 600 },
  requires: [],
  reveal: { kind: 'metInRun', requirement: { cond: 'cond.run_kills', params: { min: 40 } } },
  grants: [{ kind: 'unlock', id: 'class.reaver' }],
});

// --- Tier II (opened by Star-Iron) -----------------------------------------------------------

export const UPGRADE_STONEKIN_RECRUITMENT = defineUpgrade({
  id: 'upgrade.stonekin_recruitment',
  name: 'Quarry Pact',
  description: 'A bargain struck over the forge with the folk of the deep stone. Stonekin can be recruited, and a random recruit may be one.',
  tags: ['roster', 'race'],
  building,
  tier: 4,
  column: 0,
  cost: { trophies: 600 },
  requires: [],
  reveal: { kind: 'winRuns', count: 1 },
  grants: [{ kind: 'unlock', id: 'race.stonekin' }],
});

export const UPGRADE_SMELTING_PIT = defineUpgrade({
  id: 'upgrade.smelting_pit',
  name: 'Smelting Pit',
  description:
    'Scrap and spare coin go into the pit and come out as ingots. Each rank adds 15% to the Trophies the party gets from ' +
    'leftover gold and carried items when it leaves the dungeon. Omens do not multiply it, and a wipe still loses it all.',
  tags: ['economy', 'numeric'],
  building,
  tier: 4,
  column: 1,
  cost: { trophies: 360 },
  requires: [UPGRADE_REINFORCED_WAGON.id],
  ranks: { max: 3, costGrowth: 1.6 },
  grants: [{ kind: 'capacity', key: 'tradeBonus', amount: 15 }],
});

export const UPGRADE_RUNED_IMPLEMENTS = defineUpgrade({
  id: 'upgrade.runed_implements',
  name: 'Runed Implements',
  description:
    'Every adventurer’s starting main-hand item is worked at +1, using its own kind of enchantment: a weapon hits harder, ' +
    'a staff holds more mana. Kit pieces are never sold.',
  tags: ['kit', 'numeric'],
  building,
  tier: 5,
  column: 0,
  cost: { trophies: 1200 },
  requires: [UPGRADE_SMELTING_PIT.id],
  exclusiveGroup: 'smithy.tier5',
  grants: [{ kind: 'start', start: { perk: 'enchant', piece: 'weapon' } }],
});

export const UPGRADE_WARDED_ATTIRE = defineUpgrade({
  id: 'upgrade.warded_attire',
  name: 'Warded Attire',
  description: 'Every adventurer’s starting defensive piece is worked at +1 using its own base enchantment: shield, cap, jerkin or boots, each gains armor. Kit pieces are never sold.',
  tags: ['kit', 'numeric'],
  building,
  tier: 5,
  column: 1,
  cost: { trophies: 1200 },
  requires: [UPGRADE_SMELTING_PIT.id],
  exclusiveGroup: 'smithy.tier5',
  grants: [{ kind: 'start', start: { perk: 'enchant', piece: 'defense' } }],
});

export const UPGRADE_SCROLL_CASE = defineUpgrade({
  id: 'upgrade.scroll_case',
  name: 'Scroll Case',
  description:
    'A waxed leather tube with two pockets. The party sets out with one Scroll of identify and one Scroll of uncursing, ' +
    'carried by its first member. They are never sold.',
  tags: ['kit', 'capability'],
  building,
  tier: 5,
  column: 2,
  cost: { trophies: 1050 },
  requires: [UPGRADE_SMELTING_PIT.id],
  grants: [
    { kind: 'start', start: { perk: 'stock', item: ITEM_SCROLL_OF_IDENTIFY.id, qty: 1 } },
    { kind: 'start', start: { perk: 'stock', item: ITEM_SCROLL_OF_UNCURSING.id, qty: 1 } },
  ],
});

export const UPGRADE_BUCKET_BRIGADE = defineUpgrade({
  id: 'upgrade.bucket_brigade',
  name: 'Bucket Brigade',
  description:
    'A line of hands down the shaft. When the party reaches a new floor, adventurers pass gear and potions between their packs at the ' +
    'stairs: up to 2 items to each of them, free of turns. Mid-floor, one can hand an item to an ally next to them, which takes a turn. ' +
    'Adventurers do it on their own for spare gear an ally can use better (a trained wearer, a better fit for their Range pick) and for ' +
    'surplus they would otherwise drop; you can order potions across too, from the pack on the party card. Packs and carry limits stay separate.',
  tags: ['party', 'capability'],
  building,
  tier: 5,
  column: 3,
  cost: { trophies: 1200 },
  requires: [UPGRADE_SMELTING_PIT.id],
  grants: [{ kind: 'start', start: { perk: 'handover' } }],
});

export const UPGRADE_ASSAYERS_LEDGER = defineUpgrade({
  id: 'upgrade.assayers_ledger',
  name: 'Assayer’s Ledger',
  description:
    'Page after page of stamps and assay marks. All ring and amulet kinds are known from the first turn. Which pieces are ' +
    'enchanted or cursed still has to be found out.',
  tags: ['identify', 'capability'],
  building,
  tier: 6,
  column: 2,
  cost: { trophies: 1500 },
  requires: [UPGRADE_SCROLL_CASE.id],
  grants: [{ kind: 'start', start: { perk: 'know', category: 'jewelry' } }],
});

export const UPGRADE_FIELD_SALVAGE_KIT = defineUpgrade({
  id: 'upgrade.field_salvage_kit',
  name: 'Field Salvage Kit',
  description:
    'A roll of tongs, chisels and a portable anvil. Switch it on in the Prepare screen: an overloaded adventurer whose least ' +
    'valuable item is plain, identified gear breaks it down into scrap instead of dropping it. Scrap weighs nothing and pays ' +
    'Trophies at the exit sale rate (1 per 10 value) as the run goes. Those Trophies are at risk like any earning, but Omens ' +
    'do not multiply them. Never enchanted, cursed, unidentified or kit items, and never an upgrade.',
  tags: ['economy', 'capability', 'opt_in'],
  building,
  tier: 6,
  column: 3,
  cost: { trophies: 1050 },
  requires: [UPGRADE_SCROLL_CASE.id],
  optIn: true,
  grants: [{ kind: 'start', start: { perk: 'salvage' } }],
});

export const UPGRADE_FORGE_STAMPS = defineUpgrade({
  id: 'upgrade.forge_stamps',
  name: 'Forge Stamps',
  description:
    'Three stamps for the smiths’ irons: Keen, Warding and Nimble. On the Prepare screen each adventurer gets one worked into their ' +
    'starting kit. Keen (+1 Accuracy) goes on the main-hand item; Warding (+10% Status Resistance) and Nimble (+1 Evasion) on the ' +
    'first piece of armor. Each class has a default, and random recruits use it. Kit pieces are never sold.',
  tags: ['kit', 'capability', 'prepare'],
  building,
  tier: 6,
  column: 0,
  cost: { trophies: 1650 },
  requires: [UPGRADE_SCROLL_CASE.id],
  exclusiveGroup: 'smithy.tier6',
  grants: [{ kind: 'start', start: { perk: 'stamps' } }],
});

export const UPGRADE_APPRENTICE_TRINKET = defineUpgrade({
  id: 'upgrade.apprentice_trinket',
  name: 'Apprentice Trinket',
  description:
    'A piece of the apprentices’ work for every adventurer: a ring or amulet matched to their class (a copper band, a knotwork ' +
    'pendant, a hearthstone amulet, a garnet signet, a wardstone band or a sea-glass pendant), worn from the first turn. Kit pieces are never sold.',
  tags: ['kit', 'capability'],
  building,
  tier: 6,
  column: 1,
  cost: { trophies: 1650 },
  requires: [UPGRADE_SCROLL_CASE.id],
  exclusiveGroup: 'smithy.tier6',
  grants: [{ kind: 'start', start: { perk: 'trinket' } }],
});

// Row 7 (ETH-245): a deeper step after the Bucket Brigade, still open once Star-Iron is done.

export const UPGRADE_PARTY_STASH = defineUpgrade({
  id: 'upgrade.party_stash',
  name: 'Quartermaster’s Cache',
  description:
    'A locked chest bolted to the wagon bed. The party keeps a shared stash with as much room as all their packs together (it shrinks when someone falls; nothing is lost, ' +
    'but nothing more goes in until there is room). Anyone can put spare gear and potions in, take them out, wear a piece or drink a potion from it, each as a turn, ' +
    'with no ally needing to be near. Putting in and wearing wait for a calm moment; drinking works in a fight. Adventurers use it on their own: surplus goes in the stash before ' +
    'it is handed over or dropped, clear upgrades come out of it, and healing is drunk from it when the pack has none. On the stairs the party also passes things between packs and ' +
    'stash for free. What is left is sold when the party leaves, and a wipe sells it at half price, the one thing a wipe does not lose.',
  tags: ['party', 'capability'],
  building,
  tier: 7,
  column: 0,
  cost: { trophies: 1800 },
  requires: [UPGRADE_BUCKET_BRIGADE.id],
  grants: [{ kind: 'start', start: { perk: 'stash' } }],
});

export const UPGRADE_BRIGADE_DRILL = defineUpgrade({
  id: 'upgrade.brigade_drill',
  name: 'Brigade Drill',
  description:
    'The line learns to pass faster. Each rank lets every adventurer take 1 more item in the free swap when the party reaches a new floor (2 items, then 3, then 4). ' +
    'The stash’s withdrawals on the stairs count against the same limit.',
  tags: ['party', 'numeric'],
  building,
  tier: 7,
  column: 1,
  cost: { trophies: 1500 },
  requires: [UPGRADE_BUCKET_BRIGADE.id],
  ranks: { max: 2, costGrowth: 1.2 },
  grants: [{ kind: 'capacity', key: 'swapCap', amount: 1 }],
});

// --- Omen unlocks (ETH-186) -------------------------------------------------------------------
// A node here only unlocks an Omen: it never makes a run harder and never pays a bonus of its own.

export const UPGRADE_CURSED_HOARDS = defineUpgrade({
  id: 'upgrade.cursed_hoards',
  name: 'Cursed Hoards',
  description:
    'The smiths know a trick or two about gear that fights back. Unlocks the Cursed Hoards Omen, which you switch on for a run on ' +
    'the Prepare screen: more of the gear and the draughts and scrolls on the floors is cursed, but gear that is not is likelier ' +
    'to be enchanted, and higher. Nothing says which is which until it is identified. The node changes nothing by itself; ' +
    'only the Omen does, and it pays more for each rank.',
  tags: ['omen', 'capability', 'risky'],
  building,
  tier: 3,
  column: 2,
  cost: { trophies: 225 },
  requires: [],
  grants: [{ kind: 'unlock', id: OMEN_CURSED_HOARDS.id }],
});

export const UPGRADE_ARMED_WARBANDS = defineUpgrade({
  id: 'upgrade.armed_warbands',
  name: 'Armed Warbands',
  description:
    'The smiths can tell you what a well-armed warband is worth, as a trophy. Unlocks the Armed Warbands Omen, which you switch on ' +
    'for a run on the Prepare screen: tougher monsters may spawn armored and carrying an enchanted weapon or armor, which they drop when slain. ' +
    'The node changes nothing by itself; only the Omen does, and it pays more for each rank.',
  tags: ['omen', 'capability', 'risky'],
  building,
  tier: SMITHY_TIER_TWO_ROW,
  column: 2,
  cost: { trophies: 1350 },
  requires: [],
  grants: [{ kind: 'unlock', id: OMEN_ARMED_WARBANDS.id }],
});
