/**
 * `profileStore` (docs/ARCHITECTURE.md Â§8): the player's `Profile` (meta, Â§6.1), everything that
 * persists between runs. Actions call the pure meta functions, then mark the profile changed so
 * the next autosave writes it.
 *
 * `bindSaveStore(store)` loads the save, starts autosave and returns an unbind. While the save is
 * loading, or if it failed to load, nothing is written, so a save the game can't read is never
 * overwritten; importing a save or starting over (`hardReset`) recovers from a failed load.
 *
 * Writes reach the save store one at a time, in the order they were asked for, so an older
 * profile still being written can never land after a newer one. A write that finishes after the
 * game it came from was replaced (Start over, an import, another store) records nothing.
 */
import { create } from 'zustand';
import {
  applyRunResult,
  buySupply,
  canBuySupply,
  canPurchase,
  decodeSave,
  deleteAdventurerBuild,
  deletePartyLoadout,
  encodeSave,
  newProfile,
  pinGoal,
  canBeGoal,
  purchase,
  renameAdventurerBuild,
  renamePartyLoadout,
  respec,
  respecBlock,
  respecPlan,
  resetPlan,
  resetTree,
  saveAdventurerBuild,
  savePartyLoadout,
  startRun,
  updateAdventurerBuild,
} from '../../meta';
import type {
  AdventurerBuildData,
  AdventurerBuildId,
  AdventurerBuildRecord,
  PartyLoadoutId,
  PartyLoadoutRecord,
  Profile,
  RunChoices,
  SaveAdventurerBuildInput,
  SavePartyLoadoutInput,
  Settings,
} from '../../meta';
import { startAutosave } from '../../platform';
import type { AutosaveOptions, SaveStore } from '../../platform';
import type { RunConfig, RunResult } from '../../sim';

export { totalFavor } from '../../meta';

export type SaveStatus = 'detached' | 'loading' | 'ready' | 'failed';

export interface ProfileStoreState {
  profile: Profile;
  /** `detached` until a save store is bound; `failed` if the save couldn't be read. */
  status: SaveStatus;
  /** Why the last load, save or import failed, in words for the player. */
  error: string | null;
  /** Notes from the last load or import (e.g. a part of the save that started fresh). */
  notes: readonly string[];
  /** When the profile was last written (ms since the epoch), or null. */
  lastSavedAt: number | null;
  /** The profile changed since it was last written. */
  dirty: boolean;
  /** Where saves go, for the Options screen. */
  storeLabel: string | null;

  /** Banks a finished run's rewards (meta `applyRunResult`). */
  applyRunResult(result: RunResult): void;
  /**
   * Builds the next run's config from the remembered Prepare choices and issues its adventurers' record
   * ids (meta `startRun`, ETH-119), keeping the profile it returns. Every run launch goes through it.
   * `previous` is the last run's config, for a Rematch. Throws if the config is invalid.
   */
  startRun(seed: number, previous?: RunConfig): RunConfig;
  /** Changes some of the player's settings (the profile's `settings` slice), e.g. `{ autoRestart: true }`. */
  updateSettings(changes: Partial<Settings>): void;
  /** Changes some of the remembered Prepare choices (the profile's `prepare` slice), e.g. `{ dungeon }`. */
  updateRunChoices(changes: Partial<RunChoices>): void;
  /** Buys an upgrade node (meta `purchase`). Returns false, changing nothing, if it can't be bought. */
  purchase(nodeId: string): boolean;
  /** Pins an upgrade as the goal, or unpins with `null` (meta `pinGoal`, ETH-227). Returns false if it can't be one. */
  pinGoal(nodeId: string | null): boolean;
  /** Buys one unit of a town supply (meta `buySupply`). Returns false if unavailable or unaffordable. */
  buySupply(itemId: string, runActive?: boolean): boolean;
  /**
   * Undoes the choice in a pick-one group (meta `respec`). Returns false, changing nothing, if nothing
   * in it is owned or a run is going (`runActive`: see `useRunActive` in `runStore`).
   */
  respec(group: string, runActive: boolean): boolean;
  /** Gives up a building's whole tree and refunds it (meta `resetTree`). Same refusals as `respec`. */
  resetTree(buildingId: string, runActive: boolean): boolean;
  /** Saves a new named party loadout (ETH-164). */
  savePartyLoadout(input: SavePartyLoadoutInput): PartyLoadoutRecord;
  /** Renames a saved party loadout. */
  renamePartyLoadout(id: PartyLoadoutId, name: string): void;
  /** Deletes a saved party loadout. */
  deletePartyLoadout(id: PartyLoadoutId): void;
  /** Saves a new named adventurer build (ETH-164). */
  saveAdventurerBuild(input: SaveAdventurerBuildInput): AdventurerBuildRecord;
  /** Replaces the named build's current settings and reports whether they changed. */
  updateAdventurerBuild(id: AdventurerBuildId, input: AdventurerBuildData): boolean;
  /** Renames a saved adventurer build. */
  renameAdventurerBuild(id: AdventurerBuildId, name: string): void;
  /** Deletes a saved adventurer build, keeping an inline copy in any party loadout that linked to it. */
  deleteAdventurerBuild(id: AdventurerBuildId): void;
  /** Writes the profile now if it changed (or always, with `force`). */
  save(force?: boolean): Promise<void>;
  /** The save string, for export. */
  exportSave(): string;
  /** Replaces the profile with an imported save string after validating it. */
  importSave(text: string): Promise<{ ok: true } | { ok: false; error: string }>;
  /**
   * Erases all progress (Start over): a new profile, written at once. If the write fails the new
   * profile stays, `dirty`, for autosave to try again.
   */
  hardReset(): Promise<WriteResult>;
  /** Writes the profile now, and says whether that worked. */
  retrySave(): Promise<WriteResult>;
  /** The save exactly as stored, whether or not it can be read, or `null` if there is none to get. */
  storedSave(): Promise<string | null>;
}

export type WriteResult = { ok: true } | { ok: false; error: string };

/** The bound backend. Module state, like `simStore`'s host binding. */
let saveStore: SaveStore | null = null;
/** Bumped on every bind, so a load that finishes after an unbind is ignored. */
let binding = 0;
/** Bumped when the profile is replaced by another game's, or the store is: see `writeProfile`. */
let game = 0;
/** Settles when the writes asked for so far have finished; `null` when none is going. */
let writing: Promise<void> | null = null;

/** Writes `data` after every write asked for before it. */
function writeInOrder(store: SaveStore, data: string): Promise<void> {
  const write = writing === null ? store.save(data) : writing.then(() => store.save(data));
  const settled: Promise<void> = write
    .catch(() => undefined)
    .then(() => {
      if (writing === settled) writing = null;
    });
  writing = settled;
  return write;
}

const INITIAL: Pick<ProfileStoreState, 'profile' | 'status' | 'error' | 'notes' | 'lastSavedAt' | 'dirty' | 'storeLabel'> = {
  profile: newProfile(),
  status: 'detached',
  error: null,
  notes: [],
  lastSavedAt: null,
  dirty: false,
  storeLabel: null,
};

/**
 * Writes the current profile and returns how that went. `lastSavedAt`, `error` and `dirty`
 * record it only if the game it came from is still the one being played.
 */
async function writeProfile(): Promise<WriteResult> {
  const { status, profile } = useProfileStore.getState();
  const store = saveStore;
  if (!store || status !== 'ready') return { ok: false, error: 'Saving is not set up.' };
  const from = game;
  const now = Date.now();
  try {
    await writeInOrder(store, encodeSave(profile, now));
  } catch (error) {
    const message = `Saving failed: ${describe(error)}`;
    if (from === game) useProfileStore.setState({ error: message });
    return { ok: false, error: message };
  }
  // Only clear `dirty` if nothing changed while the write was in flight.
  if (from === game) useProfileStore.setState((s) => ({ lastSavedAt: now, error: null, dirty: s.profile === profile ? false : s.dirty }));
  return { ok: true };
}

export const useProfileStore = create<ProfileStoreState>()((set, get) => ({
  ...INITIAL,

  applyRunResult: (result) => {
    set((s) => ({ profile: applyRunResult(s.profile, result), dirty: true }));
  },

  startRun: (seed, previous) => {
    const started = startRun(get().profile, get().profile.prepare.choices, seed, previous);
    set({ profile: started.profile, dirty: true });
    return started.config;
  },

  updateSettings: (changes) => {
    set((s) => ({ profile: { ...s.profile, settings: { ...s.profile.settings, ...changes } }, dirty: true }));
  },

  updateRunChoices: (changes) => {
    set((s) => ({
      profile: { ...s.profile, prepare: { ...s.profile.prepare, choices: { ...s.profile.prepare.choices, ...changes } } },
      dirty: true,
    }));
  },

  purchase: (nodeId) => {
    if (!canPurchase(get().profile, nodeId).ok) return false;
    set((s) => ({ profile: purchase(s.profile, nodeId), dirty: true }));
    return true;
  },

  pinGoal: (nodeId) => {
    if (nodeId !== null && !canBeGoal(get().profile, nodeId)) return false;
    set((s) => ({ profile: pinGoal(s.profile, nodeId), dirty: true }));
    return true;
  },

  buySupply: (itemId, runActive = false) => {
    if (!canBuySupply(get().profile, itemId, { runActive }).ok) return false;
    set((s) => ({ profile: buySupply(s.profile, itemId, { runActive }), dirty: true }));
    return true;
  },

  respec: (group, runActive) => {
    if (respecBlock({ runActive }) !== null || respecPlan(get().profile, group) === null) return false;
    set((s) => ({ profile: respec(s.profile, group, { runActive }), dirty: true }));
    return true;
  },

  resetTree: (buildingId, runActive) => {
    if (respecBlock({ runActive }) !== null || resetPlan(get().profile, buildingId) === null) return false;
    set((s) => ({ profile: resetTree(s.profile, buildingId, { runActive }), dirty: true }));
    return true;
  },

  savePartyLoadout: (input) => {
    const saved = savePartyLoadout(get().profile, input);
    set({ profile: saved.profile, dirty: true });
    return saved.record;
  },

  renamePartyLoadout: (id, name) => {
    set((s) => ({ profile: renamePartyLoadout(s.profile, id, name), dirty: true }));
  },

  deletePartyLoadout: (id) => {
    set((s) => ({ profile: deletePartyLoadout(s.profile, id), dirty: true }));
  },

  saveAdventurerBuild: (input) => {
    const saved = saveAdventurerBuild(get().profile, input);
    set({ profile: saved.profile, dirty: true });
    return saved.record;
  },

  updateAdventurerBuild: (id, input) => {
    const current = get().profile;
    const updated = updateAdventurerBuild(current, id, input);
    if (updated === current) return false;
    set({ profile: updated, dirty: true });
    return true;
  },

  renameAdventurerBuild: (id, name) => {
    set((s) => ({ profile: renameAdventurerBuild(s.profile, id, name), dirty: true }));
  },

  deleteAdventurerBuild: (id) => {
    set((s) => ({ profile: deleteAdventurerBuild(s.profile, id), dirty: true }));
  },

  save: async (force = false) => {
    const { status, dirty } = get();
    if (!saveStore || status !== 'ready' || (!dirty && !force)) return;
    await writeProfile();
  },

  exportSave: () => encodeSave(get().profile, Date.now()),

  importSave: async (text) => {
    const decoded = decodeSave(text);
    if (!decoded.ok) return { ok: false, error: decoded.error };
    game++;
    set({ profile: decoded.profile, status: 'ready', error: null, notes: decoded.notes, dirty: true });
    await get().save();
    return { ok: true };
  },

  hardReset: async () => {
    game++;
    set({ profile: newProfile(), status: 'ready', error: null, notes: [], lastSavedAt: null, dirty: true });
    return get().retrySave();
  },

  retrySave: () => writeProfile(),

  storedSave: async () => {
    try {
      return (await saveStore?.load()) ?? null;
    } catch {
      return null;
    }
  },
}));

/** The store's starting state, for tests. */
export function resetProfileStore(): void {
  saveStore = null;
  binding++;
  game++;
  writing = null;
  useProfileStore.setState({ ...INITIAL, profile: newProfile() });
}

/**
 * Loads the profile from `store`, then autosaves to it (on an interval and when the window
 * closes). Returns a function that stops autosaving and unbinds; it writes pending changes first.
 * Resolves `loaded` when the load has finished either way.
 */
export function bindSaveStore(store: SaveStore, autosave: AutosaveOptions = {}): { unbind(): void; loaded: Promise<void> } {
  const token = ++binding;
  game++;
  saveStore = store;
  useProfileStore.setState({ status: 'loading', error: null, notes: [], storeLabel: store.label });

  const loaded = store.load().then(
    (text) => {
      // Starting over (or an import) while still loading wins over what was stored.
      if (token !== binding || useProfileStore.getState().status !== 'loading') return;
      if (text === null) {
        useProfileStore.setState({ profile: newProfile(), status: 'ready', dirty: false });
        return;
      }
      const decoded = decodeSave(text);
      if (decoded.ok) {
        useProfileStore.setState({ profile: decoded.profile, status: 'ready', notes: decoded.notes, lastSavedAt: decoded.savedAt, dirty: false });
      } else {
        useProfileStore.setState({ status: 'failed', error: `The save could not be loaded: ${decoded.error}` });
      }
    },
    (error: unknown) => {
      if (token !== binding || useProfileStore.getState().status !== 'loading') return;
      useProfileStore.setState({ status: 'failed', error: `The save could not be read: ${describe(error)}` });
    },
  );

  const stopAutosave = startAutosave(() => useProfileStore.getState().save(), autosave);
  return {
    loaded,
    unbind: () => {
      stopAutosave();
      if (token !== binding) return;
      void useProfileStore.getState().save();
      saveStore = null;
      binding++;
      useProfileStore.setState({ status: 'detached', storeLabel: null });
    },
  };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
