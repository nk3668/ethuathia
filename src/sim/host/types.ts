/**
 * The `SimHost` interface (docs/ARCHITECTURE.md §7): what the UI, tests, the balance harness and
 * time-away use to run a sim without touching `RunState`.
 */
import type { Command } from '../commands';
import type { RunReport } from '../run/end';
import type { SimEvent } from '../events';
import type { PromptKind } from '../prompts/answers';
import type { Snapshot, ViewOptions } from '../snapshot';
import type { RunConfig } from '../state';

/** Sim speeds: 0 is paused, `max` runs as fast as the machine allows. */
export const SPEEDS = [0, 1, 2, 4, 8, 'max'] as const;
export type Speed = (typeof SPEEDS)[number];

export function isSpeed(value: unknown): value is Speed {
  return (SPEEDS as readonly unknown[]).includes(value);
}

/** Stops a listener added with `onSnapshot` or `onEvents`. */
export type Unsubscribe = () => void;

export interface SimHost {
  /** Starts a new run, replacing any current one, and delivers its first snapshot. */
  start(config: RunConfig, seed: number): void;
  /** Queues a command. It is applied, in the order sent, at the start of the next step. */
  send(command: Command): void;
  setSpeed(speed: Speed): void;
  /**
   * The kinds of decision prompt (ETH-226) that stop a running host: it pauses on the very step one
   * of them opens and says so (`onHeld`). None until set, and kept across `start`. Never at `max`.
   */
  setPromptHold?(kinds: readonly PromptKind[]): void;
  /** Called when the host has paused itself for these prompts, after the update that shows them. */
  onHeld?(listener: (prompts: readonly string[]) => void): Unsubscribe;
  /** Pauses and advances the run by one party turn, flushing the update immediately. */
  step?(): void;
  /**
   * Sets what snapshots show from now on (`ViewOptions`), e.g. `{ follow: selectedId }` so the
   * map follows the selected adventurer's floor. Kept across `start`. A host with a run sends a
   * fresh snapshot of the new view straight away.
   */
  setView(view: ViewOptions): void;
  /** Called with each new snapshot, after the events that led to it. */
  onSnapshot(listener: (snapshot: Snapshot) => void): Unsubscribe;
  /** Called with each batch of events, in the order they happened. Batches are never empty. */
  onEvents(listener: (events: readonly SimEvent[]) => void): Unsubscribe;
  /**
   * Called with a plain-language message when the host stops the run on an error (a bad request
   * or a thrown sim error). The host has paused the run by then. A host that reports errors by
   * throwing to the caller (`InlineHost`) never calls it.
   */
  onError(listener: (message: string) => void): Unsubscribe;
  /**
   * Called once when the run ends (ETH-062), right after the update that carries its last events
   * (`runEnded` among them), with the result to bank and how it ended. The run stays as it
   * ended until the next `start`.
   */
  onRunEnded(listener: (report: RunReport) => void): Unsubscribe;
  /** Stops the host for good and drops every listener. */
  dispose(): void;
}

/** What a host delivers at once: the events since the last update, then a snapshot. */
export interface HostUpdate {
  events: SimEvent[];
  snapshot: Snapshot;
  /** The prompts the host has paused itself for (ETH-226), on the update of the step that opened them. */
  held?: string[];
}

/** A small listener list for the hosts. */
export class Listeners<T> {
  private list: ((value: T) => void)[] = [];

  add(listener: (value: T) => void): Unsubscribe {
    this.list = [...this.list, listener];
    return () => {
      this.list = this.list.filter((l) => l !== listener);
    };
  }

  emit(value: T): void {
    for (const listener of this.list) listener(value);
  }

  clear(): void {
    this.list = [];
  }
}

/** Hands an update to the host's listeners: events first (if any), then the snapshot. */
export function deliver(
  update: HostUpdate,
  events: Listeners<readonly SimEvent[]>,
  snapshots: Listeners<Snapshot>,
  held: Listeners<readonly string[]>,
): void {
  if (update.events.length > 0) events.emit(update.events);
  snapshots.emit(update.snapshot);
  if (update.held !== undefined) held.emit(update.held);
}

/** The prompts among `events` that opened unanswered and are of a kind that stops the run (ETH-226). */
export function promptsToHold(events: readonly SimEvent[], kinds: ReadonlySet<PromptKind>): string[] {
  return events.flatMap((e) => (e.type === 'promptOpened' && e.answered !== true && kinds.has(e.kind) ? [e.prompt] : []));
}
