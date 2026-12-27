/**
 * `simStore` (docs/ARCHITECTURE.md §8): what the UI knows about the running sim. It holds the
 * latest snapshot and a ring buffer of recent events, both delivered by a `SimHost`, and the speed
 * the UI last asked for. The UI only reads the run; it changes it by sending commands through the
 * host, never by touching state.
 */
import { create } from 'zustand';
import { STANCE_FALL_BACK } from '../../content';
import { CHRONICLE_TRACKER, CODEX_TRACKER, EXTRA_FLOOR_HOME, EXTRA_FLOOR_PROMPT, KILLS_TRACKER, readPromptId } from '../../sim';
import type { Chronicle, CodexDiscoveries, Command, SimEvent, SimHost, Snapshot, Speed, Unsubscribe } from '../../sim';
import { EMPTY_FOLD, foldLines } from '../shell/text';
import type { LogFold } from '../shell/text';
import { NO_HITS, tallyOptionHits } from './optionHits';
import type { OptionHits } from './optionHits';
import { EMPTY_RUN_METRICS, tallyRunMetrics } from './runMetrics';
import type { RunMetrics } from './runMetrics';
import { isRunActive, useRunStore } from './runStore';

/**
 * How many recent events the store keeps, for the log's category filters. Older ones drop off the
 * front; the run's notable moments are kept apart, for the whole run, in `chronicle` (ETH-120).
 */
export const EVENT_BUFFER_SIZE = 500;

/**
 * How many lines the log's All filter keeps (ETH-400), counted after repeat folding. They are
 * kept apart from `events`, which moves, waits and routine decisions can fill. No smaller than
 * `EVENT_BUFFER_SIZE`, so All never holds fewer lines than the recent events would give.
 */
export const LOG_LINE_BUFFER_SIZE = EVENT_BUFFER_SIZE;

/** A speed that runs the sim: any speed but paused. */
export type RunningSpeed = Exclude<Speed, 0>;

/** The speed the app, and every run (ETH-397), starts at. */
export const DEFAULT_SPEED: RunningSpeed = 1;

/** The host `bindHost` connected, which `setSpeed` sends to. */
let boundHost: SimHost | null = null;

/**
 * By prompt id, the choice asked for and not yet answered (ETH-418, ETH-226): a choice, or `null` to take
 * a route order back. A fork's order is kept under its prompt's id, `fork:<floor>`, asked there or not.
 */
export type AskedAnswers = Readonly<Record<string, string | null>>;

const NONE_ASKED: AskedAnswers = {};

/** True if `event` says what became of an `orderRoute` or `answerPrompt` command. */
const answersAsked = (event: SimEvent): boolean =>
  event.type === 'routeOrdered' ||
  event.type === 'routeOrderCancelled' ||
  event.type === 'promptAnswered' ||
  (event.type === 'commandRejected' && (event.command === 'orderRoute' || event.command === 'answerPrompt'));

/** A pause a decision prompt made (ETH-226): the prompts still waited on, and when it ends by itself. */
export interface PromptHold {
  ids: readonly string[];
  /** In `Date.now()` milliseconds, or `null` to wait for the answer. */
  until: number | null;
}

/** An event with a sequence number that stays unique as the buffer rolls, for list keys. */
export interface LoggedEvent {
  seq: number;
  event: SimEvent;
}

export interface SimStoreState {
  /** The latest snapshot, or `null` before the first one arrives. */
  snapshot: Snapshot | null;
  /** The most recent events, oldest first, at most `EVENT_BUFFER_SIZE`. */
  events: readonly LoggedEvent[];
  /**
   * The log's All lines (ETH-400): every event received, folded with routine AI lines left out,
   * the last `LOG_LINE_BUFFER_SIZE` lines kept. `seq` numbers match `events`.
   */
  allLog: LogFold;
  /** True once the run's first wade into deep water has been kept for the log (ETH-249): later ones never enter the buffer. */
  wadeLogged: boolean;
  /** As `wadeLogged`, for the first spore bed crossing (ETH-325). */
  bedLogged: boolean;
  /** The sequence number the next event gets. */
  nextSeq: number;
  /**
   * What this run has discovered for the Codex so far: every event received, reduced with the
   * run's discovery tracker (`CODEX_TRACKER`), so nothing is lost when the buffer rolls.
   */
  discoveries: CodexDiscoveries;
  /**
   * The run's notable moments so far (ETH-120): every event received, reduced with the run
   * chronicle tracker (`CHRONICLE_TRACKER`), so early highlights outlive the event buffer. The
   * log's Highlights filter shows it.
   */
  chronicle: Chronicle;
  /**
   * True once this run's final result has been banked into `profileStore` (`onRunEnded`), until
   * `reset()` starts the next run. Prevents Codex live tallies from double-counting banked results.
   */
  banked: boolean;
  /**
   * Kills by the party per monster content id so far this run (`KILLS_TRACKER`), so Codex kill
   * tiers update live without rolling off the event buffer (ETH-091).
   */
  monsterKills: Readonly<Record<string, number>>;
  /** How often each tactic option decided something this run (ETH-196), for the option tooltips. Not kept by the sim. */
  optionHits: OptionHits;
  /** Incremental live run telemetry accumulated over the full event stream (ETH-222). */
  runMetrics: RunMetrics;
  /** The speed last sent to the host. 0 is paused. */
  speed: Speed;
  /** The speed resuming goes back to: the last running speed chosen. */
  resumeSpeed: RunningSpeed;
  /**
   * Why the host stopped the run, or `null` while it is fine. While set, the run stays paused:
   * `setSpeed` and `togglePause` refuse to resume it.
   */
  error: string | null;
  /**
   * Choices sent and not yet answered (`ui/input/routeOrder.ts`, `ui/input/prompts.ts`). Dropped when the sim
   * reports a choice made, taken back or refused. A snapshot alone doesn't answer: a paused run is redrawn with no step.
   */
  askedAnswers: AskedAnswers;
  /** Records the choice about to be sent for the prompt `id`. */
  askAnswer(id: string, choice: string | null): void;
  /** The pause the run is in for a decision prompt, until anyone pauses or changes speed. */
  promptHold: PromptHold | null;
  /** The host paused itself for `ids`: waits `seconds`, or for the answer (`null`). A run already paused stays so. */
  holdForPrompts(ids: readonly string[], seconds: number | null): void;
  /** Stops waiting on `id`: with none left to wait on, an active run resumes. */
  releasePrompt(id: string): void;
  receiveSnapshot(snapshot: Snapshot): void;
  receiveEvents(events: readonly SimEvent[]): void;
  /**
   * Records `speed` and sends it to the bound host, if there is one. Does nothing but pause
   * after a host error.
   */
  setSpeed(speed: Speed): void;
  /** Pauses a running sim, or resumes a paused one at `resumeSpeed`. */
  togglePause(): void;
  /** Pauses the run and advances it by one party turn. Does nothing unless a run is going (`isRunActive`). */
  stepOnce(): void;
  /**
   * Sends a command to the bound host (possession and the possessed adventurer's actions,
   * ETH-066). Nothing is sent without a host or after a host error.
   */
  send(command: Command): void;
  /** Records that the host stopped the run on an error and paused it. Sends nothing. */
  hostFailed(message: string): void;
  /** Marks the current run's result as banked into the profile so live tallies stop adding to it. */
  markBanked(): void;
  /** Forgets the snapshot, events, discoveries, chronicle and error, e.g. when a new run starts. The speed is kept. */
  reset(): void;
}

export const useSimStore = create<SimStoreState>()((set, get) => ({
  snapshot: null,
  events: [],
  allLog: EMPTY_FOLD,
  wadeLogged: false,
  bedLogged: false,
  nextSeq: 0,
  discoveries: CODEX_TRACKER.init(),
  chronicle: CHRONICLE_TRACKER.init(),
  banked: false,
  monsterKills: KILLS_TRACKER.init().byMonster,
  optionHits: NO_HITS,
  runMetrics: EMPTY_RUN_METRICS,
  speed: DEFAULT_SPEED,
  resumeSpeed: DEFAULT_SPEED,
  error: null,
  askedAnswers: NONE_ASKED,
  askAnswer: (id, choice) => set((state) => ({ askedAnswers: { ...state.askedAnswers, [id]: choice } })),
  promptHold: null,
  holdForPrompts: (ids, seconds) => {
    const { speed, error } = get();
    // Never at Max (the player may have picked it while the message was on its way). A pause the player or
    // auto-pause made is left as it is, with no countdown to end it.
    if (speed === 0 || speed === 'max' || error !== null) return;
    set({ speed: 0, promptHold: { ids, until: seconds === null ? null : Date.now() + seconds * 1000 } });
    boundHost?.setSpeed(0);
  },
  releasePrompt: (id) => {
    const { promptHold, resumeSpeed, setSpeed } = get();
    if (promptHold === null || !promptHold.ids.includes(id)) return;
    const ids = promptHold.ids.filter((other) => other !== id);
    if (ids.length > 0) set({ promptHold: { ...promptHold, ids } });
    else if (isRunActive(useRunStore.getState())) setSpeed(resumeSpeed);
    else set({ promptHold: null });
  },
  receiveSnapshot: (snapshot) => {
    const { promptHold, resumeSpeed, setSpeed } = get();
    const open = snapshot.domains.prompts?.open ?? [];
    const ids = promptHold?.ids.filter((id) => open.some((prompt) => prompt.id === id)) ?? [];
    if (promptHold === null || ids.length === promptHold.ids.length) {
      set({ snapshot });
    } else if (ids.length > 0) {
      set({ snapshot, promptHold: { ...promptHold, ids } });
    } else {
      set({ snapshot, promptHold: null });
      // The final snapshot arrives before the run report.
      if (snapshot.domains.run.end === null && isRunActive(useRunStore.getState())) setSpeed(resumeSpeed);
    }
  },
  receiveEvents: (incoming) =>
    set((state) => {
      if (incoming.length === 0) return state;
      // The log says the first wade and the first spore bed once per run; later ones never enter the buffer.
      let { wadeLogged, bedLogged } = state;
      const shown = incoming.filter((event) => {
        if (event.type === 'waded') {
          if (wadeLogged) return false;
          wadeLogged = true;
        } else if (event.type === 'sporeBedCrossed') {
          if (bedLogged) return false;
          bedLogged = true;
        }
        return true;
      });
      const added = shown.map((event, i) => ({ seq: state.nextSeq + i, event }));
      const events = [...state.events, ...added.slice(-EVENT_BUFFER_SIZE)].slice(-EVENT_BUFFER_SIZE);
      // The whole batch, not just what `events` keeps, so a large one loses no lines.
      const allLog = foldLines(state.allLog, added, { hideRoutine: true, limit: LOG_LINE_BUFFER_SIZE });
      const discoveries = incoming.reduce(CODEX_TRACKER.reduce, state.discoveries);
      const chronicle = incoming.reduce(CHRONICLE_TRACKER.reduce, state.chronicle);
      const killsState = incoming.reduce(KILLS_TRACKER.reduce, { kills: 0, trophies: 0, byMonster: state.monsterKills, byActor: {} });
      const partyIds = state.snapshot?.party.map((m) => m.id);
      return {
        ...(incoming.some(answersAsked) ? { askedAnswers: NONE_ASKED } : {}),
        events,
        allLog,
        wadeLogged,
        bedLogged,
        nextSeq: state.nextSeq + shown.length,
        discoveries,
        chronicle,
        monsterKills: killsState.byMonster,
        optionHits: tallyOptionHits(state.optionHits, incoming),
        runMetrics: tallyRunMetrics(state.runMetrics, incoming, partyIds),
      };
    }),
  setSpeed: (speed) => {
    if (speed !== 0 && get().error !== null) return;
    // Pausing or changing speed by hand ends a prompt's countdown (ETH-226).
    set(speed === 0 ? { speed, promptHold: null } : { speed, resumeSpeed: speed, promptHold: null });
    boundHost?.setSpeed(speed);
  },
  togglePause: () => {
    const { speed, resumeSpeed, setSpeed } = get();
    setSpeed(speed === 0 ? resumeSpeed : 0);
  },
  stepOnce: () => {
    // Pausing with no run to step would carry into the next one (ETH-384).
    if (get().error !== null || !isRunActive(useRunStore.getState())) return;
    set({ speed: 0, promptHold: null });
    boundHost?.step?.();
  },
  send: (command) => {
    const { error, promptHold, resumeSpeed, setSpeed, snapshot } = get();
    if (error !== null) return;
    boundHost?.send(command);
    // Turning for home closes other live decisions too. A pause the player made has no hold, and stays.
    const goHome = command.type === 'answerPrompt' && command.choice === EXTRA_FLOOR_HOME && readPromptId(command.prompt)?.kind === EXTRA_FLOOR_PROMPT;
    const fallBack = command.type === 'setTactics' && command.stance === STANCE_FALL_BACK.id && snapshot?.domains.run.pushingExtraFloors === true;
    if (promptHold !== null && (command.type === 'retreat' || goHome || fallBack)) setSpeed(resumeSpeed);
  },
  hostFailed: (message) => set({ speed: 0, error: message, promptHold: null }),
  markBanked: () => set({ banked: true }),
  reset: () =>
    set({
      snapshot: null,
      events: [],
      allLog: EMPTY_FOLD,
      wadeLogged: false,
      bedLogged: false,
      nextSeq: 0,
      discoveries: CODEX_TRACKER.init(),
      chronicle: CHRONICLE_TRACKER.init(),
      banked: false,
      monsterKills: KILLS_TRACKER.init().byMonster,
      optionHits: NO_HITS,
      runMetrics: EMPTY_RUN_METRICS,
      error: null,
      askedAnswers: NONE_ASKED,
      promptHold: null,
    }),
}));

/**
 * Feeds a host's snapshots, events and errors into `simStore`, and makes `setSpeed` send to it, until the
 * returned function is called. Binding sends nothing: the caller sends the store's speed once the
 * run has started.
 */
export function bindHost(host: SimHost): Unsubscribe {
  const { receiveSnapshot, receiveEvents, hostFailed } = useSimStore.getState();
  const offEvents = host.onEvents(receiveEvents);
  const offSnapshots = host.onSnapshot(receiveSnapshot);
  // The host pauses itself on an error; the store records why, so the UI can say so.
  const offErrors = host.onError(hostFailed);
  boundHost = host;
  return () => {
    offEvents();
    offSnapshots();
    offErrors();
    if (boundHost === host) boundHost = null;
  };
}
