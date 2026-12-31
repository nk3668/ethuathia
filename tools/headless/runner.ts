/**
 * Headless seed runner: steps seeded runs through `SimSession` (or `createRun` + `step` with custom rules)
 * and records per-seed metrics into `SeedResult`.
 */
import { applyLegacyCastersIfRequested } from '../legacyCasters';
import { registerTestSection } from '../testSection';
import { masteryShares } from '../../src/meta';
import {
  ACT_WAIT,
  CHRONICLE_TRACKER,
  configDungeon,
  createRun,
  debugMonsters,
  DROP_TURNS,
  dungeonDepth,
  floorIdAt,
  routeFloorId,
  floorTypeOf,
  harnessView,
  runOver,
  runReport,
  SimSession,
  snapshot,
  stateHash,
  step,
} from '../../src/sim';
import type {
  DebugMonster,
  Explored,
  HarnessView,
  RewardAmounts,
  Rule,
  RunConfig,
  RunOutcome,
  RunReport,
  SimEvent,
  Snapshot,
  ViewOptions,
} from '../../src/sim';
import { meanMemberLevel, PartyLevels } from './arrivalLevel';
import { FloorProgress } from './progress';
import { buildHeadlessConfig, CAP_CEILING_FACTOR, CAP_WINDOW, DEFAULT_TURN_CAP, resolveHeadlessRules } from './config';
import type { HeadlessOptions } from './config';
import { SpawnTracker } from './spawns';
import { StuckRecorder } from './stuckReport';
import type { MonsterCount } from './spawns';
import { TacticsTracker } from './tacticsMetrics';
import type { TacticsMetrics } from './tacticsMetrics';
import type { StuckRecord } from './stuckReport';

/**
 * How one seed's run went.
 * - `done`: the party reached the bottom floor and the run ended (since ETH-062, by walking back
 *   out; before it, by settling on the bottom floor). `end` says how.
 * - `early`: the run ended without reaching the bottom (a wipe, or a retreat on the way down).
 * - `idle`: the party settled above the bottom floor, with nowhere left to go.
 * - `cap`: still going after `cap` steps. With an extendable budget (ETH-329) that means no new deepest floor (or, on the way
 *   out, new shallowest floor) in the last window of steps, or the ceiling hit while still progressing (`capNote` says which).
 * - `stalled`: a step got nowhere because nobody could act.
 */
export type Outcome = 'done' | 'early' | 'idle' | 'cap' | 'stalled';

/** One floor the party reached. */
export interface FloorResult {
  depth: number;
  /**
   * Game turns from the party's first arrival until the first member arrived on the next floor,
   * or until the run settled or stopped on the last floor reached.
   */
  turns: number;
  /** How much of it the party saw, from 0 to 1. */
  explored: number;
  /**
   * Mean level of the party's living members when the first of them entered the floor (ETH-248): the
   * step's events up to `floorEntered` counted, the entry's own depth XP and anything later not (ETH-344,
   * see `PartyLevels`). The first floor's is the run's start. Missing from older reports.
   */
  level?: number;
  /** The floor type generated for this floor (ETH-248), `null` for a hand-built floor. Missing from older reports. */
  floorType?: string | null;
}

export interface SeedResult {
  seed: number;
  outcome: Outcome;
  /**
   * Game turns (`RunState.turn`) taken to get as deep as the party went: up to the turn it turned
   * back for the surface (or settled, before ETH-062), else up to where the run stopped. The
   * return trip is in `runTurns`.
   */
  turns: number;
  /** For a `cap` run with an extendable budget (ETH-329): no progress in the last window, or the ceiling hit while progressing. */
  capNote?: 'stalled' | 'progressing';
  /** The no-progress window (steps) that `capNote` was judged by. */
  capWindow?: number;
  /** How the run ended (ETH-062), if it did. */
  end?: RunOutcome;
  /** The depths the party reached on an alternate branch of a fork (ETH-297). Absent for none. */
  alternateDepths?: number[];
  /** Game turns until the run ended, return trip included. Only for runs that ended. */
  runTurns?: number;
  /** Whether the party ever turned back for the surface (`turnedBack` event). */
  turnedBack?: boolean;
  /** Whether the party ever picked up a contract item (`contractCompleted` event). */
  relicTaken?: boolean;
  /** The run's at-risk currency when it stopped (currency id → amount). */
  atRisk?: RewardAmounts;
  /** What a wipe took from `atRisk` (ETH-023); empty otherwise. Missing from reports before ETH-023. */
  lost?: RewardAmounts;
  /** Trophies the run converted on exit (leftover gold plus sold items, ETH-083/ETH-171); 0 when none. Missing before ETH-171. */
  convertedTrophies?: number;
  /** Trophies from sold carried items alone (ETH-171). Missing from reports before it. */
  itemTrophies?: number;
  /** Steps run, including the ones spent confirming the party had settled. */
  steps: number;
  /** How much of the last floor reached the party saw. */
  explored: Explored;
  /** The deepest floor reached. Missing from reports made before ETH-058 (one floor). */
  depth?: number;
  /** How many floors the dungeon has. */
  bottom?: number;
  /** Each floor reached, from the first. */
  floors?: FloorResult[];
  /** Items (stacks) the party picked up, gold piles not counted. Missing from reports before ETH-061. */
  items?: number;
  /** Gold in the party's purse at the end. Missing from reports before ETH-061. */
  gold?: number;
  /** How many times stuck detection dropped a goal, and the turn it first did. */
  stuck: { count: number; firstTurn: number | null };
  /** Each stuck event and notice with its rule, action and floor, only with `--stuck-by-rule` (ETH-330). */
  stuckEvents?: StuckRecord[];
  /**
   * How often the per-floor net (ETH-322) latched, split by direction (down the stairs, or up while heading out), and where.
   * One entry per adventurer's `floorBudgetSpent` event, so a party of three can add three for one floor. Missing from reports before ETH-322.
   */
  floorNet?: { down: number; up: number; at: { turn: number; floor: string; dir: 'down' | 'up' }[] };
  /** Monsters killed. Missing from reports made before ETH-060. */
  kills?: number;
  /** Party members who died. Missing from reports made before ETH-060. */
  deaths?: number;
  /** What killed them: the killer's def (`other` for a status or anything else) → deaths. */
  deathCauses?: Record<string, number>;
  /** Draughts drunk from fountains (ETH-072). */
  drinks?: number;
  /** Failed Flee checks: a party member held back by an adjacent enemy (ETH-081). */
  fleeFails?: number;
  /** Turns of harmful statuses the party shrugged off with status resistance (ETH-081). */
  resisted?: number;
  /** The party's highest level where the run stopped (ETH-034). Missing from older reports. */
  level?: number;
  /** The mean level of the party's members where the run stopped (ETH-145): a fair size-to-size comparison. */
  meanLevel?: number;
  /** Contracts complete when the run stopped (ETH-024). Missing from reports before it. */
  contracts?: number;
  /** Times a party member put on a piece of gear (ETH-043). */
  equips?: number;
  /** Entries in the run chronicle where the run stopped (ETH-120). Missing from reports before it. */
  moments?: number;
  /** Class Mastery XP the run banked, summed over its classes (ETH-087). Only for runs that ended. */
  masteryXp?: number;
  /** What the tactics did (ETH-165): option hits, fleeing, control, isolated deaths. Missing from reports before it. */
  tactics?: TacticsMetrics;
  /** A turn-cap run that ended with exactly one adventurer alive, of a party of two or more (ETH-165). */
  loneSurvivor?: true;
  /** Each party member, for a mixed party (`--recruits`, ETH-178). Absent for a uniform party. */
  members?: MemberResult[];
  /** Class Mastery XP the run banked per class (ETH-178), with `members`; empty until the run ended. */
  classXp?: Record<string, number>;
  /** Per monster def: spawns, kills and the strata it spawned on (ETH-239). Missing from reports before it. */
  monsters?: Record<string, MonsterCount>;
  /** `stateHash` of where the run stopped, to tell whether a change altered behavior. */
  hash: string;
}

/** One party member of a mixed party (ETH-178). */
export interface MemberResult {
  classId: string;
  raceId: string;
  died: boolean;
  /** Their share of the class's Mastery XP (`MasteryMemberGain.gained`); 0 until the run ended. */
  masteryXp: number;
}

/**
 * Whether every living party member is on the baseline's `act.wait`, which it falls to when
 * there is nothing left to explore and no way further down. It also waits while stuck detection
 * has dropped its goal, so `runSeed` only counts the party as settled once it has waited longer
 * than a drop lasts.
 */
function idle(view: HarnessView): boolean {
  const living = view.party.filter((m) => m.alive);
  return living.length > 0 && living.every((m) => m.action === ACT_WAIT.id);
}

interface HeadlessRunner {
  step(): { events: SimEvent[]; progressed: boolean; ended: RunReport | null };
  snapshot(view?: ViewOptions): Snapshot;
  /** The cheap per-step view; a full snapshot is for the start, the end and stuck records. */
  view(): HarnessView;
  depth(): number;
  report(): RunReport | null;
  stateHash(): string;
  monsters(): DebugMonster[];
  /** The floor type of `floorId` in this run; reads only. */
  floorType(floorId: string): string | null;
  /** The floor at `depth` on the party's route. */
  routeFloor(depth: number): string;
}

/**
 * Runs via `SimSession` for default baseline rules, or via `createRun` + `step` when own
 * behavior rules are overlaid on the party (since `SimSession` keeps `RunState` private).
 */
function createRunner(config: RunConfig, seed: number, ownRules: readonly Rule[]): HeadlessRunner {
  if (ownRules.length === 0) {
    const session = new SimSession(config, seed);
    return {
      step: () => session.step(),
      snapshot: (view) => session.snapshot(view),
      view: () => session.debugHarnessView(),
      depth: () => session.debugDungeonDepth(),
      report: () => session.report(),
      stateHash: () => session.stateHash(),
      monsters: () => session.debugMonsters(),
      floorType: (floorId) => session.debugFloorType(floorId),
      routeFloor: (depth) => session.debugRouteFloor(depth),
    };
  }
  const state = createRun(config, seed);
  for (const id of state.party) {
    const entity = state.entities[id];
    if (entity?.ai !== undefined) entity.ai.rules = ownRules.map((r) => structuredClone(r));
  }
  return {
    step: () => {
      const turn = state.turn;
      const wasOver = runOver(state);
      const events = step(state, []);
      const ended = !wasOver && runOver(state) ? runReport(state) : null;
      return { events, progressed: events.length > 0 || state.turn !== turn, ended };
    },
    snapshot: (view) => snapshot(state, view),
    view: () => harnessView(state),
    depth: () => dungeonDepth(state),
    report: () => (runOver(state) ? runReport(state) : null),
    stateHash: () => stateHash(state),
    monsters: () => debugMonsters(state),
    floorType: (floorId) => floorTypeOf(state, floorId),
    routeFloor: (depth) => routeFloorId(state, depth),
  };
}

/** Runs one seed until the party settles, the cap is hit or the run stalls. */
export function runSeed(seed: number, options: HeadlessOptions = {}): SeedResult {
  applyLegacyCastersIfRequested();
  // Here, not in the CLI, so every worker thread registers it too (ETH-302).
  if (options.testSection === true) registerTestSection();
  const cap = options.cap ?? DEFAULT_TURN_CAP;
  const ceiling = Math.floor(cap * CAP_CEILING_FACTOR);
  const window = options.capWindow ?? CAP_WINDOW;
  /** The step budget now; an extendable one grows by `CAP_WINDOW` while the party keeps reaching new floors (ETH-329). */
  let budget = cap;
  const progress = new FloorProgress();
  let capNote: SeedResult['capNote'];
  let capWindow: number | undefined;
  const config = buildHeadlessConfig(options, seed);
  const ownRules = resolveHeadlessRules(options.rules);
  const runner = createRunner(config, seed, ownRules);
  const stuck: SeedResult['stuck'] = { count: 0, firstTurn: null };
  const floorNet: NonNullable<SeedResult['floorNet']> = { down: 0, up: 0, at: [] };
  /** The game turn each depth was first reached on. */
  const reached = new Map<number, number>([[1, 0]]);
  /** The party's mean member level and the floor type on first arrival at each depth (ETH-248). */
  const arrival = new Map<number, { level: number; floorType: string | null }>();
  let outcome: Outcome = 'cap';
  let idleSince: number | null = null;
  let turnedBack: number | null = null;
  let relicTaken = false;
  let end: { outcome: RunOutcome; turn: number } | null = null;
  let steps = 0;
  let items = 0;
  const start = runner.snapshot();
  let view = runner.view();
  arrival.set(1, { level: new PartyLevels(view).livingMean(), floorType: runner.floorType(floorIdAt(1)) });
  const tactics = new TacticsTracker(view, ownRules.length > 0);
  const spawns = new SpawnTracker();
  const stuckRecorder = options.stuckByRule === true ? new StuckRecorder((view) => runner.snapshot(view), options.floorType, configDungeon(config), ownRules) : null;
  spawns.record([], runner.monsters());

  let kills = 0;
  let deaths = 0;
  let drinks = 0;
  let fleeFails = 0;
  let resisted = 0;
  let equips = 0;
  let chronicle = CHRONICLE_TRACKER.init();
  const party = new Set(start.party.map((m) => m.id));
  const fallen = new Set<number>();
  const roster = start.party.map((m) => ({ id: m.id, classId: m.classId, raceId: m.raceId }));
  const deathCauses: Record<string, number> = {};
  /** Who killed each party member struck down, until their `fell` event. */
  const slain = new Map<number, string>();

  for (;;) {
    if (steps >= budget) {
      const progressing = steps - progress.lastStep <= window;
      if (options.extendCap === true && progressing && budget < ceiling) {
        budget = Math.min(ceiling, budget + window);
      } else {
        if (options.extendCap === true) capNote = progressing ? 'progressing' : 'stalled';
        capWindow = window;
        break;
      }
    }
    const { events, progressed } = runner.step();
    tactics.record(events, view);
    spawns.record(events, runner.monsters());
    const levels = new PartyLevels(view);
    for (const e of events) {
      levels.record(e);
      stuckRecorder?.record(e);
      if (e.type === 'floorEntered') progress.entered(e.depth, steps);
      if (e.type === 'turnedBack') progress.turnBack();
      if (e.type === 'floorEntered' && !reached.has(e.depth)) {
        reached.set(e.depth, e.turn);
        arrival.set(e.depth, { level: levels.livingMean(), floorType: e.floorType });
      }
      if (e.type === 'turnedBack') turnedBack ??= e.turn;
      if (e.type === 'contractCompleted') relicTaken = true;
      if (e.type === 'runEnded') end = { outcome: e.outcome, turn: e.turn };
      if (e.type === 'pickedUp') items++;
      if (e.type === 'killed') {
        if (e.byParty) kills++;
        else slain.set(e.victim, e.killerDef);
      }
      if (e.type === 'encounterUsed' && e.encounter === 'encounter.fountain') drinks++;
      if (e.type === 'fleeFailed' && party.has(e.actor)) fleeFails++;
      if (e.type === 'statusApplied' && party.has(e.actor)) resisted += e.resisted ?? 0;
      if (e.type === 'equipped') equips++;
      chronicle = CHRONICLE_TRACKER.reduce(chronicle, e);
      if (e.type === 'fell') {
        deaths++;
        fallen.add(e.actor);
        const cause = e.killer?.def ?? slain.get(e.actor) ?? 'unknown';
        deathCauses[cause] = (deathCauses[cause] ?? 0) + 1;
      }
      if (e.type === 'floorBudgetSpent') {
        floorNet[e.dir]++;
        floorNet.at.push({ turn: e.turn, floor: e.floor, dir: e.dir });
      }
      if (e.type !== 'stuck') continue;
      stuck.count++;
      stuck.firstTurn ??= e.turn;
    }
    if (!progressed) {
      outcome = 'stalled';
      break;
    }
    steps++;
    view = runner.view();
    const bottom = runner.depth();
    if (end !== null) {
      outcome = view.deepest === bottom ? 'done' : 'early';
      break;
    }
    if (!idle(view)) {
      idleSince = null;
      continue;
    }
    idleSince ??= view.turn;
    // A dropped goal comes back after DROP_TURNS, so waiting longer than that means it is over.
    if (view.turn - idleSince > DROP_TURNS) {
      outcome = view.deepest === bottom ? 'done' : 'idle';
      break;
    }
  }

  // Where the run stopped. Every way out of the loop leaves the state as the last step left it
  // (a stalled step emitted nothing and moved no turn).
  const snap = runner.snapshot();
  const settled = end === null && (outcome === 'done' || outcome === 'idle');
  const turns = end !== null ? (turnedBack ?? end.turn) : settled && idleSince !== null ? idleSince : (turnedBack ?? snap.turn);
  const depths = [...reached.keys()].sort((a, b) => a - b);
  const floors = depths.map((depth, i): FloorResult => {
    const next = reached.get(depths[i + 1] ?? -1);
    const start = reached.get(depth) ?? 0;
    return {
      depth,
      turns: (next ?? turns) - start,
      explored: runner.snapshot({ floor: runner.routeFloor(depth) }).floor.explored.fraction,
      ...(arrival.has(depth) ? arrival.get(depth) : {}),
    };
  });
  const alternateDepths = depths.filter((depth) => runner.routeFloor(depth) !== floorIdAt(depth));
  return {
    seed,
    outcome,
    ...(alternateDepths.length === 0 ? {} : { alternateDepths }),
    turns,
    steps,
    explored: snap.floor.explored,
    depth: snap.domains.floors.deepest,
    bottom: runner.depth(),
    floors,
    items,
    gold: snap.domains.items.gold,
    stuck,
    ...(stuckRecorder === null ? {} : { stuckEvents: stuckRecorder.records }),
    floorNet,
    kills,
    deaths,
    deathCauses,
    drinks,
    fleeFails,
    resisted,
    level: Math.max(1, ...Object.values(snap.domains.stats.members).map((m) => m.level.level)),
    meanLevel: meanMemberLevel(Object.values(snap.domains.stats.members).map((m) => m.level.level)),
    contracts: snap.domains.quests.contracts.filter((c) => c.complete).length,
    equips,
    moments: chronicle.entries.length,
    turnedBack: turnedBack !== null,
    relicTaken,
    hash: runner.stateHash(),
    ...(end === null ? {} : { end: end.outcome, runTurns: end.turn }),
    atRisk: { ...snap.domains.run.atRisk },
    lost: { ...(runner.report()?.result.lost ?? {}) },
    convertedTrophies: runner.report()?.result.converted?.trophies ?? 0,
    itemTrophies: itemTrophiesOf(runner.report()),
    ...masteryOf(runner.report()),
    tactics: tactics.result(),
    monsters: spawns.result(),
    ...(outcome === 'cap' && capNote !== undefined ? { capNote, capWindow } : {}),
    ...(outcome === 'cap' && roster.length > 1 && snap.party.filter((m) => m.alive).length === 1 ? { loneSurvivor: true as const } : {}),
    ...(options.recruits === true || options.mixed === true ? mixedOf(runner.report(), roster, fallen) : {}),
  };
}

/** The Trophies a finished run's sold items paid (`extras['run.items']`, ETH-171), for `SeedResult.itemTrophies`. */
function itemTrophiesOf(report: RunReport | null): number {
  const sale = report?.result.extras['run.items'] as { trophies?: number } | undefined;
  return sale?.trophies ?? 0;
}

/** The Mastery XP a finished run banks (ETH-087), for `SeedResult.masteryXp`. */
function masteryOf(report: RunReport | null): { masteryXp?: number } {
  return report === null ? {} : { masteryXp: masteryShares(report.result).reduce((n, c) => n + c.xp, 0) };
}

/** `members` and `classXp` for a mixed party (ETH-178): who was fielded, who fell, what Mastery they earned. */
function mixedOf(
  report: RunReport | null,
  roster: readonly { id: number; classId: string; raceId: string }[],
  fallen: ReadonlySet<number>,
): { members: MemberResult[]; classXp: Record<string, number> } {
  const shares = report === null ? [] : masteryShares(report.result);
  const gained = new Map(shares.flatMap((s) => s.members.map((m) => [m.actor, m.gained] as const)));
  return {
    members: roster.map((m) => ({ classId: m.classId, raceId: m.raceId, died: fallen.has(m.id), masteryXp: gained.get(m.id) ?? 0 })),
    classXp: Object.fromEntries(shares.map((s) => [s.classId, s.xp])),
  };
}

/** Runs `count` seeds in a row from `from`. */
export function runSeeds(from: number, count: number, options: HeadlessOptions = {}): SeedResult[] {
  return Array.from({ length: count }, (_, i) => runSeed(from + i, options));
}
