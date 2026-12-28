/**
 * The quests domain: contracts, bounties and the return trip.
 * Built by ETH-024 (contracts and Recover-relic) and ETH-025 (the return trip).
 *
 * - `objectives.ts`: the objective engine (ETH-114): objective kinds, tracked objectives with an
 *   owner, syncing them and the `quests.objectives` tracker. Contracts are its first owner.
 * - `contracts.ts`: contract progress, the relic placed on the bottom floor (a floor plan hook),
 *   the victory check and the contracts tracker.
 * - `foe.ts`, `foePlan.ts`, `foeRules.ts`: slay contracts (ETH-026): the named foe, where it is
 *   placed and how the party goes after it.
 * - `bounties.ts`: bounties (ETH-029): the slice, events, tracker and `syncQuests`.
 * - `bountyGivers.ts`: where the dungeon's bounty givers stand and what each holds (ETH-030, a floor plan hook).
 * - `gather.ts`: Gather contracts (ETH-027): goods on the floors, what can still be had (also of a `recover` item,
 *   ETH-431), and the floor hold.
 * - `rules.ts`: `cond.contracts_complete`, `act.recover_contract_item` and the baseline's
 *   objective rules (`QUESTS_BASELINE`).
 * - Here: the events, the state and snapshot slices, the config field and the invariants.
 *
 * Never import `domains.ts` or `index.ts` from this folder.
 */
import { CONTRACTS } from '../../content';
import type { Pos } from '../../core';
import type { ActionRecord } from '../actions';
import { isPartyWiped } from '../combat/death';
import type { CommandRecord } from '../commands';
import type { RunTracker, SimDomain, SnapshotCtx } from '../domain';
import type { Emit } from '../events';
import { registerInvariant } from '../invariants';
import { inventoryOf } from '../items/inventory';
import { defineChronicleKind, momentAt } from '../run/chronicle';
import type { ChronicleRules } from '../run/chronicle';
import type { RewardAmounts } from '../run/result';
import type { EntityId, FloorId, RunConfig, RunState } from '../state';
import {
  announceContracts,
  configContracts,
  contractBonus,
  contractLedger,
  contractDef,
  CONTRACTS_TRACKER,
  CONTRACTS_VICTORY,
  initContractObjectives,
  initContracts,
  knownContractReward,
  RELIC_PLAN_HOOK,
  relicCount,
  relicFloorId,
} from './contracts';
import { BOUNTIES_TRACKER, bountyProblems, bountyViews, initBounties, syncQuests } from './bounties';
import type { BountiesEvent, BountyState, BountyView } from './bounties';
import { GIVER_PLAN_HOOK } from './bountyGivers';
import type { ContractState, DepthBonus, KnownReward } from './contracts';
import { impossibleContracts } from './foe';
import { FOE_PLAN_HOOK } from './foePlan';
import { GATHER_PLAN_HOOK, goodsCarried, shortItemContracts } from './gather';
import { objectiveProblems, OBJECTIVES_TRACKER } from './objectives';
import type { TrackedObjective } from './objectives';
import { QUESTS_CONDITIONS, QUESTS_RULE_ACTIONS } from './rules';

export * from './bounties';
export * from './bountyGivers';
export * from './contracts';
export * from './foe';
export * from './foePlan';
export * from './foeRules';
export * from './gather';
export * from './objectives';
export * from './rules';

/** The events this domain emits (bodies, without `turn`). Each has wording in `ui/shell/logText/quests.ts`. */
export type QuestsEvent =
  | BountiesEvent
  /**
   * The run's contracts and what each is known to pay, on the run's first turn (none for a run
   * without contracts). Before the depth is revealed, `depthBonus` stands for the rest.
   */
  | { type: 'contractsTaken'; contracts: ({ contract: string } & KnownReward)[] }
  /** A contract moved on without being completed: `current` of `target`. */
  | { type: 'contractProgress'; contract: string; current: number; target: number }
  /**
   * A contract is complete, by `actor` (the relic's bearer) at `pos` on `floor`; its `reward` joins
   * the at-risk total. A highlight.
   */
  | { type: 'contractCompleted'; contract: string; actor: EntityId | null; reward: RewardAmounts; floor: FloorId; pos: Pos }
  /** A complete contract no longer is (the relic's bearer fell); its reward leaves the at-risk total. */
  | { type: 'contractLost'; contract: string }
  /**
   * A contract can't be completed this run: the stairs down to a slay contract's foe have collapsed
   * (ETH-026), too few of a `gather` contract's goods are left to be had (ETH-027), or a `recover`
   * contract's item was left behind (ETH-431).
   */
  | { type: 'contractImpossible'; contract: string }
  /** A fallen member's contract items dropped where it fell: Gather goods (ETH-027), or a `recover` item (ETH-431). */
  | { type: 'contractGoodsDropped'; actor: EntityId; item: string; qty: number; floor: FloorId; pos: Pos }
  /** The party has given up on a slay contract's foe it had seen, for this floor: its post stayed empty, there is no way to it, or the floor's turns ran out. */
  | { type: 'contractFoeGivenUp'; contract: string; reason: 'budget' | 'post' | 'unreachable'; floor: FloorId };

/** The action requests this domain defines. Picking up the relic is the items domain's `pickup`. */
export type QuestsRequest = never;

/** The commands this domain accepts. */
export type QuestsCommand = never;

/** This domain's slice of the run state, at `state.domains.quests`. Plain data. */
export interface QuestsState {
  /** The selected contracts, in the order they were picked, with their progress. */
  contracts: ContractState[];
  /** Whether `contractsTaken` has been emitted (on the run's first turn). */
  announced: boolean;
  /**
   * Every objective the run tracks (ETH-114), in tracking order: the contracts' first, then any
   * added with `trackObjective` (bounties, conducts, taboos, building quests).
   */
  objectives: TrackedObjective[];
  /** How many of the current step's events the objectives have folded; 0 between steps. */
  folded: number;
  /** The bounties taken (ETH-029), in the config's order, then those found in the dungeon (ETH-030); absent for a run without any. */
  bounties?: BountyState[];
  /** Set once `bountiesTaken` has been emitted. */
  bountiesAnnounced?: true;
}

/** One contract as the UI sees it. */
export interface ContractView {
  contract: string;
  current: number;
  target: number;
  complete: boolean;
  reward: RewardAmounts;
  /** Set while `reward` is only the base (`knownContractReward`). */
  depthBonus?: DepthBonus;
  /**
   * Set while a contract can't be completed: the stairs to a slay contract's foe have collapsed
   * (ETH-026), too few of a `gather` contract's goods can still be had (ETH-027), or a `recover`
   * contract's item lies where nobody can walk to it, or has not been carried since the log said so (ETH-431).
   */
  impossible?: true;
}

/** This domain's slice of the snapshot, at `snapshot.domains.quests`. Plain data. */
export interface QuestsSnapshot {
  contracts: ContractView[];
  /** Absent for a run without bounties. */
  bounties?: BountyView[];
}

/** Optional parts this domain adds to `Entity`. */
export interface QuestsParts {}

/** Fields this domain adds to `RunConfig`. */
export interface QuestsConfig {
  /**
   * The contracts the run takes on (`contract.*` ids, each at most once). Victory needs every one
   * complete and the party walked out. Leave it out (tests, older configs) for none: walking out
   * is then always a retreat.
   */
  contracts?: string[];
  /** The bounties taken (`bounty.*` ids, each at most once; ETH-029). Leave it out for none. */
  bounties?: string[];
  /** Generated floors may hold bounty givers (ETH-030). Prepare sets it; leave it out for none. */
  bountyEncounters?: true;
}

/** This domain's row in `DomainTypes` (`src/sim/domain.ts`). */
export interface QuestsTypes {
  event: QuestsEvent;
  request: QuestsRequest;
  command: QuestsCommand;
  state: QuestsState;
  snapshot: QuestsSnapshot;
}

export const QUESTS_ACTIONS: ActionRecord<QuestsRequest> = {};

export const QUESTS_COMMANDS: CommandRecord<QuestsCommand> = {};

/** The state slice for a new run. Throws a `RangeError` on an unknown or repeated contract id. */
export function initQuests(config: RunConfig): QuestsState {
  const contracts = initContracts(config);
  const { bounties, objectives } = initBounties(config);
  return {
    contracts,
    announced: false,
    objectives: [...initContractObjectives(contracts), ...objectives],
    folded: 0,
    ...(bounties === undefined ? {} : { bounties }),
  };
}

/**
 * A `recover` contract the log has called impossible keeps that status (ETH-431) until a living member carries its item,
 * also while the party is climbing toward where it lies.
 */
function awaitingItem(state: RunState, c: ContractState): boolean {
  if (c.impossible !== true || !CONTRACTS.has(c.contract)) return false;
  const { objective } = contractDef(c.contract);
  return objective.kind === 'recover' && goodsCarried(state, objective.item).count === 0;
}

/** The snapshot slice. Shares nothing with the state. */
export function questsSnapshot({ state }: SnapshotCtx): QuestsSnapshot {
  const { contracts } = state.domains.quests;
  const awaited = contracts.filter((c) => awaitingItem(state, c)).map((c) => c.contract);
  const impossible = new Set([...impossibleContracts(state), ...shortItemContracts(state), ...awaited]);
  const bounties = bountyViews(state);
  return {
    ...(bounties === undefined ? {} : { bounties }),
    contracts: state.domains.quests.contracts.map((c) => ({
      contract: c.contract,
      current: c.progress.current,
      target: c.progress.target,
      complete: c.complete,
      ...knownContractReward(c.contract, state),
      ...(impossible.has(c.contract) ? { impossible: true as const } : {}),
    })),
  };
}

// Invariants for this domain's state (docs/ARCHITECTURE.md §11.1).

registerInvariant('quests.contracts', (state) => {
  const problems: string[] = [];
  const { contracts } = state.domains.quests;
  const ids = contracts.map((c) => c.contract);
  if (new Set(ids).size !== ids.length) problems.push('a contract is listed twice');
  let expected: string[] = [];
  try {
    expected = configContracts(state.config);
  } catch (error) {
    problems.push(`the config's contracts are invalid: ${(error as Error).message}`);
  }
  if (JSON.stringify(ids) !== JSON.stringify(expected)) problems.push(`the contracts are [${ids.join(', ')}], the config asks for [${expected.join(', ')}]`);
  for (const c of contracts) {
    if (!CONTRACTS.has(c.contract)) {
      problems.push(`unknown contract "${c.contract}"`);
      continue;
    }
    const { current, target } = c.progress;
    if (!Number.isSafeInteger(current) || !Number.isSafeInteger(target) || current < 0 || target < 1) {
      problems.push(`contract "${c.contract}" progress is ${current}/${target}`);
    }
    if (c.complete !== current >= target) problems.push(`contract "${c.contract}" is ${c.complete ? '' : 'not '}complete at ${current}/${target}`);
    // Its tracked objective (ETH-114) says the same.
    const o = state.domains.quests.objectives.find((x) => x.owner.kind === 'contract' && x.owner.id === c.contract);
    if (o === undefined) problems.push(`contract "${c.contract}" has no tracked objective`);
    else if (o.current !== current || o.target !== target || (o.status === 'complete') !== c.complete) {
      problems.push(`contract "${c.contract}" is ${current}/${target}, its objective ${o.current}/${o.target} (${o.status})`);
    }
  }
  return problems;
});

registerInvariant('quests.contractBonus', (state) => {
  const ledger = contractLedger(state);
  if (!ledger) return [];
  const eligible = state.domains.run.end?.outcome === 'victory' && !ledger.legacyRewards &&
    ledger.contracts.length > 1 && ledger.contracts.every((c) => c.complete);
  const expected = eligible ? contractBonus(ledger.contracts.map((c) => c.reward)) : {};
  if (Object.keys(expected).length === 0) return ledger.bonus === undefined ? [] : ['unexpected multi-contract bonus'];
  return ledger.bonus !== undefined && Object.keys({ ...expected, ...ledger.bonus }).every((key) => expected[key] === ledger.bonus?.[key])
    ? [] : ['multi-contract bonus does not match the completed contracts'];
});

registerInvariant('quests.objectives', objectiveProblems);

registerInvariant('quests.bounties', bountyProblems);

registerInvariant('quests.relics', (state) => {
  const problems: string[] = [];
  for (const c of state.domains.quests.contracts) {
    if (!CONTRACTS.has(c.contract)) continue;
    const { objective } = contractDef(c.contract);
    if (objective.kind !== 'recover') continue;
    const built = state.floors[relicFloorId(state, objective)] !== undefined;
    const { carried, lying } = relicCount(state, objective.item);
    const total = carried.length + lying;
    // One relic, once its floor exists; none before.
    if (total !== (built ? 1 : 0)) problems.push(`there are ${total} of "${objective.item}", expected ${built ? 1 : 0}`);
    for (const id of carried) if (!state.party.includes(id)) problems.push(`"${objective.item}" is carried by ${id}, who is not in the party`);
  }
  return problems;
});

registerInvariant('quests.gather', (state) => {
  const problems: string[] = [];
  for (const c of state.domains.quests.contracts) {
    if (!CONTRACTS.has(c.contract)) continue;
    const { objective } = contractDef(c.contract);
    if (objective.kind !== 'gather') continue;
    // One item for each floor of the range that has been built, carried or lying.
    const built = Object.keys(state.floors).filter((id) => {
      const depth = state.dungeon.nodes[id]?.depth ?? 0;
      return depth >= objective.from && depth <= objective.to;
    }).length;
    let total = 0;
    for (const e of Object.values(state.entities)) {
      const carried = inventoryOf(e).reduce((n, i) => (i.def === objective.item ? n + i.qty : n), 0);
      total += carried + (e.item?.def === objective.item ? e.item.qty : 0);
      if (carried > 0 && !state.party.includes(e.id)) problems.push(`"${objective.item}" is carried by ${e.id}, who is not in the party`);
    }
    if (total !== built) problems.push(`there are ${total} of "${objective.item}", expected ${built}`);
  }
  return problems;
});

/**
 * Says once that a `gather` or `recover` contract can't be completed (ETH-027, ETH-431). Nothing is said once the run has
 * ended or nobody is left standing. An early retreat alone doesn't trigger a Gather shortage. A known
 * `recover` item left behind on any retreat is reported until carried again, so a later loss is said anew.
 */
function announceShortGoods(state: RunState, emit: Emit): void {
  for (const c of state.domains.quests.contracts) {
    if (c.impossible === true && !awaitingItem(state, c) && contractDef(c.contract).objective.kind === 'recover') delete c.impossible;
  }
  if (state.domains.run.end !== null || isPartyWiped(state)) return;
  const { leaving } = state.domains.run;
  const short = shortItemContracts(state, leaving !== null && leaving.done !== true ? true : undefined);
  for (const c of state.domains.quests.contracts) {
    if (c.impossible === true || !short.includes(c.contract)) continue;
    c.impossible = true;
    emit({ type: 'contractImpossible', contract: c.contract });
  }
}

/** A run chronicle moment (ETH-120): a contract is complete. `ids` is the contract, `actors` who completed it. */
export const CHRONICLE_CONTRACT_COMPLETE = defineChronicleKind({ id: 'contractComplete', priority: 90 });

/** Which of this domain's events are run chronicle moments. */
export const QUESTS_CHRONICLE: ChronicleRules = {
  contractCompleted: (e) => momentAt(CHRONICLE_CONTRACT_COMPLETE, e, e.actor === null ? [] : [e.actor], [e.contract]),
};

/** What this domain registers with the shared code, in this order. */
export const QUESTS_DOMAIN: SimDomain<QuestsTypes> = {
  actions: QUESTS_ACTIONS,
  commands: QUESTS_COMMANDS,
  init: initQuests,
  snapshot: questsSnapshot,
  conditions: QUESTS_CONDITIONS,
  ruleActions: QUESTS_RULE_ACTIONS,
  trackers: [CONTRACTS_TRACKER, BOUNTIES_TRACKER as RunTracker<unknown>, OBJECTIVES_TRACKER],
  victoryChecks: [CONTRACTS_VICTORY],
  floorPlanHooks: [RELIC_PLAN_HOOK, GATHER_PLAN_HOOK, FOE_PLAN_HOOK, GIVER_PLAN_HOOK],
  // A contract or bounty is met when the party takes it on, and used once it is done.
  discoveries: {
    bountiesTaken: (e) => e.bounties.map((b) => ({ id: b.bounty, mark: 'seen' as const })),
    bountyFound: (e) => [{ id: e.bounty, mark: 'seen' }],
    bountyCompleted: (e) => [{ id: e.bounty, mark: 'used' }],
    contractsTaken: (e) => e.contracts.map((c) => ({ id: c.contract, mark: 'seen' as const })),
    contractCompleted: (e) => [{ id: e.contract, mark: 'used' }],
  },
  chronicle: QUESTS_CHRONICLE,
  chronicleKinds: [CHRONICLE_CONTRACT_COMPLETE],
  // Synced at both ends of every turn, so a bearer felled by a status at the start of a turn counts
  // too, and once more at the end of the step for the events after the last turn (ETH-114).
  turnStart: ({ state, emit, events }) => {
    announceContracts(state, emit);
    syncQuests(state, emit, events);
    announceShortGoods(state, emit);
  },
  turnEnd: ({ state, emit, events }) => {
    syncQuests(state, emit, events);
    announceShortGoods(state, emit);
  },
  stepEnd: ({ state, emit, events }) => {
    syncQuests(state, emit, events, true);
    announceShortGoods(state, emit);
  },
};
