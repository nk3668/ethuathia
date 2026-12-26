/**
 * The party's level on first arrival (ETH-344): the step's events folded over the view from before
 * it, read at `floorEntered`, so changes earlier in the step count and later ones don't.
 */
import { describe, expect, it } from 'vitest';
import { createRun, floorIdAt, floorTypeOf, SimSession } from '../../src/sim';
import type { HarnessView, SimEvent } from '../../src/sim';
import { buildHeadlessConfig, headlessParty, runSeed } from '../../tools/headless';
import { PartyLevels } from '../../tools/headless/arrivalLevel';

const view = (...members: [level: number, alive?: boolean][]): HarnessView => ({
  turn: 10,
  deepest: 1,
  party: members.map(([level, alive = true], i) => ({ id: i + 1, level, alive, floor: floorIdAt(1), pos: { x: 0, y: 0 }, tactics: null, action: null })),
});

/** Only the fields `PartyLevels` reads. */
const event = (e: Record<string, unknown>): SimEvent => ({ turn: 10, ...e }) as unknown as SimEvent;
const levelUp = (actor: number, level: number) => event({ type: 'leveledUp', actor, level });
const fell = (actor: number) => event({ type: 'fell', actor });
const revived = (actor: number) => event({ type: 'revived', actor });
const entered = (depth: number) => event({ type: 'floorEntered', actor: 1, depth });

/** The level at each depth's first `floorEntered`, as `runSeed` reads it over one step. */
function arrivals(before: HarnessView, events: readonly SimEvent[]): Record<number, number> {
  const levels = new PartyLevels(before);
  const at: Record<number, number> = {};
  for (const e of events) {
    levels.record(e);
    if (e.type === 'floorEntered') at[e.depth] ??= levels.livingMean();
  }
  return at;
}

describe('arrival level (ETH-344)', () => {
  it('takes the mean of a mixed-level party, leaving out those already fallen', () => {
    expect(arrivals(view([2], [3], [7]), [entered(2)])).toEqual({ 2: 4 });
    expect(arrivals(view([2], [3, false], [7]), [entered(2)])).toEqual({ 2: 4.5 });
  });

  it('counts a level-up before the entry and not one after it', () => {
    expect(arrivals(view([2], [4]), [levelUp(1, 3), levelUp(1, 4), entered(2), levelUp(2, 5)])).toEqual({ 2: 4 });
    expect(arrivals(view([2], [4]), [entered(2), levelUp(1, 3)])).toEqual({ 2: 3 });
  });

  it('leaves out a member who fell before the entry, not one who fell after it', () => {
    expect(arrivals(view([2], [6]), [fell(2), entered(2)])).toEqual({ 2: 2 });
    expect(arrivals(view([2], [6]), [entered(2), fell(2)])).toEqual({ 2: 4 });
  });

  it('sees a death before the run reports it: a struck or status death ahead of `fell`', () => {
    const killed = event({ type: 'killed', killer: 90, victim: 2 });
    expect(arrivals(view([2], [6]), [killed, entered(2), fell(2)])).toEqual({ 2: 2 });
    const tick = event({ type: 'damaged', actor: 2, lethal: true });
    expect(arrivals(view([2], [6]), [tick, entered(2), fell(2)])).toEqual({ 2: 2 });
    expect(arrivals(view([2], [6]), [event({ type: 'damaged', actor: 2 }), entered(2)])).toEqual({ 2: 4 });
  });

  it('counts a member revived before the entry, not one revived after it', () => {
    expect(arrivals(view([2], [6, false]), [revived(2), entered(2)])).toEqual({ 2: 4 });
    expect(arrivals(view([2], [6, false]), [entered(2), revived(2)])).toEqual({ 2: 2 });
  });

  it('reads each depth at its own first entry', () => {
    const events = [entered(2), levelUp(1, 3), entered(3), fell(2), entered(4), levelUp(1, 9), entered(2)];
    expect(arrivals(view([2], [4]), events)).toEqual({ 2: 3, 3: 3.5, 4: 3 });
  });

  it('ignores actors outside the party', () => {
    const events = [levelUp(99, 20), fell(99), revived(98), event({ type: 'killed', killer: 1, victim: 99 }), entered(2)];
    expect(arrivals(view([2], [4]), events)).toEqual({ 2: 3 });
  });

  it('gives 1 when nobody is left standing', () => {
    expect(arrivals(view([5], [7]), [fell(1), fell(2), entered(2)])).toEqual({ 2: 1 });
  });
});

describe('arrival level through runSeed (ETH-344)', () => {
  // Seed 12, four Reavers in the Underfold, levels a member up in the same step as, and before, the first entry to floor 2.
  // No Tank among them, so a change to what Tanks do leaves the fixture alone (ETH-421 moved the old one).
  const options = { preset: 'progressed' as const, dungeon: 'dungeon.underfold', cap: 2000, party: headlessParty(4, 'class.reaver'), formation: 'tactic.stick_together' };
  const SEED = 12;

  it('matches the events folded over an independently stepped run, where the old answer differs', () => {
    const result = runSeed(SEED, options);
    const session = new SimSession(buildHeadlessConfig(options, SEED), SEED);
    const mean = (v: HarnessView) => new PartyLevels(v).livingMean();
    const expected: Record<number, number> = { 1: mean(session.debugHarnessView()) };
    const old: Record<number, number> = { ...expected };
    for (let i = 0; i < result.steps; i++) {
      const before = session.debugHarnessView();
      const { events } = session.step();
      for (const [depth, level] of Object.entries(arrivals(before, events))) {
        if (expected[Number(depth)] !== undefined) continue;
        expected[Number(depth)] = level;
        old[Number(depth)] = mean(before);
      }
    }
    expect(Object.fromEntries((result.floors ?? []).map((f) => [f.depth, f.level]))).toEqual(expected);
    expect(expected).not.toEqual(old);
  }, 120_000);

  it('takes floor 1’s type from the run it already has, without changing it', () => {
    const config = buildHeadlessConfig(options, 3);
    const type = floorTypeOf(createRun(config, 3), floorIdAt(1));
    const session = new SimSession(config, 3);
    const hash = session.stateHash();
    expect(session.debugFloorType(floorIdAt(1))).toBe(type);
    expect(session.stateHash()).toBe(hash);
    for (const rules of ['baseline', 'cautious'] as const) {
      expect(runSeed(3, { ...options, rules, cap: 5 }).floors?.[0]?.floorType).toBe(type);
    }
  }, 60_000);
});
