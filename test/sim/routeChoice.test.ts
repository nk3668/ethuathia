/**
 * The choice at a route fork (ETH-298): the preference, else the lead's stance, from what the signs
 * say and nothing else, on hand-built maps with the two route types set.
 */
import { describe, expect, it } from 'vitest';
import { ROUTE_TYPES, routeRuleText, STRATA } from '../../src/content';
import type { RoutePreference } from '../../src/content';
import { checkInvariants, createRun, deserialize, ensureFloor, knownStairs, routeFloorId, serialize, snapshot, STATE_VERSION, stateHash, step } from '../../src/sim';
import type { RunConfig, RunState, SimEvent, TacticPicks } from '../../src/sim';
import { plannedBranch, plannedRoute } from '../../src/sim/floors/routeChoice';
import { mapFloor } from '../../src/sim/floors/mapReveal';
import { revealStairsDown } from '../../src/sim/floors/revealStairs';
import { getMemory } from '../../src/sim/perception';
import { FLOORS_LOG_TEXT } from '../../src/ui/shell/logText/floors';
import { ALTERNATE_STAIRS, ended, floorsWalked, handBuilt, hero, ofType, place, play, possess, start, takeStairs, USUAL_STAIRS, WARREN, MIDDLE } from './forkSetup';

/** A fork floor whose stairs are behind a shut door, out of sight of the start. */
const HIDDEN_FORK = ['############', '#<@@..#..>.#', '#.....+....#', '#.....#..>.#', '############'];

const withStance = (stance: string, extra: Partial<RunConfig> = {}): RunConfig => handBuilt({ tactics: { stance }, ...extra });
const typed = (usual: string, alternate: string): [string, string] => [`route.${usual}`, `route.${alternate}`];
const TYPES = ['quiet', 'laden', 'blooded', 'wakeful', 'provisioned'] as const;
const PAIRS = TYPES.flatMap((a) => TYPES.filter((b) => b !== a).map((b) => [a, b] as const));
const name = (type: string) => `the ${ROUTE_TYPES.get(`route.${type}`).name}`;

const logLine = (event: SimEvent): string => {
  const text = (FLOORS_LOG_TEXT as Record<string, { text: (e: SimEvent, n: () => string) => unknown }>)[event.type];
  const said = text?.text(event, () => 'Mira');
  return (Array.isArray(said) ? said : [said]).map((part) => (typeof part === 'string' ? part : (part as { label: string }).label)).join('');
};
const traces = (state: RunState): string[] => state.party.map((id) => hero(state, state.party.indexOf(id)).ai.memory.intent?.detail ?? '');

describe('what each stance takes', () => {
  // The design page's table: first choice, second choice, else the usual stratum.
  const TABLE = [
    { stance: 'tactic.steady', label: 'Steady', wanted: [] as string[] },
    { stance: 'tactic.cautious', label: 'Cautious', wanted: ['quiet', 'provisioned'] },
    { stance: 'tactic.delve', label: 'Delve', wanted: ['quiet'] },
    { stance: 'tactic.plunder', label: 'Plunder', wanted: ['laden', 'wakeful'] },
    { stance: 'tactic.reckless', label: 'Reckless', wanted: ['blooded', 'wakeful'] },
  ];

  it.each(TABLE)('$label, over every pair of route types', ({ stance, label, wanted }) => {
    for (const [usual, alternate] of PAIRS) {
      const state = start(withStance(stance, { forkRouteTypes: typed(usual, alternate) }));
      const type = wanted.find((t) => t === usual || t === alternate);
      const expected =
        type === undefined
          ? { route: 'usual', reason: `${label} takes the usual stratum` }
          : { route: type === usual ? 'usual' : 'alternate', reason: `${label} prefers ${name(type)}` };
      expect(plannedRoute(state, 'd1'), `${usual}/${alternate}`).toEqual(expected);
      expect(plannedBranch(state, 'd1'), `${usual}/${alternate}`).toBe(expected.route);
    }
  });

  it('gives Fall back no reason, and it never takes the party down', () => {
    const state = start(withStance('tactic.fall_back', { forkRouteTypes: typed('quiet', 'laden') }));
    expect(plannedRoute(state, 'd1')).toEqual({ route: 'usual' });
    const events = play(state, ended);
    expect(ofType(events, 'routeChosen')).toEqual([]);
    expect(state.dungeon.routes).toBeUndefined();
  });

  it('states each stance’s row for the Codex', () => {
    expect(routeRuleText('tactic.steady')).toBe('Takes the usual stratum.');
    expect(routeRuleText('tactic.cautious')).toBe('Takes the Quiet Way, else the Provisioned Way, else the usual stratum.');
    expect(routeRuleText('tactic.delve')).toBe('Takes the Quiet Way, else the usual stratum.');
    expect(routeRuleText('tactic.plunder')).toBe('Takes the Laden Way, else the Wakeful Way, else the usual stratum.');
    expect(routeRuleText('tactic.reckless')).toBe('Takes the Blooded Way, else the Wakeful Way, else the usual stratum.');
    expect(routeRuleText('tactic.fall_back')).toBe('Never goes down at a fork.');
  });
});

describe('the route preference', () => {
  const planned = (preference: RoutePreference, types: [string, string], stance = 'tactic.plunder') =>
    plannedRoute(start(withStance(stance, { routePreference: preference, forkRouteTypes: types })), 'd1');

  it('outranks the stance', () => {
    const types = typed('quiet', 'laden');
    expect(planned('stance', types)).toEqual({ route: 'alternate', reason: 'Plunder prefers the Laden Way' });
    expect(planned('usual', types)).toEqual({ route: 'usual', reason: 'Route preference: always the usual stratum' });
    expect(planned('alternate', types, 'tactic.delve')).toEqual({ route: 'alternate', reason: 'Route preference: always the other stratum' });
    expect(planned('route.quiet', types)).toEqual({ route: 'usual', reason: 'Route preference: the Quiet Way' });
    expect(planned('route.laden', types, 'tactic.delve')).toEqual({ route: 'alternate', reason: 'Route preference: the Laden Way' });
  });

  it('leaves a favored type that isn’t offered to the stance', () => {
    expect(planned('route.quiet', typed('blooded', 'wakeful'), 'tactic.steady')).toEqual({
      route: 'usual',
      reason: 'Route preference: the Quiet Way isn’t offered, so Steady takes the usual stratum',
    });
    expect(planned('route.quiet', typed('blooded', 'laden'))).toEqual({
      route: 'alternate',
      reason: 'Route preference: the Quiet Way isn’t offered, so Plunder prefers the Laden Way',
    });
    expect(planned('route.quiet', typed('blooded', 'laden'), 'tactic.fall_back')).toEqual({ route: 'usual' });
  });

  it('is refused when it names nothing', () => {
    for (const bad of ['left', 'route.nowhere', 'alternative']) expect(() => createRun(handBuilt({ routePreference: bad as never }), 1)).toThrow(/routePreference/);
  });

  it('takes two different routes on one seed, and the same one again', () => {
    const run = (routePreference: RoutePreference) => {
      const state = start(handBuilt({ routePreference, forkRouteTypes: typed('quiet', 'laden') }), 9);
      const events = play(state, ended);
      return { floors: floorsWalked(events, state.party[0] as number), hash: stateHash(state) };
    };
    const quiet = run('route.quiet');
    const laden = run('route.laden');
    expect(quiet.floors[0]).toBe('d2');
    expect(laden.floors[0]).toBe('d2b');
    expect(run('route.laden')).toEqual(laden);
  });
});

describe('before the signs are read', () => {
  const hidden = (routePreference: RoutePreference) =>
    start(handBuilt({ routePreference, forkRouteTypes: typed('quiet', 'laden'), floorTexts: [HIDDEN_FORK, ...(handBuilt().floorTexts ?? []).slice(1)] }));

  it('plans on the usual stairs whatever the preference, and gives no reason', () => {
    for (const preference of ['alternate', 'route.laden'] as const) {
      const state = hidden(preference);
      expect(plannedRoute(state, 'd1')).toEqual({ route: 'usual' });
      // A survey's map shows the usual staircase, and is not a sign.
      mapFloor(state, 'd1');
      expect(knownStairs(state, 'd1', 'down')).toEqual(USUAL_STAIRS);
      expect(plannedRoute(state, 'd1')).toEqual({ route: 'usual' });
    }
  });

  it('reads them from stairs a talent marks as seen, such as Lay of the Land', () => {
    const state = hidden('route.laden');
    revealStairsDown(state, 'd1');
    expect(plannedRoute(state, 'd1')).toEqual({ route: 'alternate', reason: 'Route preference: the Laden Way' });
    expect(knownStairs(state, 'd1', 'down')).toEqual(ALTERNATE_STAIRS);
  });

  it('changes its mind once a staircase is seen, and goes where it wants', () => {
    const state = hidden('alternate');
    place(state, 0, 'd1', { x: 8, y: 1 });
    expect(plannedRoute(state, 'd1')).toEqual({ route: 'alternate', reason: 'Route preference: always the other stratum' });
    const events = play(state, ended);
    expect(floorsWalked(events, state.party[0] as number)[0]).toBe('d2b');
  });
});

describe('the lead', () => {
  const mixed = () => {
    const state = start(handBuilt({ forkRouteTypes: typed('quiet', 'laden') }));
    hero(state, 0).ai.tactics = { ...(hero(state, 0).ai.tactics as TacticPicks), stance: 'tactic.delve' };
    hero(state, 1).ai.tactics = { ...(hero(state, 1).ai.tactics as TacticPicks), stance: 'tactic.plunder' };
    return state;
  };

  it('is the first living member on the fork floor, else the first living one', () => {
    const state = mixed();
    expect(plannedBranch(state, 'd1')).toBe('usual');
    hero(state, 0).actor.hp = 0;
    expect(plannedBranch(state, 'd1')).toBe('alternate');

    const split = mixed();
    ensureFloor(split, 'd3');
    hero(split, 0).floor = 'd3';
    expect(plannedBranch(split, 'd1')).toBe('alternate');
    // Nobody on the fork floor: the first living member decides again.
    hero(split, 1).floor = 'd3';
    expect(plannedBranch(split, 'd1')).toBe('usual');
  });

  it('can change stance until someone goes down, and not after', () => {
    const state = mixed();
    step(state, [{ type: 'setTactics', stance: 'tactic.plunder' }]);
    expect(plannedBranch(state, 'd1')).toBe('alternate');
    play(state, (s) => s.dungeon.routes !== undefined);
    step(state, [{ type: 'setTactics', stance: 'tactic.delve' }]);
    expect(routeFloorId(state, 2)).toBe('d2b');
    expect(state.dungeon.routes).toEqual({ d1: 'alternate' });
    play(state, ended);
    expect(Object.keys(state.floors)).not.toContain('d2');
  });
});

describe('Fall back after the choice', () => {
  it('leaves the route as it was taken', () => {
    const state = start(handBuilt({ routePreference: 'alternate' }));
    play(state, (s) => s.dungeon.routes !== undefined);
    step(state, [{ type: 'setTactics', stance: 'tactic.fall_back' }]);
    play(state, ended);
    expect(state.dungeon.routes).toEqual({ d1: 'alternate' });
    expect(state.floors.d2).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('the trace and the log', () => {
  const plunder = () => start(withStance('tactic.plunder', { forkRouteTypes: typed('quiet', 'laden') }));

  it('give the reason on the way and when the route is settled', () => {
    const state = plunder();
    step(state, []);
    expect(traces(state).some((d) => /heading for the stairs down, \d+ turns? away \(Plunder prefers the Laden Way\)/.test(d))).toBe(true);
    const events = play(state, (s) => s.dungeon.routes !== undefined);
    const chosen = ofType(events, 'routeChosen');
    expect(chosen).toEqual([expect.objectContaining({ floor: 'd1', stratum: WARREN, reason: 'Plunder prefers the Laden Way' })]);
    expect(logLine(chosen[0] as SimEvent)).toBe(`The party takes the stairs to ${STRATA.get(WARREN).name}. Plunder prefers the Laden Way.`);
  });

  it('name whoever takes the stairs the party hadn’t planned on', () => {
    const state = plunder();
    const lead = possess(state, 0);
    place(state, 0, 'd1', USUAL_STAIRS);
    const chosen = ofType(takeStairs(state, lead, 'down'), 'routeChosen');
    expect(chosen).toHaveLength(1);
    expect(chosen[0]).not.toHaveProperty('reason');
    expect(logLine(chosen[0] as SimEvent)).toBe(`Mira leads the party down to ${STRATA.get(MIDDLE).name}.`);
  });

  it('say the party’s plan when a possessed member takes the planned stairs', () => {
    const state = plunder();
    const lead = possess(state, 0);
    place(state, 0, 'd1', ALTERNATE_STAIRS);
    expect(ofType(takeStairs(state, lead, 'down'), 'routeChosen')[0]?.reason).toBe('Plunder prefers the Laden Way');
  });

  it('give nothing of the depth or a stratum’s length', () => {
    const floorTexts = [HIDDEN_FORK, ...(handBuilt().floorTexts ?? []).slice(1)];
    // Under Delve the party walks to stairs known from a survey's map, so it sets out with the signs unread.
    const mapped = () => {
      const state = start(withStance('tactic.delve', { routePreference: 'alternate', forkRouteTypes: typed('quiet', 'laden'), floorTexts }));
      mapFloor(state, 'd1');
      return state;
    };
    const unread = mapped();
    step(unread, []);
    expect(plannedRoute(unread, 'd1')).toEqual({ route: 'usual' });
    expect(traces(unread).some((d) => d.includes('stairs down'))).toBe(true);

    for (const state of [mapped(), plunder()]) {
      const seen: string[] = [];
      const events = play(state, (s) => (seen.push(...traces(s)), s.dungeon.routes !== undefined));
      const onTheWay = seen.filter((d) => d.includes('stairs down'));
      expect(onTheWay.length).toBeGreaterThan(0);
      // The turns to walk, the share explored and the next floor's number are all a trace on the way may count.
      for (const detail of onTheWay) expect(detail.replace(/\d+ turns? away|\d+% explored|to floor 2/g, '')).not.toMatch(/\d|d2b|alternate|floors long/);
      expect(ofType(events, 'routeChosen').map(logLine).join(' ')).not.toMatch(/\d|d2b|alternate|floors long/);
      // Once the run is over, no snapshot names the branch floor either.
      play(state, ended);
      expect(JSON.stringify(snapshot(state))).not.toContain('d2b');
    }
  });
});

describe('saving', () => {
  it('carries on the same after a save taken on the way to the stairs', () => {
    const config = withStance('tactic.plunder', { forkRouteTypes: typed('quiet', 'laden') });
    const state = start(config, 4);
    step(state, []);
    const loaded = deserialize(serialize(state));
    play(state, ended);
    play(loaded, ended);
    expect(stateHash(loaded)).toBe(stateHash(state));
    expect(checkInvariants(loaded)).toEqual([]);
  });

  it.each([
    { old: 'alternate', preference: 'alternate' },
    { old: 'usual', preference: 'usual' },
    { old: undefined, preference: undefined },
  ])('turns version 63’s forkRoute ($old) into the preference', ({ old, preference }) => {
    const state = start(handBuilt());
    const saved = JSON.parse(serialize(state)) as { version: number; config: Record<string, unknown> };
    saved.version = 63;
    if (old !== undefined) saved.config.forkRoute = old;
    const loaded = deserialize(JSON.stringify(saved));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(loaded.config.routePreference).toBe(preference);
    expect(loaded.config).not.toHaveProperty('forkRoute');
    expect(Object.keys(getMemory(loaded, 'd1').features).length).toBeGreaterThan(0);
  });
});
