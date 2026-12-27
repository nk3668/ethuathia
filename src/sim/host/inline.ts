/**
 * `InlineHost` (docs/ARCHITECTURE.md §7): runs the sim on the calling thread with no timers.
 * Nothing happens until `run` is called, which steps synchronously. For tests, the balance
 * harness and time-away catch-up.
 */
import type { Command } from '../commands';
import type { SimEvent } from '../events';
import type { PromptKind } from '../prompts/answers';
import { clonePlain } from '../../core';
import type { RunReport } from '../run/end';
import type { Snapshot, ViewOptions } from '../snapshot';
import type { RunConfig } from '../state';
import { SimSession } from './session';
import { deliver, Listeners, promptsToHold } from './types';
import type { SimHost, Speed, Unsubscribe } from './types';

export class InlineHost implements SimHost {
  private session: SimSession | null = null;
  private readonly events = new Listeners<readonly SimEvent[]>();
  private readonly snapshots = new Listeners<Snapshot>();
  private readonly ended = new Listeners<RunReport>();
  private readonly held = new Listeners<readonly string[]>();
  private holds: ReadonlySet<PromptKind> = new Set();
  private currentSpeed: Speed = 1;
  private view: ViewOptions = {};

  /**
   * The speed last set. An inline host has no clock, so it only records it for callers that
   * share code with a timed host.
   */
  get speed(): Speed {
    return this.currentSpeed;
  }

  /** The game turn the run has reached. Throws before `start`. */
  get turn(): number {
    return this.current().turn;
  }

  start(config: RunConfig, seed: number): void {
    this.session = new SimSession(config, seed, this.view);
    this.snapshots.emit(this.session.snapshot());
  }

  /** Changes what snapshots show, and with a run going delivers a snapshot of it at once. */
  setView(view: ViewOptions): void {
    this.view = clonePlain(view);
    if (this.session === null) return;
    this.session.setView(this.view);
    this.snapshots.emit(this.session.snapshot());
  }

  send(command: Command): void {
    this.current().send(command);
  }

  setSpeed(speed: Speed): void {
    this.currentSpeed = speed;
  }

  setPromptHold(kinds: readonly PromptKind[]): void {
    this.holds = new Set(kinds);
  }

  /** Pauses and advances the run by one party turn. */
  step(): void {
    this.currentSpeed = 0;
    this.run(1);
  }

  /**
   * Runs `steps` steps (party turns) now, then delivers their events as one batch and a single
   * snapshot of where the run ended up. Stops early if a step gets nowhere (nobody can act), or
   * opens a prompt that holds the run (`setPromptHold`), which also pauses the host.
   * Returns the number of steps that got somewhere.
   */
  run(steps: number): number {
    const session = this.current();
    const events: SimEvent[] = [];
    let done = 0;
    let ended: RunReport | null = null;
    let held: string[] = [];
    while (done < steps) {
      const result = session.step();
      events.push(...result.events);
      if (!result.progressed) break;
      done++;
      // A finished run does nothing more.
      if (result.ended !== null) {
        ended = result.ended;
        break;
      }
      if (this.currentSpeed === 0 || this.currentSpeed === 'max') continue;
      held = promptsToHold(result.events, this.holds);
      if (held.length > 0) {
        this.currentSpeed = 0;
        break;
      }
    }
    deliver({ events, snapshot: session.snapshot(), ...(held.length === 0 ? {} : { held }) }, this.events, this.snapshots, this.held);
    if (ended !== null) this.ended.emit(ended);
    return done;
  }

  /** Called once when the run ends, right after the batch with its last events. */
  onRunEnded(listener: (report: RunReport) => void): Unsubscribe {
    return this.ended.add(listener);
  }

  onHeld(listener: (prompts: readonly string[]) => void): Unsubscribe {
    return this.held.add(listener);
  }

  onSnapshot(listener: (snapshot: Snapshot) => void): Unsubscribe {
    return this.snapshots.add(listener);
  }

  onEvents(listener: (events: readonly SimEvent[]) => void): Unsubscribe {
    return this.events.add(listener);
  }

  /**
   * Never called: an inline host has no worker to fail. A sim error throws from `start`, `send`
   * or `run` straight to the caller instead.
   */
  onError(_listener: (message: string) => void): Unsubscribe {
    return () => undefined;
  }

  dispose(): void {
    this.session = null;
    this.events.clear();
    this.snapshots.clear();
    this.ended.clear();
    this.held.clear();
  }

  private current(): SimSession {
    if (this.session === null) throw new Error('No run has been started');
    return this.session;
  }
}
