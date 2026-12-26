/**
 * The Guild Hall (CLAUDE.md §4), Tiers I and II of the approved town-tree page (ETH-132): party
 * size, contract slots and pay, recruit toughness, the recruit unlocks of ETH-036, in-run XP and
 * a starting mending draught, paid in Renown. The roster is a flat 50 adventurers, so there are
 * no roster upgrades. ETH-187 added the nodes that needed new mechanics: Field Rations (a ranked
 * capacity that issues rations), Extraction Drills and Waymark Lanterns (gated run bundles)
 * and the opt-in Mystery Crate. ETH-186 adds the Omen unlocks.
 *
 * ETH-207 adds Field Instructors (a ranked Mastery bonus) in Tier I, row 2, a fourth column; Training Grounds,
 * which opens the talent trees, joins at row 3, column 3 with ETH-088.
 *
 * Rows 1 to 3 are Tier I and open from the start. Rows 4 to 6 are Tier II and stay locked until
 * *The Long Muster* (`buildingQuests.ts`) is done: reach floor 6 and walk out. Rows 7 to 9 are Tier III
 * (ETH-210), locked until *The Far Muster*: reach floor 14 of the Underfold and walk out.
 *
 * Layout: columns are the node graph's lanes. ETH-161 tripled the costs and priced the Second Berth as a milestone (docs/DIFFICULTY_PHILOSOPHY.md, Town pacing).
 */
import { CONTRACT_FAR_MUSTER, CONTRACT_LONG_MUSTER } from '../buildingQuests';
import { ITEM_MENDING_DRAUGHT, ITEM_QUICKSTEP_TONIC } from '../items';
import { OMEN_DEEP_SURGE, OMEN_DRY_WELLS, OMEN_RAVENOUS, OMEN_STALKERS_LEDGER } from '../townOmens';
import { RACE_BRIARFOLK } from '../races';
import { defineBuilding, defineUpgrade } from '../upgrades';

/** The first row of Tier II: the row the Long Muster opens. */
export const GUILD_HALL_TIER_TWO_ROW = 4;

/** The first row of Tier III: the row the Far Muster opens (ETH-210). */
export const GUILD_HALL_TIER_THREE_ROW = 7;

export const BUILDING_GUILD_HALL = defineBuilding({
  id: 'building.guild_hall',
  name: 'Guild Hall',
  description:
    'Where adventurers sign their names and take their contracts. Its upgrades let more of them ' +
    'descend together, pay them better and send them down tougher.',
  tags: ['town'],
  kind: 'foundations',
  tierGates: [
    {
      fromTier: GUILD_HALL_TIER_TWO_ROW,
      name: 'Guild Hall Tier II',
      unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: CONTRACT_LONG_MUSTER.id }, exited: true },
    },
    {
      fromTier: GUILD_HALL_TIER_THREE_ROW,
      name: 'Guild Hall Tier III',
      unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: CONTRACT_FAR_MUSTER.id }, exited: true },
    },
  ],
});

const building = BUILDING_GUILD_HALL.id;

// --- Tier I ----------------------------------------------------------------------------------

export const UPGRADE_SECOND_BERTH = defineUpgrade({
  id: 'upgrade.second_berth',
  name: 'Second Berth',
  description: 'A second bunk in the expedition wagon. Two adventurers can descend together.',
  tags: ['party'],
  building,
  tier: 1,
  column: 0,
  cost: { renown: 1200 },
  requires: [],
  grants: [{ kind: 'capacity', key: 'partySize', amount: 1 }],
});

export const UPGRADE_HARDY_RECRUITS = defineUpgrade({
  id: 'upgrade.hardy_recruits',
  name: 'Hardy Recruits',
  description:
    'The guild turns away anyone who winces at a cold night. Every adventurer starts with 3 more max HP per rank, up to 5 ranks. ' +
    'Each rank costs more than the one before.',
  tags: ['party', 'numeric'],
  building,
  tier: 1,
  column: 1,
  cost: { renown: 120 },
  requires: [],
  ranks: { max: 5, costGrowth: 1.5 },
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 3 }] } }],
});

export const UPGRADE_CONTRACT_BOUNTY = defineUpgrade({
  id: 'upgrade.contract_bounty',
  name: 'Contract Bounty',
  description:
    'The hall sweetens its writs. Every contract you complete pays 10% more per rank, up to 3 ranks, before any Omen multiplier. ' +
    'It adds to the base pay, so a run with several contracts gains the most.',
  tags: ['contracts', 'numeric'],
  building,
  tier: 2,
  column: 0,
  cost: { renown: 240 },
  requires: [],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [{ kind: 'capacity', key: 'contractRewardBonus', amount: 10 }],
});

export const UPGRADE_OUTRIDER_TRAINING = defineUpgrade({
  id: 'upgrade.outrider_training',
  name: "Scout's Charter",
  description:
    'A charter for the wild-path riders takes a post at the hall. Outriders can be recruited, and a random recruit may be one.',
  tags: ['roster', 'class'],
  building,
  tier: 2,
  column: 1,
  cost: { renown: 450 },
  requires: [],
  reveal: { kind: 'reachDepth', depth: 4 },
  grants: [{ kind: 'unlock', id: 'class.outrider' }],
});

export const UPGRADE_FIELD_RATIONS = defineUpgrade({
  id: 'upgrade.field_rations',
  name: 'Field Rations',
  description:
    'The hall cooks pack every adventurer a parcel for the trip down. Each starts the run with 1 more field ration per rank, up to 3 ranks. ' +
    'Eating one starts Regenerating (1 HP a turn for 10 turns); another eaten meanwhile renews it. Adventurers eat one when hurt ' +
    'with nothing in sight. Rations are starting kit: never sold on the way out. Each rank costs more than the one before.',
  tags: ['party', 'numeric', 'healing'],
  building,
  tier: 2,
  column: 2,
  cost: { renown: 180 },
  requires: [UPGRADE_HARDY_RECRUITS.id],
  ranks: { max: 3, costGrowth: 1.6 },
  // A ranked node can't carry a `start` perk, so the capacity counts the rations and `upgradeStartConfig` issues them.
  grants: [{ kind: 'capacity', key: 'fieldRations', amount: 1 }],
});

export const UPGRADE_CONTRACT_BOARD = defineUpgrade({
  id: 'upgrade.contract_board',
  name: 'Contract Board',
  description:
    'A second pinboard by the door. A run can take on one more contract at once.',
  tags: ['contracts', 'capability'],
  building,
  tier: 3,
  column: 0,
  cost: { renown: 750 },
  requires: [UPGRADE_SECOND_BERTH.id],
  grants: [{ kind: 'capacity', key: 'contractSlots', amount: 1 }],
});

export const UPGRADE_EXTRACTION_DRILLS = defineUpgrade({
  id: 'upgrade.extraction_drills',
  name: 'Extraction Drills',
  description:
    'The hall drills its recruits in running away well. Every adventurer moves 10% faster per rank, up to 3 ranks, only while ' +
    'fleeing from a threat; the bonus ends when the flight does. Each rank costs more than the one before.',
  tags: ['party', 'numeric', 'flee'],
  building,
  tier: 3,
  column: 1,
  cost: { renown: 660 },
  requires: [UPGRADE_FIELD_RATIONS.id],
  ranks: { max: 3, costGrowth: 1.5 },
  // Speed is energy gained a turn with a base of 100, so +10 is +10% and ranks add up rather than compound.
  grants: [{ kind: 'bundle', scope: 'run', when: 'fleeing', bundle: { modifiers: [{ stat: 'speed', op: 'add', value: 10 }] } }],
});

export const UPGRADE_FENLING_RECRUITMENT = defineUpgrade({
  id: 'upgrade.fenling_recruitment',
  name: 'Marsh Envoy',
  description:
    'An envoy carries word to the marsh villages that the hall pays well. Fenlings can be recruited, and a random recruit may be one.',
  tags: ['roster', 'race'],
  building,
  tier: 3,
  column: 2,
  cost: { renown: 600 },
  requires: [UPGRADE_SECOND_BERTH.id],
  reveal: { kind: 'finishRuns', count: 8 },
  grants: [{ kind: 'unlock', id: 'race.fenling' }],
});

export const UPGRADE_FIELD_INSTRUCTORS = defineUpgrade({
  id: 'upgrade.field_instructors',
  name: 'Field Instructors',
  description:
    'Veterans of the hall coach every company on what it learned below. The Class Mastery bonus you earn at the end of a run ' +
    '(for floors reached and contracts completed) is 15% larger per rank, up to 3 ranks. It adds to the end-of-run bonus only, ' +
    'not to the XP each adventurer earns. Each rank costs more than the one before.',
  tags: ['party', 'numeric'],
  building,
  tier: 2,
  column: 3,
  cost: { renown: 240 },
  requires: [UPGRADE_HARDY_RECRUITS.id],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [{ kind: 'capacity', key: 'masteryBonus', amount: 15 }],
});

export const UPGRADE_TRAINING_GROUNDS = defineUpgrade({
  id: 'upgrade.training_grounds',
  name: 'Training Grounds',
  description:
    "A yard behind the hall where veterans drill the young. Opens the class talent trees: every adventurer of a class spends that class's Mastery points on their own build. Mastery XP already banks from every run, so points saved up are waiting.",
  tags: ['party', 'capability'],
  building,
  tier: 3,
  column: 3,
  cost: { renown: 1500 },
  requires: [UPGRADE_HARDY_RECRUITS.id],
  grants: [{ kind: 'capacity', key: 'talentTrees', amount: 1 }],
});

// --- Tier II (opens with The Long Muster) ----------------------------------------------------

export const UPGRADE_LOREKEEPER_TRAINING = defineUpgrade({
  id: 'upgrade.lorekeeper_training',
  name: 'Library Ties',
  description:
    'A reading room opens off the hall, with a standing agreement with the scholars. Lorekeepers can be recruited, and a random recruit may be one.',
  tags: ['roster', 'class'],
  building,
  tier: GUILD_HALL_TIER_TWO_ROW,
  column: 0,
  cost: { renown: 750 },
  requires: [],
  reveal: { kind: 'metInRun', requirement: { cond: 'cond.run_identified', params: { min: 5 } } },
  grants: [{ kind: 'unlock', id: 'class.lorekeeper' }],
});

export const UPGRADE_BRIARFOLK_RECRUITMENT = defineUpgrade({
  id: 'upgrade.briarfolk_recruitment',
  name: 'Briar Pact',
  description:
    'A pact sealed in thorn and sap with the folk of the deep briar-woods. Unlocks the Briarfolk race for recruits: ' +
    'nimble and sharp-witted, gifted with bows and light armor, they cannot drink healing potions and instead mend ' +
    'their wounds by consuming the bodies of slain foes.',
  tags: ['roster', 'race'],
  building,
  tier: GUILD_HALL_TIER_TWO_ROW,
  column: 3,
  cost: { renown: 750 },
  requires: [],
  reveal: { kind: 'reachDepth', depth: 6 },
  grants: [{ kind: 'unlock', id: RACE_BRIARFOLK.id }],
});

export const UPGRADE_RUNEWARD_TRAINING = defineUpgrade({
  id: 'upgrade.runeward_training',
  name: 'Warding Charter',
  description:
    'A charter sealed in blue wax invites the ward-trained scholars of the front line to take guild contracts. ' +
    'Runewards can be recruited, and a random recruit may be one.',
  tags: ['roster', 'class'],
  building,
  tier: 5,
  column: 3,
  cost: { renown: 900 },
  requires: [UPGRADE_LOREKEEPER_TRAINING.id],
  reveal: { kind: 'reachDepth', depth: 7 },
  grants: [{ kind: 'unlock', id: 'class.runeward' }],
});

export const UPGRADE_MISTCALLER_TRAINING = defineUpgrade({
  id: 'upgrade.mistcaller_training',
  name: "Mistcaller's Charter",
  description:
    'A river-and-hearth writ invites the elemental casters of the outer valleys to sign the guild ledger. ' +
    'Mistcallers can be recruited, and a random recruit may be one.',
  tags: ['roster', 'class'],
  building,
  tier: 6,
  column: 3,
  cost: { renown: 900 },
  requires: [UPGRADE_LOREKEEPER_TRAINING.id],
  reveal: { kind: 'reachDepth', depth: 8 },
  grants: [{ kind: 'unlock', id: 'class.mistcaller' }],
});

export const UPGRADE_MEDICS_SATCHEL = defineUpgrade({
  id: 'upgrade.medics_satchel',
  name: "Medic's Satchel",
  description:
    'A field medic packs every adventurer a vial before they go down. Each starts the run with one mending draught. ' +
    'It is starting kit: never sold on the way out, even if it is not drunk.',
  tags: ['party', 'capability'],
  building,
  tier: GUILD_HALL_TIER_TWO_ROW,
  column: 1,
  cost: { renown: 1350 },
  requires: [],
  grants: [{ kind: 'start', start: { perk: 'stock', item: ITEM_MENDING_DRAUGHT.id, qty: 1, each: true } }],
});

export const UPGRADE_GUILD_CHRONICLES = defineUpgrade({
  id: 'upgrade.guild_chronicles',
  name: 'Guild Chronicles',
  description:
    'The guild records its deeds and studies them. Every adventurer earns 10% more XP per rank during a run, up to 3 ranks. ' +
    'It changes in-run XP only (kills and depth), not the Mastery bonus at the end of a run; class Mastery still rises, ' +
    'because Mastery counts the XP each adventurer earned.',
  tags: ['party', 'numeric'],
  building,
  tier: 5,
  column: 0,
  cost: { renown: 750 },
  requires: [UPGRADE_MEDICS_SATCHEL.id],
  ranks: { max: 3, costGrowth: 1.6 },
  grants: [{ kind: 'capacity', key: 'xpBonus', amount: 10 }],
});

export const UPGRADE_WAYMARK_LANTERNS = defineUpgrade({
  id: 'upgrade.waymark_lanterns',
  name: 'Waymark Lanterns',
  description:
    'Lanterns the guild hangs along the way down, lit for the walk back. Once the party has turned back for the surface ' +
    '(a retreat or a victory), every adventurer sees 2 tiles further and moves 10% faster.',
  tags: ['party', 'capability', 'return'],
  building,
  tier: 5,
  column: 1,
  cost: { renown: 2100 },
  requires: [UPGRADE_MEDICS_SATCHEL.id],
  grants: [
    {
      kind: 'bundle',
      scope: 'run',
      when: 'returning',
      bundle: {
        modifiers: [
          { stat: 'sight', op: 'add', value: 2 },
          { stat: 'speed', op: 'add', value: 10 },
        ],
      },
    },
  ],
});

export const UPGRADE_SEASONED_CONSTITUTION = defineUpgrade({
  id: 'upgrade.seasoned_constitution',
  name: 'Seasoned Constitution',
  description:
    'Old hands of the hall teach the young to shrug off poison and fear. Every adventurer gains 8 status resistance per rank, ' +
    'up to 3 ranks. It shortens harmful statuses, up to a cap of 75%.',
  tags: ['party', 'numeric'],
  building,
  tier: 5,
  column: 2,
  cost: { renown: 600 },
  requires: [UPGRADE_MEDICS_SATCHEL.id],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 8 }] } }],
});

export const UPGRADE_SECOND_CONTRACT_BOARD = defineUpgrade({
  id: 'upgrade.second_contract_board',
  name: 'Second Contract Board',
  description:
    'A whole wall of writs and a clerk to sort them. A run can take on one more contract at once.',
  tags: ['contracts', 'capability'],
  building,
  tier: 6,
  column: 0,
  cost: { renown: 3600 },
  requires: [UPGRADE_GUILD_CHRONICLES.id],
  grants: [{ kind: 'capacity', key: 'contractSlots', amount: 1 }],
});

export const UPGRADE_RULE_CLERK = defineUpgrade({
  id: 'upgrade.rule_clerk',
  name: 'Habit Tutor',
  description:
    'A tutor who drills each adventurer in one more habit, such as Treasure hunter or Quick to quaff. It adds a habit slot per ' +
    'adventurer.',
  tags: ['habits', 'capability'],
  building,
  tier: 6,
  column: 1,
  cost: { renown: 3600 },
  requires: [UPGRADE_GUILD_CHRONICLES.id],
  grants: [{ kind: 'capacity', key: 'habitSlots', amount: 1 }],
});

export const UPGRADE_MYSTERY_CRATE = defineUpgrade({
  id: 'upgrade.mystery_crate',
  name: "Quartermaster's Mystery Crate",
  description:
    'The quartermaster presses a sealed crate on the first adventurer to go down. Switch it on for a run on the Prepare screen ' +
    '(it is off until you do): the first adventurer carries one unidentified item. It might be a blessed potion, a rare scroll or a ring, ' +
    'or a cursed dud. Which, you will not know until it is identified. It is starting kit: never sold on the way out.',
  tags: ['party', 'capability', 'risky'],
  building,
  tier: 6,
  column: 2,
  cost: { renown: 2700 },
  requires: [UPGRADE_SEASONED_CONSTITUTION.id],
  optIn: true,
  grants: [{ kind: 'start', start: { perk: 'crate' } }],
});

// --- Omen unlocks (ETH-186) -------------------------------------------------------------------
// A node here only unlocks an Omen: it never makes a run harder and never pays a bonus of its own.
// The Omen is switched on, at a rank, on the Prepare screen, and its rank pays the reward multiplier.

export const UPGRADE_STALKERS_LEDGER = defineUpgrade({
  id: 'upgrade.stalkers_ledger',
  name: "Stalker's Ledger",
  description:
    "A clerk's ledger of the things the dungeon has kept. Unlocks the Stalker's Ledger Omen, which you switch on for a run on the " +
    'Prepare screen: stronger variants of monsters turn up earlier and more often, creatures from deeper down wander up, and ' +
    'both carry something worth taking. The node changes nothing by itself; only the Omen does, and it pays more for each rank.',
  tags: ['omen', 'capability', 'risky'],
  building,
  tier: 1,
  column: 2,
  cost: { renown: 300 },
  requires: [],
  grants: [{ kind: 'unlock', id: OMEN_STALKERS_LEDGER.id }],
});

export const UPGRADE_DEEP_SURGE = defineUpgrade({
  id: 'upgrade.deep_surge',
  name: 'Deep Surge',
  description:
    'A chart of how the dungeon answers when the party turns back. Unlocks the Deep Surge Omen, which you switch on for a run on ' +
    'the Prepare screen: the surge on the way out is larger, with more variants and more hunting patrols, and its pursuers carry ' +
    'spoils. The node changes nothing by itself; only the Omen does, and it pays more for each rank.',
  tags: ['omen', 'capability', 'risky'],
  building,
  tier: GUILD_HALL_TIER_TWO_ROW,
  column: 2,
  cost: { renown: 1500 },
  requires: [],
  grants: [{ kind: 'unlock', id: OMEN_DEEP_SURGE.id }],
});

export const UPGRADE_DRY_WELLS = defineUpgrade({
  id: 'upgrade.dry_wells',
  name: 'Dry Wells',
  description:
    "A water-carrier's tally of basins that have stopped running. Unlocks the Dry Wells Omen, which you switch on for a run on the " +
    'Prepare screen: floors hold fewer fountains, or none. The node changes nothing by itself; only the Omen does, and it pays ' +
    'more for each rank.',
  tags: ['omen', 'capability', 'risky'],
  building,
  tier: 1,
  column: 3,
  cost: { renown: 300 },
  requires: [],
  grants: [{ kind: 'unlock', id: OMEN_DRY_WELLS.id }],
});

export const UPGRADE_RAVENOUS = defineUpgrade({
  id: 'upgrade.ravenous',
  name: 'Ravenous',
  description:
    "A quartermaster's note on meals that went down and did no good. Unlocks the Ravenous Omen, which you switch on for a run on the " +
    'Prepare screen: food lasts and heals less. The node changes nothing by itself; only the Omen does, and it pays ' +
    'more for each rank.',
  tags: ['omen', 'capability', 'risky'],
  building,
  tier: 2,
  column: 4,
  cost: { renown: 300 },
  requires: [],
  grants: [{ kind: 'unlock', id: OMEN_RAVENOUS.id }],
});

export const UPGRADE_SECOND_POSTING = defineUpgrade({
  id: 'upgrade.second_posting',
  name: 'Second Posting',
  description:
    'A second nail beside the bounty board, and a clerk who trusts the company to mind two notices. A run can take on one more ' +
    'bounty from the board at once.',
  tags: ['contracts', 'capability'],
  building,
  tier: 5,
  column: 4,
  cost: { renown: 900 },
  requires: [],
  grants: [{ kind: 'capacity', key: 'bountySlots', amount: 1 }],
});

// --- Tier III (opens with The Far Muster, ETH-210) --------------------------------------------
// Rows 7 to 9: every node can be unlocked independently. Prices are tuned by the pacing run (docs/DIFFICULTY_PHILOSOPHY.md, 9.3).

export const UPGRADE_CHARTER_PREMIUMS = defineUpgrade({
  id: 'upgrade.charter_premiums',
  name: 'Charter Premiums',
  description:
    'The hall renegotiates every writ with its patrons. Every contract you complete pays 10% more per rank, up to 3 ranks, before any ' +
    'Omen multiplier, on top of Contract Bounty. Each rank costs more than the one before.',
  tags: ['contracts', 'numeric'],
  building,
  tier: GUILD_HALL_TIER_THREE_ROW,
  column: 0,
  cost: { renown: 2400 },
  requires: [],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [{ kind: 'capacity', key: 'contractRewardBonus', amount: 10 }],
});

export const UPGRADE_COURIERS_TONICS = defineUpgrade({
  id: 'upgrade.couriers_tonics',
  name: 'Courier’s Tonics',
  description:
    'The hall’s runners hand every adventurer a quickstep tonic before the descent. Each starts the run with one. It is starting kit: ' +
    'never sold on the way out, even if it is not drunk.',
  tags: ['party', 'capability'],
  building,
  tier: GUILD_HALL_TIER_THREE_ROW,
  column: 1,
  cost: { renown: 4800 },
  requires: [],
  grants: [{ kind: 'start', start: { perk: 'stock', item: ITEM_QUICKSTEP_TONIC.id, qty: 1, each: true } }],
});

export const UPGRADE_COMPANY_STANDARDS = defineUpgrade({
  id: 'upgrade.company_standards',
  name: 'Company Standards',
  description:
    'A drill book for the whole company: footwork, guard and the habit of not standing where the blow lands. Every adventurer gains 2 evasion ' +
    'per rank, up to 3 ranks. Each rank costs more than the one before.',
  tags: ['party', 'numeric'],
  building,
  tier: GUILD_HALL_TIER_THREE_ROW + 1,
  column: 0,
  cost: { renown: 3000 },
  requires: [UPGRADE_CHARTER_PREMIUMS.id],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'evasion', op: 'add', value: 2 }] } }],
});

export const UPGRADE_DEEP_SEMINARS = defineUpgrade({
  id: 'upgrade.deep_seminars',
  name: 'Deep Seminars',
  description:
    'Companies back from the far halls teach what they learned there. The Class Mastery bonus you earn at the end of a run (for floors reached ' +
    'and contracts completed) is 15% larger per rank, up to 3 ranks, on top of Field Instructors. It adds to the end-of-run bonus only. ' +
    'Each rank costs more than the one before.',
  tags: ['party', 'numeric'],
  building,
  tier: GUILD_HALL_TIER_THREE_ROW + 1,
  column: 1,
  cost: { renown: 3600 },
  requires: [UPGRADE_CHARTER_PREMIUMS.id],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [{ kind: 'capacity', key: 'masteryBonus', amount: 15 }],
});

export const UPGRADE_THIRD_CONTRACT_BOARD = defineUpgrade({
  id: 'upgrade.third_contract_board',
  name: 'Third Contract Board',
  description:
    'A council table where the hall’s senior clerks draw up writs by the armful. A run can take on one more contract at once.',
  tags: ['contracts', 'capability'],
  building,
  tier: GUILD_HALL_TIER_THREE_ROW + 2,
  column: 0,
  cost: { renown: 7500 },
  requires: [UPGRADE_COMPANY_STANDARDS.id],
  grants: [{ kind: 'capacity', key: 'contractSlots', amount: 1 }],
});

export const UPGRADE_COUNCIL_OF_HABITS = defineUpgrade({
  id: 'upgrade.council_of_habits',
  name: 'Council of Habits',
  description:
    'A council of veterans drills each adventurer in one more habit. It adds a habit slot per adventurer.',
  tags: ['habits', 'capability'],
  building,
  tier: GUILD_HALL_TIER_THREE_ROW + 2,
  column: 1,
  cost: { renown: 9000 },
  requires: [UPGRADE_DEEP_SEMINARS.id],
  grants: [{ kind: 'capacity', key: 'habitSlots', amount: 1 }],
});
