/**
 * The Cartographer (ETH-301, CLAUDE.md §4): one access chart for each type of bonus section, paid in
 * Chart Fragments and needing that chart's Lost Chart (`charts.ts`), and *Prospector’s Eye* (ETH-190),
 * a ranked node for better floor loot that costs Fragments only. A chart grants
 * `{ kind: 'unlock', id: 'section.*' }`, which `buildRunConfig` turns into `RunConfig.openSections`.
 * It opens with *The Surveyor's Case*: bring the case back from floor 12 of the Underfold and walk out.
 *
 * **Hidden until it has something to sell.** These are only definitions: `registerCartographer()`
 * registers the building, the quest, the case, Prospector’s Eye and the charts of the section types
 * in the game, and nothing at all while there is none (Prospector’s Eye never opens it alone). So the Town, the Codex, the quest list and the milestones need
 * no filter of their own. `content/index.ts` calls it once every section type has loaded; it is safe to
 * call again after another type is registered.
 *
 * ETH-311 (Flue Charts) and ETH-312 add their own entry to `CARTOGRAPHER_CHARTS`. No chart needs another.
 * Tier 1 columns taken: 0 to 4, 6 and 7 by the charts below, 5 by Prospector’s Eye, 8 by Waymark Rubbings (ETH-417),
 * with Field Gazetteer under it on row 2; a new chart starts at 9.
 */
import { BONUS_SECTION_CHANCE, BONUS_SECTIONS } from '../bonusSections';
import { CHART_BELL_LEDGER, CHART_CHAMPION_WRIT, CHART_GLASSBLOWER, CHART_LAST_PAGE, CHART_QUENCH_STAMP, CHART_ROOTWARDEN, CHART_STRONGROOM } from '../charts';
import { CONTRACTS, defineContract } from '../contracts';
import type { ContractDef } from '../contracts';
import { DUNGEON_UNDERFOLD } from '../dungeons';
import { defineItem, ITEMS } from '../items';
import type { ItemDef } from '../items';
import { lootMagicText } from '../lootMagic';
import { TRAP_LEDGER_PERCENT, trapLedgerText } from '../traps';
import { BUILDINGS, defineBuilding, defineUpgrade, UPGRADES } from '../upgrades';
import type { BuildingDef, UpgradeNodeDef } from '../upgrades';

/** The item the Cartographer's quest asks for. Placed only by that quest, never by loot. */
export const ITEM_SURVEYORS_CASE: ItemDef = {
  id: 'item.surveyors_case',
  name: 'Surveyor’s case',
  description:
    'A long leather case of instruments and rolled vellum, its strap chewed through. A surveyor carried it into the ' +
    'Underfold and never came up. ' +
    'It is never sold or thrown out to save weight, and it drops where its bearer falls.',
  hint: 'A surveyor’s leather case, lost somewhere far below.',
  tags: ['relic', 'contract'],
  glyph: { ch: '&', color: '#d8c79a', bold: true },
  category: 'relic',
  weight: 4,
  value: 0,
};

/** The Cartographer's quest: offered as soon as the Underfold is open, with no share of upgrades asked. */
export const CONTRACT_SURVEYORS_CASE: ContractDef = {
  id: 'contract.surveyors_case',
  name: 'The Surveyor’s Case',
  description:
    'A surveyor went down into the Underfold to map it and left a case of notes on the twelfth floor. Find it, carry ' +
    'it, and walk back out of the dungeon with it, and the Cartographer will open for business. ' +
    'If its bearer falls, it drops there, and ' +
    'the contract is not complete until a living adventurer carries it again.',
  hint: 'A writ to bring a lost surveyor’s case back from the twelfth floor of the Underfold and open the Cartographer.',
  tags: ['contract', 'building'],
  objective: { kind: 'recover', item: ITEM_SURVEYORS_CASE.id, depth: 12 },
  dungeon: DUNGEON_UNDERFOLD.id,
  reward: { renown: 400 },
  opens: 'building.cartographer',
  offerAt: 0,
  openedText: 'you brought the surveyor’s case home',
};

export const BUILDING_CARTOGRAPHER: BuildingDef = {
  id: 'building.cartographer',
  name: 'Cartographer',
  description:
    'A drafting room that makes torn surveys whole. It sells charts that open sealed Reaches, the side areas beside ' +
    'some floors, and marks where better finds lie. Each chart needs its Lost Chart and Chart Fragments; the rest ' +
    'needs only Fragments. All of it works from your next descent.',
  tags: ['town'],
  kind: 'foundations',
  unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: CONTRACT_SURVEYORS_CASE.id }, exited: true },
};

/** Said on every access chart (ETH-406): the general chance, never anything about the run in progress. */
const SECTION_CHANCE_NOTE = `Each run has a ${Math.round(BONUS_SECTION_CHANCE * 100)}% chance to hold this Reach.`;

const chart = (
  column: number,
  id: string,
  name: string,
  price: number,
  lostChart: string,
  section: string,
  description: string,
): UpgradeNodeDef => ({
  id,
  name,
  description: `${description} ${SECTION_CHANCE_NOTE}`,
  tags: ['cartographer', 'capability'],
  building: BUILDING_CARTOGRAPHER.id,
  tier: 1,
  column,
  cost: { fragments: price },
  requires: [],
  lostChart,
  grants: [{ kind: 'unlock', id: section }],
});

/** Every access chart, cheapest first. Each is sold only while its section type is in the game. */
export const CARTOGRAPHER_CHARTS: readonly UpgradeNodeDef[] = [
  chart(
    0,
    'upgrade.rootpaths',
    'Rootpaths',
    10,
    CHART_ROOTWARDEN.id,
    'section.elder_grove',
    'Opens the Elder Grove. Risk: at least three predators hunt the ring around a safe clearing and can kill the keepers. ' +
      'Reward: any surviving keeper heals every living party member on the floor to full and leaves two healing potions and two foods. ' +
      'Also pays 5 Chart Fragments, once per run.',
  ),
  chart(
    1,
    'upgrade.vault_plans',
    'Vault Plans',
    15,
    CHART_STRONGROOM.id,
    'section.treasure_vault',
    'Opens the Treasure Vault. Risk: at least six sentries, and a patrol that can come in behind the party. Reward: one ' +
      'magical item fit for the floor, better than ordinary loot, sometimes a unique of that dungeon. Also pays 6 Chart ' +
      'Fragments, once per run.',
  ),
  chart(
    2,
    'upgrade.bellfoundry_plans',
    'Bellfoundry Plans',
    20,
    CHART_BELL_LEDGER.id,
    'section.silent_bellfoundry',
    'Opens the Silent Bellfoundry. Risk: the party can walk past at least eight sleeping sentinels, but ringing the bell ' +
      'wakes every one still standing, between the party and the way out. Reward: each survivor gains a ward worth a ' +
      'quarter of max HP, until it is spent or the run ends. Also pays 8 Chart Fragments, once per run.',
  ),
  chart(
    3,
    'upgrade.survey_ledger',
    'Survey Ledger',
    25,
    CHART_LAST_PAGE.id,
    'section.collapsed_survey',
    'Opens the Collapsed Survey. Risk: quiet until the party reaches the camp, then at least four burrowers break out of ' +
      'the rubble. Reward: the walls, doors, stairs and gates of the next floor are known on arrival, never its monsters ' +
      'or items. Also pays 12 Chart Fragments, once per run.',
  ),
  chart(
    4,
    'upgrade.trial_writ',
    'Trial Writ',
    30,
    CHART_CHAMPION_WRIT.id,
    'section.trial_hall',
    'Opens the Trial Hall. Risk: striking the stone calls an elite champion, two Danger above the floor, and its ' +
      'retinue, which follows a party that runs. Reward: for killing the champion, bonus XP for each survivor and a ' +
      'little Class Mastery at the end of the run. Also pays 10 Chart Fragments, once per run.',
  ),
  chart(
    6,
    'upgrade.flue_charts',
    'Flue Charts',
    15,
    CHART_GLASSBLOWER.id,
    'section.ember_glassworks',
    'Opens the Ember Glassworks. Risk: at least five ember-touched guards on catwalks and piers, among vents that burn. ' +
      'Reward: every survivor is cleared of harmful statuses and gains Hearth-Kindled for 150 turns. Also pays 7 Chart ' +
      'Fragments, once per run.',
  ),
  chart(
    7,
    'upgrade.crucible_seal',
    'Crucible Seal',
    25,
    CHART_QUENCH_STAMP.id,
    'section.cold_crucible',
    'Opens the Cold Crucible. Risk: a Guardian stronger than the floor holds the forge hall, with at least two tenders. ' +
      'Reward: once it falls, each survivor’s weapon or armor is raised a rank, identified and uncursed. Also pays 10 ' +
      'Chart Fragments, once per run.',
  ),
];

/** Better floor loot (ETH-190). Sold beside the charts, with no Lost Chart, so an open Cartographer always has something to sell. */
export const UPGRADE_PROSPECTORS_EYE: UpgradeNodeDef = {
  id: 'upgrade.prospectors_eye',
  name: 'Prospector’s Eye',
  description:
    `The Cartographer marks where good finds lie. Each rank adds ${lootMagicText(1)}. It applies from your next ` +
    'descent and never changes curses, the number of items or what monsters drop.',
  tags: ['cartographer'],
  building: BUILDING_CARTOGRAPHER.id,
  tier: 1,
  column: 5,
  cost: { fragments: 4 },
  ranks: { max: 3, costGrowth: 2 },
  requires: [],
  grants: [{ kind: 'capacity', key: 'lootMagic', amount: 1 }],
};

/** Some traps known on arrival (ETH-046). Needs no Lost Chart. */
export const UPGRADE_TRIPWIRE_LEDGER: UpgradeNodeDef = {
  id: 'upgrade.tripwire_ledger',
  name: 'Tripwire Ledger',
  description:
    `Old accounts of where the dungeon’s builders, and those after them, set their traps. With one rank, ${trapLedgerText(1)}; each rank adds ${TRAP_LEDGER_PERCENT}%. ` +
    'A marked trap shows on the map before anyone has seen its tile. It works from your next descent.',
  tags: ['cartographer'],
  building: BUILDING_CARTOGRAPHER.id,
  tier: 1,
  column: 9,
  cost: { fragments: 4 },
  ranks: { max: 3, costGrowth: 2 },
  requires: [],
  grants: [{ kind: 'capacity', key: 'trapLedger', amount: 1 }],
};

/** Reading a fork a stratum early (ETH-417). Needs no Lost Chart. */
export const UPGRADE_WAYMARK_RUBBINGS: UpgradeNodeDef = {
  id: 'upgrade.waymark_rubbings',
  name: 'Waymark Rubbings',
  description:
    'Rubbings of the waymarks cut above each parting of the stairs. When the party first enters the stratum above a fork, ' +
    'both its signs are read, and the party plans its route from them. They don’t show where the stairs are. It works from ' +
    'your next descent.',
  tags: ['cartographer', 'capability'],
  building: BUILDING_CARTOGRAPHER.id,
  tier: 1,
  column: 8,
  cost: { fragments: 8 },
  requires: [],
  grants: [{ kind: 'capacity', key: 'forkSigns', amount: 1 }],
};

/** More on each sign (ETH-417). Its row is below the Rubbings’, in the same tier band: the Cartographer has no tier gates. */
export const UPGRADE_FIELD_GAZETTEER: UpgradeNodeDef = {
  id: 'upgrade.field_gazetteer',
  name: 'Field Gazetteer',
  description:
    'A surveyors’ record of who lives where. Each sign at a fork also names the monster families that live on its branch ' +
    'and the mini-boss that guards its end, met or not. Naming them doesn’t add them to the Codex. It works from your next ' +
    'descent.',
  tags: ['cartographer', 'capability'],
  building: BUILDING_CARTOGRAPHER.id,
  tier: 2,
  column: 8,
  cost: { fragments: 16 },
  requires: [UPGRADE_WAYMARK_RUBBINGS.id],
  grants: [{ kind: 'capacity', key: 'forkGazetteer', amount: 1 }],
};

/** The section type a chart opens. */
function sectionOf(node: UpgradeNodeDef): string {
  const grant = node.grants[0];
  return grant?.kind === 'unlock' ? grant.id : '';
}

/**
 * Registers the Cartographer for the section types in the game: the case, the quest, the building,
 * Prospector’s Eye and one chart per type, skipping what is registered already. With no type that has
 * a chart, nothing.
 */
export function registerCartographer(): void {
  const sold = CARTOGRAPHER_CHARTS.filter((node) => BONUS_SECTIONS.has(sectionOf(node)));
  if (sold.length === 0) return;
  if (!ITEMS.has(ITEM_SURVEYORS_CASE.id)) defineItem(ITEM_SURVEYORS_CASE);
  if (!CONTRACTS.has(CONTRACT_SURVEYORS_CASE.id)) defineContract(CONTRACT_SURVEYORS_CASE);
  if (!BUILDINGS.has(BUILDING_CARTOGRAPHER.id)) defineBuilding(BUILDING_CARTOGRAPHER);
  for (const node of [...sold, UPGRADE_PROSPECTORS_EYE, UPGRADE_WAYMARK_RUBBINGS, UPGRADE_FIELD_GAZETTEER, UPGRADE_TRIPWIRE_LEDGER]) if (!UPGRADES.has(node.id)) defineUpgrade(node);
}
