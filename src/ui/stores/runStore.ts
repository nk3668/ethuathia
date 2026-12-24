/**
 * `runStore` (ETH-062): what the UI knows about the end of the current run, and starting the
 * next one (CLAUDE.md §2, "Core loop").
 *
 * When the host reports a run end, `App` banks the result in the profile and calls `runEnded`,
 * which opens the run summary. Waiting for the player is the default: **Continue** goes back to
 * the Prepare screen (`openPrepare`), where Descend starts the next run; "Start next run" starts
 * one at once with the same choices and a fresh seed; **Rematch** (ETH-084) replays the previous
 * run's seed with the current profile and Prepare choices. With the profile's
 * `settings.autoRestart` on, `watchAutoRestart` starts a fresh-seed run after `AUTO_RESTART_MS`
 * instead, unless the player cancels that countdown or goes back to Prepare.
 *
 * Start over (ETH-399) ends a run for good through `abandonRun`: `App` registers what stops the
 * sim (`setRunAbandoner`), so nothing more arrives from that run.
 *
 * Every start goes through the starter `App` registers (`setRunStarter`), which builds the
 * config from the profile's remembered Prepare choices with `buildRunConfig` (ETH-064).
 */
import { create } from 'zustand';
import { masteryGainBanked } from '../../meta';
import type { ClassMasteryGain, RunRecord } from '../../meta';
import type { RunReport, Unsubscribe } from '../../sim';
import type { RunMetrics } from './runMetrics';
import { useProfileStore } from './profileStore';

/** How long the run summary counts down before an auto-restart. */
export const AUTO_RESTART_MS = 5000;

/** What fills the middle of the screen: the Prepare screen, or the run (party, map, log). */
export type Screen = 'prepare' | 'run';

export interface RunStoreState {
  /**
   * The Prepare screen or the run. Defaults to `run` so the shell renders a snapshot on its own
   * (tests, the kit); `App` opens on `prepare` at launch.
   */
  screen: Screen;
  /** Why the last attempt to start a run failed (shown on the Prepare screen), or `null`. */
  startError: string | null;
  /** The run that just ended, until the next one starts; `null` while a run goes on. */
  report: RunReport | null;
  /** The finished live contribution totals for the immediate report. */
  finalMetrics: RunMetrics | null;
  /**
   * What the run added to each class's Mastery, read when the run ended (ETH-207) and kept as it
   * was: buying or resetting Field Instructors later in Town cannot change the summary's numbers.
   */
  masteryGains: readonly ClassMasteryGain[];
  /** Whether the run summary modal is showing. */
  summaryOpen: boolean;
  /** When the pending auto-restart fires (ms since the epoch), or `null` if none is pending. */
  restartAt: number | null;
  /** The player cancelled this run's auto-restart countdown. */
  restartCancelled: boolean;
  /** A past run whose summary is open from the run history (ETH-048), or `null`. */
  pastRun: RunRecord | null;
  /** Records a finished run and opens the summary. The profile has banked the run already: its Mastery gain is snapshotted here. */
  runEnded(report: RunReport, metrics?: RunMetrics): void;
  setSummaryOpen(open: boolean): void;
  /** Opens a past run's summary from the run history, or closes it with `null`. */
  showPastRun(record: RunRecord | null): void;
  /** Cancels the pending auto-restart for this run only (the setting stays on). */
  cancelRestart(): void;
  /** Starts the next run from the remembered Prepare choices with a fresh seed, through `App`'s starter. */
  startNext(): void;
  /** Starts the next run from the remembered Prepare choices reusing the previous run's seed (ETH-084). */
  rematch(): void;
  /** Forgets the finished run: a new run has started. Shows the run. */
  runStarted(): void;
  /** Goes to the Prepare screen. Forgets the finished run, so no auto-restart is pending. */
  openPrepare(): void;
  /**
   * Stops any run without banking it, through `App`'s abandoner, forgets the finished and past
   * runs on screen and goes to the Prepare screen (ETH-399).
   */
  abandonRun(): void;
  /** Records that starting a run failed, and goes to the Prepare screen to show why. */
  startFailed(message: string): void;
}

/** Options passed to the run starter registered by `App`. */
export interface StartRunOptions {
  /** Replay the previous run's seed (ETH-084 Rematch) instead of rolling a fresh one. */
  sameSeed?: boolean;
}

/** Starts a new run; registered by `App`, which owns the host. */
let starter: ((options?: StartRunOptions) => void) | null = null;

/** Registers what `startNext` and `rematch` call, until the returned function is called. */
export function setRunStarter(start: (options?: StartRunOptions) => void): Unsubscribe {
  starter = start;
  return () => {
    if (starter === start) starter = null;
  };
}

/** Stops the sim for good; registered by `App`, which owns the host. */
let abandoner: (() => void) | null = null;

/** Registers what `abandonRun` calls, until the returned function is called. */
export function setRunAbandoner(abandon: () => void): Unsubscribe {
  abandoner = abandon;
  return () => {
    if (abandoner === abandon) abandoner = null;
  };
}

export const useRunStore = create<RunStoreState>()((set) => ({
  screen: 'run',
  startError: null,
  report: null,
  finalMetrics: null,
  masteryGains: [],
  summaryOpen: false,
  restartAt: null,
  restartCancelled: false,
  pastRun: null,
  runEnded: (report, metrics) => {
    const { mastery, upgrades } = useProfileStore.getState().profile;
    set({ report, finalMetrics: metrics ?? null, masteryGains: masteryGainBanked({ mastery, upgrades }, report.result), summaryOpen: true, restartCancelled: false });
  },
  setSummaryOpen: (summaryOpen) => set({ summaryOpen }),
  showPastRun: (pastRun) => set({ pastRun }),
  cancelRestart: () => set({ restartCancelled: true, restartAt: null }),
  startNext: () => starter?.(),
  rematch: () => starter?.({ sameSeed: true }),
  runStarted: () => set({ screen: 'run', startError: null, report: null, finalMetrics: null, masteryGains: [], summaryOpen: false, restartAt: null, restartCancelled: false }),
  openPrepare: () => set({ screen: 'prepare', report: null, finalMetrics: null, masteryGains: [], summaryOpen: false, restartAt: null, restartCancelled: false }),
  abandonRun: () => {
    abandoner?.();
    set({ screen: 'prepare', startError: null, pastRun: null, report: null, finalMetrics: null, masteryGains: [], summaryOpen: false, restartAt: null, restartCancelled: false });
  },
  startFailed: (message) =>
    set({ screen: 'prepare', startError: message, report: null, finalMetrics: null, masteryGains: [], summaryOpen: false, restartAt: null, restartCancelled: false }),
}));

/** Timers, injectable for tests. */
export interface RestartTimers {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const REAL_TIMERS: RestartTimers = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * Starts the next run `AUTO_RESTART_MS` after a run ends while `settings.autoRestart` is on and
 * the countdown hasn't been cancelled. Turning the setting off (or on) takes effect at once.
 * Returns a function that stops watching and drops any pending timer.
 */
export function watchAutoRestart(timers: RestartTimers = REAL_TIMERS): Unsubscribe {
  let handle: unknown = null;

  const update = () => {
    const { report, restartCancelled } = useRunStore.getState();
    const wanted = report !== null && !restartCancelled && useProfileStore.getState().profile.settings.autoRestart;
    if (wanted && handle === null) {
      // The handle is set before the store changes, since that change calls `update` again.
      handle = timers.setTimeout(() => {
        handle = null;
        useRunStore.getState().startNext();
      }, AUTO_RESTART_MS);
      useRunStore.setState({ restartAt: timers.now() + AUTO_RESTART_MS });
    } else if (!wanted && handle !== null) {
      timers.clearTimeout(handle);
      handle = null;
      if (useRunStore.getState().restartAt !== null) useRunStore.setState({ restartAt: null });
    }
  };

  const offRun = useRunStore.subscribe(update);
  const offProfile = useProfileStore.subscribe((now, before) => {
    if (now.profile.settings.autoRestart !== before.profile.settings.autoRestart) update();
  });
  update();
  return () => {
    offRun();
    offProfile();
    if (handle !== null) timers.clearTimeout(handle);
    handle = null;
  };
}

/**
 * Whether a run is going: the run screen is showing and it hasn't ended. Upgrade trees can only
 * be reset or changed when this is false (ETH-086). The run summary and the Prepare screen are
 * between runs.
 */
export function isRunActive(state: Pick<RunStoreState, 'screen' | 'report'>): boolean {
  return state.screen === 'run' && state.report === null;
}

/** `isRunActive` as a hook. */
export function useRunActive(): boolean {
  return useRunStore(isRunActive);
}
