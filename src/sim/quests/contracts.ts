/**
 * Contracts in the run (ETH-024, CLAUDE.md §6): the selected contracts and their progress, the
 * relic a `recover` contract places on the bottom floor, the victory check and the tracker that
 * pays each completed contract's reward into the run's at-risk total.
 *
 * - **Progress** comes from the objective engine (ETH-114, `objectives.ts`): each contract is a
 *   tracked objective with owner `contract`, and `contractProgress` measures it. A `recover`
 *   contract is recomputed from the run state, so it is complete while a living party member
 *   carries its item. `syncContracts` (the domain's turn and step hooks) syncs the objectives,
 *   mirrors each contract's into the slice and emits `contractCompleted`, `contractProgress` and
 *   `contractLost` as it changes.
 * - **Victory:** `victory.contracts` applies once the run has a contract, and is met when every
 *   one is complete as the party walks out.
 * - **Rewards:** `track.contracts` keeps each contract's reward and whether it is complete; its
 *   `rewards` are the completed ones' sum. Its extras (`ContractRecord[]`) go to the run summary
 *   and the run history.
 * - Prepare and completion share the same dungeon quote. Only pre-ETH-141 saves need
 *   the old depth rule and its spoiler protection.
 */
import { CONTRACTS, DUNGEONS, ITEMS } from '../../content';
import { objectiveOwnerKey } from '../../content';
import type { ContractDef, ObjectiveOwner, RecoverObjective } from '../../content';
import { DIRS_8, Grid, Rng } from '../../core';
import type { Pos } from '../../core';
import type { FloorPlanHook, RunTracker, VictoryCheck } from '../domain';
import type { Emit, SimEvent } from '../events';
import type { FloorPlan } from '../floorText';
import { depthRevealed, dungeonDepth, floorNode, runDepthRange, runDungeon } from '../floors/dungeon';
import { routeFloorId } from '../floors/route';
import { inventoryOf } from '../items/inventory';
import { FRAGMENTS } from '../run/result';
import type { RewardAmounts } from '../run/result';
import { Terrain } from '../state';
import { applyRewardMultiplier, contractMultiplier } from '../stats/runModifiers';
import type { ActorEntity, EntityId, FloorId, RunConfig, RunState } from '../state';
import { findObjective, finishObjectivesStep, measureObjective, newObjective, objectiveKind, syncObjectives } from './objectives';
import type { ObjectiveChange, ObjectiveProgress, TrackedObjective } from './objectives';

/** One selected contract in the run: `state.domains.quests.contracts[i]`. */
export interface ContractState {
  /** The contract def id (`contract.recover_relic`). */
  contract: string;
  /** How far along it is: `current` of `target` (a `recover` contract: 1 of 1 while carried). */
  progress: { current: number; target: number };
  complete: boolean;
  /**
   * Set once the log has said a `gather` or `recover` contract can't be completed (ETH-027, ETH-431), so it is said once.
   * A `recover` contract's is cleared when its item is carried again.
   */
  impossible?: true;
}

/** A depth bonus not yet worked out: `perFloor` Renown for each floor the dungeon has past `past`. */
export interface DepthBonus {
  perFloor: number;
  past: number;
}

/** A contract's reward as the player may know it: `depthBonus` is there while `reward` is only the base. */
export interface KnownReward {
  reward: RewardAmounts;
  depthBonus?: DepthBonus;
}

/** One contract as the run summary and the run history see it: `RunResult.extras['track.contracts']`. */
export interface ContractRecord {
  contract: string;
  /** What it pays when complete (currency id → amount). */
  reward: RewardAmounts;
  /** Set while `reward` is only the base, because the run has not revealed the depth. */
  depthBonus?: DepthBonus;
  complete: boolean;
}

/** The contract ids a config selects, checked. Throws a `RangeError` on an unknown or repeated id. */
export function configContracts(config: RunConfig): string[] {
  const ids = config.contracts ?? [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (!CONTRACTS.has(id)) throw new RangeError(`Unknown contract "${id}"`);
    if (seen.has(id)) throw new RangeError(`The contract "${id}" is selected twice`);
    seen.add(id);
  }
  return [...ids];
}

/** A contract's def. Throws on an unknown id. */
export function contractDef(id: string): ContractDef {
  return CONTRACTS.get(id);
}

/** A contract's objective owner. */
export function contractOwner(id: string): ObjectiveOwner {
  return { kind: 'contract', id };
}

/**
 * How far along a contract is right now, and who (if anyone) made it so: its objective measured by
 * the engine (with its tracked counter, for an `events` kind). Changes nothing.
 */
export function contractProgress(state: RunState, id: string): ObjectiveProgress {
  const tracked = findObjective(state, objectiveOwnerKey(contractOwner(id)));
  return measureObjective(state, contractDef(id).objective, tracked?.counter ?? 0);
}

/** The tracked objectives for a run's contracts, in contract order: nothing done yet. */
export function initContractObjectives(contracts: readonly ContractState[]): TrackedObjective[] {
  return contracts.map((c) => newObjective(contractOwner(c.contract), contractDef(c.contract).objective));
}

/** The state of each contract a run starts with: nothing done yet. */
export function initContracts(config: RunConfig): ContractState[] {
  return configContracts(config).map((contract) => {
    const { objective } = contractDef(contract);
    return { contract, progress: { current: 0, target: objectiveKind(objective).target(objective) }, complete: false };
  });
}

/** Deep-dungeon bonus Renown for bottom-floor `recover` contracts past floor 12 (ETH-166 Underfold). */
export const DEEP_CONTRACT_RENOWN_THRESHOLD = 12;
export const DEEP_CONTRACT_RENOWN_PER_FLOOR = 140;

/** Whether a contract's reward grows with the dungeon's depth: a bottom-floor `recover` contract. */
function isBottomRelic(def: ContractDef): boolean {
  return def.objective.kind === 'recover' && def.objective.depth === undefined && def.reward.renown !== undefined;
}

/**
 * Guild upgrades' contract bonus (ETH-132), rounded down per currency. The Omen multiplier comes
 * after, in the tracker.
 */
function withContractBonus(raw: RewardAmounts, multiplier: number): RewardAmounts {
  if (multiplier === 1) return raw;
  return Object.fromEntries(Object.entries(raw).map(([key, amount]) => [key, applyRewardMultiplier(amount, multiplier)]));
}

/**
 * The Chart Fragments a contract's relic pays in `dungeonId` (ETH-300): only a full `recover`
 * contract (no `depth`), in a dungeon whose content gives an amount. It depends on nothing hidden.
 */
export function relicFragments(id: string, dungeonId: string): number {
  const { objective } = contractDef(id);
  if (objective.kind !== 'recover' || objective.depth !== undefined) return 0;
  return DUNGEONS.has(dungeonId) ? (DUNGEONS.get(dungeonId).relicFragments ?? 0) : 0;
}

/** The public price, including Guild upgrades. Fragments are added after the Guild multiplier. */
export function contractQuote(id: string, dungeonId: string, multiplier = 1): RewardAmounts {
  const def = contractDef(id);
  const raw = { ...def.reward };
  if (isBottomRelic(def) && DUNGEONS.has(dungeonId)) {
    const price = DUNGEONS.get(dungeonId).relicRenown;
    if (price !== undefined) raw.renown = price;
  }
  return pricedReward(raw, multiplier, relicFragments(id, dungeonId));
}

function pricedReward(raw: RewardAmounts, multiplier: number, fragments: number): RewardAmounts {
  const pay = withContractBonus(raw, multiplier);
  return fragments === 0 ? pay : { ...pay, [FRAGMENTS]: (pay[FRAGMENTS] ?? 0) + fragments };
}

/** Prices changed by ETH-141, retained only for runs started before the change. */
const LEGACY_RENOWN: Readonly<Record<string, number>> = {
  'contract.recover_relic': 100,
  'contract.slay_tallowmere': 150,
  'contract.slay_halite': 500,
  'contract.lost_waystones': 450,
  'contract.long_sounding': 700,
};

function legacyBase(id: string): RewardAmounts {
  const old = LEGACY_RENOWN[id];
  return old === undefined ? { ...contractDef(id).reward } : { renown: old };
}

/**
 * The depth rule of a contract in a dungeon whose public depth range reaches `maxDepth`, at the
 * contract `multiplier`, or `undefined` when its reward can't grow there. Depends on nothing hidden.
 */
export function contractDepthBonus(id: string, maxDepth: number, multiplier = 1): DepthBonus | undefined {
  if (maxDepth <= DEEP_CONTRACT_RENOWN_THRESHOLD || !isBottomRelic(contractDef(id))) return undefined;
  return { perFloor: applyRewardMultiplier(DEEP_CONTRACT_RENOWN_PER_FLOOR, multiplier), past: DEEP_CONTRACT_RENOWN_THRESHOLD };
}

/** New runs pay the public quote. Only old saves resolve the hidden-depth rule on completion. */
export function contractReward(id: string, state?: RunState): RewardAmounts {
  if (state === undefined) return { ...contractDef(id).reward };
  const dungeonId = runDungeon(state).id;
  const multiplier = contractMultiplier(state);
  if (!legacyQuestRewards(state)) return contractQuote(id, dungeonId, multiplier);
  const raw = legacyBase(id);
  if (isBottomRelic(contractDef(id))) {
    const extra = Math.max(0, dungeonDepth(state) - DEEP_CONTRACT_RENOWN_THRESHOLD);
    raw.renown = (raw.renown ?? 0) + extra * DEEP_CONTRACT_RENOWN_PER_FLOOR;
  }
  return pricedReward(raw, multiplier, relicFragments(id, dungeonId));
}

/**
 * What the player may know a contract pays right now: the exact reward once the depth is revealed
 * (or where it can't depend on it), else the base and the depth rule.
 */
export function knownContractReward(id: string, state: RunState): KnownReward {
  const multiplier = contractMultiplier(state);
  if (!legacyQuestRewards(state)) return { reward: contractReward(id, state) };
  const depthBonus = contractDepthBonus(id, runDepthRange(state).max, multiplier);
  if (depthBonus === undefined || depthRevealed(state)) return { reward: contractReward(id, state) };
  return { reward: pricedReward(legacyBase(id), multiplier, relicFragments(id, runDungeon(state).id)), depthBonus };
}

/**
 * The run result's contract records: once the depth is revealed, an unfinished contract still
 * stored as base and rule gets its exact reward. Unpaid either way.
 */
export function revealContractRecords(state: RunState, records: readonly ContractRecord[]): ContractRecord[] {
  const revealed = depthRevealed(state);
  return records.map((r) =>
    r.depthBonus === undefined || !revealed ? r : { contract: r.contract, reward: contractReward(r.contract, state), complete: r.complete },
  );
}

/**
 * Emits `contractsTaken` once, on the run's first turn, so the log says what the party is out
 * to do and the tracker knows each contract's reward. Nothing for a run without contracts.
 */
export function announceContracts(state: RunState, emit: Emit): void {
  const slice = state.domains.quests;
  if (slice.announced) return;
  slice.announced = true;
  if (slice.contracts.length === 0) return;
  emit({ type: 'contractsTaken', contracts: slice.contracts.map((c) => ({ contract: c.contract, ...knownContractReward(c.contract, state) })) });
}

/**
 * Syncs the run's objectives (`syncObjectives`, folding `events`, the step so far) and, for each
 * contract whose objective changed, stores its progress and emits `contractCompleted` when it
 * becomes complete, `contractLost` when a complete one no longer is (its relic's bearer fell),
 * and `contractProgress` when it moves without either. `finish` ends the step for the engine
 * (`stepEnd`). Nothing is emitted for changes the run end makes. Returns every owner's changes, which
 * the engine hands out once (`syncQuests` words the bounties').
 */
export function syncContracts(state: RunState, emit: Emit, events: readonly SimEvent[] = [], finish = false): ObjectiveChange[] {
  const changes = finish ? finishObjectivesStep(state, events) : syncObjectives(state, events);
  for (const change of changes) {
    const o = change.objective;
    if (o.owner.kind !== 'contract') continue;
    const c = state.domains.quests.contracts.find((x) => x.contract === o.owner.id);
    if (c === undefined) continue;
    const complete = o.status === 'complete';
    const moved = o.current !== c.progress.current || o.target !== c.progress.target;
    const was = c.complete;
    c.progress = { current: o.current, target: o.target };
    c.complete = complete;
    if (change.atRunEnd) continue;
    if (complete && !was) {
      const by = goodsFinder(state, c.contract, events) ?? change.by ?? foeDeath(c.contract, events);
      emit({
        type: 'contractCompleted',
        contract: c.contract,
        actor: by?.id ?? null,
        reward: contractReward(c.contract, state),
        floor: by?.floor ?? state.dungeon.entry,
        pos: by === undefined ? { x: 0, y: 0 } : { x: by.pos.x, y: by.pos.y },
      });
    } else if (!complete && was) {
      emit({ type: 'contractLost', contract: c.contract });
    } else if (moved) {
      emit({ type: 'contractProgress', contract: c.contract, current: o.current, target: o.target });
    }
  }
  return changes;
}

/** Who picked up the goods that completed a `gather` contract (ETH-027): not just the first bearer. */
function goodsFinder(state: RunState, id: string, events: readonly SimEvent[]): ActorEntity | undefined {
  const { objective } = contractDef(id);
  if (objective.kind !== 'gather') return undefined;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e?.type === 'pickedUp' && e.item === objective.item) return state.entities[e.actor] as ActorEntity | undefined;
  }
  return undefined;
}

/** Where a slay contract's foe died, so its completion is placed there (ETH-026): nobody "carries" a kill. */
function foeDeath(id: string, events: readonly SimEvent[]): { id: EntityId; floor: FloorId; pos: Pos } | { id: null; floor: FloorId; pos: Pos } | undefined {
  const monster = contractDef(id).foe?.monster;
  const e = events.find((x) => x.type === 'died' && x.companion === undefined && x.def === monster);
  if (e?.type !== 'died') return undefined;
  const blow = events.find((x) => x.type === 'killed' && x.victim === e.actor);
  return { id: blow?.type === 'killed' && blow.byParty ? blow.killer : null, floor: e.floor, pos: e.pos };
}

/** True once the run has contracts and every one is complete right now. */
export function contractsComplete(state: RunState): boolean {
  const ids = state.domains.quests.contracts.map((c) => c.contract);
  return ids.length > 0 && ids.every((id) => {
    const p = contractProgress(state, id);
    return p.current >= p.target;
  });
}

/** The contracts not yet complete, by name: "Recover the relic". */
function unfinished(state: RunState): string[] {
  return state.domains.quests.contracts
    .filter((c) => {
      const p = contractProgress(state, c.contract);
      return p.current < p.target;
    })
    .map((c) => contractDef(c.contract).name);
}

/** "A", "A and B", "A, B and C". */
function list(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1) as string}`;
}

/** `victory.contracts`: the party wins by walking out with every contract complete. */
export const CONTRACTS_VICTORY: VictoryCheck = {
  id: 'victory.contracts',
  check(state) {
    const contracts = state.domains.quests.contracts;
    if (contracts.length === 0) return { applies: false, met: false, detail: '' };
    const open = unfinished(state);
    if (open.length === 0) {
      const names = list(contracts.map((c) => contractDef(c.contract).name));
      return { applies: true, met: true, detail: contracts.length === 1 ? `The contract was done: ${names}.` : `Every contract was done: ${names}.` };
    }
    return { applies: true, met: false, detail: `${list(open)} ${open.length === 1 ? 'was' : 'were'} left undone.` };
  },
};

interface ContractLedger {
  contracts: ContractRecord[];
  legacyRewards?: true;
  bonus?: RewardAmounts;
}

export function contractLedger(state: RunState): ContractLedger | undefined {
  return state.domains.run.trackers[CONTRACTS_TRACKER.id] as ContractLedger | undefined;
}

export function legacyQuestRewards(state: RunState): boolean {
  return contractLedger(state)?.legacyRewards === true;
}

export function contractBonusPercent(count: number): number {
  return Math.max(0, Math.min(3, count - 1)) * 10;
}

/** All selected contracts must come home. Round once per currency before run-wide modifiers. */
export function contractBonus(rewards: readonly RewardAmounts[]): RewardAmounts {
  const percent = contractBonusPercent(rewards.length);
  const bonus: RewardAmounts = {};
  for (const key of ['renown', 'trophies']) {
    const total = rewards.reduce((sum, reward) => sum + (reward[key] ?? 0), 0);
    const amount = Math.floor((total * percent) / 100);
    if (amount > 0) bonus[key] = amount;
  }
  return bonus;
}

/**
 * `track.contracts`: each contract's reward and whether it is complete, from `contractsTaken`,
 * `contractCompleted` and `contractLost`. Pays the completed ones' rewards into the at-risk total.
 */
export const CONTRACTS_TRACKER: RunTracker<ContractLedger> = {
  id: 'track.contracts',
  init: () => ({ contracts: [] }),
  reduce: (s, e) => {
    if (e.type === 'contractsTaken') {
      return {
        ...s,
        contracts: e.contracts.map((c) => ({
          contract: c.contract,
          reward: { ...c.reward },
          ...(c.depthBonus === undefined ? {} : { depthBonus: { ...c.depthBonus } }),
          complete: false,
        })),
      };
    }
    if (e.type === 'contractCompleted') {
      // The completion carries what is paid, which replaces the stored base and rule.
      return { ...s, contracts: s.contracts.map((c) => (c.contract === e.contract ? { contract: c.contract, reward: { ...e.reward }, complete: true } : c)) };
    }
    if (e.type === 'contractLost') {
      return { ...s, contracts: s.contracts.map((c) => (c.contract === e.contract ? { ...c, reward: { ...c.reward }, complete: false } : c)) };
    }
    if (e.type === 'runEnded' && e.outcome === 'victory' && !s.legacyRewards && s.contracts.length > 1 && s.contracts.every((c) => c.complete)) {
      const bonus = contractBonus(s.contracts.map((c) => c.reward));
      return Object.keys(bonus).length > 0 ? { ...s, bonus } : s;
    }
    return s;
  },
  rewards: (s) => {
    const total: RewardAmounts = { ...s.bonus };
    for (const c of s.contracts) {
      if (!c.complete) continue;
      for (const [key, amount] of Object.entries(c.reward)) total[key] = (total[key] ?? 0) + amount;
    }
    return total;
  },
  extras: (s) => s.contracts,
};

// ---------------------------------------------------------------------------------------------
// The relic on the bottom floor

/**
 * Where a contract item goes: a free floor tile (no feature, start, item or creature) at least
 * `distanceShare` of the way to the farthest one by walking distance from the stairs up (or the
 * first start, on a hand-built floor without them): the farthest quarter for the relic, the far half
 * for Gather goods (ETH-027). Picked with the caller's RNG. `null` if the floor has no free tile.
 */
export function relicTile(plan: FloorPlan, rng: Rng, distanceShare = 3 / 4): Pos | null {
  const terrain = plan.terrain;
  const taken = new Set<number>();
  const key = (p: Pos) => p.y * terrain.width + p.x;
  for (const f of plan.features) taken.add(key(f.pos));
  for (const s of plan.starts) taken.add(key(s));
  for (const i of plan.items ?? []) taken.add(key(i.pos));
  for (const s of plan.spawns ?? []) taken.add(key(s.pos));

  const up = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up')?.pos ?? plan.starts[0];
  // Walking distances from the stairs up; without them, every floor tile counts as distance 0.
  const dist = new Grid(terrain.width, terrain.height, 'i32', -1);
  const tiles: Pos[] = [];
  if (up !== undefined && terrain.get(up.x, up.y) === Terrain.Floor) {
    dist.set(up.x, up.y, 0);
    const queue: Pos[] = [up];
    for (const p of queue) {
      tiles.push(p);
      for (const d of DIRS_8) {
        const x = p.x + d.x;
        const y = p.y + d.y;
        if (!terrain.inBounds(x, y) || dist.get(x, y) !== -1 || terrain.get(x, y) !== Terrain.Floor) continue;
        dist.set(x, y, dist.get(p.x, p.y) + 1);
        queue.push({ x, y });
      }
    }
  } else {
    for (let y = 0; y < terrain.height; y++) {
      for (let x = 0; x < terrain.width; x++) {
        if (terrain.get(x, y) !== Terrain.Floor) continue;
        dist.set(x, y, 0);
        tiles.push({ x, y });
      }
    }
  }
  const free = tiles.filter((p) => !taken.has(key(p)));
  if (free.length === 0) return null;
  const far = Math.max(...free.map((p) => dist.get(p.x, p.y)));
  const cut = Math.floor(far * distanceShare);
  const candidates = free.filter((p) => dist.get(p.x, p.y) >= cut).sort((a, b) => key(a) - key(b));
  return rng.pick(candidates);
}

/** The RNG a floor's contract items are placed with: from the run seed and the floor id alone. */
export function contractRng(seed: number, floorId: FloorId): Rng {
  return Rng.seeded(seed, `contracts/${floorId}`);
}

/**
 * `quests.relic`: on its floor (the bottom floor, or the one a `recover` objective names with
 * `depth`), each selected `recover` contract's item is put on a free tile far from the stairs up
 * (`relicTile`). Deterministic from the seed, the config and the floor.
 */
export const RELIC_PLAN_HOOK: FloorPlanHook = {
  id: 'quests.relic',
  apply(state, floorId, plan) {
    const rng = contractRng(state.seed, floorId);
    const { depth } = floorNode(state, floorId);
    for (const id of configContracts(state.config)) {
      const { objective } = contractDef(id);
      // By depth, not by floor: both branches of a route fork plan the item, and only one is ever built (ETH-297).
      if (objective.kind !== 'recover' || !ITEMS.has(objective.item) || relicDepth(state, objective) !== depth) continue;
      const pos = relicTile(plan, rng);
      if (pos === null) throw new Error(`Floor "${floorId}" has no free tile for the ${ITEMS.get(objective.item).name}`);
      plan.items = [...(plan.items ?? []), { pos, item: { def: objective.item, qty: 1 } }];
    }
  },
};

/** Where a contract's relic is now, for the invariants: carried by a party member, or lying on a built floor. */
export function relicCount(state: RunState, item: string): { carried: EntityId[]; lying: number } {
  const carried: EntityId[] = [];
  let lying = 0;
  for (const e of Object.values(state.entities)) {
    if (e.item?.def === item) lying += e.item.qty;
    if (inventoryOf(e).some((i) => i.def === item)) carried.push(e.id);
  }
  return { carried, lying };
}

/** The bottom floor's id, whether or not it has been built. */
export function bottomFloorId(state: RunState): FloorId {
  return routeFloorId(state, dungeonDepth(state));
}

/** The depth a `recover` objective's item lies at: the one `depth` names, or the bottom (also when the dungeon is shallower). */
function relicDepth(state: RunState, objective: RecoverObjective): number {
  return Math.min(objective.depth ?? Number.MAX_SAFE_INTEGER, dungeonDepth(state));
}

/**
 * The floor a `recover` objective's item lies on, whether or not it has been built: the floor at
 * `relicDepth` on the party's route.
 */
export function relicFloorId(state: RunState, objective: RecoverObjective): FloorId {
  return routeFloorId(state, relicDepth(state, objective));
}
