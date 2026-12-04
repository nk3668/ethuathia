import { describe, expect, it } from 'vitest';
import { exactText, roundedText } from '../../src/sim';
import { attributeEffectText, signed } from '../../src/ui/codex/attributeText';

describe('attribute text (ETH-182)', () => {
  it('says how Grit armor rounds in combat, from the formula table', () => {
    expect(attributeEffectText('grit')).toContain('Armor +0.125 per point above 14 (rounded in combat: 1 at 18, 2 at 26)');
  });

  it('adds no rounding note to whole or unfloored rows', () => {
    expect(attributeEffectText('brawn')).not.toContain('rounded in combat');
  });

  it('shows Grit 17 armor as 0.375, not 0.38, in the party card and the stat tooltip', () => {
    // (17 - 14) x 0.125 = 0.375: below 0.5, so 0 in combat.
    expect(signed(0.375)).toBe('+0.375');
    expect(signed(0.125)).toBe('+0.125');
    expect(exactText(0.375)).toBe('0.375');
    expect(roundedText('armor', 0.375)).toBe('0.375, rounded to 0 in combat');
    // Trailing zeros still go: 0.5 and 1.8 read as before.
    expect([exactText(0.5), exactText(1.8), signed(1.8)]).toEqual(['0.5', '1.8', '+1.8']);
  });
});
