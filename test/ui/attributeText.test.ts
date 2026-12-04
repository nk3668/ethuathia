import { describe, expect, it } from 'vitest';
import { attributeEffectText } from '../../src/ui/codex/attributeText';

describe('attribute text (ETH-182)', () => {
  it('says how Grit armor rounds in combat, from the formula table', () => {
    expect(attributeEffectText('grit')).toContain('Armor +0.125 per point above 14 (rounded in combat: 1 at 18, 2 at 26)');
  });

  it('adds no rounding note to whole or unfloored rows', () => {
    expect(attributeEffectText('brawn')).not.toContain('rounded in combat');
  });
});
