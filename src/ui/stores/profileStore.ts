/**
 * `profileStore` (docs/ARCHITECTURE.md Â§8): the player's `Profile` (meta, Â§6.1), everything that
 * persists between runs. Actions call the pure meta functions, then mark the profile changed so
 * the next autosave writes it.
 *
 * `bindSaveStore(store)` loads the save, starts autosave and returns an unbind. While the save is
 * loading, or if it failed to load, nothing is written, so a save the game can't read is never
 * overwritten until the player chooses: load what can be read (`recoverSave`), import a save or
 * start over (`hardReset`). Each of these first copies the old save aside (`keepOriginal`,
 * ETH-309). If no copy can be kept, because the save can't be read at all or the copy fails, the
 * choice changes nothing and says so (`noCopy`). It goes ahead only when the caller passes
 * `loseOldSave`, the player's explicit confirmation; the copy is tried again first.
 *
 * The stored save is read again when the player makes that choice, in case it was changed by hand.
 * It isn't read again after that: the game's own writes, retries and autosaves are unconditional, so
 * a file repaired by hand after a choice whose write failed can be overwritten.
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
  storePartyChoice,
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
  SaveFault,
  SavePartyLoadoutInput,
  SaveRecovery,
  Settings,
} from '../../meta';
import { startAutosave } from '../../platform';
import type { AutosaveOptions, SaveStore } from '../../platform';
import type { RunConfig, RunResult } from '../../sim';

import { setHonourPlace } from '../../meta/bossTrophies';
import { isRunActive, useRunStore } from './runStore';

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
  /** Why the save failed to load, or null if it didn't. */
  loadFault: LoadFault | null;
  /** No copy of the old save could be kept when last tried: it couldn't be read, or the copy failed. */
  noCopy: boolean;
  /** What can still be read of a save that failed to load, or null. */
  recovery: SaveRecovery<Profile> | null;
  /** A save that couldn't be loaded is kept aside and can be exported (`originalSave`). */
  hasOriginal: boolean;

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
  /** Applies a roster change from meta (ETH-068: keep, dismiss, close the notice). */
  editRoster(edit: (profile: Profile) => Profile): void;
  /** Changes some of the remembered Prepare choices (the profile's `prepare` slice), e.g. `{ dungeon }`. */
  updateRunChoices(changes: Partial<RunChoices>): void;
  /** Buys an upgrade node (meta `purchase`). Returns false, changing nothing, if it can't be bought. */
  purchase(nodeId: string): boolean;
  /** Pins an upgrade as the goal, or unpins with `null` (meta `pinGoal`, ETH-227). Returns false if it can't be one. */
  pinGoal(nodeId: string | null): boolean;
  setHonourPlace(place: number, monster: string | null): boolean;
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
  importSave(text: string, options?: ImportOptions): Promise<ChoiceResult>;
  /**
   * Erases all progress (Start over): a new profile, written at once. If the write fails the new
   * profile stays, `dirty`, for autosave to try again.
   */
  hardReset(options?: ChoiceOptions): Promise<ChoiceResult>;
  /**
   * Copies the stored save aside if replacing it would lose it: it failed to load, or is still
   * loading and can't be read. Every choice that replaces the profile does this itself first.
   */
  keepOriginal(options?: ChoiceOptions): Promise<ChoiceResult>;
  /** Loads what can be read (`recovery`): the damaged slices start fresh, and it is written at once. */
  recoverSave(options?: ChoiceOptions): Promise<ChoiceResult>;
  /** The kept copy of a save that couldn't be loaded, or `null` if there is none to get. */
  originalSave(): Promise<string | null>;
  /** Writes the profile now, and says whether that worked. */
  retrySave(): Promise<WriteResult>;
  /** The save exactly as stored, whether or not it can be read, or `null` if there is none to get. */
  storedSave(): Promise<string | null>;
}

export type WriteResult = { ok: true } | { ok: false; error: string };

/**
 * `unchanged` means nothing changed: the choice was refused, or there was nothing to do. `noCopy`
 * means no copy of the old save can be kept, so only `loseOldSave` can replace it.
 */
export type ChoiceResult = { ok: true } | { ok: false; error: string; unchanged?: true; noCopy?: true };

export interface ChoiceOptions {
  /** The player has confirmed that the old save is replaced even if no copy of it can be kept. */
  readonly loseOldSave?: boolean;
}

export interface ImportOptions extends ChoiceOptions {
  /** Called once the imported profile is in place, before it is written. */
  readonly onPlaced?: () => void;
}

export type LoadFault = SaveFault | 'unreadable';

/** The bound backend. Module state, like `simStore`'s host binding. */
let saveStore: SaveStore | null = null;
/** Bumped on every bind, so a load that finishes after an unbind is ignored. */
let binding = 0;
/** Bumped when the profile is replaced by another game's, or the store is: see `writeProfile`. */
let game = 0;
/** The stored text that failed to load; `null` if none did, or it couldn't be read at all. */
let failedText: string | null = null;
/** The text last copied aside, so it isn't written again. */
let copied: string | null = null;
/** Settles when the writes asked for so far have finished; `null` when none is going. */
let writing: Promise<void> | null = null;

const STORED_CHANGED =
  'The stored save has changed since the game started, so nothing was changed. Close the game and open it again to read it as it is now.';
const NOW_READS =
  'The stored save couldn’t be read when the game started, but it can now. Nothing was changed: close the game and open it again to load it.';

/** A choice refused because the stored save is no longer what failed to load. */
class Refused extends Error {}

class NoCopy extends Error {}

/**
 * Before a choice replaces the stored save: reads it again and copies aside what would be lost. Only
 * a save that failed to load is ever copied. Throws, having changed nothing, if the stored save is no
 * longer what failed to load, or if no copy can be kept and there is no `lose`.
 */
async function keepStored(store: SaveStore, lose: boolean): Promise<void> {
  const from = game;
  const loading = useProfileStore.getState().status === 'loading';
  const failed = failedText;
  // `noCopy` is about a save not yet replaced.
  const note = (noCopy: boolean) => {
    if (from === game && mayOverwriteUnread()) useProfileStore.setState({ noCopy });
  };
  let current: string | null;
  try {
    current = await store.load();
  } catch (error) {
    if (failed === null) {
      note(true);
      if (lose) return;
      throw new NoCopy(describe(error));
    }
    current = failed;
  }
  note(false);
  let text = current;
  if (failed !== null) {
    if (current !== null && current !== failed) throw new Refused(STORED_CHANGED);
    text = failed;
  } else if (current !== null && decodeSave(current).ok) {
    // Still loading: a save that reads fine never failed, so there is nothing to keep.
    if (loading) return;
    throw new Refused(NOW_READS);
  }
  if (text === null || text === copied || from !== game) return;
  try {
    await store.keepOriginal(text);
  } catch (error) {
    note(true);
    if (lose) return;
    throw new NoCopy(describe(error));
  }
  note(false);
  if (from === game) {
    copied = text;
    useProfileStore.setState({ hasOriginal: true });
  }
}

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

type Initial =
  | 'profile'
  | 'status'
  | 'error'
  | 'notes'
  | 'lastSavedAt'
  | 'dirty'
  | 'storeLabel'
  | 'loadFault'
  | 'noCopy'
  | 'recovery'
  | 'hasOriginal';

const INITIAL: Pick<ProfileStoreState, Initial> = {
  profile: newProfile(),
  status: 'detached',
  error: null,
  notes: [],
  lastSavedAt: null,
  dirty: false,
  storeLabel: null,
  loadFault: null,
  noCopy: false,
  recovery: null,
  hasOriginal: false,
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

  editRoster: (edit) => {
    const next = edit(get().profile);
    if (next !== get().profile) set({ profile: next, dirty: true });
  },

  updateRunChoices: (changes) => {
    const { party, ...rest } = changes;
    set((s) => {
      const profile = { ...s.profile, prepare: { ...s.profile.prepare, choices: { ...s.profile.prepare.choices, ...rest } } };
      // A named slot's build belongs to its adventurer (ETH-068).
      return { profile: party === undefined ? profile : storePartyChoice(profile, party), dirty: true };
    });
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

  setHonourPlace: (place, monster) => {
    if (isRunActive(useRunStore.getState())) return false;
    const current = get().profile;
    const profile = setHonourPlace(current, place, monster);
    if (profile === current) return false;
    set({ profile, dirty: true });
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

  importSave: async (text, options) => {
    const decoded = decodeSave(text);
    if (!decoded.ok) return { ok: false, error: decoded.error };
    if (mayOverwriteUnread()) {
      const kept = await get().keepOriginal(options);
      if (!kept.ok) return kept;
    }
    game++;
    set({ profile: decoded.profile, status: 'ready', error: null, notes: decoded.notes, dirty: true, ...LOADED });
    options?.onPlaced?.();
    await get().save();
    return { ok: true };
  },

  hardReset: async (options) => {
    // With a loaded save this stays synchronous up to the write.
    if (mayOverwriteUnread()) {
      const kept = await get().keepOriginal(options);
      if (!kept.ok) return kept;
    }
    game++;
    set({ profile: newProfile(), status: 'ready', error: null, notes: [], lastSavedAt: null, dirty: true, ...LOADED });
    return get().retrySave();
  },

  keepOriginal: async (options) => {
    const store = saveStore;
    if (!store || !mayOverwriteUnread()) return { ok: true };
    const from = game;
    const changed = { ok: false as const, error: 'The game changed meanwhile, so nothing was done.', unchanged: true as const };
    try {
      await keepStored(store, options?.loseOldSave === true);
      return from === game ? { ok: true } : changed;
    } catch (error) {
      if (from !== game) return changed;
      if (error instanceof NoCopy) {
        return { ok: false, error: `No copy of your old save can be kept, so nothing was changed: ${error.message}`, unchanged: true, noCopy: true };
      }
      return { ok: false, error: describe(error), unchanged: true };
    }
  },

  recoverSave: async (options) => {
    const nothing = { ok: false as const, error: 'There is nothing to load from the old save.', unchanged: true as const };
    if (get().status !== 'failed' || get().recovery === null) return nothing;
    const kept = await get().keepOriginal(options);
    if (!kept.ok) return kept;
    // Read again: another choice may have finished while the copy was being made.
    const { status, recovery } = get();
    if (status !== 'failed' || recovery === null) return nothing;
    game++;
    set({ profile: recovery.profile, status: 'ready', error: null, notes: recovery.notes, lastSavedAt: null, dirty: true, ...LOADED });
    return get().retrySave();
  },

  originalSave: async () => {
    try {
      return (await saveStore?.loadOriginal()) ?? null;
    } catch {
      return null;
    }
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

/** Clears what a failed load left behind, once another profile has replaced it. */
const LOADED = { loadFault: null, noCopy: false, recovery: null } as const;

/** True while the profile isn't the stored save's, so writing it could lose what is stored. */
function mayOverwriteUnread(): boolean {
  const { status } = useProfileStore.getState();
  return status === 'failed' || status === 'loading';
}

/** The store's current game generation; bumps whenever the profile is replaced by another game. */
export function saveGeneration(): number {
  return game;
}

/** The store's starting state, for tests. */
export function resetProfileStore(): void {
  saveStore = null;
  binding++;
  game++;
  writing = null;
  failedText = null;
  copied = null;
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
  failedText = null;
  copied = null;
  useProfileStore.setState({ status: 'loading', error: null, notes: [], storeLabel: store.label, ...LOADED, hasOriginal: false });

  void useProfileStore
    .getState()
    .originalSave()
    .then((text) => {
      if (token === binding && text !== null) useProfileStore.setState({ hasOriginal: true });
    });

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
        failedText = text;
        useProfileStore.setState({
          status: 'failed',
          error: `The save could not be loaded: ${decoded.error}`,
          loadFault: decoded.reason,
          recovery: decoded.recovery ?? null,
        });
      }
    },
    (error: unknown) => {
      if (token !== binding || useProfileStore.getState().status !== 'loading') return;
      useProfileStore.setState({ status: 'failed', error: `The save could not be read: ${describe(error)}`, loadFault: 'unreadable', noCopy: true });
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
