import { describe, expect, it } from 'vitest';
import { BOUNTIES, DUNGEON_UNDERFOLD, ITEMS } from '../../src/content';
import { runRecord } from '../../src/meta/slices/history';
import {
  applyRewardMultiplier, bountyViews, checkInvariants, contractReward, takeFoundBounty, contractBonus, contractQuote, CONTRACTS_TRACKER,
  createRun, depthRenown, deserialize, rewardMultiplier, runResult, serialize, step, turnsRenown,
} from '../../src/sim';
import type { RunState } from '../../src/sim';
import { contractBonusOf, renownBreakdown, reportFromRecord } from '../../src/ui/shell/runSummaryText';

const RELIC = 'contract.recover_relic';
const DELVE = 'contract.deep_sounding';
const hero = { name: 'Mara', classId: 'class.vanguard', raceId: 'race.human' };
function expedition(): RunState {
  return createRun({
    party: [hero], contracts: [RELIC, DELVE], monsters: false, forks: {}, depth: 9,
    floorTexts: Array.from({ length: 9 }, (_, i) => ['##########', i === 0 ? '#<@.....>#' : '#<......>#', '##########']),
    runModifiers: [{ key: 'test.guild', source: { id: 'bundle.test', label: 'Guild' }, scope: 'party', contractBonus: 0.2 }],
    omens: [{ id: 'omen.deep_surge', rank: 1 }],
  }, 2);
}

describe('ETH-141 contract prices and successful extraction', () => {
  it('quotes before the run and applies the Guild only to the base price', () => {
    expect(contractQuote(RELIC, 'dungeon.old_delve', 1.1)).toEqual({ renown: 165 });
    expect(contractQuote(RELIC, DUNGEON_UNDERFOLD.id, 1.1)).toEqual({ renown: 1320, fragments: 15 });
    expect(contractQuote('contract.lost_waystones', DUNGEON_UNDERFOLD.id)).toEqual({ renown: 900 });
    expect(contractQuote('contract.long_sounding', DUNGEON_UNDERFOLD.id)).toEqual({ renown: 900 });
    expect(ITEMS.get('item.wardlamp').weight).toBe(0);
    expect(ITEMS.get('item.waystone').weight).toBe(0);
    expect(BOUNTIES.get('bounty.delve_fountains').reward).toEqual({ renown: 50 });
    expect(BOUNTIES.get('bounty.fold_fountains').reward).toEqual({ renown: 200 });
    expect(BOUNTIES.get('bounty.fold_floor').reward).toEqual({ renown: 100 });
    expect(BOUNTIES.get('bounty.fold_traps').reward).toEqual({ renown: 100 });
    expect(BOUNTIES.get('bounty.fold_kilns').reward).toEqual({ renown: 150 });
    expect(BOUNTIES.get('bounty.fold_blooded').reward).toEqual({ renown: 150 });
    expect(BOUNTIES.get('bounty.found_fold_water').reward).toEqual({ renown: 75 });
    expect(BOUNTIES.get('bounty.fold_gnawers').reward).toEqual({ trophies: 50 });
  });

  it('rounds the combined Guild-adjusted pay once per currency and ignores Fragments', () => {
    const pay = { renown: 175, trophies: 18, fragments: 15 };
    expect(contractBonus([pay])).toEqual({});
    expect(contractBonus([pay, pay])).toEqual({ renown: 35, trophies: 3 });
    expect(contractBonus([pay, pay, pay])).toEqual({ renown: 105, trophies: 10 });
    expect(contractBonus([pay, pay, pay, pay])).toEqual({ renown: 210, trophies: 21 });
  });

  it('pays once at victory, before Omens, and shows the same bonus in history', () => {
    const state = expedition();
    for (let i = 0; i < 2000 && !state.domains.run.end; i++) step(state, []);
    expect(state.domains.run.end?.outcome).toBe('victory');
    expect(checkInvariants(state)).toEqual([]);
    const result = runResult(state);
    const base = depthRenown(9, 0.8) + turnsRenown(state.turn) + 180 + 144;
    expect(result.atRisk.renown).toBe(applyRewardMultiplier(base + 32, rewardMultiplier(state)));
    expect(result.extras['run.contractBonus']).toEqual({ renown: 32 });
    expect(runResult(deserialize(serialize(state)))).toEqual(result);
    const report = reportFromRecord(runRecord(1, result));
    expect(contractBonusOf(report)).toEqual({ renown: 32 });
    expect(renownBreakdown(report)).toMatchObject({ contracts: 324, contractBonus: 32 });
  });

  it('never pays for a retreat, wipe or missing item, and pays once after recovery', () => {
    const tracker = CONTRACTS_TRACKER;
    const full = { contracts: [RELIC, DELVE].map((contract) => ({ contract, complete: true, reward: { renown: 100 } })) };
    const end = { type: 'runEnded', outcome: 'victory', turn: 2, cause: 'Exit', depth: 9 } as const;
    for (const outcome of ['wipe', 'retreat'] as const) expect(tracker.reduce(full, { ...end, outcome }).bonus).toBeUndefined();
    const lost = tracker.reduce(full, { type: 'contractLost', contract: RELIC, turn: 1 });
    expect(tracker.reduce(lost, end).bonus).toBeUndefined();
    const recovered = tracker.reduce(lost, { type: 'contractCompleted', contract: RELIC, turn: 2, actor: null, reward: { renown: 100 }, floor: 'd9', pos: { x: 1, y: 1 } });
    expect(tracker.reduce(recovered, end).bonus).toEqual({ renown: 20 });
    expect(tracker.reduce({ ...full, legacyRewards: true }, end).bonus).toBeUndefined();
  });

  it('preserves legacy fountain pay even on a run with no contracts', () => {
    const state = createRun({ party: [hero], bounties: ['bounty.delve_fountains'] }, 1);
    const saved = JSON.parse(serialize(state)) as { version: number };
    saved.version = 76;
    const loaded = deserialize(JSON.stringify(saved));
    expect(step(loaded, []).find((event) => event.type === 'bountiesTaken')).toMatchObject({ bounties: [{ reward: { renown: 25 } }] });
  });

  it('keeps old Underfold contract and board prices and honors bounties found after loading', () => {
    const load = (withBoard: boolean) => {
      const state = createRun({
        party: [hero], dungeonId: DUNGEON_UNDERFOLD.id, bountyEncounters: true,
        ...(withBoard ? { contracts: ['contract.long_sounding'], bounties: ['bounty.fold_traps', 'bounty.fold_kilns'] } : {}),
      }, 1);
      const saved = JSON.parse(serialize(state)) as { version: number };
      saved.version = 76;
      return deserialize(JSON.stringify(saved));
    };
    const loaded = load(true);
    expect(contractReward('contract.long_sounding', loaded)).toEqual({ renown: 700 });
    expect(bountyViews(loaded)?.map((b) => b.reward.renown)).toEqual([80, 120]);
    const empty = load(false);
    takeFoundBounty(empty, 'bounty.found_fold_water', empty.party[0] as number, 'encounter.leaning_shrine', () => undefined);
    expect(bountyViews(empty)?.[0]?.reward).toEqual({ renown: 50 });
  });

  it('preserves the original curve for existing saves and records new Underfold prices', () => {
    const state = createRun({ party: [hero], dungeonId: DUNGEON_UNDERFOLD.id }, 1);
    expect(state.domains.run.trackers['track.depth']).toMatchObject({ renownExponent: 0.8, renownPerFloor: 30 });
    expect(depthRenown(12, 0.8)).toBe(511);
    expect(depthRenown(23)).toBe(9553);
    expect(depthRenown(23, 0.8, 30)).toBe(4861);
    expect(depthRenown(25, 0.8, 30)).toBe(5636);
  });

  it('omits an empty multi-contract bonus and preserves renownPerFloor without renownExponent', () => {
    const end = { type: 'runEnded', outcome: 'victory', turn: 2, cause: 'Exit', depth: 9 } as const;
    const tiny = { contracts: [RELIC, DELVE].map((contract) => ({ contract, complete: true, reward: { renown: 4 } })) };
    expect(CONTRACTS_TRACKER.reduce(tiny, end).bonus).toBeUndefined();
    const record = {
      run: 1,
      outcome: 'victory' as const,
      turns: 0,
      deepestDepth: 5,
      renownPerFloor: 30,
      banked: { renown: 0, trophies: 0, fragments: 0, favor: {} },
      lost: { renown: 0, trophies: 0, fragments: 0, favor: {} },
      cause: 'Home.',
      party: [],
      met: [],
      contracts: [],
      moments: [],
    };
    const report = reportFromRecord(record);
    expect(report.result.extras['track.depth']).toEqual({ deepest: 5, renownPerFloor: 30 });
  });
});
