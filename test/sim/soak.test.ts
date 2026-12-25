/**
 * The soak gate (docs/ARCHITECTURE.md §11): 30 seeds, party sizes 1 to 4, every invariant after
 * every step, a save and load halfway that must carry on identically, no throws and no stuck
 * storms. Four more seeds on each branch of a route fork (ETH-297), saved and loaded after the choice.
 * `npm run soak -- --seeds N --cap T` runs the 30-seed kind bigger.
 */
import { describe, expect, it } from 'vitest';
import { registerInvariant } from '../../src/sim';
import { formatSoakReport, ROUND_TRIP_STEPS, soakFailures, soakPartySize, soakSeed, soakSeeds, TEST_SOAK_CAP } from '../../tools/soak';

const SEEDS = 30;

/** Route forks on (ETH-297): the Old Delve with a stand-in alternate, and floors short enough to get past the fork. */
const FORKED = { forks: { 'stratum.middle_workings': 'stratum.mycelial_warren' }, floorTurnCap: 30, bonusSections: 'none' } as const;
const FORK_SEEDS = 4;
/** Long enough for every one of those seeds to choose a branch and play on past the save. */
const FORK_CAP = 700;

describe('soak', () => {
  it(`runs ${SEEDS} seeds for ${TEST_SOAK_CAP} party turns with every invariant holding`, () => {
    const results = soakSeeds(1, SEEDS, { cap: TEST_SOAK_CAP });
    expect(soakFailures(results), formatSoakReport(results, TEST_SOAK_CAP)).toEqual([]);
    for (const r of results) expect(r.steps, `seed ${r.seed}`).toBe(TEST_SOAK_CAP);
    expect(new Set(results.map((r) => r.party))).toEqual(new Set([1, 2, 3, 4]));
  });

  for (const routePreference of ['usual', 'alternate'] as const) {
    it(`runs ${FORK_SEEDS} seeds past a route fork on the ${routePreference} branch, saving and loading after the choice`, () => {
      const results = soakSeeds(1, FORK_SEEDS, { cap: FORK_CAP, roundTripAfterChoice: true, config: { ...FORKED, routePreference } });
      expect(soakFailures(results), formatSoakReport(results, FORK_CAP)).toEqual([]);
      for (const r of results) {
        expect(r.choiceStep, `seed ${r.seed} never chose a branch`).toBeDefined();
        expect(r.roundTripStep, `seed ${r.seed}`).toBe(r.choiceStep);
        expect(r.steps - (r.choiceStep as number), `seed ${r.seed} stopped soon after the choice`).toBeGreaterThanOrEqual(ROUND_TRIP_STEPS);
      }
      expect(results.reduce((n, r) => n + r.kills, 0)).toBeGreaterThan(0);
    }, 60_000);
  }

  it('is deterministic', () => {
    expect(soakSeed(3, { cap: 40 })).toEqual(soakSeed(3, { cap: 40 }));
  });

  it('cycles party sizes by seed', () => {
    expect([0, 1, 2, 3, 4, 5].map(soakPartySize)).toEqual([4, 1, 2, 3, 4, 1]);
  });

  it('fails a seed when an invariant breaks, naming the step', () => {
    const remove = registerInvariant('test.turnLimit', (s) => (s.turn >= 5 ? ['turn reached 5'] : []));
    try {
      const result = soakSeed(1, { cap: 20 });
      expect(result.outcome).toBe('failed');
      expect(result.failures).toHaveLength(1);
      expect(result.failures[0]).toMatch(/^step \d+ \(turn 5\): \[test\.turnLimit\] turn reached 5$/);
      expect(soakFailures([result])[0]).toMatch(/^seed 1 \(party of 1\): step/);
    } finally {
      remove();
    }
  });
});
