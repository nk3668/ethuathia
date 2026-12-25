/** The live chance of each bonus section type in a real run (ETH-406). */
import { describe, expect, it } from 'vitest';
import { BONUS_SECTION_CHANCE, BONUS_SECTIONS, BUILDING_CARTOGRAPHER, CARTOGRAPHER_CHARTS, DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, UPGRADE_PROSPECTORS_EYE } from '../../src/content';
import { applyRunResult, buildRunConfig, newProfile, purchase, startRun } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { defaultRunChoices } from '../../src/meta/prepare';
import { createRun, emptyRunResult, planFloor } from '../../src/sim';
import type { RunConfig } from '../../src/sim';

const DUNGEONS = [DUNGEON_OLD_DELVE.id, DUNGEON_UNDERFOLD.id];
const ALL_TYPES = BONUS_SECTIONS.all().map((d) => d.id).sort();

/** Seed 1 places none of them; the others place some, but not all. */
const SEEDS = [1, 2, 3, 5];

/** `floor id:section type` for every section of the run, as the floors are built. */
function sections(config: RunConfig, seed: number): string[] {
  const state = createRun(config, seed);
  return Object.keys(state.dungeon.nodes).flatMap((id) => {
    const type = (state.floors[id]?.section ?? planFloor(state, id).section)?.type;
    return type === undefined ? [] : [`${id}:${type}`];
  });
}

const typesOf = (placed: readonly string[]) => placed.map((s) => s.slice(s.indexOf(':') + 1)).sort();

const configFor = (dungeonId: string, seed: number): RunConfig => ({ ...buildRunConfig(newProfile(), defaultRunChoices(), seed), dungeonId, forks: {} });

/** A guild with the Cartographer open and a Survey Ledger to buy. */
const ready = (): Profile => {
  const opened = applyRunResult(applyRunResult(newProfile(), emptyRunResult('victory')), {
    ...emptyRunResult('retreat'),
    extras: { 'quests.objectives': [{ key: 'contract:contract.surveyors_case', owner: { kind: 'contract', id: 'contract.surveyors_case' }, status: 'complete' }] },
  });
  return { ...opened, currencies: { ...opened.currencies, fragments: 25 }, lostCharts: { owned: ['chart.last_page'] } };
};

describe('the live section chance', () => {
  it('goes into every real run config, whatever the guild owns', () => {
    expect(BONUS_SECTION_CHANCE).toBe(0.4);
    expect(buildRunConfig(newProfile(), defaultRunChoices(), 7).bonusSections).toEqual({ chance: BONUS_SECTION_CHANCE });
    expect(startRun(newProfile(), defaultRunChoices(), 7).config.bonusSections).toEqual({ chance: BONUS_SECTION_CHANCE });
  });

  it.each(DUNGEONS)('places fewer than every type in %s, down to none, and never one twice', (dungeonId) => {
    const counts = SEEDS.map((seed) => {
      const types = typesOf(sections(configFor(dungeonId, seed), seed));
      expect(new Set(types).size).toBe(types.length);
      expect(types.length).toBeLessThan(ALL_TYPES.length);
      return types.length;
    });
    expect(counts[0]).toBe(0);
    expect(counts.slice(1).every((n) => n > 0)).toBe(true);
  });

  it('leaves a config without the field, as a run saved before it, with every type', () => {
    const old = configFor(DUNGEON_OLD_DELVE.id, 1);
    delete old.bonusSections;
    expect(typesOf(sections(old, 1))).toEqual(ALL_TYPES);
  });

  it('is not changed by the charts the guild holds', () => {
    for (const dungeonId of DUNGEONS) {
      for (const seed of SEEDS) {
        const plain = configFor(dungeonId, seed);
        expect(sections({ ...plain, openSections: [...ALL_TYPES] }, seed)).toEqual(sections(plain, seed));
      }
    }
  });

  it('gives a Rematch the same sections on the same floors, a chart bought in between included', () => {
    const before = startRun(ready(), defaultRunChoices(), 5);
    const bought = purchase(ready(), 'upgrade.survey_ledger');
    const rematch = startRun(bought, defaultRunChoices(), 5, before.config);
    expect(rematch.config.openSections).toEqual(['section.collapsed_survey']);
    expect(rematch.config.bonusSections).toEqual({ chance: BONUS_SECTION_CHANCE });
    const placed = sections(before.config, 5);
    expect(placed.length).toBeGreaterThan(0);
    expect(sections(rematch.config, 5)).toEqual(placed);
  });

  it('is stated on every access chart, and nowhere else in the Cartographer', () => {
    expect(CARTOGRAPHER_CHARTS).toHaveLength(7);
    for (const chart of CARTOGRAPHER_CHARTS) expect(chart.description, chart.id).toContain('Each run has a 40% chance to hold this Reach.');
    expect(UPGRADE_PROSPECTORS_EYE.description).not.toContain('40%');
    expect(BUILDING_CARTOGRAPHER.description).not.toContain('40%');
  });
});
