/**
 * ETH-204: Codex and Prepare text for the Mistcaller's talent trees, abilities, class role, and
 * engine additions (`turnsStatuses`, `addZoneEffects`, `radius: 'sight'`, `statusMod.bySelf`,
 * `statusWouldLand.status`). Every Mistcaller talent states its numbers and every grant has words.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, TACTICS, TALENTS, TALENT_TREES, usedWhenText } from '../../src/content';
import abilityRenderer from '../../src/ui/codex/renderers/ability';
import { grantText } from '../../src/ui/codex/renderers/talent';

const fieldsOf = (id: string) => (abilityRenderer.fields?.(ABILITIES.get(id)) ?? []) as { label: string; value: unknown }[];
const value = (id: string, label: string) => String(fieldsOf(id).find((f) => f.label === label)?.value ?? '');

describe('Mistcaller Codex & Prepare text (ETH-204)', () => {
  it('every Mistcaller talent states its numbers and every grant renders non-empty text', () => {
    for (const tree of TALENT_TREES.all().filter((t) => t.classId === 'class.mistcaller')) {
      for (const talent of TALENTS.all().filter((t) => t.tree === tree.id)) {
        expect(talent.description, talent.id).toMatch(/\d/);
        for (const g of talent.grants) expect(grantText(g).length, talent.id).toBeGreaterThan(3);
      }
    }
  });

  it('renders Font of Life, Searing Brand, Grasping Tide, Purify, and Wellspring accurately in Codex fields', () => {
    expect(value('ability.font_of_life', 'Radius')).toBe('Everyone in sight');
    expect(usedWhenText(ABILITIES.get('ability.searing_brand').useWhen)).toContain('not already Feared or immune');
    expect(usedWhenText(ABILITIES.get('ability.grasping_tide').useWhen)).toContain('not already Rooted or immune');
    expect(value('ability.purify', 'Effects')).toContain('Poisoned');
    expect(value('ability.wellspring', 'Effects')).toContain('creates Wellspring');
    expect(TACTICS.get('tactic.tideweaver').description).toContain('80%');
  });
});
