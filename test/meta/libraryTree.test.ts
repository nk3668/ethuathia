/**
 * The Library tree, Tiers I and II (ETH-163): starter vs Library-unlocked tactics, habit slots,
 * the fourth party berth, Warding Lore and other studies, free respec/reset of a Tactics tree,
 * Teeming Dark unlock pruning, and the Tier II lock behind *The Sealed Index*.
 */
import { describe, expect, it } from 'vitest';
import {
  BUILDING_LIBRARY,
  buildingNodes,
  CLASSES,
  classTactics,
  CONTRACT_SEALED_INDEX,
  CONTRACTS,
  OMEN_TEEMING_DARK,
  opensTarget,
  TACTICS,
  tierGateId,
  UPGRADE_BATTLEFIELD_DIAGRAMS,
  UPGRADE_BOUNTY_LEDGERS,
  UPGRADE_CAMPAIGN_LEDGERS,
  UPGRADE_DISRUPTION_DRILLS,
  UPGRADE_NIGHTWATCH_NOTES,
  UPGRADE_EXPEDITION_CHARTER,
  UPGRADE_FIELD_GLOSSARIES,
  UPGRADE_FIELD_HABITS,
  UPGRADE_MARCHING_CHARTS,
  UPGRADE_OPEN_RANKS,
  UPGRADE_RALLY_DRILLS,
  UPGRADE_RETREAT_SIGNALS,
  UPGRADE_SCOUT_MANUALS,
  UPGRADE_SECOND_BERTH,
  UPGRADE_REINFORCED_WAGON,
  UPGRADE_RULE_CLERK,
  UPGRADE_SHOCK_DOCTRINE,
  UPGRADE_SKIRMISH_TREATISE,
  UPGRADE_TARGET_TREATISES,
  UPGRADE_TEEMING_DARK,
  UPGRADE_WARDENS_COMPENDIUM,
  UPGRADE_WARDING_LORE,
  UPGRADE_WITHDRAWAL_CHARTS,
  UPGRADES,
} from '../../src/content';
import type { UpgradeGrant } from '../../src/content';
import {
  applyRunResult,
  buildRunConfig,
  canPurchase,
  capacity,
  checkRunConfig,
  defaultRunChoices,
  describeGrant,
  habitSlotsOf,
  isAvailable,
  isMilestoneOpen,
  newProfile,
  partySize,
  purchase,
  questOffer,
  rankOf,
  resetPlan,
  resetTree,
  tierGate,
} from '../../src/meta';
import type { Profile } from '../../src/meta';
import { createRun, describeObjective, emptyRunResult, getEntity, statValue } from '../../src/sim';

const LIBRARY = BUILDING_LIBRARY.id;
const GATE = tierGateId(LIBRARY, 4);

const rich = (): Profile => ({
  ...newProfile(),
  currencies: { renown: 100_000, trophies: 100_000, fragments: 0, favor: {} },
  milestones: { unlocked: [{ id: LIBRARY, run: 1 }] },
});
const tierTwo = (p: Profile): Profile => ({
  ...p,
  milestones: { unlocked: [...p.milestones.unlocked, { id: GATE, run: 2 }] },
});
const buy = (p: Profile, ...ids: string[]): Profile => ids.reduce((acc, nodeId) => purchase(acc, nodeId), p);
const config = (p: Profile) => buildRunConfig(p, defaultRunChoices(), 7);

const STARTER_TACTICS = [
  'tactic.steady',
  'tactic.spread_out',
  'tactic.damage',
  'tactic.tank',
  'tactic.healer',
  'tactic.front_line',
  'tactic.back_line',
  'tactic.weakest',
  'tactic.nearest',
  'tactic.protect_allies',
  'tactic.casters',
  'tactic.treasure_hunter',
  'tactic.quick_to_quaff',
  'tactic.sparing_with_potions',
  // The class-only roles (ETH-038) are free: they are class defaults.
  'tactic.bulwark',
  'tactic.skirmisher',
  'tactic.berserker',
  'tactic.warden',
  'tactic.aegis',
  'tactic.tideweaver',
  'tactic.pyrecaster',
  // Talent-gated, not Library-gated (ETH-201): free to every profile, and the Lay of the Land talent unlocks it.
  'tactic.trailblazer',
  // A talent-gated class role (ETH-203) needs no Library node: its talent is the gate.
  'tactic.hexer',
  // Talent-gated (ETH-202): the Menace talent unlocks it.
  'tactic.dreadbringer',
] as const;

const LIBRARY_UNLOCKS: readonly { nodeId: string; tactics: readonly string[] }[] = [
  { nodeId: UPGRADE_RETREAT_SIGNALS.id, tactics: ['tactic.fall_back', 'tactic.cautious'] },
  { nodeId: UPGRADE_OPEN_RANKS.id, tactics: ['tactic.loose', 'tactic.close_support'] },
  { nodeId: UPGRADE_CAMPAIGN_LEDGERS.id, tactics: ['tactic.delve', 'tactic.plunder'] },
  { nodeId: UPGRADE_TARGET_TREATISES.id, tactics: ['tactic.strongest', 'tactic.melee', 'tactic.ranged'] },
  { nodeId: UPGRADE_SCOUT_MANUALS.id, tactics: ['tactic.scout', 'tactic.avoids_combat'] },
  { nodeId: UPGRADE_SHOCK_DOCTRINE.id, tactics: ['tactic.reckless', 'tactic.finisher'] },
  { nodeId: UPGRADE_SKIRMISH_TREATISE.id, tactics: ['tactic.stick_together', 'tactic.keep_away'] },
  { nodeId: UPGRADE_WARDENS_COMPENDIUM.id, tactics: ['tactic.bodyguard', 'tactic.curious', 'tactic.gear_first'] },
  { nodeId: UPGRADE_DISRUPTION_DRILLS.id, tactics: ['tactic.controller', 'tactic.softens_targets'] },
  { nodeId: UPGRADE_RALLY_DRILLS.id, tactics: ['tactic.rally'] },
  { nodeId: UPGRADE_NIGHTWATCH_NOTES.id, tactics: ['tactic.ambusher', 'tactic.light_footed'] },
  { nodeId: UPGRADE_BOUNTY_LEDGERS.id, tactics: ['tactic.bounty_hunter'] },
];

describe('the Library tree (ETH-163)', () => {
  it('has a 22-node Tactics tree across Tiers I and II', () => {
    expect(BUILDING_LIBRARY.kind).toBe('tactics');
    expect(BUILDING_LIBRARY.tags).not.toContain('placeholder');
    const nodes = buildingNodes(LIBRARY);
    expect(nodes).toHaveLength(22);
    expect(UPGRADES.has('upgrade.fourth_berth')).toBe(false);
    for (const node of nodes) {
      expect(node.cost.renown).toBeGreaterThan(0);
      expect(node.description.length, node.id).toBeGreaterThan(20);
    }
    for (const [from, to] of [
      [1, 3],
      [4, 6],
    ] as const) {
      const band = nodes.filter((n) => n.tier >= from && n.tier <= to);
      expect(band.some((n) => n.tags.includes('numeric')), `rows ${from}-${to} numeric`).toBe(true);
      expect(band.some((n) => n.tags.includes('capability') || n.grants.some((g) => g.kind === 'unlock')), `rows ${from}-${to} capability`).toBe(true);
    }
    expect(nodes.every((n) => n.exclusiveGroup === undefined)).toBe(true);
  });
});

describe('starter tactics vs Library unlocks', () => {
  it('keeps the 24 starter tactics free on a fresh profile and locks the other 24 behind Library nodes', () => {
    const fresh = newProfile();
    const lockedTactics = LIBRARY_UNLOCKS.flatMap((entry) => entry.tactics);
    expect(STARTER_TACTICS.length).toBe(24);
    expect(lockedTactics.length).toBe(24);
    expect(STARTER_TACTICS.length + lockedTactics.length).toBe(TACTICS.size);

    for (const id of STARTER_TACTICS) {
      expect(TACTICS.has(id), id).toBe(true);
      expect(isAvailable(fresh, id), id).toBe(true);
    }
    for (const id of lockedTactics) {
      expect(TACTICS.has(id), id).toBe(true);
      expect(isAvailable(fresh, id), id).toBe(false);
    }

    // Buying each Library unlock node opens only its tactics.
    for (const { nodeId, tactics } of LIBRARY_UNLOCKS) {
      const owned = { ...fresh, upgrades: { ...fresh.upgrades, owned: [nodeId] } };
      for (const id of tactics) expect(isAvailable(owned, id), `${nodeId} -> ${id}`).toBe(true);
    }
  });

  it('keeps every class default build within the starter tactics', () => {
    const fresh = newProfile();
    for (const cls of CLASSES.all()) {
      const picks = classTactics(cls);
      for (const id of [picks.role, picks.range, picks.focus, ...picks.habits]) {
        expect(isAvailable(fresh, id), `${cls.id} -> ${id}`).toBe(true);
      }
    }
  });

  it('keeps the tight formations behind the Tier II Skirmish Treatise path', () => {
    expect(UPGRADE_SKIRMISH_TREATISE.cost).toEqual({ renown: 1200 });
    expect(UPGRADE_RALLY_DRILLS).toMatchObject({ tier: 7, column: 0, cost: { renown: 1800 } });
    const ledgers = buy(rich(), UPGRADE_RETREAT_SIGNALS.id, UPGRADE_CAMPAIGN_LEDGERS.id);
    expect(isAvailable(ledgers, 'tactic.delve')).toBe(true);
    expect(isAvailable(ledgers, 'tactic.plunder')).toBe(true);
    expect(isAvailable(ledgers, 'tactic.stick_together')).toBe(false);
    expect(isAvailable(ledgers, 'tactic.rally')).toBe(false);
    const opened = tierTwo(ledgers);
    expect(canPurchase(opened, UPGRADE_RALLY_DRILLS.id)).toMatchObject({ ok: false, missing: [UPGRADE_SKIRMISH_TREATISE.id] });
    const skirmish = purchase(opened, UPGRADE_SKIRMISH_TREATISE.id);
    expect(isAvailable(skirmish, 'tactic.stick_together')).toBe(true);
    expect(isAvailable(skirmish, 'tactic.keep_away')).toBe(true);
    expect(isAvailable(skirmish, 'tactic.rally')).toBe(false);
    expect(isAvailable(purchase(skirmish, UPGRADE_RALLY_DRILLS.id), 'tactic.rally')).toBe(true);
  });
});

describe('the Library Tier II lock (The Sealed Index)', () => {
  it('gates row 4 on The Sealed Index (floor 6, 300 Renown)', () => {
    expect(BUILDING_LIBRARY.tierGates?.map((g) => g.fromTier)).toEqual([4]);
    expect(CONTRACTS.get(CONTRACT_SEALED_INDEX.id)).toBe(CONTRACT_SEALED_INDEX);
    expect(opensTarget(CONTRACT_SEALED_INDEX)).toBe(GATE);
    expect(CONTRACT_SEALED_INDEX.reward).toEqual({ renown: 300 });
    expect(describeObjective(CONTRACT_SEALED_INDEX.objective)).toBe('Find the Sealed index on floor 6 and carry it out');
    expect(tierGate(rich(), LIBRARY, 3)).toBeNull();
    expect(tierGate(rich(), LIBRARY, 4)).not.toBeNull();
  });

  it('stays hidden while the Library is locked, locked at 4 of 11 Tier I slots, and offered at 5 of 11', () => {
    expect(questOffer(newProfile(), CONTRACT_SEALED_INDEX)).toEqual({ state: 'hidden' });

    const p = rich();
    // 4 of 11 Tier I slots: still locked.
    const four = buy(p, UPGRADE_RETREAT_SIGNALS.id, UPGRADE_OPEN_RANKS.id, UPGRADE_FIELD_HABITS.id, UPGRADE_CAMPAIGN_LEDGERS.id);
    expect(questOffer(four, CONTRACT_SEALED_INDEX)).toEqual({
      state: 'locked',
      need: "Buy 45% of the Library's upgrades: 4 of 11",
    });

    // A 5th slot offers it, as 5 did before Bounty Ledgers made Tier I one node longer (ETH-031).
    const five = buy(four, UPGRADE_BOUNTY_LEDGERS.id);
    expect(questOffer(five, CONTRACT_SEALED_INDEX)).toEqual({ state: 'offered' });
  });

  it('keeps Tier II nodes unbuyable until The Sealed Index completes on victory or retreat exit', () => {
    const p = buy(rich(), UPGRADE_RETREAT_SIGNALS.id, UPGRADE_OPEN_RANKS.id, UPGRADE_CAMPAIGN_LEDGERS.id, UPGRADE_FIELD_HABITS.id);
    for (const nodeId of [
      UPGRADE_SHOCK_DOCTRINE.id,
      UPGRADE_SKIRMISH_TREATISE.id,
      UPGRADE_TEEMING_DARK.id,
      UPGRADE_WARDENS_COMPENDIUM.id,
      UPGRADE_EXPEDITION_CHARTER.id,
      UPGRADE_DISRUPTION_DRILLS.id,
      UPGRADE_RALLY_DRILLS.id,
    ]) {
      expect(canPurchase(p, nodeId), nodeId).toMatchObject({ ok: false, status: 'locked' });
    }
    expect(() => purchase(p, UPGRADE_SHOCK_DOCTRINE.id)).toThrow(/Tier 4 and up open/);

    const indexDone = (outcome: 'victory' | 'retreat' | 'wipe') =>
      applyRunResult(p, {
        ...emptyRunResult(outcome),
        extras: { 'quests.objectives': [{ key: `contract:${CONTRACT_SEALED_INDEX.id}`, owner: { kind: 'contract', id: CONTRACT_SEALED_INDEX.id }, status: 'complete' }] },
      });

    expect(isMilestoneOpen(indexDone('wipe'), GATE)).toBe(false);
    const opened = indexDone('retreat');
    expect(isMilestoneOpen(opened, GATE)).toBe(true);
    expect(canPurchase(opened, UPGRADE_SHOCK_DOCTRINE.id)).toEqual({ ok: true });
    expect(questOffer(opened, CONTRACT_SEALED_INDEX)).toEqual({ state: 'done' });
  });
});

describe('Library nodes in a run and free respec', () => {
  it('raises habit slots with Field Habits (up to 3 with Habit Tutor) and party size to 4 with Expedition Charter', () => {
    expect(habitSlotsOf(newProfile())).toBe(1);
    const withLibraryHabit = buy(rich(), UPGRADE_RETREAT_SIGNALS.id, UPGRADE_FIELD_HABITS.id);
    expect(capacity(withLibraryHabit, 'habitSlots', 1)).toBe(2);
    expect(habitSlotsOf(withLibraryHabit)).toBe(2);
    expect(config(withLibraryHabit).habitSlots).toBe(2);

    const withBothHabits = {
      ...withLibraryHabit,
      upgrades: { ...withLibraryHabit.upgrades, owned: [...withLibraryHabit.upgrades.owned, UPGRADE_RULE_CLERK.id] },
    };
    expect(habitSlotsOf(withBothHabits)).toBe(3);

    const p4 = buy(
      {
        ...tierTwo(rich()),
        upgrades: { ...rich().upgrades, owned: [UPGRADE_SECOND_BERTH.id, UPGRADE_REINFORCED_WAGON.id] },
      },
      UPGRADE_SHOCK_DOCTRINE.id,
      UPGRADE_WARDENS_COMPENDIUM.id,
      UPGRADE_EXPEDITION_CHARTER.id,
    );
    expect(partySize(p4)).toBe(4);
    expect(config(p4).party).toHaveLength(4);
  });

  it('applies Warding Lore ranks (+6 statusResist, +2 MP per rank) and other party bundles to run actors', () => {
    let p = rich();
    const baseRun = createRun(config(p), 7);
    const baseHero = getEntity(baseRun, baseRun.party[0] as number);
    const baseResist = statValue(baseRun, baseHero, 'statusResist');
    const baseMp = statValue(baseRun, baseHero, 'mp');

    for (let rank = 1; rank <= 3; rank++) {
      p = purchase(p, UPGRADE_WARDING_LORE.id);
      expect(rankOf(p, UPGRADE_WARDING_LORE.id)).toBe(rank);
      const state = createRun(config(p), 7);
      const hero = getEntity(state, state.party[0] as number);
      expect(statValue(state, hero, 'statusResist')).toBe(baseResist + 6 * rank);
      expect(statValue(state, hero, 'mp')).toBe(baseMp + 2 * rank);
    }
    expect(describeGrant(UPGRADE_WARDING_LORE.grants[0] as UpgradeGrant, 3)).toBe('+18 status resistance (%), +6 max MP for each adventurer');
    expect(checkRunConfig(config(p))).toEqual([]);
  });

  it('respects prerequisites, allows buying both row 3 and row 5 upgrades, and resets for free between runs', () => {
    let p = buy(rich(), UPGRADE_OPEN_RANKS.id, UPGRADE_TARGET_TREATISES.id, UPGRADE_BATTLEFIELD_DIAGRAMS.id, UPGRADE_WARDING_LORE.id);
    // Marching Charts hangs under Campaign Ledgers (ETH-384).
    expect(canPurchase(p, UPGRADE_MARCHING_CHARTS.id)).toMatchObject({ ok: false, missing: [UPGRADE_CAMPAIGN_LEDGERS.id] });
    p = buy(p, UPGRADE_RETREAT_SIGNALS.id, UPGRADE_CAMPAIGN_LEDGERS.id);
    expect(canPurchase(p, UPGRADE_MARCHING_CHARTS.id)).toEqual({ ok: true });
    p = purchase(p, UPGRADE_MARCHING_CHARTS.id);

    // Tier II former pick-one and ranked reset, plus pruning Teeming Dark from Prepare picks on reset.
    const t2 = buy(
      tierTwo(p),
      UPGRADE_TEEMING_DARK.id,
      UPGRADE_SKIRMISH_TREATISE.id,
      UPGRADE_WITHDRAWAL_CHARTS.id,
      UPGRADE_WITHDRAWAL_CHARTS.id,
      UPGRADE_SHOCK_DOCTRINE.id,
      UPGRADE_FIELD_GLOSSARIES.id,
    );
    const withOmen: Profile = {
      ...t2,
      prepare: { ...t2.prepare, choices: { ...t2.prepare.choices, omens: { ranks: { [OMEN_TEEMING_DARK.id]: 2 } } } },
    };
    expect(resetPlan(withOmen, LIBRARY, { foundationsFeeRate: 0.25 })?.fee).toEqual({ renown: 0, trophies: 0, fragments: 0, favor: {} });
    const reset = resetTree(withOmen, LIBRARY, { foundationsFeeRate: 0.25 });
    expect(reset.upgrades.owned).toEqual([]);
    expect(reset.currencies.renown).toBe(100_000);
    expect(reset.prepare.choices.omens.ranks[OMEN_TEEMING_DARK.id]).toBeUndefined();
    expect(() => resetTree(withOmen, LIBRARY, { runActive: true })).toThrow(/between runs/);
  });
});
