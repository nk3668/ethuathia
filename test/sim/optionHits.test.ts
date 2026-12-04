/**
 * Option hit counts (ETH-196, shared with the balance harness in ETH-165) and the cohesion numbers
 * read from a set of picks without an entity.
 */
import { describe, expect, it } from 'vitest';
import { FORMATION_LOOSE, FORMATION_SPREAD_OUT, NEUTRAL_LEASH } from '../../src/content';
import { cohesionOfPicks, defaultPicks, NO_HITS, tallyOptionHits } from '../../src/sim';
import type { SimEvent } from '../../src/sim';

const fired = (option?: string): SimEvent =>
  ({ type: 'ruleFired', actor: 1, rule: { set: 'own', index: 0, ...(option === undefined ? {} : { option }) }, condition: 'c', action: 'a', detail: 'd' }) as SimEvent;

describe('tallyOptionHits', () => {
  it('counts only option-tagged ruleFired events and returns the same object when none', () => {
    expect(tallyOptionHits(NO_HITS, [fired(), { type: 'waited', actor: 1 } as SimEvent])).toBe(NO_HITS);
    expect(tallyOptionHits({ 'tactic.healer': 1 }, [fired('tactic.healer'), fired('tactic.curious')])).toEqual({
      'tactic.healer': 2,
      'tactic.curious': 1,
    });
  });
});

describe('cohesionOfPicks', () => {
  it('reads the formation of the picks, and the default one with none', () => {
    expect(cohesionOfPicks(undefined).leash).toBe(NEUTRAL_LEASH);
    const picks = { ...defaultPicks('class.vanguard'), formation: FORMATION_LOOSE.id };
    expect(cohesionOfPicks(picks).leash).toBe(FORMATION_LOOSE.params?.leash);
    expect(cohesionOfPicks({ ...picks, formation: FORMATION_SPREAD_OUT.id }).formation.id).toBe(FORMATION_SPREAD_OUT.id);
  });
});
