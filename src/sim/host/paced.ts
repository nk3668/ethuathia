/**
 * `PacedRunner`: the timing half of the worker host (docs/ARCHITECTURE.md §7), kept free of
 * timers so it can be tested with a fake clock. The worker calls `pump` whenever the delay it
 * returned has passed (or a message arrives), and posts each update `pump` produces.
 *
 * - At 1×, 2×, 4× and 8× the run takes `TURNS_PER_SECOND × speed` steps per second of clock
 *   time. At `max` each pump steps for up to `MAX_SLICE_MS`, then yields so messages get in.
 * - Updates (a batch of events, then a snapshot) go out at most once per
 *   `SNAPSHOT_INTERVAL_MS`, however many steps ran, so about 30 a second at most.
 * - While an adventurer is possessed (ETH-066) the run holds at its turn: the step gets nowhere,
 *   so the runner stops until a message. A `playerAction` for it is answered at once, at any
 *   speed and even paused: the runner steps until the run holds again (the adventurer has acted
 *   and everyone before its next turn has too), then sends the update right away.
 * - A step that opens a decision prompt of a kind that asks (ETH-226, `setPromptHold`) pauses a
 *   timed speed there and then, and its update goes out at once, naming the prompts. Never at `max`.
 */
import { clonePlain } from '../../core';
import type { Command } from '../commands';
import type { ViewOptions } from '../snapshot';
import type { SimEvent } from '../events';
import type { PromptKind } from '../prompts/answers';
import type { RunReport } from '../run/end';
import type { RunConfig } from '../state';
import { SimSession } from './session';
import { promptsToHold } from './types';
import type { HostUpdate, Speed } from './types';

/** Party turns per second at 1×. */
export const TURNS_PER_SECOND = 5;

/** The shortest time between two updates: about 30 a second. */
export const SNAPSHOT_INTERVAL_MS = 1000 / 30;

/** How long one pump steps for at `max` before yielding. */
export const MAX_SLICE_MS = 12;

/**
 * The most steps one possessed adventurer's command runs before the update goes out. The run
 * holds again within two or three steps; the cap only matters if something keeps it from holding.
 */
export const INPUT_STEP_LIMIT = 20;

/** A cap on steps per pump at `max`, in case the clock is coarse or stopped. */
export const MAX_STEPS_PER_PUMP = 10_000;

/**
 * How far a timed speed may fall behind before the runner stops catching up and starts counting
 * again from now, in seconds of steps. A worker whose timers were throttled (a hidden window)
 * would otherwise run a burst of steps when it wakes.
 */
const MAX_LAG_SECONDS = 1;

/** Milliseconds from some fixed point, e.g. `performance.now`. */
export type Clock = () => number;

export class PacedRunner {
  private session: SimSession | null = null;
  private currentSpeed: Speed = 0;
  /** Events since the last update. */
  private events: SimEvent[] = [];
  /** True when a step has run since the last update. */
  private dirty = false;
  private lastUpdate = -Infinity;
  /** When the current speed was set, and the steps taken since, for timed speeds. */
  private anchor = 0;
  private stepsSinceAnchor = 0;
  /** True when the last step got nowhere (nobody can act), so `max` stops spinning. */
  private stalled = false;
  /** What snapshots show, kept across `start`. */
  private view: ViewOptions = {};
  /** The prompt kinds that pause the run, kept across `start`. */
  private holds: ReadonlySet<PromptKind> = new Set();

  constructor(
    private readonly onUpdate: (update: HostUpdate) => void,
    private readonly now: Clock,
    /** Called once when the run ends, right after the update with its last events. */
    private readonly onRunEnded: (report: RunReport) => void = () => undefined,
  ) {}

  get speed(): Speed {
    return this.currentSpeed;
  }

  /** Starts a new run at the current speed and sends its first snapshot right away. */
  start(config: RunConfig, seed: number): void {
    this.session = new SimSession(config, seed, this.view);
    this.events = [];
    this.stalled = false;
    this.resetAnchor();
    this.flush(this.session);
  }

  /** Queues a command for the next step. Throws if no run has been started. */
  send(command: Command): void {
    if (this.session === null) throw new Error('No run has been started');
    this.session.send(command);
    this.stalled = false;
    if (command.type === 'playerAction' && command.actor === this.session.possessed()) this.answer(this.session);
  }

  /**
   * Runs a possessed adventurer's command now (ETH-066): steps until the run holds for the
   * player again, the possessed adventurer falls or the run ends, then sends the update.
   */
  private answer(session: SimSession): void {
    for (let n = 0; n < INPUT_STEP_LIMIT && !this.stalled && session.possessed() !== null; n++) {
      if (this.advance(session)) break;
    }
    this.resetAnchor();
    if (this.dirty) this.flush(session);
  }

  /**
   * Changes what snapshots show (`SimHost.setView`), and with a run going sends an update of the
   * new view at once, with any unsent events before it.
   */
  setView(view: ViewOptions): void {
    this.view = clonePlain(view);
    if (this.session === null) return;
    this.session.setView(this.view);
    this.flush(this.session);
  }

  setPromptHold(kinds: readonly PromptKind[]): void {
    this.holds = new Set(kinds);
  }

  /** Changes speed. Pausing sends any unsent events and a final snapshot at once. */
  setSpeed(speed: Speed): void {
    this.currentSpeed = speed;
    this.resetAnchor();
    if (speed === 0 && this.session !== null && this.dirty) this.flush(this.session);
  }

  /** Pauses the run and advances it by one party turn, flushing immediately. */
  stepOnce(): void {
    this.currentSpeed = 0;
    if (this.session === null || this.session.over) return;
    this.stalled = false;
    this.advance(this.session);
    this.resetAnchor();
    if (this.dirty) this.flush(this.session);
  }

  /**
   * Runs the steps that are due, sends an update if one is due, and returns how many
   * milliseconds until it next has work, or `null` if it has none until a message arrives
   * (paused, or no run).
   */
  pump(): number | null {
    const session = this.session;
    if (session === null) return null;
    const speed = this.currentSpeed;

    if (speed === 'max') {
      const end = this.now() + MAX_SLICE_MS;
      for (let n = 0; n < MAX_STEPS_PER_PUMP && !this.stalled; n++) {
        this.advance(session);
        if (this.now() >= end) break;
      }
    } else if (speed !== 0) {
      const perMs = (TURNS_PER_SECOND * speed) / 1000;
      let due = Math.floor((this.now() - this.anchor) * perMs) - this.stepsSinceAnchor;
      if (due > TURNS_PER_SECOND * speed * MAX_LAG_SECONDS) {
        this.resetAnchor();
        due = 1;
      }
      for (let n = 0; n < due && !this.stalled && this.currentSpeed !== 0; n++) this.advance(session);
    }

    const now = this.now();
    const nextUpdate = this.lastUpdate + SNAPSHOT_INTERVAL_MS;
    if (this.dirty && now >= nextUpdate) this.flush(session);

    // Read again: a prompt may have paused the run.
    if (this.currentSpeed === 0) return null;
    const updateWait = this.dirty ? Math.max(0, this.lastUpdate + SNAPSHOT_INTERVAL_MS - now) : Infinity;
    if (this.stalled) return Number.isFinite(updateWait) ? updateWait : null;
    if (speed === 'max') return 0;
    const nextStep = this.anchor + (this.stepsSinceAnchor + 1) / ((TURNS_PER_SECOND * speed) / 1000);
    return Math.min(Math.max(0, nextStep - now), updateWait);
  }

  private advance(session: SimSession): boolean {
    const { events, progressed, ended } = session.step();
    for (const event of events) this.events.push(event);
    this.stepsSinceAnchor++;
    this.dirty = true;
    // A finished run does nothing more, so stop stepping it.
    this.stalled = !progressed || ended !== null;
    if (ended !== null) {
      this.flush(session);
      this.onRunEnded(ended);
      return false;
    }
    const extraFloor = events.some((e) => e.type === 'promptOpened' && e.kind === 'extraFloor');
    const held = this.currentSpeed === 0 || this.currentSpeed === 'max' ? [] : promptsToHold(events, this.holds);
    if (held.length > 0) {
      this.currentSpeed = 0;
      this.flush(session, held);
      return true;
    }
    // Ship the floor choice before the next advancing step consumes its default.
    if (extraFloor) this.flush(session);
    return extraFloor;
  }

  private flush(session: SimSession, held?: string[]): void {
    const update: HostUpdate = { events: this.events, snapshot: session.snapshot(), ...(held === undefined ? {} : { held }) };
    this.events = [];
    this.dirty = false;
    this.lastUpdate = this.now();
    this.onUpdate(update);
  }

  private resetAnchor(): void {
    this.anchor = this.now();
    this.stepsSinceAnchor = 0;
  }
}
