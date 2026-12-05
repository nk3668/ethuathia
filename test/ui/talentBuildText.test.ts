import { describe, expect, it } from 'vitest';
import { TALENT_VANGUARD_BATTLE_VOICE, TALENT_VANGUARD_IRON_SKIN, TALENT_VANGUARD_STEADFAST } from '../../src/content';
import { talentBuildText } from '../../src/ui/shell/runSummaryText';

describe('talentBuildText (ETH-217)', () => {
  it('names each tree with its points, most first, and is empty for no talents', () => {
    expect(talentBuildText(undefined)).toBe('');
    expect(talentBuildText({})).toBe('');
    expect(
      talentBuildText({ [TALENT_VANGUARD_BATTLE_VOICE.id]: 1, [TALENT_VANGUARD_IRON_SKIN.id]: 3, [TALENT_VANGUARD_STEADFAST.id]: 2 }),
    ).toBe('Bulwark 5 · Warlord 1');
  });
});
