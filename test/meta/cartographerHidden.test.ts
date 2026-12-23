/**
 * The shipped game has no bonus section type yet, so the Cartographer (ETH-301) must add nothing to it:
 * no building, quest, case, chart or Codex entry. Nothing is registered in this file.
 *
 * This describes the game only until Wave 14 registers its first section type. The first test then fails on
 * purpose: replace this file with one that checks what the shipped game shows once it has a chart to sell.
 */
import { describe, expect, it } from 'vitest';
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
      expect(renderer.registry.all().filter((def) => renderer.visible?.(def, profile) !== false), renderer.label).toEqual([]);
    }
    expect(startRun(profile, defaultRunChoices(), 3).config.openSections).toBeUndefined();
  });
});
