/**
 * The Far Muster and Guild Hall Tier III (ETH-210): the contract `dungeon` field (checks, offer, Prepare
 * fallback), the quest that opens rows 7 to 9, the no-floor order check and the Tier III nodes.
 */
import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  CONTRACT_COLD_ANVIL,
  CONTRACT_FAR_MUSTER,
  CONTRACT_RECOVER_RELIC,
  CONTRACT_STAR_IRON,
  CONTRACTS,
  checkBuildingQuests,
  DUNGEON_OLD_DELVE,
  DUNGEON_UNDERFOLD,
  ITEM_STAR_IRON,
  tierGateId,
  UPGRADES,
} from '../../src/content';
import type { ContractDef } from '../../src/content';
import {
  applyRunResult,
  availableContracts,
  buildRunConfig,
  canPurchase,
  capacity,
  chosenContracts,
  contractSlots,
  defaultRunChoices,
  isMilestoneOpen,
  newProfile,
  questOffer,
} from '../../src/meta';
import type { Profile } from '../../src/meta';
import { emptyRunResult } from '../../src/sim';
import type { RunResult } from '../../src/sim';

const GATE = tierGateId('building.guild_hall', 7);
const hall = (tiers: readonly [number, number]) =>
  UPGRADES.all().filter((n) => n.building === 'building.guild_hall' && n.tier >= tiers[0] && n.tier <= tiers[1]);

const own = (profile: Profile, ids: readonly string[]): Profile => ({
  ...profile,
  upgrades: { owned: [...profile.upgrades.owned, ...ids], ranks: { ...profile.upgrades.ranks } },
});
/** One node of every pick-one group, every unranked node (ranks are counted by `own` as owned = full). */
const bought = (tiers: readonly [number, number]): string[] => {
  const seen = new Set<string>();
  return hall(tiers).flatMap((n) => {
    if (n.exclusiveGroup !== undefined) {
      if (seen.has(n.exclusiveGroup)) return [];
      seen.add(n.exclusiveGroup);
    }
    return [n.id];
  });
};
const fullRanks = (ids: readonly string[]): Record<string, number> =>
  Object.fromEntries(ids.map((id) => [id, UPGRADES.get(id).ranks?.max ?? 1]));
const done = (id: string, outcome: RunResult['outcome']): RunResult => ({
  ...emptyRunResult(outcome),
  extras: { 'quests.objectives': [{ key: `contract:${id}`, owner: { kind: 'contract', id }, status: 'complete' }] },
});
const withMoney = (p: Profile): Profile => ({ ...p, currencies: { ...p.currencies, renown: 1_000_000 } });

/** A profile with Tier II open and the Underfold unlocked (a first win), and every Tier I and II node bought. */
function veteran(): Profile {
  const ids = bought([1, 6]);
  let p = withMoney(newProfile());
  p = applyRunResult(p, done('contract.long_muster', 'victory'));
  p = own(p, ids);
  return { ...p, upgrades: { ...p.upgrades, ranks: fullRanks(ids) } };
}

describe('the contract dungeon field', () => {
  it('lets a floor quest ask for the floor its own dungeon guarantees, and no deeper', () => {
    expect(CONTRACT_FAR_MUSTER.dungeon).toBe(DUNGEON_UNDERFOLD.id);
    expect(checkBuildingQuests(CONTRACTS.all())).toEqual([]);
    const wrongHome: ContractDef = { ...CONTRACT_FAR_MUSTER, dungeon: DUNGEON_OLD_DELVE.id };
    expect(checkBuildingQuests([wrongHome]).join('\n')).toMatch(/asks for floor 14, but "dungeon.old_delve" can be as shallow as 9 floors/);
    const noHome: ContractDef = { ...CONTRACT_FAR_MUSTER, dungeon: undefined };
    expect(checkBuildingQuests([noHome]).join('\n')).toMatch(/asks for floor 14, but a dungeon can be as shallow as 9 floors/);
    const tooDeep: ContractDef = { ...CONTRACT_FAR_MUSTER, objective: { kind: 'reach', depth: 22 } };
    expect(checkBuildingQuests([tooDeep]).join('\n')).toMatch(/asks for floor 22, but "dungeon.underfold" can be as shallow as 21 floors/);
  });

  it('is The Far Muster: reach floor 14 in the Underfold, 500 Renown, opens Guild Hall rows 7 to 9', () => {
    expect(CONTRACT_FAR_MUSTER.objective).toEqual({ kind: 'reach', depth: 14 });
    expect(CONTRACT_FAR_MUSTER.reward).toEqual({ renown: 500 });
    expect(CONTRACT_FAR_MUSTER.opens).toEqual({ building: 'building.guild_hall', fromTier: 7 });
    expect(BUILDINGS.get('building.guild_hall').tierGates?.map((g) => g.fromTier)).toEqual([4, 7]);
  });

  it('checks the order of a quest with no floor against its dungeon\'s deepest floor (depth.max)', () => {
    // A bottom-floor Smithy opener (Old Delve, deepest floor 12) is not shallower than Star-Iron's floor 5.
    const bottom: ContractDef = { ...CONTRACT_COLD_ANVIL, objective: { kind: 'recover', item: ITEM_STAR_IRON.id } };
    expect(checkBuildingQuests([bottom, CONTRACT_STAR_IRON]).join('\n')).toMatch(
      /contract "contract.star_iron": asks for floor 5, which is not deeper than floor 12 asked by "contract.cold_anvil"/,
    );
    // After a floor 3 opener a bottom-floor tier quest is deeper, so it passes.
    const bottomTier: ContractDef = { ...CONTRACT_STAR_IRON, objective: { kind: 'recover', item: ITEM_STAR_IRON.id } };
    expect(checkBuildingQuests([CONTRACT_COLD_ANVIL, bottomTier])).toEqual([]);
  });
});

describe('offering a dungeon contract', () => {
  it('is hidden until the Underfold is open, then only offered into the Underfold', () => {
    const fresh = newProfile();
    expect(availableContracts(fresh, DUNGEON_OLD_DELVE.id).map((d) => d.id)).not.toContain(CONTRACT_FAR_MUSTER.id);
    const vet = veteran();
    expect(isMilestoneOpen(vet, DUNGEON_UNDERFOLD.id)).toBe(true);
    expect(questOffer(vet, CONTRACT_FAR_MUSTER)).toEqual({ state: 'offered' });
    expect(availableContracts(vet, DUNGEON_UNDERFOLD.id).map((d) => d.id)).toContain(CONTRACT_FAR_MUSTER.id);
    expect(availableContracts(vet, DUNGEON_OLD_DELVE.id).map((d) => d.id)).not.toContain(CONTRACT_FAR_MUSTER.id);
  });

  it('waits for half of Tiers I and II to be bought', () => {
    const open = applyRunResult(withMoney(newProfile()), done('contract.long_muster', 'victory'));
    expect(questOffer(open, CONTRACT_FAR_MUSTER).state).toBe('locked');
    expect(questOffer(newProfile(), CONTRACT_FAR_MUSTER).state).toBe('hidden');
  });

  it('drops the contract and falls back when the run goes into another dungeon, and keeps the pick for later', () => {
    const vet = veteran();
    const choice = { contractIds: [CONTRACT_FAR_MUSTER.id] };
    expect(chosenContracts(vet, choice, DUNGEON_UNDERFOLD.id).map((d) => d.id)).toEqual([CONTRACT_FAR_MUSTER.id]);
    expect(chosenContracts(vet, choice, DUNGEON_OLD_DELVE.id).map((d) => d.id)).toEqual([CONTRACT_RECOVER_RELIC.id]);
    const choices = (dungeonId: string) => ({ ...defaultRunChoices(), dungeon: { dungeonId }, contracts: choice });
    expect(buildRunConfig(vet, choices(DUNGEON_OLD_DELVE.id), 5).contracts).toEqual([CONTRACT_RECOVER_RELIC.id]);
    expect(buildRunConfig(vet, choices(DUNGEON_UNDERFOLD.id), 5).contracts).toEqual([CONTRACT_FAR_MUSTER.id]);
  });
});

describe('Guild Hall Tier III', () => {
  it('stays locked until the Far Muster is done and the party walks out, not on a wipe', () => {
    const base = veteran();
    expect(isMilestoneOpen(base, GATE)).toBe(false);
    expect(canPurchase(base, 'upgrade.charter_premiums')).toMatchObject({ ok: false, status: 'locked' });
    expect(isMilestoneOpen(applyRunResult(base, done(CONTRACT_FAR_MUSTER.id, 'wipe')), GATE)).toBe(false);
    for (const outcome of ['retreat', 'victory'] as const) {
      const after = applyRunResult(base, done(CONTRACT_FAR_MUSTER.id, outcome));
      expect(isMilestoneOpen(after, GATE), outcome).toBe(true);
      expect(canPurchase(after, 'upgrade.charter_premiums')).toEqual({ ok: true });
      expect(canPurchase(after, 'upgrade.company_standards')).toEqual({ ok: true });
    }
  });

  it('has rows 7 and 9 pick-one and row 8 open to both, every row a numeric beside a capability', () => {
    const nodes = hall([7, 9]);
    expect(nodes.map((n) => n.id).sort()).toEqual(
      [
        'upgrade.charter_premiums',
        'upgrade.company_standards',
        'upgrade.council_of_habits',
        'upgrade.couriers_tonics',
        'upgrade.deep_seminars',
        'upgrade.third_contract_board',
      ].sort(),
    );
    const group = (g: string) => nodes.filter((n) => n.exclusiveGroup === g).map((n) => n.id).sort();
    expect(group('guild_hall.row7')).toEqual(['upgrade.charter_premiums', 'upgrade.couriers_tonics']);
    expect(group('guild_hall.row9')).toEqual(['upgrade.council_of_habits', 'upgrade.third_contract_board']);
    expect(nodes.filter((n) => n.tier === 8 && n.exclusiveGroup === undefined)).toHaveLength(2);
    expect(UPGRADES.get('upgrade.charter_premiums').ranks).toEqual({ max: 3, costGrowth: 1.5 });
  });

  it('can reach 4 contract slots (with 2 habit slots) or 3 habit slots (with at most 3 contract slots), never both', () => {
    const base = withMoney(newProfile());
    const slotsFor = (ids: string[]) => {
      const p = own(base, ids);
      return { contracts: contractSlots(p), habits: capacity(p, 'habitSlots', 1) };
    };
    // Contract line: Board (row 3), Second Board (row 6), Third Board (row 9) with the Library's Field Habits.
    expect(slotsFor(['upgrade.contract_board', 'upgrade.second_contract_board', 'upgrade.third_contract_board', 'upgrade.field_habits'])).toEqual({ contracts: 4, habits: 2 });
    // Habit line: Field Habits, Habit Tutor, Council of Habits (a raw 4, which Prepare clamps to MAX_HABITS 3).
    expect(slotsFor(['upgrade.field_habits', 'upgrade.rule_clerk', 'upgrade.council_of_habits'])).toEqual({ contracts: 1, habits: 4 });
  });
});
