/** The Survey Ledger and Rematch (ETH-307). */
import { describe, expect, it } from 'vitest';
import { applyRunResult, buildRunConfig, checkRunConfig, newProfile, purchase, startRun } from '../../src/meta';
import { defaultRunChoices } from '../../src/meta/prepare';
import { createRun, emptyRunResult, planFloor } from '../../src/sim';

const SURVEY = 'section.collapsed_survey';
const QUEST = 'contract.surveyors_case';

const ready = () => {
  const opened = applyRunResult(applyRunResult(newProfile(), emptyRunResult('victory')), {
    ...emptyRunResult('retreat'),
    extras: { 'quests.objectives': [{ key: `contract:${QUEST}`, owner: { kind: 'contract', id: QUEST }, status: 'complete' }] },
  });
  return { ...opened, currencies: { ...opened.currencies, fragments: 25 }, lostCharts: { owned: ['chart.last_page'] } };
};

describe('the Survey Ledger', () => {
  it('opens the survey from the next run, a Rematch on the same seed included, with the same floors', () => {
    const before = startRun(ready(), defaultRunChoices(), 5);
    expect(before.config.openSections).toBeUndefined();
    const bought = purchase(ready(), 'upgrade.survey_ledger');
    const rematch = startRun(bought, defaultRunChoices(), 5, before.config);
    expect(rematch.config.openSections).toEqual([SURVEY]);
    expect(checkRunConfig(rematch.config)).toEqual([]);
    const placed = (config: typeof rematch.config) => {
      // Every type forced, so there is a survey to compare; the live chance's rematch is in sectionRates.test.ts.
      const state = createRun({ ...config, bonusSections: 'all' }, 5);
      return Object.keys(state.dungeon.nodes).map((id) => {
        const section = state.floors[id]?.section ?? planFloor(state, id).section;
        return [id, section?.type ?? null, section?.ambush ?? null];
      });
    };
    expect(placed(rematch.config)).toEqual(placed(before.config));
  });

  it('puts one survey beside a floor of a new guild’s first dungeon, never the last', () => {
    for (const seed of [1, 2, 3]) {
      // Forced, past the live chance (ETH-406): this is about where a survey goes.
      const state = createRun({ ...buildRunConfig(newProfile(), defaultRunChoices(), seed), bonusSections: 'all', forks: {} }, seed);
      const nodes = Object.values(state.dungeon.nodes);
      const holding = nodes.filter((n) => (state.floors[n.id]?.section?.type ?? planFloor(state, n.id).section?.type) === SURVEY);
      expect(holding).toHaveLength(1);
      expect(holding[0]?.down.length).toBeGreaterThan(0);
    }
  });
});
