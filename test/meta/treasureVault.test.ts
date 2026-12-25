/**
 * The Treasure Vault is the game's own section type (ETH-304), so the Cartographer comes with it: from a
 * new profile up to a descent that holds the chart.
 */
import { describe, expect, it } from 'vitest';
import { BONUS_SECTIONS, BUILDINGS, chartHeld, chartNeeded, CONTRACTS, UPGRADES } from '../../src/content';
import { applyRunResult, buildRunConfig, canPurchase, isMilestoneOpen, newProfile, purchase, questOffer } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { defaultRunChoices } from '../../src/meta/prepare';
import { checkGame, createRun, emptyRunResult, planFloor } from '../../src/sim';

const VAULT = 'section.treasure_vault';
const PLANS = 'upgrade.vault_plans';
const CHART = 'chart.strongroom_survey';
const BUILDING = 'building.cartographer';
const QUEST = 'contract.surveyors_case';

const underfoldOpen = () => applyRunResult(newProfile(), emptyRunResult('victory'));
const opened = () =>
  applyRunResult(underfoldOpen(), {
    ...emptyRunResult('retreat'),
    extras: { 'quests.objectives': [{ key: `contract:${QUEST}`, owner: { kind: 'contract', id: QUEST }, status: 'complete' }] },
  });
const ready = (): Profile => ({ ...opened(), currencies: { ...opened().currencies, fragments: 15 }, lostCharts: { owned: [CHART] } });

describe('the Treasure Vault from a new profile', () => {
  it('puts the Cartographer, its quest, Prospector’s Eye and Vault Plans in the game', () => {
    expect(BONUS_SECTIONS.has(VAULT)).toBe(true);
    expect([BUILDINGS.has(BUILDING), CONTRACTS.has(QUEST), UPGRADES.has(PLANS), UPGRADES.has('upgrade.prospectors_eye')]).toEqual([true, true, true, true]);
    expect(checkGame()).toEqual([]);
  });

  it('offers nothing of them to a new guild', () => {
    const profile = newProfile();
    expect(isMilestoneOpen(profile, BUILDING)).toBe(false);
    expect(questOffer(profile, CONTRACTS.get(QUEST))).toEqual({ state: 'locked', need: 'Open The Underfold first' });
    expect(canPurchase({ ...profile, currencies: { ...profile.currencies, fragments: 100 } }, PLANS)).toMatchObject({ ok: false, status: 'locked' });
    expect(buildRunConfig(profile, defaultRunChoices(), 1).openSections ?? []).toEqual([]);
  });

  it('seals the vault until the plans are bought, and then opens it', () => {
    expect(buildRunConfig(opened(), defaultRunChoices(), 1).openSections ?? []).toEqual([]);
    expect(canPurchase(opened(), PLANS)).toMatchObject({ ok: false, status: 'locked' });
    const bought = purchase(ready(), PLANS);
    expect(buildRunConfig(bought, defaultRunChoices(), 1).openSections).toEqual([VAULT]);
    expect(chartNeeded(VAULT)).toBe('It needs Vault Plans, sold by the Cartographer. A chart bought during a run works from the next descent.');
    expect(chartHeld(VAULT)).toContain('Vault Plans');
  });

  it('puts one vault beside a floor of a new guild’s first dungeon, gate and all', () => {
    // Forced, past the live chance (ETH-406): this is about the vault beside a floor.
    const state = createRun({ ...buildRunConfig(newProfile(), defaultRunChoices(), 5), bonusSections: 'all', forks: {} }, 5);
    const floors = Object.keys(state.dungeon.nodes).map((id) => state.floors[id]?.section?.type ?? planFloor(state, id).section?.type);
    expect(floors.filter((type) => type === VAULT)).toHaveLength(1);
  });
});
