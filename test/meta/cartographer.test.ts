/**
 * The Cartographer (ETH-301), with test section types standing in for the ones later items add. They are
 * registered in this file only (Vitest isolates modules per file).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  BONUS_SECTIONS,
  BUILDINGS,
  CARTOGRAPHER_CHARTS,
  chartNeeded,
  CONTRACT_COLD_ANVIL,
  CONTRACTS,
  DUNGEON_UNDERFOLD,
  ITEMS,
  registerCartographer,
  STRATA,
  UPGRADE_CONTRACT_BOARD,
  UPGRADES,
} from '../../src/content';
import {
  applyRunResult,
  buildRunConfig,
  canPurchase,
  checkRunConfig,
  chosenContracts,
  contractSlots,
  isMilestoneOpen,
  lostChartCarrier,
  newProfile,
  purchase,
  questOffer,
  resetTree,
  startRun,
  upgradeShare,
} from '../../src/meta';
import type { Profile } from '../../src/meta';
import { defaultRunChoices } from '../../src/meta/prepare';
import { availableContracts } from '../../src/meta/prepare/contracts';
import { checkGame, createRun, emptyRunResult, planFloor } from '../../src/sim';
import type { RunResult } from '../../src/sim';
import { buildHeadlessConfig, buildHeadlessProfile } from '../../tools/headless/config';
import { registerTestSection } from '../../tools/testSection';
import { cloneTestSection } from '../sectionClone';

const BUILDING = 'building.cartographer';
const QUEST = 'contract.surveyors_case';
const SKETCH = 'chart.rootwarden_sketch';
const ROOTPATHS = 'upgrade.rootpaths';
const PLANS = 'upgrade.vault_plans';
const EYE = 'upgrade.prospectors_eye';
const TYPES = ['section.elder_grove', 'section.treasure_vault', 'section.silent_bellfoundry', 'section.collapsed_survey', 'section.trial_hall', 'section.ember_glassworks', 'section.cold_crucible'];

const addType = (id: string) => cloneTestSection(id, id.slice('section.'.length));

const done = (outcome: RunResult['outcome'], extra: Partial<RunResult> = {}): RunResult => ({
  ...emptyRunResult(outcome),
  extras: { 'quests.objectives': [{ key: `contract:${QUEST}`, owner: { kind: 'contract', id: QUEST }, status: 'complete' }] },
  ...extra,
});
const fragments = (p: Profile, n: number): Profile => ({ ...p, currencies: { ...p.currencies, fragments: n } });
const holding = (p: Profile, ...charts: string[]): Profile => ({ ...p, lostCharts: { owned: charts } });
const entered = (p: Profile, ...strata: string[]): Profile => ({
  ...p,
  codex: { ...p.codex, entries: { ...p.codex.entries, ...Object.fromEntries(strata.map((id) => [id, ['seen' as const]])) } },
});
/** A first Old Delve victory: the Underfold is open. */
const underfoldOpen = () => applyRunResult(newProfile(), emptyRunResult('victory'));
/** The Underfold open and the case brought home. */
const opened = () => applyRunResult(underfoldOpen(), done('retreat'));

/** The share other buildings' quests saw before any chart was in the game. */
let shareBefore: ReturnType<typeof upgradeShare>;
/** Prospector's Eye, if the game already had it, with a section type of its own. */
let hadEye: number;
/** The charts the game had registered itself, in the order the shop holds them. */
let fromGame: string[];

/** The charts on sale: every node with a Lost Chart, which leaves out Prospector's Eye and the fork scouting nodes. */
const sold = () => UPGRADES.all().filter((n) => n.building === BUILDING && n.lostChart !== undefined).map((n) => n.id);
/** `ids` in the order of the Cartographer's own list, the order one registration adds them in. */
const listed = (ids: readonly string[]) => CARTOGRAPHER_CHARTS.map((n) => n.id).filter((id) => ids.includes(id));

beforeAll(() => {
  shareBefore = upgradeShare(opened());
  hadEye = UPGRADES.has(EYE) ? 1 : 0;
  fromGame = sold();
  registerTestSection();
  for (const id of TYPES.slice(0, 2)) addType(id);
  registerCartographer();
});

describe('registering it', () => {
  it('sells only the charts whose type is in the game, and takes the rest when they arrive', () => {
    expect(UPGRADES.has(EYE)).toBe(true);
    // The two added here and any the game registers itself.
    const inGame = CARTOGRAPHER_CHARTS.filter((n) => n.grants.some((g) => g.kind === 'unlock' && BONUS_SECTIONS.has(g.id))).map((n) => n.id);
    expect(inGame).toEqual(expect.arrayContaining([ROOTPATHS, PLANS]));
    // The game's own first, then those this file added, each lot in the list's order.
    const first = [...fromGame, ...listed(inGame.filter((id) => !fromGame.includes(id)))];
    expect(fromGame).toEqual(listed(fromGame));
    expect(sold()).toEqual(first);
    for (const id of TYPES.slice(2)) addType(id);
    registerCartographer();
    registerCartographer();
    expect(sold()).toEqual([...first, ...listed(CARTOGRAPHER_CHARTS.map((n) => n.id).filter((id) => !first.includes(id)))]);
  });

  it('has seven valid charts at the settled prices, with no prerequisites', () => {
    for (const id of TYPES.slice(2)) if (!BONUS_SECTIONS.has(id)) addType(id);
    registerCartographer();
    expect(CARTOGRAPHER_CHARTS.map((n) => [n.name, n.cost.fragments, n.lostChart, n.grants])).toEqual([
      ['Rootpaths', 10, SKETCH, [{ kind: 'unlock', id: 'section.elder_grove' }]],
      ['Vault Plans', 15, 'chart.strongroom_survey', [{ kind: 'unlock', id: 'section.treasure_vault' }]],
      ['Bellfoundry Plans', 20, 'chart.bell_ledger', [{ kind: 'unlock', id: 'section.silent_bellfoundry' }]],
      ['Survey Ledger', 25, 'chart.last_page', [{ kind: 'unlock', id: 'section.collapsed_survey' }]],
      ['Trial Writ', 30, 'chart.champion_writ', [{ kind: 'unlock', id: 'section.trial_hall' }]],
      ['Flue Charts', 15, 'chart.glassblower_folio', [{ kind: 'unlock', id: 'section.ember_glassworks' }]],
      ['Crucible Seal', 25, 'chart.quench_stamp', [{ kind: 'unlock', id: 'section.cold_crucible' }]],
    ]);
    expect(CARTOGRAPHER_CHARTS.every((n) => n.requires.length === 0 && n.exclusiveGroup === undefined)).toBe(true);
    expect(BUILDINGS.get(BUILDING).kind).toBe('foundations');
    expect(ITEMS.has('item.surveyors_case')).toBe(true);
    expect(checkGame()).toEqual([]);
  });
});

describe('the surveyor’s case', () => {
  it('is offered as soon as the Underfold is open, and not before', () => {
    const quest = CONTRACTS.get(QUEST);
    expect(quest).toMatchObject({ dungeon: DUNGEON_UNDERFOLD.id, offerAt: 0, reward: { renown: 400 }, objective: { kind: 'recover', depth: 12 } });
    expect(questOffer(newProfile(), quest)).toEqual({ state: 'locked', need: 'Open The Underfold first' });
    expect(questOffer(underfoldOpen(), quest)).toEqual({ state: 'offered' });
    expect(availableContracts(underfoldOpen(), DUNGEON_UNDERFOLD.id).map((d) => d.id)).toContain(QUEST);
  });

  it('is offered at once to a save that already won in the Underfold', () => {
    const veteran = applyRunResult(underfoldOpen(), { ...emptyRunResult('victory'), deepestDepth: 23 });
    expect(isMilestoneOpen(veteran, BUILDING)).toBe(false);
    expect(questOffer(veteran, CONTRACTS.get(QUEST))).toEqual({ state: 'offered' });
  });

  it('lies on floor 12 of the Underfold', () => {
    const profile = underfoldOpen();
    const choices = { ...defaultRunChoices(), dungeon: { dungeonId: DUNGEON_UNDERFOLD.id }, contracts: { contractIds: [QUEST] } };
    const config = buildRunConfig(profile, choices, 4);
    expect(config.contracts).toEqual([QUEST]);
    const state = createRun(config, 4);
    expect(planFloor(state, 'd12').items?.map((i) => i.item.def)).toContain('item.surveyors_case');
  });

  it('can’t be taken with a second building quest', () => {
    const open = underfoldOpen();
    const two = { ...open, upgrades: { ...open.upgrades, owned: [UPGRADE_CONTRACT_BOARD.id] } };
    const pick = (ids: string[]) =>
      chosenContracts(two, { contractIds: ids }, DUNGEON_UNDERFOLD.id).map((d) => d.id);
    expect(contractSlots(two)).toBe(2);
    expect(pick([QUEST, CONTRACT_COLD_ANVIL.id])).toEqual([QUEST]);
    expect(pick([CONTRACT_COLD_ANVIL.id, QUEST])).toEqual([CONTRACT_COLD_ANVIL.id]);
    const choices = { ...defaultRunChoices(), dungeon: { dungeonId: DUNGEON_UNDERFOLD.id }, contracts: { contractIds: [QUEST] } };
    const config = buildRunConfig(two, choices, 4);
    expect(checkRunConfig({ ...config, contracts: [QUEST, CONTRACT_COLD_ANVIL.id] })).toContain('only one building quest may be taken per run');
  });

  it('opens the building only when brought out', () => {
    expect(isMilestoneOpen(applyRunResult(underfoldOpen(), done('wipe')), BUILDING)).toBe(false);
    expect(isMilestoneOpen(opened(), BUILDING)).toBe(true);
    expect(questOffer(opened(), CONTRACTS.get(QUEST))).toEqual({ state: 'done' });
  });
});

describe('buying a chart', () => {
  it('needs the Lost Chart and the Fragments', () => {
    const profile = fragments(opened(), 9);
    expect(canPurchase(profile, ROOTPATHS)).toMatchObject({ ok: false, status: 'locked' });
    expect(canPurchase(holding(profile, SKETCH), ROOTPATHS)).toMatchObject({ ok: false, status: 'expensive', reason: 'Needs 1 Chart Fragments more.' });
    expect(canPurchase(fragments(profile, 100), ROOTPATHS)).toMatchObject({ ok: false, status: 'locked' });
    const bought = purchase(holding(fragments(profile, 14), SKETCH), ROOTPATHS);
    expect(bought.currencies.fragments).toBe(4);
    expect(canPurchase(bought, ROOTPATHS)).toMatchObject({ ok: false, status: 'owned' });
  });

  it('is refused while the building is shut', () => {
    const check = canPurchase(holding(fragments(underfoldOpen(), 100), SKETCH), ROOTPATHS);
    expect(check).toMatchObject({ ok: false, status: 'locked' });
    expect(check.ok ? '' : check.reason).toMatch(/^The Cartographer opens when/);
  });

  it('follows ETH-292’s unlock trace: 14 Fragments banked by stratum 5 buys Rootpaths', () => {
    const paid = ['stratum.salt_catacombs', 'stratum.petrified_grove'].map((id) => STRATA.get(id).arrivalFragments ?? 0);
    expect(paid).toEqual([4, 6]);
    // The quest run pays 4; a later run that reaches stratum 5 pays 10 more.
    const quest = applyRunResult(underfoldOpen(), done('retreat', { atRisk: { renown: 400, fragments: 4 }, extras: { ...done('retreat').extras, 'track.fragments': { fragments: 4, found: [] } } }));
    expect(quest.currencies).toMatchObject({ renown: 400, fragments: 4 });
    const later = applyRunResult(quest, { ...emptyRunResult('retreat'), atRisk: { fragments: 10 }, extras: { 'track.fragments': { fragments: 10, found: [SKETCH] } } });
    expect(later.currencies.fragments).toBe(14);
    expect(canPurchase(later, ROOTPATHS)).toEqual({ ok: true });
  });
});

describe('a sealed gate’s text', () => {
  it('names the chart the Cartographer sells for it', () => {
    expect(chartNeeded('section.elder_grove')).toBe('It needs Rootpaths, sold by the Cartographer. A chart bought during a run works from the next descent.');
  });
});

describe('naming the stratum', () => {
  const reason = (p: Profile, node: string) => {
    const check = canPurchase(p, node);
    return check.ok ? '' : check.reason;
  };

  it('names no stratum the party has not entered', () => {
    const profile = fragments(opened(), 100);
    expect(reason(profile, ROOTPATHS)).toBe('Needs a Lost Chart, The Rootwarden’s Sketch, carried by something deeper in the Underfold.');
    for (const node of CARTOGRAPHER_CHARTS) {
      const said = `${reason(profile, node.id)} ${node.description}`;
      for (const stratum of STRATA.all()) expect(said, stratum.id).not.toContain(stratum.name.replace(/^The /, ''));
      expect(lostChartCarrier(profile, node.lostChart as string)).toBe('carried by something deeper in the Underfold');
    }
  });

  it('names the carrier once entered', () => {
    const profile = entered(fragments(opened(), 100), 'stratum.salt_catacombs');
    expect(reason(profile, PLANS)).toBe('Needs a Lost Chart, The Strongroom Survey, carried by a warden of the Salt Catacombs.');
    expect(lostChartCarrier(profile, SKETCH)).toBe('carried by something deeper in the Underfold');
  });

  it.each([
    {
      chartId: 'chart.bell_ledger',
      usualId: 'stratum.ash_kilns',
      usualName: 'the Ash Kilns',
      altId: 'stratum.rime_larders',
      altName: 'the Rime Larders',
    },
    {
      chartId: 'chart.last_page',
      usualId: 'stratum.petrified_grove',
      usualName: 'the Petrified Grove',
      altId: 'stratum.pale_orchard',
      altName: 'the Pale Orchard',
    },
  ])('names only entered fork branches for $chartId (ETH-447)', ({ chartId, usualId, usualName, altId, altName }) => {
    const base = fragments(opened(), 100);
    expect(lostChartCarrier(base, chartId)).toBe('carried by something deeper in the Underfold');

    const usualOnly = entered(base, usualId);
    const usualText = lostChartCarrier(usualOnly, chartId);
    expect(usualText).toBe(`carried by a warden of ${usualName}`);
    expect(usualText).not.toContain(altName);

    const altOnly = entered(base, altId);
    const altText = lostChartCarrier(altOnly, chartId);
    expect(altText).toBe(`carried by a warden of ${altName}`);
    expect(altText).not.toContain(usualName);

    const both = entered(entered(base, usualId), altId);
    expect(lostChartCarrier(both, chartId)).toBe(`carried by a warden of ${usualName} or ${altName}`);
  });
});

describe('what a chart does', () => {
  const owner = () => holding(fragments(opened(), 100), SKETCH, 'chart.strongroom_survey');

  it('opens its section from the next run, Rematch included', () => {
    const before = startRun(owner(), defaultRunChoices(), 5);
    expect(before.config.openSections).toBeUndefined();
    const bought = purchase(purchase(before.profile, ROOTPATHS), PLANS);
    const rematch = startRun(bought, defaultRunChoices(), 5, before.config);
    expect(rematch.config.openSections).toEqual(['section.elder_grove', 'section.treasure_vault']);
    expect(checkRunConfig(rematch.config)).toEqual([]);
  });

  it('a respec refunds the Fragments and keeps the Lost Charts and the building', () => {
    const bought = purchase(purchase(owner(), ROOTPATHS), PLANS);
    expect(bought.currencies.fragments).toBe(75);
    const reset = resetTree(bought, BUILDING, { runActive: false });
    expect(reset.currencies.fragments).toBe(100);
    expect(reset.lostCharts.owned).toEqual([SKETCH, 'chart.strongroom_survey']);
    expect(isMilestoneOpen(reset, BUILDING)).toBe(true);
    expect(buildRunConfig(reset, defaultRunChoices(), 5).openSections).toBeUndefined();
  });

  it('does not count towards the share of upgrades that offers building quests', () => {
    // Prospector's Eye (ETH-190), the two fork scouting nodes (ETH-417) and the Tripwire Ledger (ETH-046) are ordinary nodes: all the Cartographer adds to the share.
    const withEye = { ...shareBefore, total: shareBefore.total + 1 - hadEye };
    expect(upgradeShare(opened())).toEqual(withEye);
    expect(upgradeShare(purchase(owner(), ROOTPATHS))).toEqual(withEye);
    expect(upgradeShare(opened(), BUILDING)).toEqual({ bought: 0, total: 4, share: 0 });
  });

  it('can be fielded by the headless harness without the Lost Chart', () => {
    expect(buildHeadlessProfile('fresh', [ROOTPATHS]).upgrades.owned).toContain(ROOTPATHS);
    expect(buildHeadlessConfig({ upgrades: [ROOTPATHS] }).openSections).toEqual(['section.elder_grove']);
    expect(buildHeadlessConfig()).not.toHaveProperty('openSections');
    expect(buildHeadlessConfig({ upgrades: ['upgrade.hardy_recruits'] })).not.toHaveProperty('openSections');
  });
});
