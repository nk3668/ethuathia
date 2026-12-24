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
  defineContract,
  MAX_HABITS,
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
  purchase,
  checkRunConfig,
  chosenContracts,
  contractSlots,
  defaultRunChoices,
  habitSlotsOf,
  isMilestoneOpen,
  isTierQuestHidden,
  masteryBonusPercent,
  newProfile,
  questOffer,
  upgradeBonusModifiers,
  upgradePartyBundles,
  upgradeStartConfig,
} from '../../src/meta';
import type { Profile } from '../../src/meta';
import { createRun, emptyRunResult, getStat } from '../../src/sim';
import type { EntityId } from '../../src/sim';
import type { RunConfig, RunResult } from '../../src/sim';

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

  it('is locked, naming the dungeon, while the Underfold is shut (the gate tooltip reads this)', () => {
    // Tier II open by a retreat, so no win has opened the Underfold.
    const shut = applyRunResult(withMoney(newProfile()), done('contract.long_muster', 'retreat'));
    expect(isMilestoneOpen(shut, DUNGEON_UNDERFOLD.id)).toBe(false);
    expect(questOffer(shut, CONTRACT_FAR_MUSTER)).toEqual({ state: 'locked', need: 'Open The Underfold first' });
  });

  it('waits for half of Tiers I and II to be bought', () => {
    const open = applyRunResult(withMoney(newProfile()), done('contract.long_muster', 'victory'));
    expect(questOffer(open, CONTRACT_FAR_MUSTER).state).toBe('locked');
    expect(questOffer(newProfile(), CONTRACT_FAR_MUSTER).state).toBe('hidden');
  });

  it('drops the contract and falls back when the run goes into another dungeon', () => {
    const vet = veteran();
    const choice = { contractIds: [CONTRACT_FAR_MUSTER.id] };
    expect(chosenContracts(vet, choice, DUNGEON_UNDERFOLD.id).map((d) => d.id)).toEqual([CONTRACT_FAR_MUSTER.id]);
    expect(chosenContracts(vet, choice, DUNGEON_OLD_DELVE.id).map((d) => d.id)).toEqual([CONTRACT_RECOVER_RELIC.id]);
    const choices = (dungeonId: string) => ({ ...defaultRunChoices(), dungeon: { dungeonId }, contracts: choice });
    expect(buildRunConfig(vet, choices(DUNGEON_OLD_DELVE.id), 5).contracts).toEqual([CONTRACT_RECOVER_RELIC.id]);
    expect(buildRunConfig(vet, choices(DUNGEON_UNDERFOLD.id), 5).contracts).toEqual([CONTRACT_FAR_MUSTER.id]);
  });

  it('refuses a run config that takes a dungeon contract into another dungeon', () => {
    const config = { party: [], contracts: [CONTRACT_FAR_MUSTER.id] } as RunConfig;
    expect(checkRunConfig({ ...config, dungeonId: DUNGEON_OLD_DELVE.id }).join()).toMatch(/"contract.far_muster" is only offered in dungeon "dungeon.underfold", not "dungeon.old_delve"/);
    expect(checkRunConfig(config).join()).toMatch(/only offered in dungeon "dungeon.underfold"/);
    expect(checkRunConfig({ ...config, dungeonId: DUNGEON_UNDERFOLD.id }).join()).not.toMatch(/only offered in/);
  });
});

describe('a tier gate whose quest is in a shut dungeon (ETH-379)', () => {
  const reason = (p: Profile, id: string) => {
    const check = canPurchase(p, id);
    return check.ok ? '' : check.reason;
  };

  it('is hidden only for the Guild Hall Tier III, and only until the Underfold opens', () => {
    const fresh = newProfile();
    const gates = BUILDINGS.all().flatMap((b) => (b.tierGates ?? []).map((g) => [b.id, g.fromTier] as const));
    expect(gates.filter(([b, tier]) => isTierQuestHidden(fresh, b, tier))).toEqual([['building.guild_hall', 7]]);
    expect(isTierQuestHidden(veteran(), 'building.guild_hall', 7)).toBe(false);
  });

  it('gives its nodes a reason that names nothing, whether or not the tier above is open', () => {
    const tierTwoOpen = applyRunResult(withMoney(newProfile()), done('contract.long_muster', 'retreat'));
    for (const p of [newProfile(), tierTwoOpen]) {
      expect(reason(p, 'upgrade.deep_seminars')).toBe('This tier is locked: its quest has not been found yet.');
    }
    expect(reason(newProfile(), 'upgrade.medics_satchel')).toContain('The Long Muster');
    expect(reason(veteran(), 'upgrade.deep_seminars')).toBe('Tier 7 and up open when you complete the contract The Far Muster and walk out of the dungeon.');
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
      // Company Standards hangs under Charter Premiums (ETH-384).
      expect(canPurchase(purchase(after, 'upgrade.charter_premiums'), 'upgrade.company_standards')).toEqual({ ok: true });
    }
  });

  it('has rows 7 to 9 all independently unlockable, every row a numeric beside a capability', () => {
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
    expect(nodes.every((n) => n.exclusiveGroup === undefined)).toBe(true);
    expect(UPGRADES.get('upgrade.charter_premiums').ranks).toEqual({ max: 3, costGrowth: 1.5 });
  });

  it('lets players buy every contract slot and habit slot node together up to MAX_HABITS and 4 contracts', () => {
    const base = withMoney(newProfile());
    const allSlots = own(base, [
      'upgrade.contract_board',
      'upgrade.second_contract_board',
      'upgrade.third_contract_board',
      'upgrade.field_habits',
      'upgrade.rule_clerk',
      'upgrade.council_of_habits',
    ]);
    expect(contractSlots(allSlots)).toBe(4);
    expect(habitSlotsOf(allSlots)).toBe(MAX_HABITS);
    expect(habitSlotsOf(own(base, ['upgrade.field_habits', 'upgrade.rule_clerk']))).toBe(3);
  });

  it('takes four contracts in four slots into a run', () => {
    const extra = (id: string, depth: number) =>
      defineContract({ id, name: id, description: 'A fixture contract.', tags: [], objective: { kind: 'reach', depth }, reward: { renown: 10 } });
    const [one, two] = [extra('contract.test_slot_one', 2), extra('contract.test_slot_two', 3)];
    // The veteran owns the Contract Board and the Second Contract Board; the third board makes four slots.
    const p = own(veteran(), ['upgrade.third_contract_board']);
    expect(contractSlots(p)).toBe(4);
    const ids = [CONTRACT_RECOVER_RELIC.id, one.id, two.id, CONTRACT_FAR_MUSTER.id];
    expect(chosenContracts(p, { contractIds: ids }, DUNGEON_UNDERFOLD.id).map((d) => d.id)).toEqual(ids);
    expect(chosenContracts(p, { contractIds: [...ids, 'contract.long_muster'] }, DUNGEON_UNDERFOLD.id)).toHaveLength(4);
    const choices = { ...defaultRunChoices(), dungeon: { dungeonId: DUNGEON_UNDERFOLD.id }, contracts: { contractIds: ids } };
    const config = buildRunConfig(p, choices, 6);
    expect(config.contracts).toEqual(ids);
    expect(createRun({ ...config, party: config.party.slice(0, 1) }, 6).config.contracts).toEqual(ids);
  });

  it('applies the Tier III grants in a run', () => {
    const ranks = { 'upgrade.charter_premiums': 2, 'upgrade.company_standards': 3, 'upgrade.deep_seminars': 2 };
    const owned = ['upgrade.charter_premiums', 'upgrade.company_standards', 'upgrade.deep_seminars'];
    const base = withMoney(newProfile());
    const p: Profile = { ...base, upgrades: { owned, ranks } };
    expect(upgradeBonusModifiers(p).find((m) => m.key === 'upgrade.charter_premiums:bonus')).toMatchObject({ contractBonus: 0.2 });
    expect(masteryBonusPercent(p.upgrades)).toBe(30);
    const bundles = upgradePartyBundles(p);
    expect(bundles).toEqual(['upgrade.company_standards', 'upgrade.company_standards', 'upgrade.company_standards']);
    // +2 evasion a rank: three ranks are +6 on an adventurer in the run.
    const evasion = (profile: Profile) => {
      const state = createRun({ ...buildRunConfig(profile, defaultRunChoices(), 4), floorText: ['####', '#@.#', '####'], depth: 1 }, 4);
      return getStat(state, state.entities[state.party[0] as EntityId] as never, 'evasion').value;
    };
    expect(evasion(p) - evasion(base)).toBe(6);
    const tonics = own(base, ['upgrade.couriers_tonics']);
    expect(upgradeStartConfig(tonics).startStock).toEqual([{ item: 'item.quickstep_tonic', qty: 1, each: true }]);
    expect(upgradeStartConfig(base).startStock).toBeUndefined();
  });
});
