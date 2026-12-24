/** The shipped section types together (ETH-304, ETH-305): floors planned with both, and runs that visit them. */
import { describe, expect, it } from 'vitest';
import { BONUS_SECTIONS, SECTION_ELDER_GROVE, SECTION_TREASURE_VAULT } from '../../src/content';
import { checkInvariants, createRun, runOver, step } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';

const BOTH = [SECTION_TREASURE_VAULT.id, SECTION_ELDER_GROVE.id];

describe('both shipped section types', () => {
  it('are both registered', () => {
    expect(BONUS_SECTIONS.all().map((d) => d.id)).toEqual(expect.arrayContaining(BOTH));
  });

  const RUNS = ['tactic.steady', 'tactic.reckless'].flatMap((stance) => [1, 2].map((seed) => ({ stance, seed })));
  /** The encounters each finished run used, for the check over all of them at the end. */
  const usedBy = new Map<string, readonly string[]>();

  // Stance `tactic.steady` explores and `tactic.reckless` leaves. One `it` per run, so none nears the time limit under load.
  it.each(RUNS)('keep every invariant through a run that visits them: $stance, seed $seed', ({ stance, seed }) => {
    const used = new Set<string>();
    const config = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all', tactics: 'base', openSections: true } as never);
    const state = createRun({ ...config, openSections: BOTH, tactics: { ...config.tactics, stance } }, seed);
    expect(checkInvariants(state)).toEqual([]);
    for (let i = 0; i < 6000 && !runOver(state); i++) {
      const events = step(state, []);
      for (const e of events) if (e.type === 'encounterUsed') used.add(e.encounter);
      if (i % 25 === 0 || events.some((e) => e.type === 'floorEntered' || e.type === 'gateOpened' || e.type === 'encounterUsed')) {
        expect(checkInvariants(state), `${stance} seed ${seed} turn ${state.turn}`).toEqual([]);
      }
    }
    usedBy.set(`${stance} seed ${seed}`, [...used]);
  });

  it('use both rewards somewhere across those runs', () => {
    // Without every run above (a filtered or failed one), this would check only some of them.
    expect([...usedBy.keys()], 'runs that finished before this check').toEqual(RUNS.map(({ stance, seed }) => `${stance} seed ${seed}`));
    expect([...usedBy.values()].flat()).toEqual(expect.arrayContaining(['encounter.grove_keepers', 'encounter.vault_chest']));
  });
});
