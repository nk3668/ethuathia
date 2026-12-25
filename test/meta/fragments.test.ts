/**
 * Chart Fragments and Lost Charts in the profile (ETH-300): banking, the two slice migrations on
 * old-shaped data, the run state migration, and what a new run is told the guild owns.
 */
import { describe, expect, it } from 'vitest';
import { DUNGEON_UNDERFOLD, STRATA, STRATUM_KIND } from '../../src/content';
import { applyRunResult, checkRunConfig, decodeSave, encodeSave, newProfile, SAVE_FORMAT, startRun } from '../../src/meta';
import { defaultRunChoices } from '../../src/meta/prepare';
import { REMOVED_GUILD_HALL_NODES } from '../../src/meta/slices/legacyUpgrades';
import { createRun, deserialize, emptyRunResult, serialize, STATE_VERSION } from '../../src/sim';

const SKETCH = 'chart.rootwarden_sketch';
const LEDGER = 'chart.bell_ledger';
const finds = (found: string[]) => ({ 'track.fragments': { fragments: 0, found } });

describe('banking Fragments and Lost Charts', () => {
  it('banks both on a victory or a retreat', () => {
    for (const outcome of ['victory', 'retreat'] as const) {
      const after = applyRunResult(newProfile(), { ...emptyRunResult(outcome), atRisk: { fragments: 10 }, extras: finds([SKETCH]) });
      expect(after.currencies.fragments).toBe(10);
      expect(after.lostCharts.owned).toEqual([SKETCH]);
      expect(after.history.recent[0]?.banked.fragments).toBe(10);
      expect(after.history.recent[0]?.lostCharts).toEqual([SKETCH]);
    }
  });

  it('keeps 7 of 10 Fragments on a wipe and loses the chart, keeping what was owned', () => {
    const owner = applyRunResult(newProfile(), { ...emptyRunResult('retreat'), extras: finds([LEDGER]) });
    const after = applyRunResult(owner, { ...emptyRunResult('wipe'), atRisk: { fragments: 10 }, lost: { fragments: 3 }, extras: finds([SKETCH]) });
    expect(after.currencies.fragments).toBe(7);
    expect(after.lostCharts.owned).toEqual([LEDGER]);
    expect(after.history.recent[0]).toMatchObject({ lost: { fragments: 3 }, lostCharts: [SKETCH] });
  });

  it('settles the same after a restart', () => {
    const banked = applyRunResult(newProfile(), { ...emptyRunResult('victory'), atRisk: { fragments: 4 }, extras: finds([SKETCH]) });
    const loaded = decodeSave(encodeSave(banked, 1));
    expect(loaded).toEqual({ ok: true, profile: banked, savedAt: 1, notes: [] });
  });
});

describe('migrating older saves', () => {
  const envelope = (slices: Record<string, unknown>, version: number) => JSON.stringify({ format: SAVE_FORMAT, version, savedAt: 1, slices });
  const money = { renown: 12, trophies: 1, favor: {} };
  const record = {
    run: 1,
    outcome: 'wipe',
    turns: 90,
    deepestDepth: 2,
    banked: money,
    lost: money,
    cause: 'Fell.',
    party: [],
    met: [],
    contracts: [{ id: 'contract.recover_relic', complete: false, reward: money }],
    moments: [],
  };
  const history = { totals: { runs: 1, victories: 0, retreats: 0, wipes: 1, turns: 90, deepestDepth: 2 }, recent: [record] };

  it('gives the currencies (1) and history (8) slices 0 Fragments everywhere', () => {
    const decoded = decodeSave(envelope({ currencies: { version: 1, data: money }, history: { version: 8, data: history } }, 2));
    if (!decoded.ok) throw new Error(decoded.error);
    const filled = { ...money, fragments: 0 };
    expect(decoded.profile.currencies).toEqual(filled);
    expect(decoded.profile.history.recent[0]).toEqual({ ...record, banked: filled, lost: filled, contracts: [{ id: 'contract.recover_relic', complete: false, reward: filled }] });
    expect(decoded.profile.lostCharts).toEqual({ owned: [] });
  });

  it('fills the currencies slice the refund of a removed node writes', () => {
    const [node, price] = Object.entries(REMOVED_GUILD_HALL_NODES)[0] as [string, number];
    const decoded = decodeSave(envelope({ upgrades: { version: 1, data: { owned: [node] } } }, 1));
    if (!decoded.ok) throw new Error(decoded.error);
    expect(decoded.profile.currencies).toEqual({ renown: price, trophies: 0, fragments: 0, favor: {} });
  });

  it('adds the tracker to a run saved before it', () => {
    const state = createRun({ party: [{ name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' }] }, 1);
    const old = JSON.parse(serialize(state)) as { version: number; domains: { run: { trackers: Record<string, unknown> } } };
    old.version = 59;
    delete old.domains.run.trackers['track.fragments'];
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(loaded.domains.run.trackers['track.fragments']).toEqual({ fragments: 0, found: [] });
  });
});

describe('what a new run is told', () => {
  const choices = defaultRunChoices();

  it('carries the owned charts, on a Rematch too, and leaves the field out with none', () => {
    const first = startRun(newProfile(), choices, 5);
    expect(first.config.ownedLostCharts).toBeUndefined();
    const owner = applyRunResult(first.profile, { ...emptyRunResult('victory'), extras: finds([SKETCH]) });
    expect(startRun(owner, choices, 5, first.config).config.ownedLostCharts).toEqual([SKETCH]);
  });

  it('refuses a chart that does not exist or is listed twice', () => {
    const { config } = startRun(newProfile(), choices, 5);
    expect(checkRunConfig({ ...config, ownedLostCharts: ['chart.nothing'] })).toEqual(['unknown Lost Chart "chart.nothing"']);
    expect(checkRunConfig({ ...config, ownedLostCharts: [SKETCH, SKETCH] })).toEqual(['a Lost Chart is owned twice']);
  });
});

describe('Lost Chart content', () => {
  it('gives every Underfold stratum a chart, and Old Delve strata no chart or arrival Fragments', () => {
    const underfold = (DUNGEON_UNDERFOLD.strata ?? []).map((s) => STRATA.get(s.stratum));
    expect(underfold.map((s) => s.lostChart)).toEqual([SKETCH, 'chart.glassblower_folio', LEDGER, 'chart.strongroom_survey', 'chart.last_page', 'chart.quench_stamp', 'chart.champion_writ']);
    expect(underfold.map((s) => s.arrivalFragments)).toEqual([undefined, undefined, undefined, 4, 6, 8, 12]);
    // Each alternate (ETH-416) carries its pair's chart and pays its pair's arrival Fragments.
    const alternates = (DUNGEON_UNDERFOLD.strata ?? []).flatMap((r) => (r.alternate === undefined ? [] : [[STRATA.get(r.alternate), STRATA.get(r.stratum)] as const]));
    for (const [alternate, usual] of alternates) expect([alternate.lostChart, alternate.arrivalFragments]).toEqual([usual.lostChart, usual.arrivalFragments]);
    for (const def of STRATA.all().filter((s) => !underfold.includes(s) && !alternates.some(([a]) => a === s))) {
      expect(def.lostChart, def.id).toBeUndefined();
      expect(def.arrivalFragments, def.id).toBeUndefined();
    }
  });

  it('refuses a chart with no mini-boss to carry it, or carried twice', () => {
    const warren = STRATA.get('stratum.mycelial_warren');
    const kilns = { ...STRATA.get('stratum.ash_kilns'), lostChart: SKETCH };
    const bare = { ...warren, id: 'stratum.bare', miniBoss: undefined, lostChart: LEDGER };
    const problems = STRATUM_KIND.check?.([warren, kilns, bare]) ?? [];
    expect(problems.join(' ')).toContain('is carried by two strata');
    expect(problems.join(' ')).toContain('has a Lost Chart but no mini-boss');
  });
});
