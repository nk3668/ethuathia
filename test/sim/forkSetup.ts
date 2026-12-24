/**
 * Shared set-up for the route fork tests (ETH-297): test dungeons of one-floor strata, so a fork is a
 * floor apart from its rejoin, hand-built maps for them, and small helpers to play them.
 */
import { DUNGEON_OLD_DELVE, defineDungeon, DUNGEONS, NEUTRAL_PICKS } from '../../src/content';
import { checkInvariants, createRun, getEntity, moveEntity, perceiveParty, step } from '../../src/sim';
import type { AiActor, EntityId, FloorId, RunConfig, RunState, SimEvent } from '../../src/sim';

const WORKINGS = ['stratum.upper_workings', 'stratum.middle_workings', 'stratum.lower_workings'] as const;
export const UPPER = WORKINGS[0];
export const MIDDLE = WORKINGS[1];
export const LOWER = WORKINGS[2];
/** Stand-in alternates from the other dungeon. */
export const WARREN = 'stratum.mycelial_warren';
export const CISTERNS = 'stratum.drowned_cisterns';
const KILNS = 'stratum.ash_kilns';
const CATACOMBS = 'stratum.salt_catacombs';

function testDungeon(id: string, strata: readonly string[]): string {
  if (!DUNGEONS.has(id)) {
    defineDungeon({
      ...DUNGEON_OLD_DELVE,
      id,
      depth: { min: strata.length, max: strata.length },
      strata: strata.map((stratum) => ({ stratum, length: { min: 1, max: 1 } })),
    });
  }
  return id;
}

/** Floors `d1`, `d2` (forked) and `d3`. */
export const ONE_FORK = testDungeon('dungeon.test_one_fork', [UPPER, MIDDLE, LOWER]);
/** Floors `d1` to `d5`: `d2` and `d4` forked, and `d3` is both a rejoin and a fork floor. */
export const TWO_FORKS = testDungeon('dungeon.test_two_forks', [UPPER, MIDDLE, LOWER, KILNS, CATACOMBS]);

export const ONE_FORK_STRATA = { [MIDDLE]: WARREN };
export const TWO_FORK_STRATA = { [MIDDLE]: WARREN, [KILNS]: CISTERNS };

/** A floor with two stairs down, the usual stratum's on row 1 and the alternate's on row 3. */
export const FORK_MAP = ['############', '#<@@.....>.#', '#..........#', '#........>.#', '############'];
export const PLAIN_MAP = ['############', '#<@@.....>.#', '#..........#', '#..........#', '############'];
export const BOTTOM_MAP = ['############', '#<@@.......#', '#..........#', '#..........#', '############'];
export const USUAL_STAIRS = { x: 9, y: 1 };
export const ALTERNATE_STAIRS = { x: 9, y: 3 };
export const UP_STAIRS = { x: 1, y: 1 };

const member = (name: string) => ({ name, classId: 'class.vanguard', raceId: 'race.human', tactics: NEUTRAL_PICKS });

export function forkConfig(extra: Partial<RunConfig> = {}): RunConfig {
  return { party: [member('Mira'), member('Oren')], dungeonId: ONE_FORK, forks: ONE_FORK_STRATA, monsters: false, contracts: ['contract.recover_relic'], bonusSections: 'none', ...extra };
}

/** The one-fork dungeon with every floor drawn by hand. */
export function handBuilt(extra: Partial<RunConfig> = {}): RunConfig {
  return forkConfig({ floorTexts: [FORK_MAP, PLAIN_MAP, BOTTOM_MAP], floorTextsById: { d2b: PLAIN_MAP }, ...extra });
}

/** The two-fork dungeon with every floor drawn by hand. */
export function handBuiltTwice(extra: Partial<RunConfig> = {}): RunConfig {
  return forkConfig({
    dungeonId: TWO_FORKS,
    forks: TWO_FORK_STRATA,
    floorTexts: [FORK_MAP, PLAIN_MAP, FORK_MAP, PLAIN_MAP, BOTTOM_MAP],
    floorTextsById: { d2b: PLAIN_MAP, d4b: PLAIN_MAP },
    ...extra,
  });
}

export const start = (config: RunConfig, seed = 1): RunState => createRun(config, seed);
export const hero = (state: RunState, i: number): AiActor => getEntity(state, state.party[i] as EntityId) as AiActor;
export const ofType = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

/** Steps until `done` or the run ends, checking every invariant on the way, and returns every event. */
export function play(state: RunState, done: (state: RunState, events: readonly SimEvent[]) => boolean, limit = 2000): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < limit; i++) {
    const next = step(state, []);
    events.push(...next);
    const problems = checkInvariants(state);
    if (problems.length > 0) throw new Error(`step ${i}: ${problems.join('; ')}`);
    if (done(state, next)) return events;
  }
  throw new Error(`not reached in ${limit} steps (turn ${state.turn}, party on ${state.party.map((id) => getEntity(state, id).floor).join()})`);
}

export const ended = (_: RunState, events: readonly SimEvent[]) => events.some((e) => e.type === 'runEnded');

/** The floors one member walked, in order, from its floor changes. */
export const floorsWalked = (events: readonly SimEvent[], actor: EntityId): FloorId[] =>
  ofType(events, 'tookStairs')
    .filter((e) => e.actor === actor)
    .map((e) => e.to);

/** Puts a member on a tile of a floor already built, and lets the party see from there. */
export function place(state: RunState, i: number, floor: FloorId, pos: { x: number; y: number }): AiActor {
  const actor = hero(state, i);
  moveEntity(state, actor.id, floor, pos);
  perceiveParty(state);
  return actor;
}

/** Takes control of member `i`. */
export function possess(state: RunState, i: number): AiActor {
  const actor = hero(state, i);
  step(state, [{ type: 'possess', actor: actor.id }]);
  return actor;
}

export const takeStairs = (state: RunState, actor: AiActor, dir: 'up' | 'down'): SimEvent[] =>
  step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'stairs', dir } }]);
