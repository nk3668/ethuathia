/**
 * Prospector's Eye in the town (ETH-190), with a test section type so the Cartographer is in the game
 * (registered in this file only). What the bonus does on a floor is `test/sim/lootMagic.test.ts`.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { maxRank, MAX_LOOT_MAGIC, rankPrice, registerCartographer, UPGRADES } from '../../src/content';
import {
  applyRunResult,
  buildRunConfig,
  checkRunConfig,
  describeGrant,
  newProfile,
  purchase,
  rankOf,
  resetTree,
  startRun,
  upgradeShare,
} from '../../src/meta';
import type { Profile } from '../../src/meta';
import { defaultRunChoices } from '../../src/meta/prepare';
import { emptyRunResult } from '../../src/sim';
import { parseSimArgs } from '../../tools/headless/args';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { registerTestSection } from '../../tools/testSection';
import { cloneTestSection } from '../sectionClone';

const EYE = 'upgrade.prospectors_eye';
const BUILDING = 'building.cartographer';

/** A guild with the Cartographer open and `n` Chart Fragments. */
function open(n = 100): Profile {
  const p = applyRunResult(newProfile(), emptyRunResult('victory'));
  return { ...p, milestones: { unlocked: [...p.milestones.unlocked, { id: BUILDING, run: 1 }] }, currencies: { ...p.currencies, fragments: n } };
}
const ranks = (n: number) => Array.from({ length: n }).reduce<Profile>((p) => purchase(p, EYE), open());

beforeAll(() => {
  registerTestSection();
  cloneTestSection('section.elder_grove', 'Elder Grove');
  registerCartographer();
});

describe('the node', () => {
  it('is a three-rank Tier I node at 4, 8 and 16 Fragments, with no Lost Chart', () => {
    const node = UPGRADES.get(EYE);
    expect(node).toMatchObject({ name: 'Prospector’s Eye', building: BUILDING, tier: 1, requires: [] });
    expect(node.lostChart).toBeUndefined();
    expect(maxRank(node)).toBe(3);
    expect([1, 2, 3].map((r) => rankPrice(node, r))).toEqual([{ fragments: 4 }, { fragments: 8 }, { fragments: 16 }]);
  });

  it('gives its numbers per rank in the description and the grant text', () => {
    const node = UPGRADES.get(EYE);
    expect(node.description).toContain('+5 points to the chance floor gear is enchanted, +5 to an affix and +3 to a special enchantment');
    expect(node.description).toContain('next descent');
    expect(node.grants.map((g) => describeGrant(g, 3))).toEqual([
      '+15 points to the chance floor gear is enchanted, +15 to an affix and +9 to a special enchantment',
    ]);
  });

  it('costs 28 Fragments in all, and a respec refunds them', () => {
    const owned = ranks(3);
    expect(rankOf(owned, EYE)).toBe(3);
    expect(owned.currencies.fragments).toBe(72);
    const reset = resetTree(owned, BUILDING, { runActive: false });
    expect(reset.currencies.fragments).toBe(100);
    expect(rankOf(reset, EYE)).toBe(0);
    expect(buildRunConfig(reset, defaultRunChoices(), 5)).not.toHaveProperty('lootMagic');
  });

  it('counts towards the upgrade share like any ordinary node', () => {
    // The fork scouting nodes (ETH-417) and the Tripwire Ledger (ETH-046) are the other three.
    expect(upgradeShare(open(), BUILDING)).toMatchObject({ bought: 0, total: 4 });
    expect(upgradeShare(ranks(3), BUILDING)).toMatchObject({ bought: 1, total: 4 });
  });
});

describe('the run config', () => {
  it('leaves the field out while the node is unowned', () => {
    expect(buildRunConfig(open(), defaultRunChoices(), 5)).not.toHaveProperty('lootMagic');
    expect(buildHeadlessConfig()).not.toHaveProperty('lootMagic');
  });

  it('carries the ranks from the next descent, Rematch included', () => {
    const before = startRun(open(), defaultRunChoices(), 5);
    const bought = purchase(purchase(before.profile, EYE), EYE);
    const rematch = startRun(bought, defaultRunChoices(), 5, before.config).config;
    expect(rematch.lootMagic).toBe(2);
    expect(checkRunConfig(rematch)).toEqual([]);
  });

  it('rejects ranks out of range', () => {
    const config = buildRunConfig(ranks(3), defaultRunChoices(), 5);
    expect(config.lootMagic).toBe(3);
    for (const bad of [-1, 1.5, MAX_LOOT_MAGIC + 1, Number.NaN]) {
      expect(checkRunConfig({ ...config, lootMagic: bad }), String(bad)).toEqual([expect.stringContaining('lootMagic')]);
    }
  });

  it('can be fielded by the harness by node or by --loot-magic', () => {
    expect(buildHeadlessConfig({ upgrades: [`${EYE}*3`] }).lootMagic).toBe(3);
    expect(buildHeadlessConfig({ lootMagic: 2 }).lootMagic).toBe(2);
    expect(parseSimArgs([]).lootMagic).toBe(0);
    expect(parseSimArgs(['--loot-magic', '3']).lootMagic).toBe(3);
    expect(() => parseSimArgs(['--loot-magic', '9'])).toThrow(/--loot-magic/);
    expect(() => parseSimArgs(['--loot-magic', ''])).toThrow(/--loot-magic/);
  });
});
