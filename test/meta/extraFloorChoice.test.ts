import { describe, expect, it } from 'vitest';
import { buildRunConfig, defaultRunChoices, newProfile, startRun } from '../../src/meta';
import { prepareSlice } from '../../src/meta/slices/prepare';

describe('Prepare’s extra-floor allowance', () => {
  it('defaults to zero and carries a positive choice into the run and next run', () => {
    const profile = newProfile();
    const choices = defaultRunChoices();
    const plain = buildRunConfig(profile, choices, 5);
    expect(choices.extraFloors).toBe(0);
    expect(plain).not.toHaveProperty('maxExtraFloors');
    expect(buildRunConfig(profile, { ...choices, extraFloors: 999 }, 5)).toEqual({ ...plain, maxExtraFloors: 999 });

    const first = startRun(profile, { ...choices, extraFloors: 4 }, 5);
    expect(first.config.maxExtraFloors).toBe(4);
    expect(startRun(first.profile, choices, 5, first.config).config.maxExtraFloors).toBe(4);
    expect(startRun(first.profile, { ...choices, extraFloors: 2 }, 6).config.maxExtraFloors).toBe(2);
    expect(startRun(first.profile, { ...choices, extraFloors: 2 }, 5, plain).config.maxExtraFloors).toBeUndefined();
  });

  it('defaults an old or invalid saved choice and retains a valid one', () => {
    const choices = defaultRunChoices();
    for (const value of [undefined, -1, 2.5, Number.POSITIVE_INFINITY, '3']) {
      expect(prepareSlice.schema.parse({ choices: { ...choices, extraFloors: value } }).choices.extraFloors).toBe(0);
    }
    expect(prepareSlice.schema.parse({ choices: { ...choices, extraFloors: 4 } }).choices.extraFloors).toBe(4);
  });
});
