/** The goal (ETH-227): which upgrade the goal line shows, and the pin's life. */
import { describe, expect, it } from 'vitest';
import { maxRank, UPGRADES } from '../../src/content';
import {
  canBeGoal,
  currentGoal,
  decodeSave,
  emptyCurrencies,
  encodeSave,
  milestoneTargets,
  newProfile,
  pinGoal,
  purchase,
  resetTree,
} from '../../src/meta';
import type { Profile } from '../../src/meta';

const HARDY = 'upgrade.hardy_recruits'; // 120 then 180 Renown
const RATIONS = 'upgrade.field_rations'; // needs Hardy Recruits
const BOUNTY = 'upgrade.contract_bounty'; // 240
const STRAPS = 'upgrade.fitted_straps'; // in the Smithy, locked at first

/** Every tier and sealed node open, with the Guild Hall the only building. */
const LATER_BUILDINGS = ['building.smithy', 'building.library', 'building.cartographer'];
const OPEN = milestoneTargets().filter((t) => !LATER_BUILDINGS.includes(t.id)).map((t) => ({ id: t.id, run: 1 }));

function profile(renown: number, opened = true): Profile {
  const base = newProfile();
  return {
    ...base,
    currencies: { ...base.currencies, renown },
    milestones: { unlocked: opened ? OPEN : [] },
  };
}

const owning = (p: Profile, ...ids: string[]): Profile => ({ ...p, upgrades: { owned: ids, ranks: {} } });

describe('the automatic pick', () => {
  it('takes the upgrade with the highest banked share, the cheaper on a tie', () => {
    // Nothing banked: every share is 0, so the cheapest wins.
    const goal = currentGoal(profile(0));
    expect(goal?.node.id).toBe(HARDY);
    expect(goal).toMatchObject({ rank: 1, pinned: false, main: { currency: 'renown', price: 120, have: 0 } });
    expect(currentGoal(profile(100))?.node.id).toBe(HARDY);
  });

  it('passes over affordable upgrades while another is left', () => {
    const goal = currentGoal(profile(150));
    expect(goal?.node.id).not.toBe(HARDY);
    expect(goal?.check).toMatchObject({ ok: false, status: 'expensive' });
    expect(goal?.main?.price).toBeGreaterThan(150);
  });

  it('shows the cheapest affordable one when all are', () => {
    const goal = currentGoal(profile(1_000_000));
    expect(goal?.check.ok).toBe(true);
    expect(goal?.node.id).toBe(HARDY);
  });

  it('never picks a locked upgrade or one in a locked building', () => {
    for (const renown of [0, 150, 1000, 1_000_000]) {
      const goal = currentGoal({ ...profile(renown, false), currencies: { ...emptyCurrencies(), renown, trophies: 1_000_000 } });
      expect(goal?.node.building).toBe('building.guild_hall');
      expect(goal?.check.ok || (goal?.check.ok === false && goal.check.status === 'expensive')).toBe(true);
    }
    expect(currentGoal(profile(150))?.node.id).not.toBe(RATIONS); // needs Hardy Recruits
    expect(canBeGoal(profile(0, false), STRAPS)).toBe(false);
  });

  it('works toward the next rank of a ranked upgrade', () => {
    const goal = currentGoal(owning(profile(0), HARDY));
    const ranked = currentGoal(pinGoal(owning(profile(0), HARDY), HARDY));
    expect(ranked).toMatchObject({ rank: 2, main: { price: 180 } });
    expect(goal).not.toBeNull();
  });

  it('is null when nothing is left to buy', () => {
    const all = UPGRADES.all();
    const done: Profile = {
      ...profile(10),
      upgrades: {
        owned: all.map((u) => u.id),
        ranks: Object.fromEntries(all.filter((u) => maxRank(u) > 1).map((u) => [u.id, maxRank(u)])),
      },
    };
    expect(currentGoal(done)).toBeNull();
  });

  it('can pick as of another balance while measuring the current one', () => {
    const goal = currentGoal(profile(150), emptyCurrencies());
    expect(goal?.node.id).toBe(HARDY);
    expect(goal?.main?.have).toBe(150);
    expect(goal?.check.ok).toBe(true);
  });
});

describe('the pin', () => {
  it('wins over the pick, even when locked', () => {
    const goal = currentGoal(pinGoal(profile(500), RATIONS));
    expect(goal).toMatchObject({ pinned: true, node: { id: RATIONS }, check: { ok: false, status: 'locked' } });
  });

  it('is cleared by buying the upgrade, at any rank, and by nothing else', () => {
    const rich = profile(10_000);
    expect(purchase(pinGoal(rich, HARDY), HARDY).goal.pinned).toBeNull();
    const second = pinGoal(purchase(rich, HARDY), HARDY);
    expect(purchase(second, HARDY).goal.pinned).toBeNull();
    expect(purchase(pinGoal(rich, BOUNTY), HARDY).goal.pinned).toBe(BOUNTY);
  });

  it('stays through a reset that locks the upgrade again', () => {
    const bought = purchase(profile(10_000), HARDY);
    const pinned = pinGoal(bought, RATIONS);
    const reset = resetTree(pinned, 'building.guild_hall');
    expect(reset.goal.pinned).toBe(RATIONS);
    expect(currentGoal(reset)).toMatchObject({ pinned: true, check: { ok: false, status: 'locked' } });
  });

  it('refuses what cannot be a goal, and unpins with null', () => {
    expect(() => pinGoal(profile(0, false), STRAPS)).toThrow(RangeError);
    expect(() => pinGoal(profile(0), 'upgrade.no_such_thing')).toThrow(RangeError);
    expect(pinGoal(pinGoal(profile(0), BOUNTY), null).goal.pinned).toBeNull();
  });

  it('is ignored for an unknown, fully bought or unshown upgrade', () => {
    const at = (p: Profile, pinned: string) => currentGoal({ ...p, goal: { pinned } });
    expect(at(profile(0), 'upgrade.no_such_thing')?.pinned).toBe(false);
    expect(at(owning(profile(0), 'upgrade.second_berth'), 'upgrade.second_berth')?.pinned).toBe(false);
    expect(at(profile(0, false), STRAPS)?.pinned).toBe(false);
  });
});

describe('the pin in the save', () => {
  it('survives export and import', () => {
    const decoded = decodeSave(encodeSave(pinGoal(profile(0), BOUNTY), 1));
    expect(decoded.ok && decoded.profile.goal.pinned).toBe(BOUNTY);
  });

  it('starts empty from a save without it', () => {
    const save = JSON.parse(encodeSave(profile(0), 1)) as { slices: Record<string, unknown> };
    delete save.slices.goal;
    const decoded = decodeSave(JSON.stringify(save));
    expect(decoded.ok && decoded.profile.goal).toEqual({ pinned: null });
  });

  it('rejects an id that is not an upgrade id', () => {
    const save = JSON.parse(encodeSave(profile(0), 1)) as { slices: Record<string, { data: unknown }> };
    (save.slices.goal as { data: unknown }).data = { pinned: 'monster.cave_rat' };
    expect(decodeSave(JSON.stringify(save)).ok).toBe(false);
  });
});
