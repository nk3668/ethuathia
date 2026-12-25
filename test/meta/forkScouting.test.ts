/** The Cartographer's two fork scouting nodes in the town and the harness (ETH-417). */
import { describe, expect, it } from 'vitest';
import { UPGRADES } from '../../src/content';
import { applyRunResult, buildRunConfig, canPurchase, describeGrant, newProfile, purchase, resetTree, startRun } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { defaultRunChoices } from '../../src/meta/prepare';
import { emptyRunResult } from '../../src/sim';
import { townRunGrants } from '../../src/ui/prepare/hubSummary';
import { parseSimArgs } from '../../tools/headless/args';
import { buildHeadlessConfig } from '../../tools/headless/config';

const RUBBINGS = 'upgrade.waymark_rubbings';
const GAZETTEER = 'upgrade.field_gazetteer';
const BUILDING = 'building.cartographer';

/** A guild with the Cartographer open and `n` Chart Fragments. */
function open(n = 100): Profile {
  const p = applyRunResult(newProfile(), emptyRunResult('victory'));
  return { ...p, milestones: { unlocked: [...p.milestones.unlocked, { id: BUILDING, run: 1 }] }, currencies: { ...p.currencies, fragments: n } };
}
const scoutingOf = (profile: Profile) => buildRunConfig(profile, defaultRunChoices(), 5).forkScouting;

describe('the nodes', () => {
  it('are two linked Tier I nodes at 8 and 16 Fragments, with no Lost Chart', () => {
    const [first, second] = [UPGRADES.get(RUBBINGS), UPGRADES.get(GAZETTEER)];
    expect([first.name, first.cost, first.requires]).toEqual(['Waymark Rubbings', { fragments: 8 }, []]);
    expect([second.name, second.cost, second.requires]).toEqual(['Field Gazetteer', { fragments: 16 }, [RUBBINGS]]);
    for (const node of [first, second]) {
      expect(node.building).toBe(BUILDING);
      expect(node.lostChart).toBeUndefined();
      expect(node.description).toContain('next descent');
      // Both count as a run bonus on Prepare, and word what they give without a number.
      expect(townRunGrants(node)).toHaveLength(1);
      expect(node.grants.map((g) => describeGrant(g))[0]).not.toContain('+');
    }
  });

  it('sells the second only after the first', () => {
    expect(canPurchase(open(), GAZETTEER).ok).toBe(false);
    expect(canPurchase(purchase(open(), RUBBINGS), GAZETTEER).ok).toBe(true);
  });

  it('carry into the run, and out again on a respec', () => {
    const one = purchase(open(), RUBBINGS);
    const both = purchase(one, GAZETTEER);
    expect(buildRunConfig(open(), defaultRunChoices(), 5)).not.toHaveProperty('forkScouting');
    expect([scoutingOf(one), scoutingOf(both)]).toEqual([1, 2]);
    expect(both.currencies.fragments).toBe(76);
    const reset = resetTree(both, BUILDING, { runActive: false });
    expect(reset.currencies.fragments).toBe(100);
    expect(buildRunConfig(reset, defaultRunChoices(), 5)).not.toHaveProperty('forkScouting');
  });

  it('keep the scouting on a rematch while they are owned, and lose it after a respec', () => {
    const owned = purchase(purchase(open(), RUBBINGS), GAZETTEER);
    const first = startRun(owned, defaultRunChoices(), 7);
    expect(first.config.forkScouting).toBe(2);
    expect(startRun(first.profile, defaultRunChoices(), 7, first.config).config.forkScouting).toBe(2);
    expect(startRun(first.profile, defaultRunChoices(), 8).config.forkScouting).toBe(2);
    // As for other start perks, a Rematch takes what the town owns now, not what the run it repeats had.
    const reset = resetTree(first.profile, BUILDING, { runActive: false });
    expect(startRun(reset, defaultRunChoices(), 7, first.config).config).not.toHaveProperty('forkScouting');
  });
});

describe('the harness', () => {
  it('takes --fork-scouting, and leaves the field out without it', () => {
    expect(buildHeadlessConfig()).not.toHaveProperty('forkScouting');
    expect(parseSimArgs([]).forkScouting).toBe(0);
    expect(parseSimArgs(['--fork-scouting', '2']).forkScouting).toBe(2);
    expect(buildHeadlessConfig({ forkScouting: 2 }).forkScouting).toBe(2);
    expect(() => parseSimArgs(['--fork-scouting', '3'])).toThrow(/--fork-scouting/);
  });
});
