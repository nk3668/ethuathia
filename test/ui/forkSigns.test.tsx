// @vitest-environment jsdom
/**
 * The signs at a fork (ETH-413): when they are read, what they say before and after, and what the
 * log, the map tooltip, the top bar and the Codex tell, none of it by color alone.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DUNGEON_OLD_DELVE, DUNGEONS, ROUTE_TYPES } from '../../src/content';
import { Grid } from '../../src/core';
import { newProfile } from '../../src/meta';
import { getFloor, moveEntity, planFloor, snapshot, step } from '../../src/sim';
import type { RunState, SimEvent, Snapshot } from '../../src/sim';
import { FLOORS_DOMAIN } from '../../src/sim/floors';
import { EFFECT_REVEAL_STAIRS } from '../../src/sim/floors/revealStairs';
import { getMemory, perceive } from '../../src/sim/perception';
import { CODEX_RENDERERS } from '../../src/ui/codex/registry';
import { describeTile } from '../../src/ui/map/scene';
import { FLOORS_LOG_TEXT } from '../../src/ui/shell/logText/floors';
import { TopBar } from '../../src/ui/shell/TopBar';
import { useSimStore } from '../../src/ui/stores/simStore';
import { ALTERNATE_STAIRS, forkConfig, hero, handBuilt, ofType, possess, start, takeStairs, USUAL_STAIRS } from '../sim/forkSetup';

/** A fork floor whose stairs are behind a shut door, out of sight of the start. */
const HIDDEN_FORK = ['############', '#<@@..#..>.#', '#.....+....#', '#.....#..>.#', '############'];
const TYPES: [string, string] = ['route.quiet', 'route.laden'];

/** `v`, which the test needs to be there. */
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}
const hidden = (seed = 1) => start(handBuilt({ forkRouteTypes: TYPES, floorTexts: [HIDDEN_FORK, ...must(handBuilt().floorTexts).slice(1)] }), seed);
/** Puts member `i` past the door and lets them look, collecting the events. */
function look(state: RunState, i = 0): SimEvent[] {
  const events: SimEvent[] = [];
  const actor = hero(state, i);
  moveEntity(state, actor.id, 'd1', { x: 8, y: 2 + i });
  perceive(state, actor.id, (e) => events.push(e as SimEvent));
  return events;
}

const lines = (snap: Snapshot, pos: { x: number; y: number }) => must(describeTile(snap, pos)).things.slice(0, -1);
const logLine = (event: SimEvent): string => {
  const text = (FLOORS_LOG_TEXT as Record<string, { text: (e: SimEvent, n: () => string) => unknown }>)[event.type];
  const said = must(text).text(event, () => 'Mira');
  return (Array.isArray(said) ? said : [said]).map((part) => (typeof part === 'string' ? part : (part as { label: string }).label)).join('');
};

const SIGN = [
  'Stairs down: The Lampless Galleries',
  'Quiet Way',
  'Risk: A quarter fewer items on the floor',
  'Reward: A quarter fewer monsters',
  'Going down here collapses the stairs to The Mycelial Warren (Laden Way).',
];

describe('reading a sign', () => {
  it('reads both signs the first time either staircase is seen, once for the fork', () => {
    const state = hidden();
    expect(ofType(step(state, []), 'forkSignsRead')).toEqual([]);
    const events = ofType(look(state), 'forkSignsRead');
    expect(events).toHaveLength(1);
    expect(logLine(must(events[0]))).toBe(
      'Two stairs lead down. The signs read: The Lampless Galleries, by the Quiet Way, and The Mycelial Warren, by the Laden Way.',
    );
    expect(ofType(look(state), 'forkSignsRead')).toEqual([]);
    expect(ofType(look(state, 1), 'forkSignsRead')).toEqual([]);
  });

  it('reports the signs of stairs already in view when the run starts', () => {
    const state = start(handBuilt({ forkRouteTypes: TYPES }));
    expect(ofType(step(state, []), 'forkSignsRead')).toHaveLength(1);
  });

  it('counts stairs a talent marks as seen', () => {
    const state = hidden();
    const events: SimEvent[] = [];
    const actor = hero(state, 0);
    const run = () => EFFECT_REVEAL_STAIRS.run({ state, emit: (e: SimEvent) => events.push(e), source: 'talent.test' } as never, actor as never, {} as never);
    run();
    run();
    expect(ofType(events, 'forkSignsRead')).toHaveLength(1);
    expect(ofType(look(state), 'forkSignsRead')).toEqual([]);
  });

  it('says a staircase known from a map is not read yet, and reads it once either is seen', () => {
    const state = hidden();
    const floor = getFloor(state, 'd1');
    const memory = getMemory(state, 'd1');
    const plan = planFloor(state, 'd1');
    // As a survey's map would hold them (ETH-307): both staircases, on tiles nobody has seen.
    memory.mapped = {
      terrain: new Grid(floor.terrain.width, floor.terrain.height, 'u8', 1).toBuffer(),
      features: Object.fromEntries(
        plan.features.filter((f) => f.feature.kind === 'stairs').map((f) => [f.pos.y * floor.terrain.width + f.pos.x, { def: f.def, feature: f.feature }]),
      ),
    };
    for (const pos of [USUAL_STAIRS, ALTERNATE_STAIRS]) expect(lines(snapshot(state), pos)).toEqual(['Stairs down (sign not read yet)']);
    // One staircase seen reads both, the one still only on the map too.
    const i = USUAL_STAIRS.y * floor.terrain.width + USUAL_STAIRS.x;
    memory.terrain.cells[i] = 2;
    memory.features[i] = must(memory.mapped.features[i]);
    expect(lines(snapshot(state), ALTERNATE_STAIRS)[0]).toBe('Stairs down: The Mycelial Warren');
  });

  it('shows the whole sign on each staircase', () => {
    const state = hidden();
    look(state);
    expect(lines(snapshot(state), USUAL_STAIRS)).toEqual(SIGN);
    expect(lines(snapshot(state), ALTERNATE_STAIRS)).toEqual([
      'Stairs down: The Mycelial Warren',
      'Laden Way',
      'Risk: A quarter more monsters',
      'Reward: Half again as many items on the floor',
      'Going down here collapses the stairs to The Lampless Galleries (Quiet Way).',
    ]);
  });

  it('stops promising a collapse once the other staircase is rubble', () => {
    const state = start(handBuilt({ forkRouteTypes: TYPES }));
    const other = possess(state, 1);
    moveEntity(state, other.id, 'd1', USUAL_STAIRS);
    takeStairs(state, other, 'down');
    expect(getFloor(state, 'd1')).toBeDefined();
    expect(snapshot(state).floor.id).toBe('d1');
    expect(lines(snapshot(state), USUAL_STAIRS).filter((l) => !l.startsWith('Statuses'))).toEqual(SIGN.slice(0, 4));
    expect(lines(snapshot(state), ALTERNATE_STAIRS)).toEqual(['Collapsed stairs']);
  });

  it('gives nothing but the two strata and types: no length, depth or floor', () => {
    const state = start(forkConfig({ forkRouteTypes: TYPES }));
    const events = step(state, []);
    const actor = hero(state, 0);
    const stairs = planFloor(state, 'd1').features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'down');
    moveEntity(state, actor.id, 'd1', must(stairs).pos);
    perceive(state, actor.id, (e) => events.push(e as SimEvent));
    const [read] = ofType(events, 'forkSignsRead');
    expect(Object.keys(must(read)).sort()).toEqual(['actor', 'alternate', 'floor', 'pos', 'type', 'usual']);
    expect([Object.keys(must(read).usual), Object.keys(must(read).alternate)]).toEqual([['stratum', 'routeType'], ['stratum', 'routeType']]);
    for (const f of snapshot(state).floor.features.filter((f) => f.sign !== undefined)) {
      expect(Object.keys(f.feature)).not.toContain('to');
      expect(Object.keys(must(f.sign)).sort()).toEqual(['other', 'routeType', 'stratum']);
    }
  });
});

describe('on the branch', () => {
  /** A run that has just gone down the alternate branch of a generated fork. */
  function followed() {
    const state = start(forkConfig({ forkRouteTypes: TYPES, routePreference: 'alternate' }));
    step(state, []);
    const actor = possess(state, 0);
    const stairs = planFloor(state, 'd1').features.filter((f) => f.feature.kind === 'stairs' && f.feature.dir === 'down');
    const other = possess(state, 1);
    const target = stairs.find((f) => f.feature.kind === 'stairs' && f.feature.to === 'd2b');
    for (const who of [actor, other]) moveEntity(state, who.id, 'd1', must(target).pos);
    const events = [...takeStairs(state, actor, 'down'), ...takeStairs(state, other, 'down')];
    return { state, events };
  }

  it('logs the route the party follows, once', () => {
    const { events } = followed();
    const arrivals = ofType(events, 'routeFollowed');
    expect(arrivals.map(logLine)).toEqual(['The party follows the Laden Way.']);
  });

  it('gives the route type with its risk and reward in the floor tooltip', async () => {
    useSimStore.getState().reset();
    useSimStore.getState().receiveSnapshot(snapshot(followed().state));
    render(<TopBar narrow={false} drawerOpen={false} drawerId="d" onToggleDrawer={() => undefined} />);
    act(() => screen.getByText(/^Floor 2 /).focus());
    expect((await screen.findByRole('tooltip')).textContent).toContain('Laden Way. Risk: A quarter more monsters. Reward: Half again as many items on the floor.');
  });
});

describe('in the Codex', () => {
  const renderer = () => must(CODEX_RENDERERS.get('route type'));

  beforeEach(() => useSimStore.getState().reset());
  afterEach(cleanup);

  it('finds the two types a sign names, and not their strata', () => {
    const state = hidden();
    const [read] = ofType(look(state), 'forkSignsRead');
    const found = (FLOORS_DOMAIN.discoveries?.forkSignsRead as unknown as (e: SimEvent) => { id: string }[])(must(read));
    expect(found.map((f) => f.id)).toEqual(TYPES);
  });

  it('lists none while no dungeon forks, unless already found', () => {
    expect(DUNGEONS.get(DUNGEON_OLD_DELVE.id).strata?.some((s) => s.alternate !== undefined)).toBe(false);
    const profile = newProfile();
    const visible = () => ROUTE_TYPES.all().filter((def) => renderer().visible?.(def, profile)).map((d) => d.id);
    expect(visible()).toEqual([]);
    Object.assign(profile.codex.entries, { 'route.laden': ['seen'] });
    expect(visible()).toEqual(['route.laden']);
  });
});
