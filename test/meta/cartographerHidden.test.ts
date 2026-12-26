/**
 * With no bonus section type, the Cartographer (ETH-301) must add nothing to the game: no building,
 * quest, case, chart or Codex entry. The registry is stood in for by one that stays empty, so this
 * holds whatever section types the game registers.
 */
import { describe, expect, it, vi } from 'vitest';
import type { Registry } from '../../src/core';
import type { BonusSectionDef } from '../../src/content';
import type * as bonusSections from '../../src/content/bonusSections';
import {
  BONUS_SECTIONS,
  BUILDINGS,
  CONTRACTS,
  ITEMS,
  registerCartographer,
  UPGRADES,
} from '../../src/content';
import { defaultRunChoices, lockedBuildingQuests, newProfile, startRun } from '../../src/meta';
import { availableContracts } from '../../src/meta/prepare/contracts';
import { milestoneTargets } from '../../src/meta/milestones';
import { ALL_RENDERERS } from '../../src/ui/codex/registry';

type Sections = typeof bonusSections;

vi.mock('../../src/content/bonusSections', async (original) => {
  const real = await original<Sections>();
  const core = await vi.importActual<{ Registry: typeof Registry }>('../../src/core');
  const empty = new core.Registry<BonusSectionDef>('bonus section');
  return { ...real, BONUS_SECTIONS: empty, BONUS_SECTION_KIND: { ...real.BONUS_SECTION_KIND, registry: empty }, defineBonusSection: <T>(def: T): T => def };
});

const counts = () => [BUILDINGS.all().length, CONTRACTS.all().length, ITEMS.all().length, UPGRADES.all().length];

describe('the Cartographer with no section type in the game', () => {
  it('registers nothing, however often it is asked', () => {
    expect(BONUS_SECTIONS.all()).toEqual([]);
    const before = counts();
    registerCartographer();
    registerCartographer();
    expect(counts()).toEqual(before);
    expect(BUILDINGS.has('building.cartographer')).toBe(false);
    expect(CONTRACTS.has('contract.surveyors_case')).toBe(false);
    expect(ITEMS.has('item.surveyors_case')).toBe(false);
    expect(UPGRADES.all().filter((n) => n.lostChart !== undefined)).toEqual([]);
    // Prospector's Eye (ETH-190) alone never opens the Cartographer.
    expect(UPGRADES.has('upgrade.prospectors_eye')).toBe(false);
  });

  it('shows no quest, milestone or Codex entry, and opens no section', () => {
    const profile = newProfile();
    const ids = [...availableContracts(profile), ...lockedBuildingQuests(profile).map((q) => q.def)].map((d) => d.id);
    expect(ids).not.toContain('contract.surveyors_case');
    expect(milestoneTargets().map((t) => t.id)).not.toContain('building.cartographer');
    for (const renderer of ALL_RENDERERS.filter((r) => r.registry === BUILDINGS || r.registry === (UPGRADES as unknown))) {
      expect(renderer.registry.all().filter((def) => renderer.visible?.(def, profile, profile.codex.entries) !== false), renderer.label).toEqual([]);
    }
    expect(startRun(profile, defaultRunChoices(), 3).config.openSections).toBeUndefined();
  });
});
