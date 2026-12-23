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

  it('keep every invariant through runs that visit them, under a stance that explores and one that leaves', () => {
    const used = new Set<string>();
    for (const stance of ['tactic.steady', 'tactic.reckless']) {
      for (const seed of [1, 2]) {
        const config = buildHeadlessConfig({ preset: 'progressed', tactics: 'base', openSections: true } as never);
        const state = createRun({ ...config, openSections: BOTH, tactics: { ...config.tactics, stance } }, seed);
        expect(checkInvariants(state)).toEqual([]);
        for (let i = 0; i < 6000 && !runOver(state); i++) {
          const events = step(state, []);
          for (const e of events) if (e.type === 'encounterUsed') used.add(e.encounter);
          if (i % 25 === 0 || events.some((e) => e.type === 'floorEntered' || e.type === 'gateOpened' || e.type === 'encounterUsed')) {
            expect(checkInvariants(state), `${stance} seed ${seed} turn ${state.turn}`).toEqual([]);
          }
        }
      }
    }
    expect([...used]).toEqual(expect.arrayContaining(['encounter.grove_keepers', 'encounter.vault_chest']));
  });
});
