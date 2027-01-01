/**
 * Bounties in the run (ETH-029, CLAUDE.md §6): the side quests the party took from the board. Each is
 * a tracked objective (ETH-114) with owner `bounty`, and a finished one pays its reward once into the
 * at-risk total through `track.bounties`, where the Omen multiplier applies and the Guild's contract
 * bonus does not. Bounties never end a run, never turn the party for home and aren't part of victory.
 *
 * A bounty may also be found in the dungeon (ETH-030, `takeFoundBounty`): marked `found`, it joins the same
 * slice mid-run and is then like any other.
 *
 * A run without bounties keeps none of this: no slice field, tracker state or event.
 *
 * `syncQuests` is what the quests domain's hooks call. The engine hands out each change once, so it
 * syncs the contracts and words the bounties from the same list.
 */
import { BOUNTIES, BRANCH_CROSSED_EVENT } from '../../content';
import type { BountyDef, ObjectiveOwner } from '../../content';
import { objectiveOwnerKey } from '../../content';
import type { RunTracker } from '../domain';
import type { Emit, SimEvent } from '../events';
import { floorIdAt } from '../floors/floorIds';
import { routeFloorId } from '../floors/route';
import { floorBelowFork, forkRouteTypes, routeTypeOn } from '../floors/routeTypes';
import { floorSpan, floorStratumDef, stratumAt } from '../floors/stratum';
import type { RewardAmounts } from '../run/result';
import type { EntityId, FloorId, RunConfig, RunState } from '../state';
import { legacyQuestRewards, syncContracts } from './contracts';
import { eventMatches, findObjective, newObjective, trackObjective } from './objectives';
import type { ObjectiveChange, TrackedObjective } from './objectives';

/** One bounty taken: `state.domains.quests.bounties[i]`. */
export interface BountyState {
  bounty: string;
  current: number;
  target: number;
  complete: boolean;
  /** Set on one found in the dungeon (ETH-030), not taken from the board. */
  found?: true;
}

/** One bounty as the UI sees it. */
export interface BountyView extends BountyState {
  reward: RewardAmounts;
}

/** One bounty as the run summary and the run history see it: `RunResult.extras['track.bounties']`. */
export interface BountyRecord {
  bounty: string;
  /** What it pays when complete (currency id → amount), before the Omen multiplier. */
  reward: RewardAmounts;
  complete: boolean;
}

export type BountiesEvent =
  /** The bounties taken, on the run's first turn. */
  | { type: 'bountiesTaken'; bounties: { bounty: string; target: number; reward: RewardAmounts }[] }
  /** `actor` used the giver `encounter` (ETH-030) and the party took its bounty on. */
  | { type: 'bountyFound'; actor: EntityId; encounter: string; bounty: string; target: number; reward: RewardAmounts }
  /** A counting bounty moved on without finishing: `current` of `target`. */
  | { type: 'bountyProgress'; bounty: string; current: number; target: number }
  /** A bounty is finished, by `actor` where one is to thank; its `reward` joins the at-risk total. */
  | { type: 'bountyCompleted'; bounty: string; actor: EntityId | null; reward: RewardAmounts }
  /**
   * The party reached `floor`, where a fork's two sides meet again, having walked the side in
   * `stratum` by the way `routeType`. Only emitted in a run with bounties.
   */
  | { type: 'branchCrossed'; floor: FloorId; stratum: string; routeType: string };

function bountyOwner(id: string): ObjectiveOwner {
  return { kind: 'bounty', id };
}

/** The bounty ids a config takes, checked. Throws a `RangeError` on an unknown or repeated id, or one found in the dungeon. */
export function configBounties(config: RunConfig): string[] {
  const ids = config.bounties ?? [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (!BOUNTIES.has(id)) throw new RangeError(`Unknown bounty "${id}"`);
    if (BOUNTIES.get(id).found !== undefined) throw new RangeError(`The bounty "${id}" is found in the dungeon, not taken from the board`);
    if (seen.has(id)) throw new RangeError(`The bounty "${id}" is taken twice`);
    seen.add(id);
  }
  return [...ids];
}

/** The slice field and the tracked objectives a new run starts with: both empty without bounties. */
export function initBounties(config: RunConfig): { bounties?: BountyState[]; objectives: TrackedObjective[] } {
  const ids = configBounties(config);
  if (ids.length === 0) return { objectives: [] };
  const objectives = ids.map((id) => newObjective(bountyOwner(id), BOUNTIES.get(id).objective));
  return { bounties: objectives.map((o) => ({ bounty: o.owner.id, current: 0, target: o.target, complete: false })), objectives };
}

function reward(def: BountyDef, state: RunState): RewardAmounts {
  if (legacyQuestRewards(state)) {
    if (def.id === 'bounty.delve_fountains') return { renown: 25 };
    if (['bounty.fold_fountains', 'bounty.fold_traps', 'bounty.fold_floor'].includes(def.id)) return { renown: 80 };
    if (def.dungeon === 'dungeon.underfold' && def.reward.renown !== undefined) {
      if (def.found !== undefined && def.id !== 'bounty.found_fold_gold') return { renown: 50 };
      if (def.objective.kind === 'count' && def.objective.event === BRANCH_CROSSED_EVENT) return { renown: 120 };
    }
  }
  return { ...def.reward };
}

/** The bounties' snapshot entries, or `undefined` for a run without any. */
export function bountyViews(state: RunState): BountyView[] | undefined {
  return state.domains.quests.bounties?.map((b) => ({ ...b, reward: reward(BOUNTIES.get(b.bounty), state) }));
}

/** Says once which bounties the party took. */
function announceBounties(state: RunState, emit: Emit): void {
  const slice = state.domains.quests;
  const taken = slice.bounties?.filter((b) => b.found !== true) ?? [];
  if (taken.length === 0 || slice.bountiesAnnounced === true) return;
  slice.bountiesAnnounced = true;
  emit({ type: 'bountiesTaken', bounties: taken.map((b) => ({ bounty: b.bounty, target: b.target, reward: reward(BOUNTIES.get(b.bounty), state) })) });
}

/**
 * The party takes on the bounty a giver held (ETH-030). It takes no bounty slot and counts only what
 * happens from here on: nothing earlier in this step, the use included, and no fountain already drunk from.
 */
export function takeFoundBounty(state: RunState, id: string, actor: EntityId, encounter: string, emit: Emit): void {
  if (!BOUNTIES.has(id) || findObjective(state, objectiveOwnerKey(bountyOwner(id))) !== undefined) return;
  const def = BOUNTIES.get(id);
  const o = trackObjective(state, bountyOwner(id), def.objective);
  o.after = { event: 'bountyFound', match: { bounty: id } };
  if (def.objective.kind === 'count' && def.objective.distinct === 'feature') {
    const kind = def.objective.match?.encounter;
    const used = Object.values(state.entities).filter((e) => e.feature?.kind === 'encounter' && e.feature.encounter === kind && e.feature.used > 0);
    if (used.length > 0) o.seen = used.map((e) => e.id);
  }
  (state.domains.quests.bounties ??= []).push({ bounty: id, current: 0, target: o.target, complete: false, found: true });
  emit({ type: 'bountyFound', actor, encounter, bounty: id, target: o.target, reward: reward(def, state) });
}

/**
 * Emits `branchCrossed` when the party first reaches the floor below a fork. The side walked is the
 * one the party's route settled on at the fork, so only that one counts.
 */
function announceCrossings(state: RunState, emit: Emit, events: readonly SimEvent[]): void {
  // Only a board bounty can ask for a side of a fork.
  if (state.domains.quests.bounties?.some((b) => b.found !== true) !== true) return;
  for (const e of events) {
    if (e.type !== 'floorEntered' || !e.firstVisit) continue;
    const span = stratumAt(state, e.depth - 1);
    if (span?.alternate === undefined || span.to !== e.depth - 1) continue;
    const walked = routeFloorId(state, span.to);
    if (state.dungeon.nodes[walked] === undefined || floorBelowFork(state, walked) !== floorIdAt(e.depth) || e.floor !== floorIdAt(e.depth)) continue;
    const stratum = floorSpan(state, walked)?.stratum;
    const way = routeTypeOn(state, walked);
    if (stratum === undefined || way === undefined || events.some((x) => x.type === BRANCH_CROSSED_EVENT && x.floor === e.floor)) continue;
    emit({ type: BRANCH_CROSSED_EVENT, floor: e.floor, stratum, routeType: way.id });
  }
}

/**
 * The branch of the fork on `forkFloor` that an unfinished route bounty asks for (ETH-031), and which
 * bounty. The first taken wins when two disagree. Reads the signs, so the caller keeps to the usual
 * side while they are unread.
 */
export function bountyBranch(state: RunState, forkFloor: FloorId): { route: 'usual' | 'alternate'; bounty: string } | undefined {
  for (const o of state.domains.quests.objectives) {
    if (o.owner.kind !== 'bounty' || o.status !== 'active' || o.spec.kind !== 'count' || o.spec.event !== BRANCH_CROSSED_EVENT) continue;
    const stratum = o.spec.match?.stratum;
    const routeType = o.spec.match?.routeType;
    if (stratum === undefined && routeType === undefined) continue;
    const types = forkRouteTypes(state, forkFloor);
    const i = (state.dungeon.nodes[forkFloor]?.down ?? []).findIndex(
      (to, side) => (stratum === undefined || floorStratumDef(state, to)?.id === stratum) && (routeType === undefined || types[side] === routeType),
    );
    if (i >= 0) return { route: i === 1 ? 'alternate' : 'usual', bounty: o.owner.id };
  }
  return undefined;
}

/** Who to thank for a finished bounty: whoever the step's last counted event names. */
function finisher(o: TrackedObjective, events: readonly SimEvent[]): EntityId | null {
  if (o.spec.kind !== 'count') return null;
  const { event, match } = o.spec;
  const last = [...events].reverse().find((e) => eventMatches(e, event, match));
  if (last?.type === 'killed') return last.killer;
  return last !== undefined && 'actor' in last && typeof last.actor === 'number' ? last.actor : null;
}

/** Mirrors each changed bounty objective into the slice and words it. */
function wordBounties(state: RunState, emit: Emit, changes: readonly ObjectiveChange[], events: readonly SimEvent[]): void {
  for (const change of changes) {
    const o = change.objective;
    if (o.owner.kind !== 'bounty') continue;
    const b = state.domains.quests.bounties?.find((x) => x.bounty === o.owner.id);
    if (b === undefined) continue;
    const moved = o.current !== b.current;
    const was = b.complete;
    b.current = o.current;
    b.complete = o.status === 'complete';
    // A count finished by the run's last events still pays: the engine counted it.
    if (b.complete && !was) {
      emit({ type: 'bountyCompleted', bounty: b.bounty, actor: change.by?.id ?? finisher(o, events), reward: reward(BOUNTIES.get(b.bounty), state) });
    } else if (moved && !change.atRunEnd && o.spec.kind === 'count') {
      emit({ type: 'bountyProgress', bounty: b.bounty, current: o.current, target: o.target });
    }
  }
}

/** The quests domain's sync at a turn's start and end and at the step's end (`finish`): contracts, then bounties. */
export function syncQuests(state: RunState, emit: Emit, events: readonly SimEvent[] = [], finish = false): void {
  announceBounties(state, emit);
  announceCrossings(state, emit, events);
  wordBounties(state, emit, syncContracts(state, emit, events, finish), events);
}

/** `track.bounties`: each bounty's reward and whether it is finished; the finished ones are paid. */
export const BOUNTIES_TRACKER: RunTracker<{ bounties: BountyRecord[] } | undefined> = {
  id: 'track.bounties',
  init: (config) => ((config?.bounties?.length ?? 0) > 0 ? { bounties: [] } : undefined),
  reduce: (s, e) => {
    if (e.type === 'bountiesTaken') return { bounties: e.bounties.map((b) => ({ bounty: b.bounty, reward: { ...b.reward }, complete: false })) };
    // A run with no board bounty starts its list at the first one found (ETH-030).
    if (e.type === 'bountyFound') return { bounties: [...(s?.bounties ?? []), { bounty: e.bounty, reward: { ...e.reward }, complete: false }] };
    if (e.type === 'bountyCompleted' && s !== undefined) {
      return { bounties: s.bounties.map((b) => (b.bounty === e.bounty ? { bounty: b.bounty, reward: { ...e.reward }, complete: true } : b)) };
    }
    return s;
  },
  rewards: (s) => {
    const total: RewardAmounts = {};
    for (const b of s?.bounties ?? []) {
      if (!b.complete) continue;
      for (const [key, amount] of Object.entries(b.reward)) total[key] = (total[key] ?? 0) + amount;
    }
    return total;
  },
  extras: (s) => s?.bounties,
};

/** Problems with the bounties' state, for the `quests.bounties` invariant. */
export function bountyProblems(state: RunState): string[] {
  const problems: string[] = [];
  const all = state.domains.quests.bounties ?? [];
  const ids = all.filter((b) => b.found !== true).map((b) => b.bounty);
  if (new Set(all.map((b) => b.bounty)).size !== all.length) problems.push('a bounty is listed twice');
  for (const b of all) if (b.found === true && BOUNTIES.get(b.bounty).found === undefined) problems.push(`bounty "${b.bounty}" is marked found, but is a board bounty`);
  const asked = state.config.bounties ?? [];
  if (JSON.stringify(ids) !== JSON.stringify(asked)) problems.push(`the bounties are [${ids.join(', ')}], the config asks for [${asked.join(', ')}]`);
  for (const b of state.domains.quests.bounties ?? []) {
    const o = findObjective(state, objectiveOwnerKey(bountyOwner(b.bounty)));
    if (o === undefined) problems.push(`bounty "${b.bounty}" has no tracked objective`);
    else if (o.current !== b.current || o.target !== b.target || (o.status === 'complete') !== b.complete) {
      problems.push(`bounty "${b.bounty}" is ${b.current}/${b.target}, its objective ${o.current}/${o.target} (${o.status})`);
    }
  }
  return problems;
}
