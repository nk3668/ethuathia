import { useEffect } from 'react';
import { createSaveStore } from '../platform';
import type { SaveStore } from '../platform';
import type { RunConfig, SimHost } from '../sim';
import { WorkerHost } from './host/workerHost';
import { AppShell } from './shell/AppShell';
import { watchAutoPause } from './shell/autoPause';
import { watchPromptPause } from './shell/promptPause';
import { watchFollow } from './stores/followStore';
import { bindSaveStore, useProfileStore } from './stores/profileStore';
import { setRunAbandoner, setRunStarter, useRunStore, watchAutoRestart } from './stores/runStore';
import type { StartRunOptions } from './stores/runStore';
import { bindHost, DEFAULT_SPEED, useSimStore } from './stores/simStore';

export interface AppProps {
  /** Makes the sim host. Defaults to a Web Worker; tests pass an `InlineHost`. */
  createHost?: () => SimHost;
  /** The first run's seed; later runs count up from it. Defaults to a fresh seed for every run. */
  seed?: number;
  /** Where the profile is saved. Defaults to IndexedDB (memory if unavailable); tests pass a `MemorySaveStore`. */
  createSaveStore?: () => SaveStore;
}

function createWorkerHost(): SimHost {
  return new WorkerHost();
}

/**
 * The app: opens on the Prepare screen, starts each run on a sim host from the profile's
 * remembered Prepare choices (meta `startRun`), feeds the host into `simStore` and shows the
 * shell. The UI only reads snapshots and events from the store and talks to the run through the
 * host (the speed control sends through `simStore.setSpeed`, which `bindHost` connects to this
 * host).
 */
export function App({ createHost = createWorkerHost, seed, createSaveStore: makeSaveStore = createSaveStore }: AppProps) {
  // Loads the profile and autosaves it (on a timer and when the window closes).
  useEffect(() => bindSaveStore(makeSaveStore()).unbind, [makeSaveStore]);

  useEffect(() => {
    // The host and what listens to it. Start over (ETH-399) swaps the lot for fresh ones, so
    // nothing still on its way from an abandoned run can arrive, least of all its end.
    let host: SimHost;
    const connect = () => {
      const connected = createHost();
      host = connected;
      useSimStore.getState().reset();
      // Also records a host error, which pauses the run and shows a banner over the map.
      const unbind = bindHost(connected);
      // The map shows the followed adventurer's floor, so it stays with the party (ETH-381).
      const offFollow = watchFollow(connected);
      // Pauses on the decision prompts the player is to be asked about (ETH-226).
      const offPrompts = watchPromptPause(connected);
      // A run ends (ETH-062): bank its result in the profile, save, and show the run summary.
      const offEnded = connected.onRunEnded((report) => {
        const profile = useProfileStore.getState();
        profile.applyRunResult(report.result);
        const { runMetrics, markBanked } = useSimStore.getState();
        markBanked();
        void profile.save();
        useRunStore.getState().runEnded(report, runMetrics);
      });
      return () => {
        offFollow();
        offPrompts();
        offEnded();
        unbind();
        connected.dispose();
      };
    };
    let disconnect = connect();
    // Pauses on the highlight kinds ticked in Options.
    const unwatch = watchAutoPause();
    // Every run (Descend, Start next run, Rematch, auto-restart, after a sim error) is built from
    // the profile's remembered Prepare choices. A fixed `seed` (tests) is the first run's and
    // counts up from there; otherwise every run gets a fresh one. Rematch (ETH-084) reuses the
    // previous run's seed without advancing the counter. The seed also draws random recruits.
    let nextSeed = seed;
    let lastSeed: number | null = null;
    let lastConfig: RunConfig | undefined;
    const freshSeed = (): number => {
      if (nextSeed !== undefined) return nextSeed;
      const now = Date.now() % 2 ** 31;
      return now === lastSeed ? (now + 1) % 2 ** 31 : now;
    };
    const startRun = (options?: StartRunOptions) => {
      const rematchSeed = options?.sameSeed === true ? lastSeed : null;
      const runSeed = rematchSeed ?? freshSeed();
      const sameSeed = rematchSeed !== null;
      let config: RunConfig;
      try {
        // The one place a run gets its adventurers' record ids (meta `startRun`, ETH-119); a Rematch
        // keeps the previous run's adventurers.
        config = useProfileStore.getState().startRun(runSeed, sameSeed ? lastConfig : undefined);
      } catch (error) {
        useRunStore.getState().startFailed(error instanceof Error ? error.message : String(error));
        return;
      }
      if (!sameSeed && nextSeed !== undefined) nextSeed = (nextSeed + 1) % 2 ** 31;
      lastSeed = runSeed;
      lastConfig = config;
      useSimStore.getState().reset();
      useRunStore.getState().runStarted();
      host.start(config, runSeed);
      // Every run starts at 1×, running (ETH-397): neither the last run's speed nor a pause carries over.
      useSimStore.getState().setSpeed(DEFAULT_SPEED);
    };
    const offStarter = setRunStarter(startRun);
    const offAbandoner = setRunAbandoner(() => {
      disconnect();
      disconnect = connect();
      // A Rematch can't bring back the old game's seed or adventurers.
      lastSeed = null;
      lastConfig = undefined;
    });
    // Starts the next run by itself when the player has turned auto-restart on.
    const unwatchRestart = watchAutoRestart();
    // The game waits on the Prepare screen until the player descends (CLAUDE.md §2).
    useRunStore.getState().openPrepare();
    return () => {
      offStarter();
      offAbandoner();
      unwatchRestart();
      unwatch();
      disconnect();
    };
  }, [createHost, seed]);

  return <AppShell />;
}
