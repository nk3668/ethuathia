/**
 * meta: profile, town, rewards, saves and time-away progress.
 * May import: core, content, sim. See docs/ARCHITECTURE.md §1 and §6.
 */
export {
  addCurrencies,
  CURRENCY_IDS,
  CURRENCY_INFO,
  emptyCurrencies,
  goldConversionText,
  itemSaleText,
  subtractCurrencies,
  TROPHIES_KILLS_TEXT,
  TROPHIES_OMEN_TEXT,
  TROPHIES_SPENT_TEXT,
  trophiesAbout,
  totalFavor,
} from './currencies';
export type { Currencies, CurrencyId } from './currencies';
export { applyRunResult, checkProfile, newProfile } from './profile';
export type { Profile, ProfileSliceKey } from './profile';
export {
  isMilestoneOpen,
  latestUnlocks,
  lockingMilestone,
  milestoneProgress,
  milestoneRequirements,
  milestoneTargets,
  unlockMilestones,
  unlockOf,
} from './milestones';
export type { MilestoneTarget } from './milestones';
export type { Milestones, MilestoneUnlock } from './slices/milestones';
export { bankedFromRunResult, checkRunResult, currenciesFromRewards } from './runResult';
export { decodeSave, decodeSaveWith, encodeSave, MAX_SAVE_LENGTH, SAVE_FORMAT, SAVE_VERSION } from './save';
export type { DecodeResult, SaveFault, SaveRecovery, StoredSlice } from './save';
export { defineSlice } from './slice';
export type { ProfileBefore, ProfileSlice, SliceMigration, SliceState } from './slice';
export { discoveriesSchema, mergeMonsterKills, monsterKillsSchema } from './slices/codex';
export { lostChartCarrier } from './lostChartHint';
export { isBuildingShown } from './prepare/buildingQuests';
export type { Codex, MonsterKills } from './slices/codex';
export { HISTORY_LIMIT, recordMoments, RUN_RECORD_MOMENTS, runRecord } from './slices/history';
export type { History, RunRecord, RunRecordContract, RunRecordGold, RunRecordItems, RunRecordMember, RunRecordSalvage } from './slices/history';
export {
  activeRecords,
  addTrait,
  adventurerId,
  ADVENTURER_ID_PATTERN,
  fallenRecords,
  newRecord,
  recordOf,
  retiredRecords,
  ROSTER_SIZE,
  setRecordTactics,
  setRecordTalents,
  setStatus,
} from './adventurers';
export type { NewRecordInit } from './adventurers';
export { FALLEN_RECORD_CAP } from './slices/adventurers';
export {
  adventurerName,
  canGo,
  closeRosterNotice,
  dismiss,
  KEEP_LIMIT,
  keptCount,
  lockedBy,
  resolveSlots,
  rosterRecords,
  setKeep,
  settleRoster,
  storePartyChoice,
} from './roster';
export { isRosterRecord, TITLE_RUNS } from './memorial';
export {
  classMastery,
  MASTERY_BONUS_PER_DEPTH,
  MASTERY_BONUS_PER_OBJECTIVE,
  MASTERY_COMPANION_SHARE,
  MASTERY_CURVE,
  MASTERY_OVERFLOW_HP,
  MASTERY_SHARES,
  MASTERY_TALENT_CAP,
  masteryBonusPercent,
  masteryGain,
  masteryGainBanked,
  masteryLevel,
  masteryOf,
  masteryOverflowHp,
  masteryOverflowLevels,
  masteryPoints,
  masteryProgress,
  masteryShares,
  masteryStepCost,
  masteryXpForLevel,
} from './mastery';
export type { ClassMasteryGain, MasteryBonus, MasteryMemberGain, MasteryProgress, MasteryShare, MasteryView } from './mastery';
export type { ClassMastery, Mastery } from './slices/mastery';
export type {
  AdventurerDeath,
  AdventurerHistory,
  AdventurerId,
  AdventurerKiller,
  AdventurerOrigin,
  AdventurerRecord,
  AdventurerStatus,
  Adventurers,
  RosterNotice,
} from './slices/adventurers';
export type { Upgrades } from './slices/upgrades';
export type { Settings } from './slices/settings';
export type { Prepare } from './slices/prepare';
export { completeRunChoices, defaultRunChoices, RUN_CHOICES } from './prepare';
export type { RunChoiceKey, RunChoices } from './prepare';
export { defineRunChoice } from './prepare/choice';
export type { BuildCtx, ChoiceOf, RunChoiceSection } from './prepare/choice';
export {
  availableClasses,
  availableDungeons,
  availableRaces,
  isAvailable,
  isTeaser,
  lockedByUpgrade,
  masteryClasses,
  teaserClasses,
  teaserRaces,
} from './prepare/available';
export { BASE_PARTY_SIZE, MAX_PARTY_SIZE, ownsStamps, partySize, RANDOM_PICK, RECRUIT_TALENTS_STREAM, recruitName, TEASER_CHANCE, withoutBuild, withoutTactics } from './prepare/party';
export type { PartyChoice, RecruitPick } from './prepare/party';
export { previewParty } from './prepare/preview';
export type { HeroPreview, PreviewStat, StatRange } from './prepare/preview';
export { availableTactics, isTacticAvailable, playablePartyTactic, playablePicks } from './prepare/tacticPicks';
export {
  canRemovePoint,
  canSpendPoint,
  effectiveSlotTalents,
  ownsTalentTrees,
  playableTalents,
  pointsBelowRow,
  pointsInTree,
  pointsSpent,
  removePoint,
  resetTalents,
  resetTalentTree,
  spendPoint,
  talentBudget,
  talentBuildProblems,
  talentRank,
  talentStatus,
} from './talents';
export type { SpendCheck, TalentBuild, TalentStatus } from './talents';
export { chosenDungeon } from './prepare/dungeon';
export type { DungeonChoice } from './prepare/dungeon';
export { DIFFICULTY_BANDS, dungeonDifficulty } from './prepare/difficulty';
export type { DungeonDifficulty } from './prepare/difficulty';
export { BASE_BOUNTY_SLOTS, BOARD_SIZE, bountyBoard, bountyRefusal, bountySlots, chosenBounties, metBounty } from './prepare/bounties';
export type { BountiesChoice } from './prepare/bounties';
export { availableContracts, BASE_CONTRACT_SLOTS, chosenContracts, contractSlots, inDungeon, lockedBuildingQuests } from './prepare/contracts';
export { contractRoom } from './prepare/contractRoom';
export type { ContractRoom } from './prepare/contractRoom';
export { buildingQuestRefusal, foeStratumSeen, questNeedText, questOffer, upgradeShare } from './prepare/buildingQuests';
export type { QuestOffer, UpgradeShare } from './prepare/buildingQuests';
export type { ContractsChoice } from './prepare/contracts';
export { enabledOptIns, optInNodes, withOptIns } from './prepare/optIns';
export type { OptInsChoice } from './prepare/optIns';
export { activeOmens, availableOmens, lockedMilestoneOmens, multiplierText, OMEN_MULTIPLIER_TEXT, omenBreakdown, omenMultiplier } from './prepare/omens';
export { effectiveRoutePreference, routeSettingFor } from './prepare/route';
export type { RouteChoice, RouteSetting } from './prepare/route';
export type { OmenBreakdownLine, OmensChoice } from './prepare/omens';
export { upgradeStartConfig } from './prepare/startPerks';
export { BASE_HABIT_SLOTS, fitHabits, habitSlotsOf } from './prepare/habits';
export {
  effectivePackCount,
  partyNeedsReagent,
  plannedPartyMembers,
  resolveTownSupplies,
  SUPPLIES_CHOICE,
  supplyRoomFor,
} from './prepare/supplies';
export type { PartyMemberLike, SuppliesChoice } from './prepare/supplies';
export { buySupply, canBuySupply, deductSupplies, suppliesUnlocked, supplyStock } from './supplies';
export type { SupplyBuyCheck } from './supplies';
export { recordSupplies } from './slices/supplies';
export type { Supplies } from './slices/supplies';
export { buildRunConfig, checkRunConfig, PREPARE_STREAM, recruitParty, startRun, upgradeBonusModifiers, openSectionsOf, upgradePartyBundles, upgradeRunModifiers } from './prepare/build';
export {
  canAfford,
  canPurchase,
  capacity,
  chosenInGroup,
  closedGates,
  describeGate,
  formatCurrencies,
  gateGoal,
  HIDDEN_GATE_GOAL,
  isTierQuestHidden,
  isUnlocked,
  nextRankCost,
  nodeCost,
  nodeStatus,
  ownedNodes,
  owns,
  profileGrants,
  purchase,
  rankCost,
  rankOf,
  revealText,
  shortfall,
  tierGate,
} from './upgrades';
export type { ActiveGrant, ClosedGate, NodeStatus, PurchaseCheck } from './upgrades';
export { describeGrant } from './grantText';
export {
  FOUNDATIONS_RESPEC_FEE_RATE,
  respec,
  respecBlock,
  respecFee,
  respecPlan,
  resetPlan,
  resetTree,
  RUN_ACTIVE_REASON,
  treeKind,
} from './respec';
export type { RespecOptions, RespecPlan, ResetPlan } from './respec';
export {
  ADVENTURER_BUILD_ID_PATTERN,
  adventurerBuildId,
  adventurerBuildIdNumber,
  MAX_LOADOUT_NAME,
  MAX_SAVED_BUILDS,
  MAX_SAVED_PARTY_LOADOUTS,
  PARTY_LOADOUT_ID_PATTERN,
  partyLoadoutId,
  partyLoadoutIdNumber,
} from './slices/loadouts';
export type {
  AdventurerBuildData,
  AdventurerBuildId,
  AdventurerBuildRecord,
  Loadouts,
  PartyLoadoutId,
  PartyLoadoutRecord,
  PartyLoadoutRosterSlot,
  PartyLoadoutSlot,
  TalentRanks,
} from './slices/loadouts';
export {
  applyAdventurerBuild,
  applyPartyLoadout,
  deleteAdventurerBuild,
  deletePartyLoadout,
  formatSkippedOptions,
  isShippedLoadoutId,
  mergeAppliedSlotPicks,
  normalizeLoadoutName,
  partyLoadoutById,
  renameAdventurerBuild,
  renamePartyLoadout,
  resolvePartyLoadoutSlot,
  saveAdventurerBuild,
  savePartyLoadout,
  savedAdventurerBuilds,
  savedPartyLoadouts,
  updateAdventurerBuild,
} from './loadouts';
export type {
  AppliedBuild,
  AppliedPartyLoadout,
  AppliedPartySlot,
  ApplyBuildOptions,
  ApplyPartyLoadoutOptions,
  SaveAdventurerBuildInput,
  SavePartyLoadoutInput,
  SkippedOption,
  SkipReason,
} from './loadouts';
export { bankedShare, canBeGoal, currentGoal, pinGoal } from './goal';
export type { Goal, GoalPart } from './goal';
export type { GoalPin } from './slices/goal';
