/**
 * The Library (CLAUDE.md §4, ETH-163): unlocks tactics (stances, formations, roles, ranges, focuses
 * and habits), a second habit slot, the fourth party berth, Warding Lore and other field studies,
 * and the Teeming Dark and Gloom Omens, all paid in Renown. It opens with *The Chained Folio* (ETH-197,
 * `buildingQuests.ts`): bring the chained folio back from floor 4 and walk out.
 *
 * Rows 1 to 3 are Tier I and open once the Library opens. Rows 4 to 7 are Tier II and stay locked
 * until *The Sealed Index* (`buildingQuests.ts`) is done: bring the sealed index back from floor 6
 * and walk out (the gate is `fromTier` 4, so it covers row 7 too). Row 7 holds *Rally Drills*
 * (ETH-427) and *Nightwatch Notes* (ETH-097).
 *
 * Starter tactics (14 total) are free from run 1 and never unlocked here: Steady, Spread out,
 * Damage, Tank, Healer, Front line, Back line, Weakest, Nearest, Protect allies, Casters,
 * Treasure hunter, Quick to quaff and Sparing with potions. Every class's default build uses only
 * starter options (`checkUpgradeTrees` enforces both).
 *
 * Reserved empty cell in row 6, column 1: a future Library class (Hexer, `backlog/characters/_epic.md`).
 */
import { CONTRACT_CHAINED_FOLIO, CONTRACT_SEALED_INDEX } from '../buildingQuests';
import { STANCE_CAUTIOUS, STANCE_DELVE, STANCE_FALL_BACK, STANCE_PLUNDER, STANCE_RECKLESS } from '../stances';
import { FOCUS_STRONGEST, FORMATION_LOOSE, FORMATION_RALLY, FORMATION_STICK_TOGETHER } from '../tactics';
import {
  HABIT_AMBUSHER,
  HABIT_AVOIDS_COMBAT,
  HABIT_BODYGUARD,
  HABIT_BOUNTY_HUNTER,
  HABIT_CURIOUS,
  HABIT_FINISHER,
  HABIT_GEAR_FIRST,
  HABIT_LIGHT_FOOTED,
  HABIT_SOFTENS_TARGETS,
} from '../tacticsHabits';
import {
  FOCUS_MELEE,
  FOCUS_RANGED,
  RANGE_CLOSE_SUPPORT,
  RANGE_KEEP_AWAY,
  ROLE_CONTROLLER,
  ROLE_SCOUT,
} from '../tacticsRoles';
import { OMEN_GLOOM, OMEN_TEEMING_DARK, OMEN_UNQUIET_HALLS } from '../townOmens';
import { defineBuilding, defineUpgrade } from '../upgrades';

/** The first row of Tier II: the row *The Sealed Index* opens. */
export const LIBRARY_TIER_TWO_ROW = 4;

export const BUILDING_LIBRARY = defineBuilding({
  id: 'building.library',
  name: 'Library',
  description:
    'A quiet archive of field notes, formations and old campaign journals. Its upgrades unlock new tactics and more habit slots for the party, and can be redone for free between runs.',
  tags: ['town'],
  kind: 'tactics',
  unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: CONTRACT_CHAINED_FOLIO.id }, exited: true },
  tierGates: [
    {
      fromTier: LIBRARY_TIER_TWO_ROW,
      name: 'Library Tier II',
      unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: CONTRACT_SEALED_INDEX.id }, exited: true },
    },
  ],
});

const building = BUILDING_LIBRARY.id;

// --- Tier I ----------------------------------------------------------------------------------

export const UPGRADE_RETREAT_SIGNALS = defineUpgrade({
  id: 'upgrade.retreat_signals',
  name: 'Retreat Signals',
  description:
    'Horn calls and chalk marks for pulling a company back alive. Unlocks the Fall back and Cautious party stances.',
  tags: ['tactics', 'stance', 'capability'],
  building,
  tier: 1,
  column: 0,
  cost: { renown: 150 },
  requires: [],
  grants: [
    { kind: 'unlock', id: STANCE_FALL_BACK.id },
    { kind: 'unlock', id: STANCE_CAUTIOUS.id },
  ],
});

export const UPGRADE_OPEN_RANKS = defineUpgrade({
  id: 'upgrade.open_ranks',
  name: 'Open Ranks',
  description:
    'Sketches of spaced marching orders and second-rank spear work. Unlocks the Loose formation and the Close support range.',
  tags: ['tactics', 'formation', 'range', 'capability'],
  building,
  tier: 1,
  column: 1,
  cost: { renown: 180 },
  requires: [],
  grants: [
    { kind: 'unlock', id: FORMATION_LOOSE.id },
    { kind: 'unlock', id: RANGE_CLOSE_SUPPORT.id },
  ],
});

export const UPGRADE_WARDING_LORE = defineUpgrade({
  id: 'upgrade.warding_lore',
  name: 'Warding Lore',
  description:
    'Old charms copied into the margin of every recruit’s handbook. Every adventurer gains 6% status resistance and 2 max MP per rank, up to 3 ranks. ' +
    'Each rank costs more than the one before.',
  tags: ['party', 'numeric'],
  building,
  tier: 1,
  column: 2,
  cost: { renown: 180 },
  requires: [],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [
    {
      kind: 'bundle',
      scope: 'party',
      bundle: {
        modifiers: [
          { stat: 'statusResist', op: 'add', value: 6 },
          { stat: 'mp', op: 'add', value: 2 },
        ],
      },
    },
  ],
});

export const UPGRADE_CAMPAIGN_LEDGERS = defineUpgrade({
  id: 'upgrade.campaign_ledgers',
  name: 'Campaign Ledgers',
  description:
    'Notes comparing fast stair-runs with full sweeps of every vault. Unlocks the Delve and Plunder party stances.',
  tags: ['tactics', 'stance', 'capability'],
  building,
  tier: 2,
  column: 0,
  cost: { renown: 420 },
  requires: [UPGRADE_RETREAT_SIGNALS.id],
  grants: [
    { kind: 'unlock', id: STANCE_DELVE.id },
    { kind: 'unlock', id: STANCE_PLUNDER.id },
  ],
});

export const UPGRADE_TARGET_TREATISES = defineUpgrade({
  id: 'upgrade.target_treatises',
  name: 'Target Treatises',
  description:
    'Bestiary margins showing which foe in a press to drop first. Unlocks the Strongest, Melee and Ranged focuses.',
  tags: ['tactics', 'focus', 'capability'],
  building,
  tier: 2,
  column: 1,
  cost: { renown: 360 },
  requires: [UPGRADE_OPEN_RANKS.id],
  grants: [
    { kind: 'unlock', id: FOCUS_STRONGEST.id },
    { kind: 'unlock', id: FOCUS_MELEE.id },
    { kind: 'unlock', id: FOCUS_RANGED.id },
  ],
});

export const UPGRADE_FIELD_HABITS = defineUpgrade({
  id: 'upgrade.field_habits',
  name: 'Field Habits',
  description:
    'Drills that turn small field instincts into second nature. Adds one habit slot for every adventurer.',
  tags: ['tactics', 'habits', 'capability'],
  building,
  tier: 2,
  column: 2,
  cost: { renown: 600 },
  requires: [UPGRADE_RETREAT_SIGNALS.id],
  grants: [{ kind: 'capacity', key: 'habitSlots', amount: 1 }],
});

export const UPGRADE_BOUNTY_LEDGERS = defineUpgrade({
  id: 'upgrade.bounty_ledgers',
  name: 'Bounty Ledgers',
  description: 'Tallies of posted notices and who collected on them. Unlocks the Bounty hunter habit.',
  hint: 'Every paid notice says where the last one went looking.',
  tags: ['tactics', 'habits', 'capability'],
  building,
  tier: 2,
  column: 3,
  cost: { renown: 450 },
  requires: [],
  grants: [{ kind: 'unlock', id: HABIT_BOUNTY_HUNTER.id }],
});

export const UPGRADE_SCOUT_MANUALS = defineUpgrade({
  id: 'upgrade.scout_manuals',
  name: 'Scout Manuals',
  description:
    'Field craft for outriders who map a floor without picking every fight. Unlocks the Scout role and the Avoids combat habit.',
  tags: ['tactics', 'role', 'habits', 'capability'],
  building,
  tier: 3,
  column: 0,
  cost: { renown: 540 },
  requires: [UPGRADE_CAMPAIGN_LEDGERS.id],
  grants: [
    { kind: 'unlock', id: ROLE_SCOUT.id },
    { kind: 'unlock', id: HABIT_AVOIDS_COMBAT.id },
  ],
});

export const UPGRADE_BATTLEFIELD_DIAGRAMS = defineUpgrade({
  id: 'upgrade.battlefield_diagrams',
  name: 'Battlefield Diagrams',
  description:
    'Chalked footwork plates showing where a weapon lands cleanest. Every adventurer gains +1 accuracy.',
  tags: ['party', 'numeric'],
  building,
  tier: 3,
  column: 1,
  cost: { renown: 660 },
  requires: [UPGRADE_OPEN_RANKS.id],
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] } }],
});

export const UPGRADE_MARCHING_CHARTS = defineUpgrade({
  id: 'upgrade.marching_charts',
  name: 'Marching Charts',
  description:
    'Lantern-line tables for watching corners and long halls. Every adventurer sees 1 tile further.',
  tags: ['party', 'capability'],
  building,
  tier: 3,
  column: 2,
  cost: { renown: 660 },
  requires: [UPGRADE_CAMPAIGN_LEDGERS.id],
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'sight', op: 'add', value: 1 }] } }],
});

export const UPGRADE_GLOOM = defineUpgrade({
  id: 'upgrade.gloom',
  name: 'Gloom',
  description:
    'Accounts from expeditions that went down with failing lamps. Unlocks the Gloom Omen, which you switch on for a run on the ' +
    'Prepare screen: the party sees less far, and monsters as far as ever. The node changes nothing by itself; only the Omen does, ' +
    'and it pays more for each rank.',
  tags: ['omen', 'capability', 'risky'],
  building,
  tier: 3,
  column: 3,
  cost: { renown: 600 },
  requires: [],
  grants: [{ kind: 'unlock', id: OMEN_GLOOM.id }],
});

// --- Tier II (opens with The Sealed Index) ---------------------------------------------------

export const UPGRADE_SHOCK_DOCTRINE = defineUpgrade({
  id: 'upgrade.shock_doctrine',
  name: 'Shock Doctrine',
  description:
    'Aggressive dispatches from companies that broke rooms before they could form. Unlocks the Reckless stance and the Finisher habit.',
  tags: ['tactics', 'stance', 'habits', 'capability'],
  building,
  tier: LIBRARY_TIER_TWO_ROW,
  column: 0,
  cost: { renown: 1200 },
  requires: [],
  grants: [
    { kind: 'unlock', id: STANCE_RECKLESS.id },
    { kind: 'unlock', id: HABIT_FINISHER.id },
  ],
});

export const UPGRADE_SKIRMISH_TREATISE = defineUpgrade({
  id: 'upgrade.skirmish_treatise',
  name: 'Skirmish Treatise',
  description:
    'Field drills for keeping allies close and making space to fight at range. Unlocks the Stick together formation and the Keep away range.',
  tags: ['tactics', 'formation', 'range', 'capability'],
  building,
  tier: LIBRARY_TIER_TWO_ROW,
  column: 1,
  cost: { renown: 1200 },
  requires: [],
  grants: [
    { kind: 'unlock', id: FORMATION_STICK_TOGETHER.id },
    { kind: 'unlock', id: RANGE_KEEP_AWAY.id },
  ],
});

export const UPGRADE_TEEMING_DARK = defineUpgrade({
  id: 'upgrade.teeming_dark',
  name: 'Teeming Dark',
  description:
    'Sealed watch-logs of the floors when nothing thins the dark. Unlocks the Teeming Dark Omen, which you switch on for a run on the ' +
    'Prepare screen: rooms hold larger warbands and more patrols walk the halls. The node changes nothing by itself; only the Omen does, ' +
    'and it pays more for each rank.',
  tags: ['omen', 'capability', 'risky'],
  building,
  tier: LIBRARY_TIER_TWO_ROW,
  column: 2,
  cost: { renown: 1500 },
  requires: [],
  grants: [{ kind: 'unlock', id: OMEN_TEEMING_DARK.id }],
});

export const UPGRADE_UNQUIET_HALLS = defineUpgrade({
  id: 'upgrade.unquiet_halls',
  name: 'Unquiet Halls',
  description:
    'Night-watch tallies of halls that would not stay empty. Unlocks the Unquiet Halls Omen, which you switch on for a run on the ' +
    'Prepare screen: new creatures arrive on the floor the party is on, and move into floors it has left behind. The node changes ' +
    'nothing by itself; only the Omen does, and it pays more for each rank.',
  tags: ['omen', 'capability', 'risky'],
  building,
  tier: 5,
  column: 3,
  cost: { renown: 1500 },
  requires: [],
  grants: [{ kind: 'unlock', id: OMEN_UNQUIET_HALLS.id }],
});

export const UPGRADE_WARDENS_COMPENDIUM = defineUpgrade({
  id: 'upgrade.wardens_compendium',
  name: "Warden's Compendium",
  description:
    'Field rules for keeping the healer upright and sampling unknown draughts with care. Unlocks the Bodyguard, Curious and Gear first habits.',
  tags: ['tactics', 'habits', 'capability'],
  building,
  tier: 5,
  column: 0,
  cost: { renown: 1500 },
  requires: [UPGRADE_SHOCK_DOCTRINE.id],
  grants: [
    { kind: 'unlock', id: HABIT_BODYGUARD.id },
    { kind: 'unlock', id: HABIT_CURIOUS.id },
    { kind: 'unlock', id: HABIT_GEAR_FIRST.id },
  ],
});

export const UPGRADE_WITHDRAWAL_CHARTS = defineUpgrade({
  id: 'upgrade.withdrawal_charts',
  name: 'Withdrawal Charts',
  description:
    'Fallback routes inked for companies breaking contact in narrow stone. Every adventurer gains 8% flee chance per rank, up to 3 ranks. ' +
    'Each rank costs more than the one before.',
  tags: ['party', 'numeric', 'flee'],
  building,
  tier: 5,
  column: 1,
  cost: { renown: 750 },
  requires: [UPGRADE_SKIRMISH_TREATISE.id],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'flee', op: 'add', value: 8 }] } }],
});

export const UPGRADE_FIELD_GLOSSARIES = defineUpgrade({
  id: 'upgrade.field_glossaries',
  name: 'Field Glossaries',
  description:
    'Pocket guides to seals, runes and strange bottles found below. Every adventurer gains 8% identify chance per rank, up to 3 ranks. ' +
    'Each rank costs more than the one before.',
  tags: ['party', 'numeric', 'identify'],
  building,
  tier: 5,
  column: 2,
  cost: { renown: 750 },
  requires: [UPGRADE_SHOCK_DOCTRINE.id],
  ranks: { max: 3, costGrowth: 1.5 },
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'identify', op: 'add', value: 8 }] } }],
});

export const UPGRADE_EXPEDITION_CHARTER = defineUpgrade({
  id: 'upgrade.expedition_charter',
  name: 'Expedition Charter',
  description:
    'A full four-seat charter signed and sealed by the scholars. A fourth adventurer can join the party.',
  tags: ['party', 'capability'],
  building,
  tier: 6,
  column: 0,
  cost: { renown: 4800 },
  requires: [UPGRADE_WARDENS_COMPENDIUM.id],
  grants: [{ kind: 'capacity', key: 'partySize', amount: 1 }],
});
// Row 6, column 1 is reserved for a future Library class (Hexer, backlog/characters/_epic.md).

export const UPGRADE_DISRUPTION_DRILLS = defineUpgrade({
  id: 'upgrade.disruption_drills',
  name: 'Disruption Drills',
  description:
    'Practice sheets for companies that stop the worst foe in the room before it acts. Unlocks the Controller role and the Softens targets habit.',
  tags: ['tactics', 'role', 'habits', 'capability'],
  building,
  tier: 6,
  column: 2,
  cost: { renown: 1800 },
  requires: [UPGRADE_SKIRMISH_TREATISE.id],
  grants: [
    { kind: 'unlock', id: ROLE_CONTROLLER.id },
    { kind: 'unlock', id: HABIT_SOFTENS_TARGETS.id },
  ],
});

export const UPGRADE_RALLY_DRILLS = defineUpgrade({
  id: 'upgrade.rally_drills',
  name: 'Rally Drills',
  description: 'Practice gathering the company before taking on a boss or a tier 2+ elite. Unlocks the Rally on bosses formation.',
  tags: ['tactics', 'formation', 'capability'],
  building,
  tier: 7,
  column: 0,
  cost: { renown: 1800 },
  requires: [UPGRADE_SKIRMISH_TREATISE.id],
  grants: [{ kind: 'unlock', id: FORMATION_RALLY.id }],
});

export const UPGRADE_NIGHTWATCH_NOTES = defineUpgrade({
  id: 'upgrade.nightwatch_notes',
  name: 'Nightwatch Notes',
  description:
    'Sentries’ logs on letting sleeping things lie, or on ending them in their beds. Unlocks the Ambusher and Light-footed habits, two ways to meet a sleeping monster.',
  tags: ['tactics', 'habits', 'capability'],
  building,
  tier: 7,
  column: 1,
  cost: { renown: 2400 },
  requires: [UPGRADE_SKIRMISH_TREATISE.id],
  grants: [
    { kind: 'unlock', id: HABIT_AMBUSHER.id },
    { kind: 'unlock', id: HABIT_LIGHT_FOOTED.id },
  ],
});
