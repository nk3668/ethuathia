/**
 * Bounties in the run (ETH-029): counted by the objective engine, paid once into the at-risk total
 * with the Omen multiplier and without the Guild's contract bonus, never part of victory, and the
 * route kinds paid where a fork's sides meet again. Fixed seeds, hand-built maps.
 */
import { describe, expect, it } from 'vitest';
import { BOUNTIES, CONTRACT_RECOVER_RELIC, defineBounty } from '../../src/content';
import type { BountyDef } from '../../src/content';
import {
  applyRewardMultiplier,
  checkInvariants,
  createRun,
  deserialize,
  findObjective,
  getEntity,
  RENOWN,
  runResult,
  serialize,
  snapshot,
  spawnMonster,
  step,
  trackObjective,
  TROPHIES,
  wipeLoss,
} from '../../src/sim';
import type { ActorEntity, BountyRecord, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { syncQuests } from '../../src/sim/quests/bounties';
import { syncObjectives } from '../../src/sim/quests/objectives';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { handBuilt, MIDDLE, ofType, play, WARREN } from './forkSetup';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const D1 = ['##########', '#<@.....>#', '##########'];
const D2 = ['##########', '#<......>#', '##########'];
const D3 = ['##########', '#<.......#', '##########'];
const CONFIG: RunConfig = { party: [HERO], depth: 3, floorTexts: [D1, D2, D3], monsters: false };
const RAT = 'monster.gloam_rat';

function testBounty(id: string, objective: BountyDef['objective'], reward: Record<string, number>): string {
  if (!BOUNTIES.has(id)) {
    defineBounty({ id, name: id, description: 'A test bounty.', hint: 'Test.', tags: ['bounty'], dungeon: 'dungeon.old_delve', objective, reward });
  }
  return id;
}

const REACH = testBounty('bounty.test_reach', { kind: 'reach', depth: 2 }, { renown: 40 });
const ONE_RAT = testBounty('bounty.test_rat', { kind: 'count', event: 'killed', match: { victimDef: RAT, byParty: true }, count: 1 }, { trophies: 15 });
const TWO_RATS = testBounty('bounty.test_rats', { kind: 'count', event: 'killed', match: { victimDef: RAT, byParty: true }, count: 2 }, { trophies: 15 });
const cross = (name: string, match: { stratum: string } | { routeType: string }) =>
  testBounty(`bounty.test_cross_${name}`, { kind: 'count', event: 'branchCrossed', match, count: 1 }, { renown: 40 });
const SIDE_USUAL = cross('usual', { stratum: MIDDLE });
const SIDE_ALTERNATE = cross('alternate', { stratum: WARREN });
const WAY_QUIET = cross('quiet', { routeType: 'route.quiet' });
const WAY_LADEN = cross('laden', { routeType: 'route.laden' });

/** Steps until `done` holds or the run ends, checking invariants; returns every event. */
function stepUntil(state: RunState, done: (events: readonly SimEvent[]) => boolean, cap = 600): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < cap && state.domains.run.end === null && !done(events); i++) {
    events.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return events;
}

const completed = (events: readonly SimEvent[]) => ofType(events, 'bountyCompleted');
const renownAtRisk = (state: RunState) => state.domains.run.rewards.atRisk[RENOWN] ?? 0;
const records = (state: RunState) => runResult(state).extras['track.bounties'] as BountyRecord[] | undefined;
const hasCompleted = (events: readonly SimEvent[]) => completed(events).length > 0;

const heroOf = (state: RunState) => getEntity(state, state.party[0] as EntityId) as ActorEntity;

/** A monster on the first free corridor tile beside the hero (all floors are one row, y 1). */
function beside(state: RunState, def: string): ActorEntity {
  const hero = heroOf(state);
  for (const dx of [1, -1, 2, -2]) {
    try {
      return spawnMonster(state, def, hero.floor, { x: hero.pos.x + dx, y: 1 }) as ActorEntity;
    } catch {
      // A wall or a taken tile: try the next.
    }
  }
  throw new Error('no free tile beside the hero');
}

/** A rat with 1 HP beside the hero. */
function rat(state: RunState): void {
  beside(state, RAT).actor.hp = 1;
}

/** Retreats, and returns the result. */
function retreat(state: RunState) {
  const events = step(state, [{ type: 'retreat' }]);
  events.push(...stepUntil(state, () => false));
  expect(state.domains.run.end).not.toBeNull();
  return runResult(state);
}

describe('a run without bounties', () => {
  it('keeps no bounty state, tracker, snapshot entry or result', () => {
    const state = createRun(CONFIG, 1);
    const events = stepUntil(state, () => state.domains.floors.deepest >= 2);
    expect(state.domains.quests).not.toHaveProperty('bounties');
    expect(state.domains.run.trackers).not.toHaveProperty(['track.bounties']);
    expect(snapshot(state).domains.quests).not.toHaveProperty('bounties');
    expect(events.filter((e) => e.type.startsWith('bount') || e.type === 'branchCrossed')).toEqual([]);
    expect(retreat(state).extras).not.toHaveProperty(['track.bounties']);
  });

  it('loads from a version 70 save', () => {
    const state = createRun(CONFIG, 1);
    step(state, []);
    const old = serialize(state).replace(`"version":${state.version}`, '"version":70');
    expect(old).toContain('"version":70');
    const loaded = deserialize(old);
    expect(loaded).toEqual(state);
    step(loaded, []);
    expect(checkInvariants(loaded)).toEqual([]);
  });
});

describe('the config', () => {
  it('throws on a bounty found in the dungeon (ETH-030)', () => {
    expect(() => createRun({ ...CONFIG, bounties: ['bounty.found_spore_puffs'] }, 1)).toThrow(RangeError);
    expect(() => createRun({ ...CONFIG, bounties: ['bounty.found_spore_puffs'] }, 1)).toThrow(/found in the dungeon/);
  });
});

describe('completing a bounty', () => {
  it('is said once, and pays once into the at-risk total', () => {
    const bare = createRun(CONFIG, 1);
    const state = createRun({ ...CONFIG, bounties: [REACH] }, 1);
    const first = step(state, []);
    expect(ofType(first, 'bountiesTaken')).toEqual([expect.objectContaining({ bounties: [{ bounty: REACH, target: 2, reward: { renown: 40 } }] })]);
    const events = [...first, ...stepUntil(state, (e) => completed(e).length > 0)];
    events.push(...step(state, []), ...step(state, []));
    expect(completed(events)).toEqual([expect.objectContaining({ bounty: REACH, reward: { renown: 40 }, actor: state.party[0] })]);
    expect(snapshot(state).domains.quests.bounties).toEqual([{ bounty: REACH, current: 2, target: 2, complete: true, reward: { renown: 40 } }]);
    // A reach bounty changes nothing the party does, so the same seed differs by the reward alone.
    while (bare.turn < state.turn) step(bare, []);
    expect(renownAtRisk(state) - renownAtRisk(bare)).toBe(40);
  });

  it('gets the reward multiplier once, and not the Guild’s contract bonus', () => {
    const mods = [{ key: 'test.mod', source: { id: 'bundle.test', label: 'Test' }, scope: 'party' as const, rewardBonus: 1, contractBonus: 0.5 }];
    const run = (bounties: string[]) => {
      const state = createRun({ ...CONFIG, runModifiers: mods, ...(bounties.length > 0 ? { bounties } : {}) }, 1);
      stepUntil(state, () => state.turn >= 40);
      return renownAtRisk(state);
    };
    expect(run([REACH]) - run([])).toBe(applyRewardMultiplier(40, 2));
  });

  it('loses a quarter of it on a wipe', () => {
    const state = createRun({ ...CONFIG, bounties: [REACH] }, 1);
    stepUntil(state, (e) => completed(e).length > 0);
    heroOf(state).actor.hp = 1;
    beside(state, 'monster.cavern_brute');
    // Held in the player's hands, the hero only waits, so it can't run from the brute.
    const actor = heroOf(state).id;
    step(state, [{ type: 'possess', actor }]);
    for (let i = 0; i < 200 && state.domains.run.end === null; i++) step(state, [{ type: 'playerAction', actor, action: { id: 'wait' } }]);
    const result = runResult(state);
    expect(result.outcome).toBe('wipe');
    expect(result.atRisk[RENOWN]).toBeGreaterThanOrEqual(40);
    expect(result.lost).toEqual(wipeLoss(result.atRisk, 'wipe'));
    expect(result.lost[RENOWN]).toBeGreaterThanOrEqual(10);
    expect(records(state)).toEqual([{ bounty: REACH, reward: { renown: 40 }, complete: true }]);
  });

  it('neither ends the run, turns the party for home, nor counts for victory', () => {
    const state = createRun({ ...CONFIG, bounties: [REACH], contracts: [CONTRACT_RECOVER_RELIC.id] }, 1);
    const events = stepUntil(state, (e) => completed(e).length > 0);
    events.push(...step(state, []));
    expect(state.domains.run.end).toBeNull();
    expect(state.domains.run.leaving).toBeNull();
    expect(ofType(events, 'turnedBack')).toEqual([]);
    expect(retreat(state).outcome).toBe('retreat');
    // With no contract to meet, a finished bounty still doesn't make leaving a victory.
    const only = createRun({ ...CONFIG, bounties: [REACH] }, 1);
    stepUntil(only, (e) => completed(e).length > 0);
    expect(retreat(only).outcome).toBe('retreat');
  });

  it('lists an unfinished one as failed, and pays nothing for it', () => {
    const state = createRun({ ...CONFIG, bounties: [ONE_RAT] }, 1);
    step(state, []);
    const result = retreat(state);
    expect(result.extras['track.bounties']).toEqual([{ bounty: ONE_RAT, reward: { trophies: 15 }, complete: false }]);
    expect(result.atRisk[TROPHIES] ?? 0).toBe(0);
  });
});

describe('kill bounties', () => {
  it('count the party’s kills, keep the count through a save and pay once', () => {
    let state = createRun({ ...CONFIG, bounties: [TWO_RATS] }, 3);
    step(state, []);
    rat(state);
    const events = stepUntil(state, (e) => ofType(e, 'bountyProgress').length > 0);
    expect(ofType(events, 'bountyProgress')).toEqual([expect.objectContaining({ bounty: TWO_RATS, current: 1, target: 2 })]);
    state = deserialize(serialize(state));
    rat(state);
    events.push(...stepUntil(state, hasCompleted));
    rat(state);
    events.push(...stepUntil(state, (e) => ofType(e, 'killed').length > 0));
    expect(completed(events)).toEqual([expect.objectContaining({ bounty: TWO_RATS, actor: state.party[0] })]);
    expect(records(retreatAndKeep(state))).toEqual([{ bounty: TWO_RATS, reward: { trophies: 15 }, complete: true }]);
  });

  it('pay for a kill the run’s last events made', () => {
    const state = createRun({ ...CONFIG, bounties: [ONE_RAT] }, 1);
    step(state, []);
    state.domains.run.end = { outcome: 'wipe', turn: state.turn, cause: 'test', depth: 1 };
    const emitted: SimEvent[] = [];
    const events: SimEvent[] = [
      { type: 'killed', turn: state.turn, killer: heroOf(state).id, victim: 99, victimDef: RAT, byParty: true } as SimEvent,
    ];
    syncQuests(state, (e) => emitted.push({ ...e, turn: state.turn }), events, true);
    expect(completed(emitted)).toHaveLength(1);
  });
});

/** Retreats and hands the state back, for reading its result. */
function retreatAndKeep(state: RunState): RunState {
  retreat(state);
  return state;
}

describe('a distinct count', () => {
  it('counts fountains, not drinks, and remembers them through a save', () => {
    let state = createRun(CONFIG, 1);
    const spec = { kind: 'count', event: 'encounterUsed', match: { encounter: 'encounter.fountain' }, distinct: 'feature', count: 2 } as const;
    trackObjective(state, { kind: 'bounty', id: 'bounty.test' }, spec);
    const drink = (feature: number) => ({ type: 'encounterUsed', encounter: 'encounter.fountain', feature }) as unknown as SimEvent;
    syncObjectives(state, [drink(5), drink(5)]);
    state.domains.quests.folded = 0;
    state = deserialize(serialize(state));
    syncObjectives(state, [drink(5)]);
    expect(findObjective(state, 'bounty:bounty.test')).toMatchObject({ current: 1, status: 'active' });
    state.domains.quests.folded = 0;
    syncObjectives(state, [drink(6)]);
    expect(findObjective(state, 'bounty:bounty.test')).toMatchObject({ current: 2, status: 'complete' });
  });
});

describe('route bounties', () => {
  const ALL = [SIDE_USUAL, SIDE_ALTERNATE, WAY_QUIET, WAY_LADEN];

  it.each([
    ['usual', 'route.quiet', [SIDE_USUAL, WAY_QUIET], MIDDLE],
    ['alternate', 'route.laden', [SIDE_ALTERNATE, WAY_LADEN], WARREN],
  ] as const)('pay for the %s side only, on reaching the floor below', (_side, way, paid, stratum) => {
    const state = createRun(handBuilt({ contracts: [], bounties: ALL, forkRouteTypes: ['route.quiet', 'route.laden'], routePreference: way }), 1);
    // Taking the fork's stairs is not enough.
    const before = play(state, (s) => s.domains.floors.deepest >= 2);
    expect(completed(before)).toEqual([]);
    expect(ofType(before, 'branchCrossed')).toEqual([]);
    const events = play(state, (s) => s.domains.floors.deepest >= 3);
    events.push(...step(state, []));
    expect(ofType(events, 'branchCrossed')).toEqual([expect.objectContaining({ floor: 'd3', stratum, routeType: way })]);
    expect(completed(events).map((e) => e.bounty)).toEqual(paid);
    expect(describeEvent(ofType(events, 'branchCrossed')[0] as SimEvent, () => 'Mira').text).not.toMatch(/Quiet|Laden|Warren|Galleries/);
  });
});
