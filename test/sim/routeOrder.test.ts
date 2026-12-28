/**
 * The player's order at a route fork (ETH-418): what it outranks, when it is refused, what settles and spends it,
 * what is said about it and how it saves, on hand-built maps with the two route types set.
 */
import { describe, expect, it } from 'vitest';
import { STRATA } from '../../src/content';
import type { RoutePreference } from '../../src/content';
import { checkInvariants, deserialize, ensureFloor, knownStairs, serialize, snapshot, STATE_VERSION, stateHash, step } from '../../src/sim';
import type { Command, RunConfig, RunState, SimEvent, TacticPicks } from '../../src/sim';
import { applyCommand } from '../../src/sim/commands';
import { plannedBranch, plannedRoute } from '../../src/sim/floors/routeChoice';
import { FLOORS_LOG_TEXT } from '../../src/ui/shell/logText/floors';
import {
  ALTERNATE_STAIRS,
  CISTERNS,
  ended,
  floorsWalked,
  handBuilt,
  handBuiltTwice,
  hero,
  MIDDLE,
  ofType,
  place,
  play,
  possess,
  start,
  takeStairs,
  USUAL_STAIRS,
  WARREN,
} from './forkSetup';

const TYPES: [string, string] = ['route.quiet', 'route.laden'];
/** A fork floor whose stairs are behind a shut door, out of sight of the start. */
const HIDDEN_FORK = ['############', '#<@@..#..>.#', '#.....+....#', '#.....#..>.#', '############'];
/** The usual staircase in view, the alternate's behind a door. */
const HALF_HIDDEN_FORK = ['############', '#<@@.....>.#', '#####+######', '#........>.#', '############'];

const config = (extra: Partial<RunConfig> = {}): RunConfig => handBuilt({ forkRouteTypes: TYPES, ...extra });
const withFork = (map: string[]): RunConfig => config({ floorTexts: [map, ...(handBuilt().floorTexts ?? []).slice(1)] });
const order = (route: 'usual' | 'alternate' | null, floor = 'd1'): Command => ({ type: 'orderRoute', floor, route });

/** Applies `command` alone, with no time passing, and returns what it emitted. */
function apply(state: RunState, command: unknown): SimEvent[] {
  const events: SimEvent[] = [];
  applyCommand(state, command as Command, (event) => events.push({ ...event, turn: state.turn }));
  expect(checkInvariants(state)).toEqual([]);
  return events;
}

const logLine = (event: SimEvent): string => {
  const text = (FLOORS_LOG_TEXT as Record<string, { text: (e: SimEvent, n: () => string) => unknown }>)[event.type];
  const said = text?.text(event, () => 'Mira');
  return (Array.isArray(said) ? said : [said]).map((part) => (typeof part === 'string' ? part : (part as { label: string }).label)).join('');
};
const details = (state: RunState): string[] => state.party.map((_, i) => hero(state, i).ai.memory.intent?.detail ?? '');
const firstDown = (state: RunState, events: readonly SimEvent[]) => floorsWalked(events, state.party[0] as number)[0];

describe('an order', () => {
  const PREFERENCES: RoutePreference[] = ['stance', 'usual', 'alternate', 'route.quiet', 'route.laden'];
  const STANCES = ['tactic.steady', 'tactic.cautious', 'tactic.delve', 'tactic.plunder', 'tactic.reckless', 'tactic.fall_back'];

  it('outranks every preference and stance, through two changes, and gives way again when cancelled', () => {
    for (const routePreference of PREFERENCES) {
      for (const stance of STANCES) {
        const state = start(config({ routePreference, tactics: { stance } }));
        const without = plannedRoute(state, 'd1');
        const label = `${routePreference} under ${stance}`;
        for (const route of ['alternate', 'usual', 'alternate'] as const) {
          apply(state, order(route));
          expect(plannedRoute(state, 'd1'), label).toEqual({ route, reason: 'Your order', ordered: true });
          expect(plannedBranch(state, 'd1'), label).toBe(route);
          expect(knownStairs(state, 'd1', 'down'), label).toEqual(route === 'usual' ? USUAL_STAIRS : ALTERNATE_STAIRS);
        }
        apply(state, order(null));
        expect(plannedRoute(state, 'd1'), label).toEqual(without);
        expect(state.dungeon).not.toHaveProperty('routeOrders');
      }
    }
  });

  it('gives the same answer planned either way, with the signs read or not', () => {
    for (const map of [undefined, HIDDEN_FORK]) {
      for (const route of ['usual', 'alternate'] as const) {
        const state = start(map === undefined ? config() : withFork(map));
        // Set directly: the command refuses an order while the signs are unread.
        state.dungeon.routeOrders = { d1: route };
        expect(plannedBranch(state, 'd1')).toBe(plannedRoute(state, 'd1').route);
        expect(plannedBranch(state, 'd1')).toBe(map === undefined ? route : 'usual');
      }
    }
  });

  it('takes the party down the ordered staircase, and is spent', () => {
    for (const [route, to] of [['usual', 'd2'], ['alternate', 'd2b']] as const) {
      const state = start(config({ routePreference: route === 'usual' ? 'alternate' : 'usual' }));
      step(state, [order(route)]);
      const events = play(state, ended);
      expect(firstDown(state, events)).toBe(to);
      expect(state.dungeon.routes).toEqual({ d1: route });
      expect(state.dungeon).not.toHaveProperty('routeOrders');
    }
  });

  it('turns a party already waiting on the other stairs around', () => {
    const state = start(config());
    // The second member is still far off, so the first waits on the usual stairs.
    place(state, 0, 'd1', USUAL_STAIRS);
    step(state, []);
    expect(state.dungeon.routes).toBeUndefined();
    const events = step(state, [order('alternate')]);
    events.push(...play(state, ended));
    expect(firstDown(state, events)).toBe('d2b');
    expect(state.dungeon.routes).toEqual({ d1: 'alternate' });
  });

  it('can be given before the ordered staircase is found', () => {
    const state = start(withFork(HALF_HIDDEN_FORK));
    apply(state, order('alternate'));
    expect(knownStairs(state, 'd1', 'down')).toBeNull();
    const events = play(state, ended);
    expect(firstDown(state, events)).toBe('d2b');
  });

  it('changes nothing but the route', () => {
    // The same run as with the matching preference, apart from the reason each gives.
    const run = (extra: Partial<RunConfig>, commands: Command[]) => {
      const state = start(config(extra), 5);
      const events = step(state, commands);
      events.push(...play(state, ended));
      const acts = events.filter((e) => e.type !== 'routeOrdered' && e.type !== 'ruleFired' && e.type !== 'routeChosen');
      return { turn: state.turn, acts, floors: Object.keys(state.floors).sort() };
    };
    expect(run({}, [order('alternate')])).toEqual(run({ routePreference: 'alternate' }, []));
  });

  it('holds when the lead dies', () => {
    const state = start(config({ tactics: { stance: 'tactic.delve' } }));
    apply(state, order('alternate'));
    hero(state, 0).actor.hp = 0;
    expect(plannedRoute(state, 'd1')).toEqual({ route: 'alternate', reason: 'Your order', ordered: true });
  });

  it('holds with the party split over two floors', () => {
    const state = start(config());
    ensureFloor(state, 'd3');
    hero(state, 0).floor = 'd3';
    step(state, [order('alternate')]);
    expect(state.dungeon.routeOrders).toEqual({ d1: 'alternate' });
    expect(plannedBranch(state, 'd1')).toBe('alternate');
  });

  it('holds when the stance changes after it', () => {
    const state = start(config());
    step(state, [order('alternate')]);
    for (const i of [0, 1]) hero(state, i).ai.tactics = { ...(hero(state, i).ai.tactics as TacticPicks), stance: 'tactic.delve' };
    step(state, [{ type: 'setTactics', stance: 'tactic.delve' }]);
    expect(plannedBranch(state, 'd1')).toBe('alternate');
  });

  it('gives way to a possessed member who takes the other staircase', () => {
    const state = start(config());
    apply(state, order('alternate'));
    const lead = possess(state, 0);
    place(state, 0, 'd1', USUAL_STAIRS);
    const chosen = ofType(takeStairs(state, lead, 'down'), 'routeChosen');
    expect(chosen[0]).not.toHaveProperty('reason');
    expect(state.dungeon.routes).toEqual({ d1: 'usual' });
    expect(state.dungeon).not.toHaveProperty('routeOrders');
    expect(snapshot(state).floor).not.toHaveProperty('fork');
  });

  it('at one fork says nothing about the next', () => {
    const state = start(handBuiltTwice({ forkRouteTypes: TYPES }));
    step(state, [order('alternate')]);
    play(state, (s) => s.dungeon.routes?.d1 !== undefined);
    expect(state.dungeon).not.toHaveProperty('routeOrders');
    const events = play(state, ended);
    expect(floorsWalked(events, state.party[0] as number)).toContain('d4');
    expect(state.dungeon.routes).toEqual({ d1: 'alternate', d3: 'usual' });
    expect(ofType(events, 'routeChosen').find((e) => e.floor === 'd3')).toMatchObject({ stratum: expect.not.stringMatching(CISTERNS) });
  });

  it('is not part of the run’s set-up, so the next run starts without one', () => {
    const set = config();
    const before = structuredClone(set);
    const state = start(set);
    apply(state, order('alternate'));
    expect(state.config).toEqual(before);
    expect(start(state.config).dungeon).not.toHaveProperty('routeOrders');
  });
});

describe('a refused order', () => {
  const refused = (state: RunState, command: unknown, reason: string | RegExp) => {
    const before = stateHash(state);
    const events = apply(state, command);
    expect(events).toEqual([expect.objectContaining({ type: 'commandRejected', command: 'orderRoute', reason: expect.stringMatching(reason) })]);
    expect(stateHash(state)).toBe(before);
  };

  it('is for a floor with no fork', () => {
    const state = start(config());
    play(state, (s) => s.domains.floors.arrived.d2 !== undefined);
    refused(state, order('usual', 'd2'), 'Floor "d2" has no fork');
  });

  it('is for a floor nobody has reached, and doesn’t say whether it forks', () => {
    const state = start(handBuiltTwice({ forkRouteTypes: TYPES }));
    // `d2` has one way down and `d3` two.
    expect([state.dungeon.nodes.d2?.down.length, state.dungeon.nodes.d3?.down.length]).toEqual([1, 2]);
    const answer = (floor: string) => apply(state, order('usual', floor));
    expect(answer('d3')).toEqual(answer('d2'));
    for (const floor of ['d2', 'd3', 'd9', '__proto__', 'constructor']) refused(state, order('usual', floor), 'Nobody has reached that floor');
  });

  it('is for a fork whose stairs nobody has found', () => {
    const state = start(withFork(HIDDEN_FORK));
    refused(state, order('alternate'), 'Nobody has found the stairs down on that floor yet');
    refused(state, order(null), 'Nobody has found the stairs down on that floor yet');
  });

  it('is for stairs that have collapsed', () => {
    const state = start(config());
    play(state, (s) => s.dungeon.routes !== undefined);
    for (const route of ['usual', 'alternate', null] as const) refused(state, order(route), 'Those stairs have collapsed');
  });

  it('is for a party heading out', () => {
    const state = start(config());
    apply(state, order('alternate'));
    apply(state, { type: 'retreat' });
    for (const route of ['usual', null] as const) refused(state, order(route), 'The party is heading out');
  });

  it('is malformed', () => {
    const state = start(config());
    refused(state, { type: 'orderRoute', route: 'usual' }, /"floor"/);
    refused(state, { type: 'orderRoute', floor: 1, route: 'usual' }, /"floor"/);
    refused(state, { type: 'orderRoute', floor: 'd1' }, /"route"/);
    refused(state, { type: 'orderRoute', floor: 'd1', route: 'left' }, /"route"/);
    refused(state, { type: 'orderRoute', floor: 'd1', route: 'usual', actor: 1 }, /Unknown field "actor"/);
  });
});

describe('turning back with an order standing', () => {
  it('takes nobody down, and the run ends as a retreat would', () => {
    const state = start(config());
    step(state, [order('alternate')]);
    const events = step(state, [{ type: 'retreat' }]);
    expect(snapshot(state).floor).not.toHaveProperty('fork');
    const traced: string[] = [];
    events.push(...play(state, (s, now) => (traced.push(...details(s)), ended(s, now))));
    // The order is still stored, and nothing promises it.
    expect(traced.filter((d) => d.includes('Your order'))).toEqual([]);
    expect(ofType(events, 'ruleFired').filter((e) => e.detail.includes('Your order'))).toEqual([]);
    expect(ofType(events, 'tookStairs')).toEqual([]);
    expect(state.dungeon.routes).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('what is said about an order', () => {
  it('is a log line for the order and the cancel, and none for the order already standing', () => {
    const state = start(config());
    const given = apply(state, order('alternate'));
    expect(given.map(logLine)).toEqual([`You send the party to the stairs to ${STRATA.get(WARREN).name}.`]);
    expect(apply(state, order('alternate'))).toEqual([]);
    expect(apply(state, order(null)).map(logLine)).toEqual(['You leave the route to the party.']);
    expect(apply(state, order(null))).toEqual([]);
  });

  it('is the trace on the walk, and the reason when the route is settled', () => {
    const state = start(config({ routePreference: 'alternate' }));
    step(state, [order('usual')]);
    const walking = new RegExp(`heading for the stairs down, \\d+ turns? away \\(Your order: the stairs to ${STRATA.get(MIDDLE).name}\\)`);
    expect(details(state).some((d) => walking.test(d))).toBe(true);
    const chosen = ofType(play(state, (s) => s.dungeon.routes !== undefined), 'routeChosen');
    expect(chosen.map(logLine)).toEqual([`The party takes the stairs to ${STRATA.get(MIDDLE).name}. Your order.`]);
  });

  it('reaches the snapshot as the two signs and the order, and nothing about where they lead', () => {
    const state = start(config());
    expect(snapshot(state).floor.fork).toEqual({
      branches: [
        { stratum: MIDDLE, routeType: 'route.quiet' },
        { stratum: WARREN, routeType: 'route.laden' },
      ],
      order: null,
    });
    apply(state, order('alternate'));
    const { fork, features } = snapshot(state).floor;
    expect(fork?.order).toBe('alternate');
    expect(features.filter((f) => f.ordered).map((f) => f.pos)).toEqual([ALTERNATE_STAIRS]);
    expect(JSON.stringify(snapshot(state))).not.toContain('d2b');
  });

  it('is nothing at all while the signs are unread', () => {
    const state = start(withFork(HIDDEN_FORK));
    expect(snapshot(state).floor).not.toHaveProperty('fork');
    expect(JSON.stringify(snapshot(state))).not.toContain(WARREN);
  });
});

describe('saving an order', () => {
  it('carries on the same after a save with one pending', () => {
    const state = start(config(), 4);
    step(state, [order('alternate')]);
    const loaded = deserialize(serialize(state));
    expect(loaded.dungeon.routeOrders).toEqual({ d1: 'alternate' });
    expect(stateHash(loaded)).toBe(stateHash(state));
    expect(play(loaded, ended)).toEqual(play(state, ended));
    expect(stateHash(loaded)).toBe(stateHash(state));
  });

  it('keeps the pending order of a version 65 run (ETH-416)', () => {
    const state = start(config(), 4);
    step(state, [order('alternate')]);
    const saved = JSON.parse(serialize(state)) as { version: number };
    saved.version = 65;
    const loaded = deserialize(JSON.stringify(saved));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(loaded.dungeon.routeOrders).toEqual({ d1: 'alternate' });
    // The pre-ETH-141 relic still pays its legacy price. Nothing else changes.
    Object.assign(state.domains.run.trackers['track.contracts'] as object, { legacyRewards: true });
    expect(stateHash(loaded)).toBe(stateHash(state));
  });

  it('loads a version 64 run, which has none', () => {
    const saved = JSON.parse(serialize(start(config()))) as { version: number };
    saved.version = 64;
    const loaded = deserialize(JSON.stringify(saved));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(loaded.dungeon).not.toHaveProperty('routeOrders');
    apply(loaded, order('alternate'));
    expect(loaded.dungeon.routeOrders).toEqual({ d1: 'alternate' });
  });
});
