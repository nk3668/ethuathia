/**
 * One running sim: the run state, the commands waiting for the next step, and the way both hosts
 * advance it. Sharing this is what makes the inline and worker hosts produce the same events
 * for the same seed and commands.
 */
import { clonePlain } from '../../core';
import type { Command } from '../commands';
import type { SimEvent } from '../events';
import { possessedMember } from '../ai/possession';
import { createRun } from '../createRun';
import { MONSTERS } from '../../content';
import type { TacticPicks } from '../ai/types';
import { dungeonDepth, floorTypeOf } from '../floors/dungeon';
import { routeFloorId } from '../floors/route';
import { floorSpan } from '../floors/stratum';
import { runOver, runReport } from '../run/end';
import type { RunReport } from '../run/end';
import { stateHash } from '../serialize';
import { snapshot } from '../snapshot';
import type { Snapshot, ViewOptions } from '../snapshot';
import type { EntityId, FloorId, RunConfig, RunState } from '../state';
import { levelOf } from '../stats/leveling';
import { step } from '../step';

export class SimSession {
  private readonly state: RunState;
  private pending: Command[] = [];
  private view: ViewOptions;

  constructor(config: RunConfig, seed: number, view: ViewOptions = {}) {
    this.state = createRun(config, seed);
    this.view = clonePlain(view);
  }

  /** The game turn the run has reached. */
  get turn(): number {
    return this.state.turn;
  }

  /** Queues a copy of `command` for the next step, so later changes to it make no difference. */
  send(command: Command): void {
    this.pending.push(clonePlain(command));
  }

  /**
   * One step (one party turn) with the queued commands. Returns its events, and whether it got
   * anywhere: false if the turn did not move and nothing happened, as when nobody can act.
   */
  step(): { events: SimEvent[]; progressed: boolean; ended: RunReport | null } {
    const commands = this.pending;
    this.pending = [];
    const turn = this.state.turn;
    const wasOver = runOver(this.state);
    const events = step(this.state, commands);
    const ended = !wasOver && runOver(this.state) ? runReport(this.state) : null;
    return { events, progressed: events.length > 0 || this.state.turn !== turn, ended };
  }

  /**
   * The living party member the player possesses (ETH-066), or `null`. The run holds at its turn
   * until a `playerAction` for it arrives.
   */
  possessed(): EntityId | null {
    const id = possessedMember(this.state);
    const hp = id === null ? 0 : (this.state.entities[id]?.actor?.hp ?? 0);
    return hp > 0 ? id : null;
  }

  /** True once the run has ended; later steps do nothing. */
  get over(): boolean {
    return runOver(this.state);
  }

  /** The finished run's report, or `null` while it goes on. */
  report(): RunReport | null {
    return runOver(this.state) ? runReport(this.state) : null;
  }

  /** What later snapshots show by default, e.g. `{ follow: selectedId }`. A copy is kept. */
  setView(view: ViewOptions): void {
    this.view = clonePlain(view);
  }

  /** A snapshot of `view`, or of the view last set with `setView`. */
  snapshot(view: ViewOptions = this.view): Snapshot {
    return snapshot(this.state, view);
  }

  /**
   * A fingerprint of the run state (`stateHash`), so headless callers such as the run report can
   * tell whether two runs ended up the same without reaching into the state.
   */
  stateHash(): string {
    return stateHash(this.state);
  }

  /**
   * The true rolled dungeon depth for headless tools (`tools/headless.ts`) and tests. Never
   * exposed on `Snapshot` while depth is hidden (`ETH-133`).
   */
  debugDungeonDepth(): number {
    return dungeonDepth(this.state);
  }

  /** The floor at `depth` on the party's route (`routeFloorId`), for headless tools. Read-only. */
  debugRouteFloor(depth: number): FloorId {
    return routeFloorId(this.state, depth);
  }

  /** The floor type of `floorId` in this run (`floorTypeOf`), for headless tools. Read-only. */
  debugFloorType(floorId: FloorId): string | null {
    return floorTypeOf(this.state, floorId);
  }

  /** The monsters standing in the run now, for headless tools (`debugMonsters`). Read-only. */
  debugMonsters(): DebugMonster[] {
    return debugMonsters(this.state);
  }

  /** What the balance harness reads after every step (`harnessView`). */
  debugHarnessView(): HarnessView {
    return harnessView(this.state);
  }
}

/** One party member in a `HarnessView`. */
export interface HarnessMember {
  id: EntityId;
  alive: boolean;
  floor: FloorId;
  pos: { x: number; y: number };
  tactics: TacticPicks | null;
  /** The action id behind its current intent, `null` before its first decision. */
  action: string | null;
  level: number;
}

/** The few snapshot fields the balance harness reads each step (ETH-352). */
export interface HarnessView {
  turn: number;
  deepest: number;
  /** In party order, with the same members as `Snapshot.party`. */
  party: HarnessMember[];
}

/**
 * The harness's per-step view of `state`: far cheaper than a full snapshot, which works out every
 * stat and tooltip. Shares nothing with the state, so a view from before a step stays as it was.
 */
export function harnessView(state: RunState): HarnessView {
  const party: HarnessMember[] = [];
  for (const id of state.party) {
    const e = state.entities[id];
    if (e?.actor === undefined || e.adventurer === undefined) continue;
    const picks = e.ai?.tactics;
    party.push({
      id,
      alive: e.actor.hp > 0,
      floor: e.floor,
      pos: { x: e.pos.x, y: e.pos.y },
      tactics: picks === undefined ? null : clonePlain(picks),
      action: e.ai?.memory.intent?.action ?? null,
      level: levelOf(e),
    });
  }
  return { turn: state.turn, deepest: state.domains.floors.deepest, party };
}

/** One monster in the run, with the floor depth and stratum it stands in. For headless tools and tests only (ETH-239). */
export interface DebugMonster {
  id: EntityId;
  def: string;
  depth: number;
  /** The `stratum.*` id of its floor, or `null` for a dungeon without strata. */
  stratum: string | null;
}

/**
 * Every monster entity in `state`, read-only and never exposed on `Snapshot` (the strata are hidden,
 * ETH-229). The balance harness samples it each step to count how often each monster spawned.
 */
export function debugMonsters(state: RunState): DebugMonster[] {
  const out: DebugMonster[] = [];
  for (const e of Object.values(state.entities)) {
    if (!MONSTERS.has(e.def)) continue;
    const depth = state.floors[e.floor]?.depth ?? 0;
    out.push({ id: e.id, def: e.def, depth, stratum: floorSpan(state, e.floor)?.stratum ?? null });
  }
  return out;
}
