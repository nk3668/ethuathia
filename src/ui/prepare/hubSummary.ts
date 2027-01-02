/**
 * Pure summary helpers for the Prepare Expedition Hub (ETH-384):
 * unspent talent point counts, actionable Town readiness, and the live launch-bar receipt.
 * Never leaks hidden buildings or locked milestones: Town counts only `isBuildingShown`
 * buildings and nodes passing `canPurchase`.
 */
import { BUILDINGS, tierGateId, TOWN_SUPPLIES, UPGRADES } from '../../content';
import type { UpgradeNodeDef } from '../../content';
import {
  adventurerName,
  resolveSlots,
  activeOmens,
  availableClasses,
  canPurchase,
  chosenContracts,
  chosenDungeon,
  dungeonDifficulty,
  effectivePackCount,
  effectiveSlotTalents,
  isBuildingShown,
  latestUnlocks,
  masteryOf,
  MAX_PARTY_SIZE,
  omenMultiplier,
  ownedNodes,
  ownsTalentTrees,
  partySize,
  plannedPartyMembers,
  pointsSpent,
  RANDOM_PICK,
  suppliesUnlocked,
  withOptIns,
} from '../../meta';
import type { Profile, RunChoices } from '../../meta';

const RUN_CAPACITIES = new Set(['tradeBonus', 'contractRewardBonus', 'fieldRations', 'xpBonus', 'swapCap', 'lootMagic', 'forkSigns', 'forkGazetteer', 'trapLedger']);

export function townRunGrants(node: UpgradeNodeDef) {
  return node.grants.filter((g) => g.kind === 'bundle' || g.kind === 'start' || (g.kind === 'capacity' && RUN_CAPACITIES.has(g.key)));
}

/** True when at least one owned (and active opt-in) upgrade strengthens runs. */
export function hasActiveTownRunBonuses(profile: Profile, choices?: RunChoices): boolean {
  const active = choices === undefined ? profile : withOptIns(profile, choices.optIns);
  return ownedNodes(active).some((node) => townRunGrants(node).length > 0);
}

export interface UnspentTalentInfo {
  readonly total: number;
  readonly bySlot: readonly number[];
}

export function unspentTalentInfo(profile: Profile, choices: RunChoices): UnspentTalentInfo {
  if (!ownsTalentTrees(profile)) return { total: 0, bySlot: [] };
  const count = Math.min(partySize(profile), MAX_PARTY_SIZE);
  const classes = availableClasses(profile);
  // A named slot's talents are on its adventurer, not in the remembered choice (ETH-068).
  const { slots } = resolveSlots(profile, choices.party);
  const bySlot: number[] = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    const pick = slots[i] ?? RANDOM_PICK;
    const cls = pick.classId === null ? undefined : classes.find((c) => c.id === pick.classId);
    if (cls === undefined) {
      bySlot.push(0);
      continue;
    }
    const spent = pointsSpent(effectiveSlotTalents(profile, cls.id, pick.talents));
    const unspent = Math.max(0, masteryOf(profile, cls.id).points - spent);
    bySlot.push(unspent);
    total += unspent;
  }
  return { total, bySlot };
}

export interface TownReadyInfo {
  readonly fresh: boolean;
  readonly affordableCount: number;
}

export function townReadyInfo(profile: Profile): TownReadyInfo {
  const shownBuildings = BUILDINGS.all().filter((b) => isBuildingShown(profile, b.id));
  const freshIds = new Set(latestUnlocks(profile).map((u) => u.id));
  const fresh = shownBuildings.some(
    (b) => freshIds.has(b.id) || (b.tierGates ?? []).some((g) => freshIds.has(tierGateId(b.id, g.fromTier))),
  );
  const shownBuildingIds = new Set(shownBuildings.map((b) => b.id));
  const affordableCount = UPGRADES.all().filter((u) => shownBuildingIds.has(u.building) && canPurchase(profile, u.id).ok).length;
  return { fresh, affordableCount };
}

export interface ExpeditionSummary {
  readonly partyCount: number;
  readonly partyText: string;
  readonly dungeonName: string;
  readonly difficultyLabel: string;
  readonly difficultyTier: number;
  readonly contractCount: number;
  readonly rewardMultiplier: number;
  readonly hasOmens: boolean;
  readonly packedSupplies: number;
}

export function expeditionSummary(profile: Profile, choices: RunChoices): ExpeditionSummary {
  const partyCount = Math.min(partySize(profile), MAX_PARTY_SIZE);
  const classes = availableClasses(profile);
  const slotNames = Array.from({ length: partyCount }, (_, i) => {
    const pick = choices.party.slots[i] ?? RANDOM_PICK;
    const cls = pick.classId === null ? undefined : classes.find((c) => c.id === pick.classId);
    return adventurerName(profile, pick) ?? (cls === undefined ? 'Random' : cls.name);
  });
  const partyText = `${partyCount} ${partyCount === 1 ? 'hero' : 'heroes'} (${slotNames.join(', ')})`;

  const dungeon = chosenDungeon(profile, choices.dungeon);
  const difficulty = dungeonDifficulty(dungeon);
  const difficultyLabel = difficulty.label;
  const difficultyTier = difficulty.tier;
  const contractCount = chosenContracts(profile, choices.contracts, dungeon.id).length;

  const active = activeOmens(profile, choices.omens);
  const rewardMultiplier = omenMultiplier(active);
  const hasOmens = active.length > 0;

  let packedSupplies = 0;
  if (suppliesUnlocked(profile)) {
    const party = plannedPartyMembers(profile, choices.party.slots);
    for (const def of TOWN_SUPPLIES) {
      packedSupplies += effectivePackCount(profile, choices.supplies, party, def.item);
    }
  }

  return {
    partyCount,
    partyText,
    dungeonName: dungeon.name,
    difficultyLabel,
    difficultyTier,
    contractCount,
    rewardMultiplier,
    hasOmens,
    packedSupplies,
  };
}

/** Concise post-run readiness message shown above Run Summary actions when Town/Talents are ready. */
export function nextStepHint(profile: Profile): string | null {
  const town = townReadyInfo(profile);
  const talents = unspentTalentInfo(profile, profile.prepare.choices);
  const parts: string[] = [];
  if (town.fresh) parts.push('New unlock in Town');
  else if (town.affordableCount > 0) parts.push(`${town.affordableCount} ${town.affordableCount === 1 ? 'upgrade' : 'upgrades'} ready in Town`);
  if (talents.total > 0) parts.push(`${talents.total} unspent talent ${talents.total === 1 ? 'point' : 'points'}`);
  return parts.length === 0 ? null : `${parts.join(' · ')} — click Continue to spend them.`;
}
