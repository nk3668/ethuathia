/**
 * ETH-202: Codex and Prepare text for the Reaver trees and the two engine additions (`splashOnly`, `hpBelowAdd`),
 * and the log lines the new abilities make. Every Reaver talent states its numbers.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, STATUSES, TALENT_TREES, TALENTS, TACTICS, usedWhenText } from '../../src/content';
import abilityRenderer from '../../src/ui/codex/renderers/ability';
import statusRenderer from '../../src/ui/codex/renderers/status';
import { grantText } from '../../src/ui/codex/renderers/talent';

const fieldsOf = (id: string) => (abilityRenderer.fields?.(ABILITIES.get(id)) ?? []) as { label: string; value: unknown }[];
const value = (id: string, label: string) => String(fieldsOf(id).find((f) => f.label === label)?.value ?? '');

describe('Reaver text', () => {
  it('every Reaver talent states its numbers and every grant has words', () => {
    for (const tree of TALENT_TREES.all().filter((t) => t.classId === 'class.reaver')) {
      for (const talent of TALENTS.all().filter((t) => t.tree === tree.id)) {
        expect(talent.description, talent.id).toMatch(/\d/);
        for (const g of talent.grants) expect(grantText(g).length, talent.id).toBeGreaterThan(3);
      }
    }
  });

  it('Cleave’s Codex entry says the splash skips the target; the node text names Headsman’s threshold and Bite Deep’s splash', () => {
    expect(value('ability.reaver_cleave', 'Effects')).toContain('every other foe around the target, not the target itself');
    expect(TALENTS.get('talent.reaver_headsman').grants.map(grantText).join(' ')).toContain('threshold +5%');
    expect(TALENTS.get('talent.reaver_bite_deep').grants.map(grantText).join(' ')).toContain('every other foe around the target only');
  });

  it('Undying Rage reads as once on each floor, and Execute says its use-when', () => {
    expect(value('ability.reaver_undying_rage', 'Limit')).toBe('Once on each floor');
    expect(ABILITIES.get('ability.reaver_undying_rage').description).toContain('once on each floor');
    expect(usedWhenText(ABILITIES.get('ability.reaver_execute').useWhen)).toContain('below 30% HP');
  });

  it('the new status and the role have Codex text', () => {
    const shaken = STATUSES.get('status.shaken');
    expect(shaken.description).toContain('accuracy');
    expect((statusRenderer.fields?.(shaken) ?? []).length).toBeGreaterThan(0);
    expect(TACTICS.get('tactic.dreadbringer').description).toContain('Menace');
  });
});
