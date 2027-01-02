/**
 * Run trackers (docs/ARCHITECTURE.md, Contracts, "Rewards"): the framework that runs every
 * domain's `RunTracker` over the event stream, and the run domain's own base trackers.
 *
 * How it works, end to end:
 *
 * 1. `createRun` starts every tracker at `init(config)`, in `state.domains.run.trackers[id]`.
 * 2. At the end of each step, `reduceTrackers` folds that step's events (in order) into each
 *    tracker's state, then gives each tracker with an `afterStep` the run (ETH-121), then
 *    recomputes `state.domains.run.rewards.atRisk` as the sum of every
 *    tracker's `rewards(state)`. Nothing else writes `atRisk`.
 * 3. At run end, `trackerExtras` gives each tracker's `extras(state)` (default: its state) for
 *    `RunResult.extras[id]`.
 */
import { deathPredicate } from '../combat/death';
import type { Killer } from '../combat/death';
import type { RunTracker } from '../domain';
import type { SimEvent } from '../events';
import { configDungeon } from '../floors/dungeon';
import { wornItems } from '../items/equipment';
import { isKitItem } from '../items/kit';
import { itemName } from '../items/name';
import { unitValue } from '../items/value';
import { TRACKER_LIST } from '../registries';
import type { EntityId, RunConfig, RunState } from '../state';
import { applyRewardMultiplier, rewardMultiplier } from '../stats/runModifiers';
import { BOSS_TROPHIES_TRACKER } from './bossTrophies';
import { FRAGMENTS_TRACKER } from './fragments';
import { RENOWN, TROPHIES } from './result';
import type { RewardAmounts } from './result';

// ---------------------------------------------------------------------------------------------
// Tunable reward constants (provisional; check changes with `npm run sim`)

/** Base Renown coefficient for each floor reached below the first (`RENOWN_PER_FLOOR × floor^exponent`). */
export const RENOWN_PER_FLOOR = 10;

/** Legacy curve for pre-ETH-141 Underfold runs and pre-ETH-427 saves. */
export const RENOWN_DEPTH_EXPONENT = 1.3;

/** Legacy extra Renown on Underfold floors beyond the Old Delve's maximum depth. */
export const DEEP_RENOWN_THRESHOLD = 12;
export const DEEP_RENOWN_STEP = 17;
export const DEEP_RENOWN_EXPONENT = 1.55;

/** Game turns survived per point of Renown. */
export const TURNS_PER_RENOWN = 50;

/** Trophies per kill, times the monster's difficulty (at least 1). Used once kills exist (ETH-060). */
export const TROPHIES_PER_DIFFICULTY = 1;

/** Per-floor depth Renown entry, for the run summary breakdown (ETH-085). */
export interface FloorRenown {
  readonly depth: number;
  readonly renown: number;
}

/**
 * Floor 1 pays nothing. Round the dungeon's coefficient times depth^exponent on each floor.
 * An explicit coefficient replaces the legacy deep bonus, even beyond floor 12.
 */
export function renownForFloor(depth: number, exponent = RENOWN_DEPTH_EXPONENT, perFloor?: number): number {
  if (depth <= 1) return 0;
  const base = Math.round((perFloor ?? RENOWN_PER_FLOOR) * depth ** exponent);
  if (perFloor !== undefined || depth <= DEEP_RENOWN_THRESHOLD) return base;
  return base + Math.round(DEEP_RENOWN_STEP * (depth - DEEP_RENOWN_THRESHOLD) ** DEEP_RENOWN_EXPONENT);
}

/** Per-floor Renown for each floor reached below the first (`2..deepest`), empty when `deepest <= 1`. */
export function renownByFloor(deepest: number, exponent = RENOWN_DEPTH_EXPONENT, perFloor?: number): FloorRenown[] {
  const out: FloorRenown[] = [];
  for (let d = 2; d <= deepest; d++) out.push({ depth: d, renown: renownForFloor(d, exponent, perFloor) });
  return out;
}

/** Total depth Renown for reaching `deepest`: the sum of `renownForFloor(d)` for floors `2..deepest`. */
export function depthRenown(deepest: number, exponent = RENOWN_DEPTH_EXPONENT, perFloor?: number): number {
  let total = 0;
  for (let d = 2; d <= deepest; d++) total += renownForFloor(d, exponent, perFloor);
  return total;
}

/** Renown earned for surviving `turns` game turns: 1 per `TURNS_PER_RENOWN`. */
export function turnsRenown(turns: number): number {
  return Math.floor(Math.max(0, turns) / TURNS_PER_RENOWN);
}

// ---------------------------------------------------------------------------------------------
// The framework

/** Every registered tracker's starting state, keyed by tracker id. */
export function initTrackers(config: RunConfig): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const tracker of TRACKER_LIST) {
    const s = tracker.init(config);
    if (s !== undefined) out[tracker.id] = s;
  }
  return out;
}

/**
 * Folds `events` into every tracker's state, in tracker order and then event order, and
 * recomputes the at-risk rewards. Called by `step` once per step with that step's events.
 */
export function reduceTrackers(state: RunState, events: readonly SimEvent[]): void {
  const slice = state.domains.run;
  for (const tracker of TRACKER_LIST) {
    let s = Object.hasOwn(slice.trackers, tracker.id) ? slice.trackers[tracker.id] : tracker.init(state.config);
    for (const event of events) s = tracker.reduce(s, event);
    if (s !== undefined) slice.trackers[tracker.id] = s;
  }
  // After every tracker has the events, so one watching the run sees this step whole (ETH-121).
  for (const tracker of TRACKER_LIST) {
    if (tracker.afterStep !== undefined) slice.trackers[tracker.id] = tracker.afterStep(slice.trackers[tracker.id], state);
  }
  slice.rewards.atRisk = trackerRewards(state);
}

/**
 * The sum of every tracker's `rewards` for its current state, times the reward multiplier
 * (`rewardMultiplier`, ETH-115: 1 + the run modifiers' bonuses, rounded down per currency).
 * Amounts of 0 are left out.
 */
export function trackerRewards(state: RunState): RewardAmounts {
  const states = state.domains.run.trackers;
  return sumTrackerRewards((tracker) => (Object.hasOwn(states, tracker.id) ? states[tracker.id] : undefined), rewardMultiplier(state));
}

/**
 * What `rewards.atRisk` will be once `events` (the step so far) are folded in, without changing
 * any tracker's state. The run end uses it to work out a wipe's loss before the step's
 * `reduceTrackers` runs (`end.ts`).
 */
export function projectedRewards(state: RunState, events: readonly SimEvent[]): RewardAmounts {
  const states = state.domains.run.trackers;
  return sumTrackerRewards((tracker) => {
    let s = Object.hasOwn(states, tracker.id) ? states[tracker.id] : tracker.init(state.config);
    for (const event of events) s = tracker.reduce(s, event);
    return s;
  }, rewardMultiplier(state));
}

/**
 * Every tracker's `rewards` for the state `stateOf` gives it (skipped when `undefined`), summed,
 * then each currency times `multiplier` (base → ×multiplier; the wipe loss comes after, from
 * this); zeros left out.
 */
function sumTrackerRewards(stateOf: (tracker: RunTracker<unknown>) => unknown, multiplier: number): RewardAmounts {
  const total: RewardAmounts = {};
  // Conversions (`unmultiplied` trackers) are added after the multiplier.
  const flat: RewardAmounts = {};
  for (const tracker of TRACKER_LIST) {
    if (tracker.rewards === undefined) continue;
    const s = stateOf(tracker);
    if (s === undefined) continue;
    const into = tracker.unmultiplied === true ? flat : total;
    for (const [currency, amount] of Object.entries(tracker.rewards(s))) {
      if (amount !== 0) into[currency] = (into[currency] ?? 0) + amount;
    }
  }
  const out: RewardAmounts = {};
  for (const [currency, amount] of Object.entries(total)) {
    const scaled = multiplier === 1 ? amount : applyRewardMultiplier(amount, multiplier);
    if (scaled !== 0) out[currency] = scaled;
  }
  for (const [currency, amount] of Object.entries(flat)) out[currency] = (out[currency] ?? 0) + amount;
  return out;
}

/** Each tracker's `extras` (default: its state), keyed by tracker id, for `RunResult.extras`. */
export function trackerExtras(state: RunState): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const tracker of TRACKER_LIST) {
    const s = state.domains.run.trackers[tracker.id];
    if (s === undefined) continue;
    out[tracker.id] = tracker.extras === undefined ? s : tracker.extras(s);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// The base trackers

/** Preserve the starting curve even for a save loaded after a balance change. */
export const DEPTH_TRACKER: RunTracker<{ deepest: number; renownExponent?: number; renownPerFloor?: number }> = {
  id: 'track.depth',
  init: (config) => {
    const dungeon = config === undefined ? undefined : configDungeon(config);
    const { renownExponent, renownPerFloor } = dungeon ?? {};
    return {
      deepest: 1,
      ...(renownExponent === undefined ? {} : { renownExponent }),
      ...(renownPerFloor === undefined ? {} : { renownPerFloor }),
    };
  },
  reduce: (s, e) => (e.type === 'floorEntered' && e.depth > s.deepest ? { ...s, deepest: e.depth } : s),
  rewards: (s) => ({ [RENOWN]: depthRenown(s.deepest, s.renownExponent, s.renownPerFloor) }),
};

export function recordedRenownPerFloor(extras: Readonly<Record<string, unknown>>): number | undefined {
  const depth = extras[DEPTH_TRACKER.id];
  if (!depth || typeof depth !== 'object' || !('renownPerFloor' in depth)) return undefined;
  const value = depth.renownPerFloor;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

/** Read the optional curve from live results or a reconstructed history entry. */
export function recordedRenownExponent(extras: Readonly<Record<string, unknown>>): number | undefined {
  const depth = extras[DEPTH_TRACKER.id];
  if (!depth || typeof depth !== 'object' || !('renownExponent' in depth)) return undefined;
  const value = depth.renownExponent;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

/** `track.turns`: game turns survived (the last event's turn), one Renown per `TURNS_PER_RENOWN`. */
export const TURNS_TRACKER: RunTracker<{ turns: number }> = {
  id: 'track.turns',
  init: () => ({ turns: 0 }),
  reduce: (s, e) => (e.turn > s.turns ? { turns: e.turn } : s),
  rewards: (s) => ({ [RENOWN]: turnsRenown(s.turns) }),
};

/** Trophies for one kill of a monster of `difficulty`. */
export function trophiesForKill(difficulty: number): number {
  return TROPHIES_PER_DIFFICULTY * Math.max(1, difficulty);
}

/** State of `KILLS_TRACKER` (`track.kills`). */
export interface KillsTrackerState {
  readonly kills: number;
  readonly trophies: number;
  /** Kills by the party per monster content id (`monster.*`), for the Codex kill-count tiers (ETH-091). */
  readonly byMonster: Readonly<Record<string, number>>;
  /**
   * Kills per killer entity id (ETH-119), for every kill by the party's side. Meta keeps only the
   * ids in the run's party (`run.party`), so an ally's kills still earn Trophies but count for
   * no adventurer's record.
   */
  readonly byActor: Readonly<Record<EntityId, number>>;
  /** Of `kills`, the Short Leash hunters (ETH-067). Absent until the first. */
  readonly hunterKills?: number;
}

/**
 * `track.kills`: monsters the party killed and the Trophies they are worth, from the combat
 * domain's `killed` events: `trophiesForKill(threat)` per kill by a party member. A hatched monster (ETH-416) or a Short Leash hunter (ETH-067)
 * counts as a kill, for the Codex, and is worth no Trophies.
 */
export const KILLS_TRACKER: RunTracker<KillsTrackerState> = {
  id: 'track.kills',
  init: () => ({ kills: 0, trophies: 0, byMonster: {}, byActor: {} }),
  reduce: (s, e) =>
    e.type === 'killed' && e.byParty && e.threat > 0
      ? {
          ...s,
          ...(e.hunter === true ? { hunterKills: (s.hunterKills ?? 0) + 1 } : {}),
          kills: s.kills + 1,
          trophies: s.trophies + (e.hatched === true || e.hunter === true ? 0 : trophiesForKill(e.threat)),
          byMonster: { ...s.byMonster, [e.victimDef]: (s.byMonster[e.victimDef] ?? 0) + 1 },
          byActor: { ...s.byActor, [e.killer]: (s.byActor[e.killer] ?? 0) + 1 },
        }
      : s,
  rewards: (s) => ({ [TROPHIES]: s.trophies }),
};

/** Monsters the party has killed so far this run, from `track.kills` (0 if absent). */
export function runKills(state: RunState): number {
  const s = state.domains.run.trackers[KILLS_TRACKER.id] as Partial<KillsTrackerState> | undefined;
  return typeof s?.kills === 'number' && Number.isFinite(s.kills) ? s.kills : 0;
}

/** `runKills` less the Short Leash hunters (ETH-067): the kills the floor net counts as getting somewhere. */
export function progressKills(state: RunState): number {
  const s = state.domains.run.trackers[KILLS_TRACKER.id] as Partial<KillsTrackerState> | undefined;
  return runKills(state) - (s?.hunterKills ?? 0);
}

/** One party member who fell, for the run summary and the graveyard (M5). */
export interface FallenRecord {
  actor: EntityId;
  name: string;
  depth: number;
  turn: number;
  /** What struck them down (ETH-075), or `null` when nothing is known. */
  killer: Killer | null;
  /** How they died, as the run summary words it: "was slain by a slate hound" (`deathPredicate`). */
  how: string;
  /**
   * The most valuable gear they wore when they fell, for the graveyard (ETH-068): its def id and full
   * name. `null`: nothing worn but starting kit. Absent: not recorded. It is read off the body at the
   * end of the step and never goes in an event, so an unidentified item's name can't reach the log.
   */
  best?: { def: string; name: string } | null;
}

/** The most valuable piece `actor` wears by `unitValue`, starting kit aside; the earlier slot wins a tie. */
function bestWorn(run: RunState, actor: EntityId): FallenRecord['best'] {
  const entity = run.entities[actor];
  if (entity === undefined) return undefined;
  let best: { def: string; name: string } | null = null;
  let value = -1;
  for (const { item } of wornItems(entity)) {
    if (isKitItem(item)) continue;
    const worth = unitValue(run, item);
    if (worth <= value) continue;
    value = worth;
    best = { def: item.def, name: itemName(run, item) };
  }
  return best;
}

/** `track.deaths`: who fell, where, when and to what, from the run domain's `fell` and `revived` events. */
export const DEATHS_TRACKER: RunTracker<{ fallen: FallenRecord[] }> = {
  id: 'track.deaths',
  init: () => ({ fallen: [] }),
  reduce: (s, e) =>
    e.type === 'fell'
      ? {
          fallen: [
            ...s.fallen,
            { actor: e.actor, name: e.name, depth: e.depth, turn: e.turn, killer: e.killer, how: deathPredicate(e.killer) },
          ],
        }
      : e.type === 'revived'
        ? { fallen: s.fallen.filter((f) => f.actor !== e.actor) }
        : s,
  afterStep(s, run) {
    if (!s.fallen.some((f) => f.best === undefined)) return s;
    return {
      fallen: s.fallen.map((f) => {
        const best = f.best === undefined ? bestWorn(run, f.actor) : f.best;
        return best === undefined ? f : { ...f, best };
      }),
    };
  },
};

/** The run domain's trackers, in the order they run. */
export const RUN_DOMAIN_TRACKERS = [DEPTH_TRACKER, TURNS_TRACKER, KILLS_TRACKER, DEATHS_TRACKER, FRAGMENTS_TRACKER, BOSS_TROPHIES_TRACKER] as readonly RunTracker<unknown>[];
