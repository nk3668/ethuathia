/**
 * The goal (ETH-227) on prices no upgrade has yet: two currencies, Favor per deity, free, equal
 * prices, and a pick-one respec. The nodes are registered for this file only.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { UPGRADES } from '../../src/content';
import type { UpgradeNodeDef } from '../../src/content';
import { currentGoal, newProfile, pinGoal, respec } from '../../src/meta';
import type { Currencies, Profile } from '../../src/meta';

function add(id: string, cost: Record<string, number>, extra: Partial<UpgradeNodeDef> = {}): UpgradeNodeDef {
  const base = UPGRADES.get('upgrade.second_berth');
  return UPGRADES.register({ ...base, id, name: id, requires: [], grants: [], cost, ...extra });
}

beforeAll(() => {
  add('upgrade.test_two', { renown: 1000, trophies: 100 });
  add('upgrade.test_favor', { 'favor:deity.a': 10, 'favor:deity.b': 4 });
  add('upgrade.test_free', {});
  add('upgrade.test_twin_a', { renown: 5 });
  add('upgrade.test_twin_b', { renown: 5 });
  add('upgrade.test_left', { renown: 5000 }, { exclusiveGroup: 'group.test' });
  add('upgrade.test_right', { renown: 5000 }, { exclusiveGroup: 'group.test' });
});

const profile = (currencies: Partial<Currencies> = {}): Profile => {
  const base = newProfile();
  return { ...base, currencies: { ...base.currencies, ...currencies } };
};

describe('goal prices', () => {
  it('shows the currency furthest from its price, and lists them all', () => {
    const goal = currentGoal(pinGoal(profile({ renown: 900, trophies: 20 }), 'upgrade.test_two'));
    expect(goal?.parts.map((p) => [p.currency, p.have, p.price])).toEqual([
      ['renown', 900, 1000],
      ['trophies', 20, 100],
    ]);
    expect(goal?.main?.currency).toBe('trophies');
  });

  it('counts Favor per deity', () => {
    const goal = currentGoal(pinGoal(profile({ favor: { 'deity.a': 9 } }), 'upgrade.test_favor'));
    expect(goal?.main).toMatchObject({ currency: 'favor', deity: 'deity.b', have: 0, price: 4 });
  });

  it('has nothing to count for a free upgrade', () => {
    const goal = currentGoal(pinGoal(profile(), 'upgrade.test_free'));
    expect(goal?.parts).toEqual([]);
    expect(goal?.main).toBeNull();
    expect(goal?.check.ok).toBe(true);
  });

  it('breaks a tie of share and price by content order', () => {
    expect(currentGoal(profile())?.node.id).toBe('upgrade.test_twin_a');
  });

  it('keeps the pin through a pick-one respec', () => {
    const chosen: Profile = { ...profile(), upgrades: { owned: ['upgrade.test_left'], ranks: {} } };
    const pinned = pinGoal(chosen, 'upgrade.test_right');
    expect(currentGoal(pinned)?.check).toMatchObject({ ok: false, status: 'excluded' });
    expect(respec(pinned, 'group.test').goal.pinned).toBe('upgrade.test_right');
  });
});
