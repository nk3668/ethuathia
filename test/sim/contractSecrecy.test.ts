/**
 * The relic contract's depth bonus and the hidden depth (ETH-354, `docs/ARCHITECTURE.md` §11.6):
 * until the depth is revealed nothing the player can see carries the total, and what is paid does
 * not change. Fixed seeds; hand-built floors where the runs must differ in depth alone.
 */
import { describe, expect, it } from 'vitest';
import { CONTRACT_FAR_MUSTER, CONTRACT_RECOVER_RELIC, DUNGEON_UNDERFOLD } from '../../src/content';
import { runRecord } from '../../src/meta/slices/history';
import {
  applyRewardMultiplier,
  buildDungeon,
  checkInvariants,
  createRun,
  depthRenown,
  depthRevealed,
  dungeonDepth,
  FLAG_REVEAL_DEPTH,
  RENOWN,
  rewardMultiplier,
  runResult,
  deserialize,
  serialize,
  snapshot,
  step,
  turnsRenown,
} from '../../src/sim';
import type { ContractRecord, RunConfig, RunState, SimEvent } from '../../src/sim';
import { contractDepthBonus, contractReward } from '../../src/sim/quests/contracts';
import { describe as describeEvent } from '../../src/ui/shell/text';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const RELIC = CONTRACT_RECOVER_RELIC.id;
const BOUNTY = { key: 'test.bounty', source: { id: 'bundle.test', label: 'Bounty' }, scope: 'party' as const, contractBonus: 0.2 };
const MAP = { key: 'test.map', source: { id: 'bundle.test', label: 'Map' }, scope: 'party' as const, flags: [FLAG_REVEAL_DEPTH] };

/** `total` corridor floors: the hero starts on floor 1; every floor has stairs both ways. */
const corridors = (total: number) =>
  Array.from({ length: total }, (_, i) => (i === 0 ? ['##########', '#<@.....>#', '##########'] : ['##########', '#<......>#', '##########']));

/** A run whose public depth range is 13-20 on identical floors; only the rolled depth varies by seed. */
function ranged(seed: number, extra: Partial<RunConfig> = {}): RunState {
  return createRun({ party: [HERO], forks: {}, depth: { min: 13, max: 20 }, floorTexts: corridors(20), monsters: false, contracts: [RELIC], ...extra }, seed);
}

/** Reopen a pre-rebalance run before the first announcement. */
function legacy(state: RunState): RunState {
  const saved = JSON.parse(serialize(state)) as { version: number };
  saved.version = 76;
  return deserialize(JSON.stringify(saved));
}

/** A legacy run of exactly 14 floors. */
function fixed(extra: Partial<RunConfig> = {}): RunState {
  return legacy(createRun({ party: [HERO], forks: {}, depth: 14, floorTexts: corridors(14), monsters: false, contracts: [RELIC], ...extra }, 1));
}

/** The first two seeds that roll different Underfold depths, shallower first. */
function twoDepths(make: (seed: number) => RunState): [RunState, RunState] {
  const first = make(1);
  for (let seed = 2; seed < 100; seed++) {
    const other = make(seed);
    if (dungeonDepth(other) !== dungeonDepth(first)) {
      const [a, b] = dungeonDepth(first) < dungeonDepth(other) ? [1, seed] : [seed, 1];
      return [make(a), make(b)];
    }
  }
  throw new Error('no two seeds rolled different depths');
}

/**
 * Two runs of one seed and config that differ only in the depth: the seed's own rolled graph, and
 * another depth the same public range allows, put in its place. Seeds also change level-up rolls,
 * so two seeds would differ for reasons unrelated to depth.
 */
function sameRunTwoDepths(): [RunState, RunState] {
  const shallow = legacy(ranged(3));
  const deep = legacy(ranged(3));
  shallow.dungeon = buildDungeon(14);
  deep.dungeon = buildDungeon(19);
  return [shallow, deep];
}

function stepUntil(state: RunState, done: () => boolean): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < 2000 && state.domains.run.end === null && !done(); i++) events.push(...step(state, []));
  expect(checkInvariants(state)).toEqual([]);
  return events;
}

const logLines = (events: SimEvent[]) => events.map((e) => describeEvent(e, () => 'Brannoc').text);
const taken = (events: SimEvent[]) => events.find((e): e is Extract<SimEvent, { type: 'contractsTaken' }> => e.type === 'contractsTaken');
const quests = (state: RunState) => snapshot(state).domains.quests;
const extrasOf = (state: RunState) => runResult(state).extras['track.contracts'] as ContractRecord[];

describe('the relic contract keeps the depth hidden', () => {
  it('shows identical contracts, log, tracker and at-risk totals for different depths until one is revealed', () => {
    const [shallow, deep] = sameRunTwoDepths();
    expect(dungeonDepth(deep)).toBeGreaterThan(dungeonDepth(shallow));
    expect(contractReward(RELIC, deep)).not.toEqual(contractReward(RELIC, shallow));

    let steps = 0;
    for (; steps < 2000; steps++) {
      const a = step(shallow, []);
      const b = step(deep, []);
      if (depthRevealed(shallow)) break;
      expect(a).toEqual(b);
      expect(logLines(a)).toEqual(logLines(b));
      expect(quests(shallow)).toEqual(quests(deep));
      expect(shallow.domains.run.trackers['track.contracts']).toEqual(deep.domains.run.trackers['track.contracts']);
      expect(shallow.domains.run.rewards.atRisk).toEqual(deep.domains.run.rewards.atRisk);
    }
    expect(steps).toBeGreaterThan(20);
    expect(quests(deep).contracts[0]).toMatchObject({ reward: { renown: 100 }, depthBonus: { perFloor: 140, past: 12 } });
  });

  it('gives an identical result, history record and cause when the party retreats before the reveal', () => {
    const [shallow, deep] = sameRunTwoDepths();
    for (const state of [shallow, deep]) {
      stepUntil(state, () => state.domains.floors.deepest >= 3);
      step(state, [{ type: 'retreat' }]);
      stepUntil(state, () => false);
      expect(state.domains.run.end?.outcome).toBe('retreat');
    }
    const unpaid = [{ contract: RELIC, reward: { renown: 100 }, depthBonus: { perFloor: 140, past: 12 }, complete: false }];
    expect(extrasOf(shallow)).toEqual(unpaid);
    expect(extrasOf(deep)).toEqual(unpaid);
    expect(runRecord(1, runResult(shallow))).toEqual(runRecord(1, runResult(deep)));
  });

  it('quotes the same fixed price at two real Underfold depths', () => {
    const [shallow, deep] = twoDepths((seed) => createRun({ party: [HERO], dungeonId: DUNGEON_UNDERFOLD.id, monsters: false, contracts: [RELIC] }, seed));
    const a = taken(step(shallow, []));
    const b = taken(step(deep, []));
    expect(a).toEqual(b);
    expect(a?.contracts).toEqual([{ contract: RELIC, reward: { renown: 1200, fragments: 15 } }]);
    expect(logLines([a as SimEvent])).toEqual(['Contract: Recover the relic (1.2k Renown and 15 Chart Fragments).']);
    expect(quests(shallow)).toEqual(quests(deep));
    expect(shallow.domains.run.trackers['track.contracts']).toEqual(deep.domains.run.trackers['track.contracts']);
  });

  it('shows the base and the rule with the Guild bonus in both, matching the payout', () => {
    const state = fixed({ runModifiers: [BOUNTY] });
    expect(taken(step(state, []))?.contracts).toEqual([{ contract: RELIC, reward: { renown: 120 }, depthBonus: { perFloor: 168, past: 12 } }]);
    expect(120 + 2 * 168).toBe(contractReward(RELIC, state).renown);
  });
});

describe('the relic contract after the reveal', () => {
  it('shows the exact reward and no marker once the bottom floor is reached', () => {
    const state = fixed();
    stepUntil(state, () => depthRevealed(state));
    expect(state.domains.quests.contracts[0]?.complete).toBe(false);
    expect(quests(state).contracts[0]?.reward).toEqual({ renown: 380 });
    expect(quests(state).contracts[0]).not.toHaveProperty('depthBonus');
  });

  it('records the exact unpaid reward when the party leaves a revealed dungeon without the relic', () => {
    const state = fixed();
    stepUntil(state, () => depthRevealed(state));
    step(state, [{ type: 'retreat' }]);
    stepUntil(state, () => false);
    expect(extrasOf(state)).toEqual([{ contract: RELIC, reward: { renown: 380 }, complete: false }]);
    expect(runResult(state).atRisk[RENOWN]).toBe(depthRenown(14, 0.8) + turnsRenown(state.turn));
  });

  it('is exact from the first turn when the depth is revealed from the start', () => {
    const state = fixed({ runModifiers: [MAP] });
    expect(taken(step(state, []))?.contracts).toEqual([{ contract: RELIC, reward: { renown: 380 } }]);
    expect(quests(state).contracts[0]).not.toHaveProperty('depthBonus');
  });

  it.each([
    ['a Guild bonus', { runModifiers: [BOUNTY] }, 456],
    ['an Omen', { omens: [{ id: 'omen.deep_surge', rank: 1 }] }, 380],
    ['a Guild bonus and an Omen', { runModifiers: [BOUNTY], omens: [{ id: 'omen.deep_surge', rank: 1 }] }, 456],
  ] as [string, Partial<RunConfig>, number][])('pays the full reward once at completion with %s', (_, extra, contractPay) => {
    const state = fixed(extra);
    const events = stepUntil(state, () => false);
    const done = events.filter((e) => e.type === 'contractCompleted');
    expect(done).toHaveLength(1);
    expect(done[0]).toMatchObject({ reward: { renown: contractPay } });
    expect(extrasOf(state)).toEqual([{ contract: RELIC, reward: { renown: contractPay }, complete: true }]);
    const multiplier = rewardMultiplier(state);
    if (extra.omens !== undefined) expect(multiplier).toBeGreaterThan(1);
    expect(runResult(state).atRisk[RENOWN]).toBe(applyRewardMultiplier(depthRenown(14, 0.8) + turnsRenown(state.turn) + contractPay, multiplier));
  });
});

describe('where there is no depth bonus', () => {
  it('quotes the Old Delve price', () => {
    const state = createRun({ party: [HERO], monsters: false, contracts: [RELIC] }, 1);
    const event = taken(step(state, []));
    expect(event?.contracts).toEqual([{ contract: RELIC, reward: { renown: 150 } }]);
    expect(event?.contracts[0]).not.toHaveProperty('depthBonus');
    expect(logLines([event as SimEvent])).toEqual(['Contract: Recover the relic (150 Renown).']);
    expect(quests(state).contracts[0]).not.toHaveProperty('depthBonus');
  });

  it('gives no rule to a shallow dungeon or a fixed-depth contract', () => {
    expect(contractDepthBonus(RELIC, 12)).toBeUndefined();
    expect(contractDepthBonus(RELIC, 13)).toEqual({ perFloor: 140, past: 12 });
    expect(contractDepthBonus(CONTRACT_FAR_MUSTER.id, 25)).toBeUndefined();
  });
});
