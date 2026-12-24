/** Every stance on one seed with an Ember Glassworks beside a floor (ETH-311): the run ends and nobody is stuck. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TACTICS } from '../../src/content';
import { DIRS_8 } from '../../src/core';
import { checkInvariants, createRun, getEntity, getFloor, runOver, step, Terrain } from '../../src/sim';
import type { SimEvent } from '../../src/sim';
import { config, glassworksRun, ofType, onlyGlassworks } from './emberGlassworksSetup';

const STANCES = TACTICS.all().filter((t) => t.axis === 'stance').map((t) => t.id);

let seed = 0;

beforeAll(() => {
  onlyGlassworks();
  seed = glassworksRun().seed;
  vi.restoreAllMocks();
});
afterEach(() => vi.restoreAllMocks());

describe('each stance on one seed', () => {
  it.each(STANCES)('gets through the whole run: %s', (stance) => {
    onlyGlassworks();
    const state = glassworksRun(config({ stance }), seed);
    const events: SimEvent[] = [];
    for (let i = 0; i < 6000 && !runOver(state); i++) {
      const next = step(state, []);
      events.push(...next);
      if (i % 50 === 0 || next.some((e) => e.type === 'encounterUsed')) expect(checkInvariants(state), `turn ${state.turn}`).toEqual([]);
    }
    expect(runOver(state)).toBe(true);
    expect(ofType(events, 'stuck')).toEqual([]);
  });
});

/** Seeds the review lost adventurers to vents on. */
const SEEDS = [10, 17, 18, 21];

describe('nobody burns down on a vent with dry ground beside them', () => {
  it.each(['tactic.steady', 'tactic.reckless', 'tactic.plunder'].flatMap((stance) => SEEDS.map((n) => [stance, n] as const)))('%s, seed %i', (stance, n) => {
    onlyGlassworks();
    const state = createRun(config({ stance }), n);
    const caught: string[] = [];
    for (let i = 0; i < 8000 && !runOver(state); i++) {
      for (const e of step(state, [])) {
        if (e.type !== 'fell' || e.killer?.def !== 'status.burning') continue;
        const dead = getEntity(state, e.actor);
        const { width, cells } = getFloor(state, dead.floor).terrain;
        const at = (x: number, y: number) => cells[y * width + x];
        const dry = DIRS_8.some((d) => at(dead.pos.x + d.x, dead.pos.y + d.y) === Terrain.Floor);
        if (at(dead.pos.x, dead.pos.y) === Terrain.FireVent && dry) caught.push(`turn ${e.turn}: ${dead.pos.x},${dead.pos.y}`);
      }
    }
    expect(caught).toEqual([]);
  });
});
