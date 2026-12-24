/** Whole runs past the Cold Crucible (ETH-312), one per test: every stance plays on without sticking. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkInvariants, createRun, step } from '../../src/sim';
import type { RunState, SimEvent } from '../../src/sim';
import { config, CRUCIBLE, D1, ofType, onlyCrucible, stageOf } from './coldCrucibleSetup';

afterEach(() => vi.restoreAllMocks());

const STANCES = ['tactic.cautious', 'tactic.steady', 'tactic.plunder', 'tactic.reckless'];
const TURNS = 4000;

/** Plays `seed` until the party has left the first floor, the run is over or the turns run out. */
function play(stance: string, seed: number): { state: RunState; events: SimEvent[] } {
  const state = createRun(config({ stance }), seed);
  expect(state.floors[D1]?.section?.type).toBe(CRUCIBLE);
  const events: SimEvent[] = [];
  for (let i = 0; i < TURNS; i++) {
    events.push(...step(state, []));
    if (ofType(events, 'floorEntered').some((e) => e.floor !== D1)) break;
  }
  return { state, events };
}

/** The first seeds whose first floor holds the hall. */
function seeds(count: number): number[] {
  onlyCrucible();
  const found: number[] = [];
  for (let seed = 1; found.length < count && seed < 400; seed++) {
    if (createRun(config(), seed).floors[D1]?.section?.type === CRUCIBLE) found.push(seed);
  }
  vi.restoreAllMocks();
  return found;
}

const cases = STANCES.flatMap((stance) => seeds(3).map((seed) => [stance, seed] as const));

describe('a run with the Cold Crucible open', () => {
  it.each(cases)('%s plays on from seed %i', (stance, seed) => {
    onlyCrucible();
    const { state, events } = play(stance, seed);
    const left = ofType(events, 'floorEntered').some((e) => e.floor !== D1);
    const used = ofType(events, 'encounterUsed').filter((e) => e.encounter === 'encounter.quench_anvil');
    expect([left, stageOf(state), used.length]).toEqual([true, 'done', 1]);
    expect(checkInvariants(state)).toEqual([]);
  });
});
