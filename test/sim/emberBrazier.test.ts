/** The Ever-Burning Brazier, Hearth-Kindled and what stays hidden until it is seen (ETH-311). */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  checkInvariants,
  deserialize,
  discoveriesOf,
  getFloor,
  getMemory,
  joinSection,
  moveEntity,
  serialize,
  snapshot,
  step,
  Terrain,
} from '../../src/sim';
import type { AiActor, RunState, SimEvent } from '../../src/sim';
import { floorIdAt } from '../../src/sim/floors/dungeon';
import { ensureFloor } from '../../src/sim';
import { statValue } from '../../src/sim/stats/getStat';
import { applyStatus, grantLastingShield } from '../../src/sim/stats/statuses';
import { atBrazier, BRAZIER, brazierOf, D1, EMBER, glassworksRun, member, ofType, onlyGlassworks } from './emberGlassworksSetup';

let seed = 0;

beforeAll(() => {
  onlyGlassworks();
  seed = glassworksRun().seed;
  vi.restoreAllMocks();
});
afterEach(() => vi.restoreAllMocks());

const run = (): RunState => {
  onlyGlassworks();
  return glassworksRun(undefined, seed);
};

const statuses = (actor: AiActor) => actor.stats?.statuses.map((s) => s.status) ?? [];
const quiet = () => undefined;

/** Member `i`, under the player's control, stokes the brazier. */
function stoke(state: RunState, i = 0): SimEvent[] {
  const actor = member(state, i);
  step(state, [{ type: 'possess', actor: actor.id }]);
  return step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'interact' } as never }]);
}

describe('the brazier', () => {
  it('clears harm, kindles everyone on the floor and then pays 7 Fragments', () => {
    const state = run();
    atBrazier(state);
    applyStatus(state, member(state, 1), 'status.queasy', 20, quiet, 1, false);
    applyStatus(state, member(state, 1), 'status.hearty', 80, quiet);
    grantLastingShield(state, member(state, 1), 'status.bell_ward', 5, quiet);
    const events = stoke(state);

    const at = (test: (e: SimEvent) => boolean) => events.findIndex(test);
    const cleared = at((e) => e.type === 'statusRemoved' && e.status === 'status.queasy');
    const kindled = at((e) => e.type === 'statusApplied' && e.status === 'status.hearth_kindled');
    const paid = at((e) => e.type === 'fragmentsAwarded');
    expect(kindled).toBeGreaterThanOrEqual(0);
    expect(cleared).toBeGreaterThanOrEqual(0);
    expect(cleared).toBeLessThan(kindled);
    expect(paid).toBeGreaterThan(kindled);
    expect(ofType(events, 'fragmentsAwarded')).toMatchObject([{ amount: 7, source: BRAZIER }]);
    for (let i = 0; i < state.party.length; i++) {
      const actor = member(state, i);
      expect(statuses(actor)).toContain('status.hearth_kindled');
      expect(statuses(actor)).not.toContain('status.queasy');
    }
    // It stands beside the meal and the Bell ward, replacing neither.
    expect(statuses(member(state, 1))).toEqual(expect.arrayContaining(['status.hearty', 'status.bell_ward', 'status.hearth_kindled']));
    expect(checkInvariants(state)).toEqual([]);
  });

  it('gives +2 Damage, +1 Accuracy, a faster step and +2 Sight for 150 turns, stairs included', () => {
    const state = run();
    atBrazier(state);
    const actor = member(state, 1);
    const stats = () => (['damage', 'accuracy', 'speed', 'sight'] as const).map((id) => statValue(state, actor, id));
    const [damage, accuracy, speed, sight] = stats() as [number, number, number, number];
    stoke(state);
    expect(stats()).toEqual([damage + 2, accuracy + 1, Math.round(speed * 1.15), sight + 2]);
    const left = actor.stats?.statuses.find((s) => s.status === 'status.hearth_kindled')?.remaining as number;
    expect(left).toBeGreaterThanOrEqual(149);
    expect(left).toBeLessThanOrEqual(150);
    ensureFloor(state, floorIdAt(2));
    const up = Object.values(state.entities).find((e) => e.floor === floorIdAt(2) && e.feature?.kind === 'stairs');
    moveEntity(state, actor.id, floorIdAt(2), up?.pos as { x: number; y: number });
    expect(statuses(actor)).toContain('status.hearth_kindled');
  });

  it('gives the fallen and those on another floor nothing', () => {
    const state = run();
    atBrazier(state);
    ensureFloor(state, floorIdAt(2));
    const up = Object.values(state.entities).find((e) => e.floor === floorIdAt(2) && e.feature?.kind === 'stairs');
    moveEntity(state, member(state, 1).id, floorIdAt(2), up?.pos as { x: number; y: number });
    member(state, 2).actor.hp = 0;
    stoke(state);
    expect(statuses(member(state, 0))).toContain('status.hearth_kindled');
    expect(statuses(member(state, 1))).not.toContain('status.hearth_kindled');
    expect(statuses(member(state, 2))).not.toContain('status.hearth_kindled');
  });

  it('gives its fire once, a reload included', () => {
    const state = run();
    atBrazier(state);
    expect(ofType(stoke(state), 'encounterUsed')).toHaveLength(1);
    const loaded = deserialize(serialize(state));
    const actor = member(loaded, 0);
    const events = step(loaded, [{ type: 'playerAction', actor: actor.id, action: { id: 'interact' } as never }]);
    expect(ofType(events, 'encounterUsed')).toEqual([]);
    expect(ofType(events, 'fragmentsAwarded')).toEqual([]);
  });
});

describe('what the party has not seen', () => {
  it('names no guard, vent or brazier before the gate is opened', () => {
    const state = run();
    const events: SimEvent[] = [];
    for (let i = 0; i < 5; i++) events.push(...step(state, []));
    // The section is joined, with its gate still unopened by anyone the party has watched.
    joinSection(state, D1);
    events.push(...step(state, []));
    const guards = Object.values(state.entities).filter((e) => e.monster?.overlay?.templates?.includes(EMBER));
    expect(guards.length).toBeGreaterThanOrEqual(5);
    const marks = events.flatMap(discoveriesOf).map((d) => d.id);
    for (const id of [EMBER, 'feature.ever_burning_brazier', 'terrain.fire_vent', 'status.hearth_kindled']) expect(marks).not.toContain(id);
    const seen = JSON.stringify(snapshot(state));
    expect(seen).not.toContain(EMBER);
    expect(seen).not.toContain('ever_burning_brazier');
    expect(state.floors[D1]?.section?.type).toBe('section.ember_glassworks');
    expect(brazierOf(state)).toBeDefined();
    const vents = getFloor(state, D1).terrain.cells.filter((c) => c === Terrain.FireVent).length;
    expect(vents).toBeGreaterThan(100);
    expect(getMemory(state, D1).terrain.cells).not.toContain(Terrain.FireVent + 1);
  });
});
