/**
 * The Library building and its stand-in building quest (ETH-197): offered once 30% of open
 * buildings' upgrades are bought, opens `building.library` on victory or retreat with the folio,
 * and stays doable within today's dungeon depth while leaving floors 5–6 for Tier II (ETH-163).
 */
import { describe, expect, it } from 'vitest';
import {
  BUILDING_GUILD_HALL,
  BUILDING_LIBRARY,
  BUILDING_QUEST_SHARE,
  BUILDING_SMITHY,
  checkBuildingQuests,
  CLASSES,
  CONTRACT_CHAINED_FOLIO,
  CONTRACT_COLD_ANVIL,
  CONTRACT_RECOVER_RELIC,
  CONTRACT_SEALED_INDEX,
  CONTRACTS,
  defineBuilding,
  defineContract,
  DUNGEON_OLD_DELVE,
  FOCUS_NEAREST,
  FORMATION_STICK_TOGETHER,
  HABIT_TREASURE_HUNTER,
  ITEM_CHAINED_FOLIO,
  offerShare,
  opensBuilding,
  opensTarget,
  RANGE_FRONT_LINE,
  ROLE_TANK,
  STANCE_STEADY,
  UPGRADES,
} from '../../src/content';
import type { UpgradeNodeDef } from '../../src/content';
import {
  applyRunResult,
  availableContracts,
  buildRunConfig,
  checkRunConfig,
  chosenContracts,
  contractSlots,
  defaultRunChoices,
  habitSlotsOf,
  isMilestoneOpen,
  lockedBuildingQuests,
  lockingMilestone,
  newProfile,
  questOffer,
  upgradeShare,
} from '../../src/meta';
import type { Profile } from '../../src/meta';
import { checkInvariants, createRun, describeObjective, emptyRunResult, getEntity, step } from '../../src/sim';
import type { AdventurerConfig, AiActor, EntityId, RunConfig, RunResult } from '../../src/sim';

const LIBRARY = BUILDING_LIBRARY.id;
const FOLIO = CONTRACT_CHAINED_FOLIO.id;

/** Counts one buyable slot per ungrouped node or pick-one group in open tiers of `buildingId`. */
function openSlotIds(buildingId: string, maxTier: number): string[] {
  const seenGroups = new Set<string>();
  const ids: string[] = [];
  for (const node of UPGRADES.all() as readonly UpgradeNodeDef[]) {
    if (node.building !== buildingId || node.tier >= maxTier) continue;
    if (node.exclusiveGroup !== undefined) {
      if (seenGroups.has(node.exclusiveGroup)) continue;
      seenGroups.add(node.exclusiveGroup);
    }
    ids.push(node.id);
  }
  return ids;
}

function ownFull(profile: Profile, ids: readonly string[]): Profile {
  const ranks = { ...profile.upgrades.ranks };
  for (const id of ids) {
    const node = UPGRADES.get(id);
    if (node.ranks !== undefined) ranks[id] = node.ranks.max;
  }
  return { ...profile, upgrades: { ...profile.upgrades, owned: [...profile.upgrades.owned, ...ids], ranks } };
}

function folioResult(outcome: RunResult['outcome'], complete = true): RunResult {
  return {
    ...emptyRunResult(outcome),
    extras: {
      'quests.objectives': [{ key: `contract:${FOLIO}`, owner: { kind: 'contract', id: FOLIO }, status: complete ? 'complete' : 'active' }],
    },
  };
}

describe('the Library building and quest defs (ETH-197)', () => {
  it('defines the Library as a locked tactics building tied to The Chained Folio', () => {
    expect(BUILDING_LIBRARY.kind).toBe('tactics');
    expect(BUILDING_LIBRARY.tierGates).toEqual([
      {
        fromTier: 4,
        name: 'Library Tier II',
        unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: CONTRACT_SEALED_INDEX.id }, exited: true },
      },
    ]);
    expect(BUILDING_LIBRARY.unlock).toEqual({ kind: 'objectiveDone', owner: { kind: 'contract', id: FOLIO }, exited: true });
    expect(isMilestoneOpen(newProfile(), LIBRARY)).toBe(false);
    expect(lockingMilestone(newProfile(), LIBRARY)).toEqual(BUILDING_LIBRARY.unlock);
  });

  it('uses the default 30% open-node share, asks for floor 4, and pays 120 Renown', () => {
    expect(CONTRACT_CHAINED_FOLIO.offerAt).toBeUndefined();
    expect(offerShare(CONTRACT_CHAINED_FOLIO)).toBe(BUILDING_QUEST_SHARE);
    expect(opensBuilding(CONTRACT_CHAINED_FOLIO)).toBe(LIBRARY);
    expect(opensTarget(CONTRACT_CHAINED_FOLIO)).toBe(LIBRARY);
    expect(CONTRACT_CHAINED_FOLIO.objective).toEqual({ kind: 'recover', item: ITEM_CHAINED_FOLIO.id, depth: 4 });
    expect(CONTRACT_CHAINED_FOLIO.reward).toEqual({ renown: 120 });
    expect(CONTRACT_CHAINED_FOLIO.openedText).toBe('you brought the chained folio home');
    expect(describeObjective(CONTRACT_CHAINED_FOLIO.objective)).toBe('Find the Chained folio on floor 4 and carry it out');
    expect(4).toBeLessThan(DUNGEON_OLD_DELVE.depth.min);
    expect(checkBuildingQuests(CONTRACTS.all())).toEqual([]);
  });
});

describe('when The Chained Folio is offered', () => {
  it('stays locked below 30% of open buildings and unlocks once 30% is bought', () => {
    const base = newProfile();
    const share = upgradeShare(base);
    const need = Math.ceil(BUILDING_QUEST_SHARE * share.total);
    const hallIds = openSlotIds(BUILDING_GUILD_HALL.id, BUILDING_GUILD_HALL.tierGates?.[0]?.fromTier ?? Infinity);
    expect(hallIds.length).toBeGreaterThanOrEqual(need);

    const below = ownFull(base, hallIds.slice(0, need - 1));
    expect(questOffer(below, CONTRACT_CHAINED_FOLIO)).toEqual({
      state: 'locked',
      need: `Buy 30% of the open buildings' upgrades: ${need - 1} of ${share.total}`,
    });
    expect(availableContracts(below).map((d) => d.id)).not.toContain(FOLIO);
    expect(lockedBuildingQuests(below).map((l) => l.def.id)).toContain(FOLIO);

    const at = ownFull(base, hallIds.slice(0, need));
    expect(questOffer(at, CONTRACT_CHAINED_FOLIO)).toEqual({ state: 'offered' });
    expect(availableContracts(at).map((d) => d.id)).toContain(FOLIO);
    expect(lockedBuildingQuests(at).map((l) => l.def.id)).not.toContain(FOLIO);
  });

  it('counts Smithy open nodes once the Smithy opens', () => {
    const withSmithy: Profile = { ...newProfile(), milestones: { unlocked: [{ id: BUILDING_SMITHY.id, run: 1 }] } };
    const hallNeed = Math.ceil(BUILDING_QUEST_SHARE * upgradeShare(newProfile()).total);
    const smithyShare = upgradeShare(withSmithy);
    const smithyNeed = Math.ceil(BUILDING_QUEST_SHARE * smithyShare.total);
    expect(smithyNeed).toBeGreaterThan(hallNeed);

    const hallIds = openSlotIds(BUILDING_GUILD_HALL.id, BUILDING_GUILD_HALL.tierGates?.[0]?.fromTier ?? Infinity);
    const smithyIds = openSlotIds(BUILDING_SMITHY.id, BUILDING_SMITHY.tierGates?.[0]?.fromTier ?? Infinity);

    // Enough when only Guild Hall is open, not enough once Smithy's Tier I also counts.
    const belowBoth = ownFull(withSmithy, hallIds.slice(0, hallNeed));
    expect(questOffer(belowBoth, CONTRACT_CHAINED_FOLIO).state).toBe('locked');

    const combinedIds = [...hallIds, ...smithyIds];
    const atBoth = ownFull(withSmithy, combinedIds.slice(0, smithyNeed));
    expect(questOffer(atBoth, CONTRACT_CHAINED_FOLIO)).toEqual({ state: 'offered' });
  });

  it('cannot be taken alongside another building quest in one run', () => {
    const hallIds = openSlotIds(BUILDING_GUILD_HALL.id, BUILDING_GUILD_HALL.tierGates?.[0]?.fromTier ?? Infinity);
    const owned = [...new Set([...hallIds, 'upgrade.contract_board'])];
    const p = ownFull(newProfile(), owned);
    expect(contractSlots(p)).toBe(2);
    expect(chosenContracts(p, { contractIds: [FOLIO, CONTRACT_COLD_ANVIL.id] }).map((d) => d.id)).toEqual([FOLIO]);
    expect(chosenContracts(p, { contractIds: [FOLIO, CONTRACT_RECOVER_RELIC.id] }).map((d) => d.id)).toEqual([FOLIO, CONTRACT_RECOVER_RELIC.id]);
    const party = [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }];
    expect(checkRunConfig({ party, contracts: [FOLIO, CONTRACT_COLD_ANVIL.id] })).toContain('only one building quest may be taken per run');
  });
});

describe('opening the Library', () => {
  it('opens on victory or retreat with The Chained Folio complete, not on wipe or incomplete', () => {
    expect(isMilestoneOpen(applyRunResult(newProfile(), folioResult('victory')), LIBRARY)).toBe(true);
    expect(isMilestoneOpen(applyRunResult(newProfile(), folioResult('retreat')), LIBRARY)).toBe(true);
    expect(isMilestoneOpen(applyRunResult(newProfile(), folioResult('wipe')), LIBRARY)).toBe(false);
    expect(isMilestoneOpen(applyRunResult(newProfile(), folioResult('victory', false)), LIBRARY)).toBe(false);
    expect(isMilestoneOpen(applyRunResult(newProfile(), folioResult('victory')), BUILDING_SMITHY.id)).toBe(false);
  });

  it('removes The Chained Folio from contract lists once the Library is open', () => {
    const open = applyRunResult(newProfile(), folioResult('victory'));
    expect(questOffer(open, CONTRACT_CHAINED_FOLIO)).toEqual({ state: 'done' });
    expect(availableContracts(open).map((d) => d.id)).not.toContain(FOLIO);
    expect(lockedBuildingQuests(open).map((l) => l.def.id)).not.toContain(FOLIO);
  });
});

describe('starter tactics before the Library opens', () => {
  it('allows default builds for every class and 1 habit slot on a fresh profile', () => {
    const profile = newProfile();
    expect(isMilestoneOpen(profile, LIBRARY)).toBe(false);
    expect(habitSlotsOf(profile)).toBe(1);

    const config = buildRunConfig(profile, defaultRunChoices(), 1);
    expect(checkRunConfig(config)).toEqual([]);
    const state = createRun(config, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    expect(hero.ai.tactics).toBeDefined();
    for (let i = 0; i < 10; i++) step(state, []);
    expect(checkInvariants(state)).toEqual([]);

    for (const cls of CLASSES.all()) {
      const classConfig: RunConfig = { ...config, party: [{ name: 'Mira', classId: cls.id, raceId: 'race.human' }] };
      expect(checkRunConfig(classConfig)).toEqual([]);
      const run = createRun(classConfig, 1);
      const actor = getEntity(run, run.party[0] as EntityId) as AiActor;
      expect(actor.ai.tactics).toBeDefined();
    }
  });

  it('plays explicit starter tactic picks before the Library opens', () => {
    const profile = newProfile();
    expect(isMilestoneOpen(profile, LIBRARY)).toBe(false);

    const base = buildRunConfig(profile, defaultRunChoices(), 1);
    const starterPicks = {
      role: ROLE_TANK.id,
      range: RANGE_FRONT_LINE.id,
      focus: FOCUS_NEAREST.id,
      habits: [HABIT_TREASURE_HUNTER.id],
    };
    const withStarter: RunConfig = {
      ...base,
      tactics: { stance: STANCE_STEADY.id, formation: FORMATION_STICK_TOGETHER.id },
      party: [{ ...(base.party[0] as AdventurerConfig), tactics: starterPicks }],
    };
    expect(checkRunConfig(withStarter)).toEqual([]);
    const state = createRun(withStarter, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    expect(hero.ai.tactics).toEqual({
      stance: STANCE_STEADY.id,
      formation: FORMATION_STICK_TOGETHER.id,
      ...starterPicks,
    });
    for (let i = 0; i < 10; i++) step(state, []);
    expect(checkInvariants(state)).toEqual([]);
  });
});

// Mutates global registries with fixture defs, so keep at the bottom of this file.
describe('Tier II depth room (ETH-170 / ETH-163)', () => {
  it('leaves floors 5 and 6 free for a future Library Tier II quest', () => {
    const TEST_LIB = 'building.test_library_tier2';
    const TEST_OPEN = 'contract.test_library_open';
    const TEST_T2 = 'contract.test_library_tier2';
    defineBuilding({
      id: TEST_LIB,
      name: 'Test Library T2',
      description: 'Fixture.',
      tags: [],
      kind: 'tactics',
      unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: TEST_OPEN }, exited: true },
      tierGates: [{ fromTier: 4, unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: TEST_T2 }, exited: true } }],
    });
    const opener = defineContract({
      ...CONTRACT_CHAINED_FOLIO,
      id: TEST_OPEN,
      opens: TEST_LIB,
    });
    const tierTwoQuest = defineContract({
      id: TEST_T2,
      name: 'Test Tier II',
      description: 'Fixture.',
      tags: [],
      objective: { kind: 'reach', depth: 5 },
      reward: { renown: 200 },
      opens: { building: TEST_LIB, fromTier: 4 },
    });
    expect(checkBuildingQuests([opener, tierTwoQuest])).toEqual([]);
    expect(checkBuildingQuests([opener, { ...tierTwoQuest, objective: { kind: 'reach', depth: 4 } }]).join('\n')).toMatch(
      /not deeper than floor 4/,
    );
  });
});
