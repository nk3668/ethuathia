/**
 * Playing a route fork (ETH-297) on hand-built dungeons: both routes down and back, the choice and
 * the collapse with the party split, turning back, and a save taken along the way.
 */
import { describe, expect, it } from 'vitest';
import { FEATURE_COLLAPSED_STAIRS } from '../../src/content';
import { checkInvariants, deserialize, ensureFloor, knownStairs, mapNextFloor, routeFloorId, serialize, snapshot, STATE_VERSION, stateHash, step, validateAction } from '../../src/sim';
import type { RunState, SimEvent } from '../../src/sim';
import { revealStairsDown } from '../../src/sim/floors/revealStairs';
import {
  ALTERNATE_STAIRS,
  ended,
  floorsWalked,
  handBuilt,
  handBuiltTwice,
  hero,
  ofType,
  place,
  play,
  possess,
  start,
  takeStairs,
  UP_STAIRS,
  USUAL_STAIRS,
} from './forkSetup';

const featureDefAt = (state: RunState, floor: string, pos: { x: number; y: number }) =>
  state.floors[floor]?.entities.map((id) => state.entities[id]).find((e) => e?.feature !== undefined && e.pos.x === pos.x && e.pos.y === pos.y)?.def;

const onFloor = (floor: string) => (state: RunState) => state.party.every((id) => state.entities[id]?.floor === floor);

describe('a round trip on each route', () => {
  for (const [route, branch] of [
    ['usual', 'd2'],
    ['alternate', 'd2b'],
  ] as const) {
    it(`goes down the ${route} branch and climbs home the same way`, () => {
      const state = start(handBuilt({ routePreference: route }));
      const events = play(state, ended);
      for (const id of state.party) expect(floorsWalked(events, id)).toEqual([branch, 'd3', branch, 'd1']);
      expect(state.dungeon.routes).toEqual({ d1: route });
      expect(Object.keys(state.floors).sort()).toEqual(['d1', branch, 'd3'].sort());
      expect(ofType(events, 'stairsCollapsed')).toEqual([expect.objectContaining({ floor: 'd1', pos: route === 'usual' ? ALTERNATE_STAIRS : USUAL_STAIRS })]);
      expect(ofType(events, 'runEnded')[0]?.outcome).toBe('victory');
    });
  }

  it('takes two forks, one choice each, on a floor that both rejoins and forks', () => {
    const state = start(handBuiltTwice({ routePreference: 'alternate' }));
    const events = play(state, ended);
    for (const id of state.party) expect(floorsWalked(events, id)).toEqual(['d2b', 'd3', 'd4b', 'd5', 'd4b', 'd3', 'd2b', 'd1']);
    expect(state.dungeon.routes).toEqual({ d1: 'alternate', d3: 'alternate' });
    expect(ofType(events, 'stairsCollapsed').map((e) => e.floor)).toEqual(['d1', 'd3']);
  });
});

describe('the choice', () => {
  it('lets a possessed member take the other staircase, and everyone follows', () => {
    const state = start(handBuilt());
    const lead = possess(state, 0);
    place(state, 0, 'd1', ALTERNATE_STAIRS);
    const events = takeStairs(state, lead, 'down');
    expect(lead.floor).toBe('d2b');
    expect(state.dungeon.routes).toEqual({ d1: 'alternate' });
    expect(featureDefAt(state, 'd1', USUAL_STAIRS)).toBe(FEATURE_COLLAPSED_STAIRS.id);
    expect(ofType(events, 'stairsCollapsed')).toHaveLength(1);
    step(state, [{ type: 'release', actor: lead.id }]);
    play(state, (s) => hero(s, 1).floor === 'd2b');
    expect(state.floors.d2).toBeUndefined();
  });

  it('collapses the stairs under a member without harm, and refuses their order to take them', () => {
    const state = start(handBuilt());
    const lead = possess(state, 0);
    const other = place(state, 1, 'd1', ALTERNATE_STAIRS);
    const hp = other.actor.hp;
    place(state, 0, 'd1', USUAL_STAIRS);
    expect(validateAction(state, other, { id: 'stairs', dir: 'down' })).toBeNull();
    takeStairs(state, lead, 'down');
    expect(other.actor.hp).toBe(hp);
    // Back onto the rubble, wherever their own turn took them.
    place(state, 1, 'd1', ALTERNATE_STAIRS);
    expect(validateAction(state, other, { id: 'stairs', dir: 'down' })).toBe('These stairs have collapsed');
    const events = step(state, [{ type: 'playerAction', actor: other.id, action: { id: 'stairs', dir: 'down' } }]);
    expect(other.floor).toBe('d1');
    expect(events.some((e) => e.type === 'stairsCollapsed')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('carries on for a member standing beside the other staircase', () => {
    const state = start(handBuilt());
    const lead = possess(state, 0);
    place(state, 1, 'd1', { x: ALTERNATE_STAIRS.x - 1, y: ALTERNATE_STAIRS.y });
    place(state, 0, 'd1', USUAL_STAIRS);
    takeStairs(state, lead, 'down');
    step(state, [{ type: 'release', actor: lead.id }]);
    play(state, (s) => hero(s, 1).floor === 'd2');
    expect(state.floors.d2b).toBeUndefined();
  });

  it('keeps a member who is a floor above on the branch taken', () => {
    const state = start(handBuiltTwice());
    play(state, onFloor('d2'));
    const lead = possess(state, 0);
    ensureFloor(state, 'd3');
    place(state, 0, 'd3', ALTERNATE_STAIRS);
    takeStairs(state, lead, 'down');
    expect(state.dungeon.routes).toEqual({ d1: 'usual', d3: 'alternate' });
    expect(hero(state, 1).floor).toBe('d2');
    step(state, [{ type: 'release', actor: lead.id }]);
    play(state, (s) => hero(s, 1).floor === 'd4b');
    expect(state.floors.d4).toBeUndefined();
  });

  it('never takes the party down the other staircase just because it is the only one known', () => {
    const state = start(handBuilt({ floorTexts: [['############', '#<@@.....>#.', '#........###', '#........>.#', '############'].map((r) => r.slice(0, 11) + '#')] }));
    const memory = state.memory.d1 as RunState['memory'][string];
    const { width } = memory.terrain;
    const planned = USUAL_STAIRS.y * width + USUAL_STAIRS.x;
    Reflect.deleteProperty(memory.features, planned);
    memory.terrain.cells[planned] = 0;
    expect(Object.values(memory.features).some((f) => f.feature.kind === 'stairs' && f.feature.dir === 'down')).toBe(true);
    expect(knownStairs(state, 'd1', 'down')).toBeNull();
    state.config.routePreference = 'alternate';
    expect(knownStairs(state, 'd1', 'down')).toEqual(ALTERNATE_STAIRS);
  });
});

describe('turning back', () => {
  it('on the fork floor before the choice goes up, and records none', () => {
    const state = start(handBuiltTwice());
    play(state, onFloor('d3'));
    const events = [...step(state, [{ type: 'retreat' }]), ...play(state, ended)];
    expect(floorsWalked(events, state.party[0] as number)).toEqual(['d2', 'd1']);
    expect(state.dungeon.routes).toEqual({ d1: 'usual' });
    expect(state.floors.d4).toBeUndefined();
    expect(state.floors.d4b).toBeUndefined();
  });

  it('inside a branch, and on the fork floor afterwards, climbs out with the other stairs still collapsed', () => {
    const state = start(handBuilt({ routePreference: 'alternate' }));
    play(state, onFloor('d2b'));
    const events = [...step(state, [{ type: 'retreat' }]), ...play(state, ended)];
    expect(floorsWalked(events, state.party[0] as number)).toEqual(['d1']);
    expect(featureDefAt(state, 'd1', USUAL_STAIRS)).toBe(FEATURE_COLLAPSED_STAIRS.id);
  });
});

describe('what the party knows', () => {
  it('shows nothing of where either staircase leads beyond its sign, before or after the choice', () => {
    const state = start(handBuilt());
    const events: SimEvent[] = [];
    const clean = () => {
      const view = snapshot(state);
      expect(view.floor.features.filter((f) => f.feature.kind === 'stairs').some((f) => 'to' in f.feature)).toBe(false);
      // The signs name both strata by design (ETH-413), so they and the fork view built from them (ETH-418) are set aside: nothing else may.
      const features = view.floor.features.map((f) => ({ ...f, sign: undefined }));
      const rest = events.filter((e) => e.type !== 'forkSignsRead');
      expect(JSON.stringify([{ ...view, floor: { ...view.floor, features, fork: undefined } }, rest])).not.toMatch(/d2b|alternate|mycelial|Warren/i);
    };
    clean();
    expect(snapshot(state).floor.features.filter((f) => f.def === 'feature.stairs_down')).toHaveLength(2);
    events.push(...play(state, onFloor('d2')));
    clean();
  });

  it('shows both staircases to Lay of the Land, only while the choice is open', () => {
    const fresh = start(handBuilt());
    const forget = (state: RunState) => {
      const memory = state.memory.d1 as RunState['memory'][string];
      for (const p of [USUAL_STAIRS, ALTERNATE_STAIRS]) {
        const i = p.y * memory.terrain.width + p.x;
        Reflect.deleteProperty(memory.features, i);
        memory.terrain.cells[i] = 0;
      }
    };
    forget(fresh);
    expect(revealStairsDown(fresh, 'd1')).toEqual(USUAL_STAIRS);
    expect(Object.values(fresh.memory.d1?.features ?? {}).filter((f) => f.def === 'feature.stairs_down')).toHaveLength(2);

    const chosen = start(handBuilt());
    play(chosen, onFloor('d2'));
    forget(chosen);
    expect(revealStairsDown(chosen, 'd1')).toEqual(USUAL_STAIRS);
    expect(Object.values(chosen.memory.d1?.features ?? {}).filter((f) => f.def === 'feature.stairs_down')).toHaveLength(1);
  });

  it('charts a fork floor’s notes once, and drops the branch not taken at the choice', () => {
    const state = start(handBuilt());
    const events: SimEvent[] = [];
    mapNextFloor(state, 'd1', state.party[0] as number, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    expect(events).toEqual([{ type: 'floorCharted', turn: 0, actor: state.party[0], floor: 'd2', depth: 2 }]);
    expect(state.domains.floors.mapPending).toEqual(['d2', 'd2b']);
    const lead = possess(state, 0);
    place(state, 0, 'd1', ALTERNATE_STAIRS);
    const taken = takeStairs(state, lead, 'down');
    expect(ofType(taken, 'floorMapped').map((e) => e.floor)).toEqual(['d2b']);
    expect(state.domains.floors.mapPending).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('charts only the branch taken once the choice is made', () => {
    const state = start(handBuilt({ routePreference: 'alternate' }));
    play(state, onFloor('d2b'));
    const events: SimEvent[] = [];
    mapNextFloor(state, 'd1', state.party[0] as number, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    expect(ofType(events, 'floorCharted').map((e) => e.floor)).toEqual(['d2b']);
    expect(state.domains.floors.mapPending).toBeUndefined();
  });

  it('turns the remembered and surveyed copies of the other staircase to rubble', () => {
    const state = start(handBuilt());
    const memory = state.memory.d1 as RunState['memory'][string];
    const i = ALTERNATE_STAIRS.y * memory.terrain.width + ALTERNATE_STAIRS.x;
    memory.mapped = { terrain: structuredClone(memory.terrain), features: { [i]: structuredClone(memory.features[i] as never) } };
    const lead = possess(state, 0);
    place(state, 0, 'd1', USUAL_STAIRS);
    takeStairs(state, lead, 'down');
    expect(memory.features[i]).toEqual({ def: FEATURE_COLLAPSED_STAIRS.id, feature: { kind: 'scenery' } });
    expect(memory.mapped.features[i]).toEqual({ def: FEATURE_COLLAPSED_STAIRS.id, feature: { kind: 'scenery' } });
  });
});

describe('saving along the way', () => {
  it('carries on exactly from before the choice, inside a branch and after the rejoin', () => {
    const state = start(handBuiltTwice({ routePreference: 'alternate' }));
    const stops: ((s: RunState) => boolean)[] = [() => true, onFloor('d2b'), onFloor('d3'), onFloor('d5')];
    for (const stop of stops) {
      if (!stop(state)) play(state, stop);
      const twin = deserialize(serialize(state));
      for (let i = 0; i < 4; i++) expect(step(twin, [])).toEqual(step(state, []));
      expect(stateHash(twin)).toBe(stateHash(state));
    }
  });

  it('gives the same run from the same seed and choices', () => {
    const run = () => {
      const state = start(handBuilt({ routePreference: 'alternate' }), 7);
      play(state, ended);
      return stateHash(state);
    };
    expect(run()).toBe(run());
  });

  it('loads a run saved at version 62 with its straight line', () => {
    const straight = handBuilt({ forks: {} });
    const state = start(straight);
    const old = JSON.parse(serialize(state)) as { version: number };
    old.version = 62;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(loaded.version).toBe(STATE_VERSION);
    expect(Object.keys(loaded.dungeon.nodes)).toEqual(['d1', 'd2', 'd3']);
    expect(loaded.dungeon.routes).toBeUndefined();
    expect(routeFloorId(loaded, 2)).toBe('d2');
    play(loaded, onFloor('d2'));
    expect(loaded.dungeon.routes).toBeUndefined();
  });

  it('climbs back from the rejoin floor to the branch taken, past the rubble', () => {
    const state = start(handBuilt({ routePreference: 'alternate' }));
    play(state, onFloor('d3'));
    const rubble = Object.values(state.entities).filter((e) => e.floor === 'd3' && e.def === FEATURE_COLLAPSED_STAIRS.id);
    expect(rubble).toHaveLength(1);
    const at = rubble[0]?.pos as { x: number; y: number };
    expect(Math.max(Math.abs(at.x - UP_STAIRS.x), Math.abs(at.y - UP_STAIRS.y))).toBeLessThanOrEqual(4);
    const lead = possess(state, 0);
    place(state, 0, 'd3', UP_STAIRS);
    takeStairs(state, lead, 'up');
    expect(lead.floor).toBe('d2b');
  });
});
