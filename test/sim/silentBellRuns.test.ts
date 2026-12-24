/** Runs that meet the Silent Bellfoundry (ETH-306): every stance on one seed. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BONUS_SECTIONS, TACTICS } from '../../src/content';
import type { BonusSectionDef } from '../../src/content';
import { checkInvariants, createRun, runOver, step } from '../../src/sim';
import type { RunConfig, RunState } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';

const SECTION = 'section.silent_bellfoundry';
const STANCES = TACTICS.all().filter((t) => t.axis === 'stance').map((t) => t.id);

function config(stance: string): RunConfig {
  const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' });
  return { ...base, depth: 2, openSections: [SECTION], contracts: [], tactics: { ...base.tactics, stance } };
}

let seed = 0;

beforeAll(() => {
  const all = BONUS_SECTIONS.all.bind(BONUS_SECTIONS);
  vi.spyOn(BONUS_SECTIONS, 'all').mockImplementation((): BonusSectionDef[] => all().filter((def) => def.id === SECTION));
  for (let s = 1; s < 200 && seed === 0; s++) if (createRun(config('tactic.delve'), s).floors.d1?.section?.type === SECTION) seed = s;
});

describe('a run with the Silent Bellfoundry open', () => {
  const used = new Map<string, boolean>();
  let stairsChecked = 0;

  it.each(STANCES)('keeps every invariant: %s', (stance) => {
    expect(seed).toBeGreaterThan(0);
    const state: RunState = createRun(config(stance), seed);
    expect(checkInvariants(state)).toEqual([]);
    let rang = false;
    const wards = () => state.party.map((id) => state.entities[id]?.stats?.statuses.find((s) => s.status === 'status.bell_ward')?.shield);
    let crossed = 0;
    for (let i = 0; i < 5000 && !runOver(state); i++) {
      const before = wards();
      const events = step(state, []);
      // Stairs keep the ward: a floor entered in this step leaves every pool as it was.
      if (rang && events.some((e) => e.type === 'floorEntered') && !events.some((e) => e.type === 'shieldAbsorbed')) {
        expect(wards()).toEqual(before);
        if (before.some((w) => w !== undefined)) crossed++;
      }
      if (events.some((e) => e.type === 'encounterUsed' && e.encounter === 'encounter.silent_bell')) rang = true;
      if (i % 50 === 0 || events.some((e) => e.type === 'floorEntered' || e.type === 'gateOpened' || e.type === 'encounterUsed')) {
        expect(checkInvariants(state), `${stance} turn ${state.turn}`).toEqual([]);
      }
    }
    used.set(stance, rang);
    stairsChecked += crossed;
  });

  it('rings the bell and takes its ward down stairs in at least one of them', () => {
    expect(used.size, 'runs that finished before this check').toBe(STANCES.length);
    expect([...used.values()]).toContain(true);
    expect(stairsChecked).toBeGreaterThan(0);
  });
});
