/** Every stance on one seed with an Ember Glassworks beside a floor (ETH-311): the run ends and nobody is stuck. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TACTICS } from '../../src/content';
import { checkInvariants, runOver, step } from '../../src/sim';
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
