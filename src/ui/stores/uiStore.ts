/**
 * `uiStore` (docs/ARCHITECTURE.md §8): state that belongs to the screen rather than the run or the
 * profile: which adventurer is selected, which menu window is open, whether the side drawer is open,
 * the log's height and its filter, the map's camera mode and focus, and which highlight kinds
 * auto-pause the run. The log height, camera mode, auto-pause and decision prompt choices are remembered
 * between sessions in `localStorage`; they are per-machine conveniences, not part of the save.
 * (The auto-pause choices move to a profile settings slice once there is one.)
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { StateStorage } from 'zustand/middleware';
import type { Pos } from '../../core';
import type { EntityId, FloorId } from '../../sim';
import { isCameraMode } from '../map/camera';
import type { CameraMode } from '../map/camera';
import type { PaletteState, TargetingState } from '../input/targeting';

/** The windows the top bar's Menu opens over the run, in menu order (ETH-395). */
export const MENU_WINDOWS = ['town', 'codex', 'graveyard', 'stats', 'options'] as const;
export type MenuWindow = (typeof MENU_WINDOWS)[number];

/** The sections of a selected adventurer's details in the right panel. */
export const HERO_TABS = ['stats', 'gear', 'tactics'] as const;
export type HeroTab = (typeof HERO_TABS)[number];

/** Log filters: everything, highlights, or a single event category (ETH-222, CLAUDE.md §8). */
export const LOG_FILTERS = ['all', 'highlights', 'combat', 'loot', 'discovery', 'ai'] as const;
export type LogFilter = (typeof LOG_FILTERS)[number];

/** A tile the map centers on and marks, e.g. where a clicked highlight happened. */
export interface MapFocus {
  floor: FloorId;
  pos: Pos;
}

/**
 * How long a decision prompt pauses the run (ETH-226), in seconds: 0 shows it without pausing, and the
 * step past `max` waits until the player answers.
 */
export const PROMPT_WAIT = { default: 10, max: 20, untilAnswered: 21 } as const;

export function clampPromptWait(seconds: number): number {
  if (!Number.isFinite(seconds)) return PROMPT_WAIT.default;
  return Math.round(Math.min(Math.max(seconds, 0), PROMPT_WAIT.untilAnswered));
}

/** The log strip's height in CSS pixels: its default and the range dragging allows. */
export const LOG_HEIGHT = { default: 160, min: 80, max: 600 } as const;

export function clampLogHeight(height: number): number {
  if (!Number.isFinite(height)) return LOG_HEIGHT.default;
  return Math.round(Math.min(Math.max(height, LOG_HEIGHT.min), LOG_HEIGHT.max));
}

export interface UiStoreState {
  /** The selected adventurer, or `null`. The right panel shows their details and the map follows them. */
  selected: EntityId | null;
  /** Which section of the selected adventurer's details is showing, transient. */
  heroTab: HeroTab;
  /** At narrow widths the side panel is a drawer; this says whether it is open. */
  drawerOpen: boolean;
  /** At wide widths, whether the right side panel is collapsed to widen the dungeon map. */
  sidePanelCollapsed: boolean;
  /** Whether the bottom event log is collapsed to a single-line ticker. */
  logCollapsed: boolean;
  /** The menu window open over the screen (the Codex one opens from the Prepare screen too), transient. */
  openWindow: MenuWindow | null;
  /** Counts imports from the Save section, to rebuild the Prepare screen for each. */
  imports: number;
  /** The camp being built is to open on Options, after an import. */
  justImported: boolean;
  /** The import whose save is still being written, or null. */
  importWriting: number | null;
  /** The import whose outcome the Save section reports, or null. */
  importNotice: number | null;
  logHeight: number;
  logFilter: LogFilter;
  /** Optional adventurer filter for the log strip (ETH-222), transient. */
  logActor: EntityId | null;
  /** Whether the map follows the selected adventurer or fits the whole floor. */
  mapCamera: CameraMode;
  /**
   * A tile the map centers on (in follow mode) and marks, instead of following an adventurer.
   * Selecting an adventurer or changing the camera mode clears it.
   */
  mapFocus: MapFocus | null;
  /** The ids of the highlight kinds that pause the run when they happen. All off by default. */
  autoPause: readonly string[];
  /** The master switch (ETH-224): off, no kind pauses the run, but the ticked kinds are kept. On by default. */
  autoPauseEnabled: boolean;
  /** The label of the highlight kind that auto-paused the run, until it is resumed. */
  autoPaused: string | null;
  /** Active possessed targeting mode (ETH-206), transient (never persisted). */
  targeting: TargetingState | null;
  /** Active ability or flask palette chooser (ETH-206), transient (never persisted). */
  palette: PaletteState;
  /** Whether the keyboard shortcuts help modal is open (ETH-206), transient. */
  helpOpen: boolean;
  /** Brief feedback message when an action or shortcut cannot be used (ETH-206), transient. */
  actionNotice: string | null;
  /** How long a decision prompt pauses the run (`PROMPT_WAIT`, ETH-226). */
  promptWait: number;
  /** The prompt kinds set to “Let tactics decide” (ETH-226): they neither show nor pause. None by default. */
  promptsByTactics: readonly string[];
  setPromptWait(seconds: number): void;
  /** “Ask me” (true) or “Let tactics decide” for one prompt kind. */
  setPromptAsked(kind: string, asked: boolean): void;
  /** Whether floating combat callouts, rays, and pulses render on the map overlay (ETH-223). */
  mapVfx: boolean;
  /** Tiles temporarily highlighted from UI hover (e.g. Foes & Zones strip, ETH-223), transient. */
  mapHighlight: readonly Pos[] | null;
  /** Whether the Start over confirmation is open (ETH-399), transient. */
  startOverOpen: boolean;
  setStartOverOpen(open: boolean): void;
  /** The adventurer the Dismiss confirmation is asking about (ETH-068), transient. */
  dismissing: string | null;
  setDismissing(id: string | null): void;
  /** Closes and clears everything that belonged to the game being deleted; remembered settings stay. */
  resetForNewGame(): void;
  select(id: EntityId | null): void;
  setHeroTab(tab: HeroTab): void;
  setDrawerOpen(open: boolean): void;
  setSidePanelCollapsed(collapsed: boolean): void;
  setLogCollapsed(collapsed: boolean): void;
  setOpenWindow(window: MenuWindow | null): void;
  /** An import from the Save section replaced the game (ETH-309): the camp is built afresh, on Options. */
  imported(): void;
  /** Import `id`'s write has finished, however it went. */
  importSettled(id: number | null): void;
  /** The Save section that was to report import `id` has gone, so its outcome is not said. */
  dropImportNotice(id: number): void;
  /** The Save section has said so. */
  seenImport(): void;
  setLogHeight(height: number): void;
  setMapCamera(mode: CameraMode): void;
  setLogFilter(filter: LogFilter): void;
  setLogActor(actor: EntityId | null): void;
  focusMap(focus: MapFocus | null): void;
  /** Turns auto-pause on or off for one highlight kind. */
  setAutoPause(kind: string, on: boolean): void;
  /** Turns auto-pause as a whole on or off without touching the chosen kinds. */
  setAutoPauseEnabled(on: boolean): void;
  noteAutoPause(label: string | null): void;
  startTargeting(targeting: TargetingState): void;
  moveTargetCursor(cursor: Pos): void;
  cancelTargeting(): void;
  openPalette(palette: Exclude<PaletteState, null>): void;
  closePalette(): void;
  setHelpOpen(open: boolean): void;
  setActionNotice(notice: string | null): void;
  setMapVfx(on: boolean): void;
  setMapHighlight(tiles: readonly Pos[] | null): void;
}

/**
 * The adventurer to select when cycling by `step` (1 next, -1 previous) through `party`, in party
 * order: the nearest living member after (or before) `selected`, wrapping around and skipping the
 * dead. With nothing selected, or a selection no longer in the party, next picks the first living
 * member and previous the last. With nobody alive the selection is left as it is.
 */
export function cycleSelection(
  party: readonly { id: EntityId; alive: boolean }[],
  selected: EntityId | null,
  step: 1 | -1,
): EntityId | null {
  const n = party.length;
  const at = party.findIndex((m) => m.id === selected);
  // Without a selection, start just outside the list so the first step lands on an end.
  const from = at === -1 ? (step === 1 ? -1 : n) : at;
  for (let k = 1; k <= n; k++) {
    const member = party[(((from + k * step) % n) + n) % n];
    if (member?.alive) return member.id;
  }
  return selected;
}

/** The fields saved to `localStorage`. */
type Remembered = Pick<
  UiStoreState,
  'logHeight' | 'logCollapsed' | 'sidePanelCollapsed' | 'mapCamera' | 'autoPause' | 'autoPauseEnabled' | 'mapVfx' | 'promptWait' | 'promptsByTactics'
>;

export const UI_STORAGE_KEY = 'ethuathia.ui';

/**
 * `localStorage` that never throws. It can be missing (tests, private windows) or refuse writes
 * (quota, blocked site data); the UI then simply forgets between sessions.
 */
const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return globalThis.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      globalThis.localStorage.setItem(name, value);
    } catch {
      // Not remembered this time.
    }
  },
  removeItem: (name) => {
    try {
      globalThis.localStorage.removeItem(name);
    } catch {
      // Nothing to remove.
    }
  },
};

/** Takes only valid remembered values, so a hand-edited or old entry can't break the screen. */
function readRemembered(saved: unknown): Partial<Remembered> {
  if (typeof saved !== 'object' || saved === null) return {};
  // Entries saved before ETH-395 also hold the open side tab; there are no tabs now, so it is ignored.
  const { logHeight, logCollapsed, sidePanelCollapsed, mapCamera, autoPause, autoPauseEnabled, mapVfx, promptWait, promptsByTactics } = saved as Record<string, unknown>;
  const out: Partial<Remembered> = {};
  if (typeof logHeight === 'number') out.logHeight = clampLogHeight(logHeight);
  if (typeof logCollapsed === 'boolean') out.logCollapsed = logCollapsed;
  if (typeof sidePanelCollapsed === 'boolean') out.sidePanelCollapsed = sidePanelCollapsed;
  if (isCameraMode(mapCamera)) out.mapCamera = mapCamera;
  // Unknown kind ids are kept: they may belong to a kind a later version adds back.
  if (Array.isArray(autoPause)) out.autoPause = [...new Set(autoPause.filter((k) => typeof k === 'string'))];
  if (typeof autoPauseEnabled === 'boolean') out.autoPauseEnabled = autoPauseEnabled;
  if (typeof mapVfx === 'boolean') out.mapVfx = mapVfx;
  if (typeof promptWait === 'number') out.promptWait = clampPromptWait(promptWait);
  if (Array.isArray(promptsByTactics)) out.promptsByTactics = [...new Set(promptsByTactics.filter((k) => typeof k === 'string'))];
  return out;
}

export const useUiStore = create<UiStoreState>()(
  persist(
    (set) => ({
      selected: null,
      heroTab: 'stats',
      drawerOpen: false,
      sidePanelCollapsed: false,
      logCollapsed: false,
      openWindow: null,
      imports: 0,
      justImported: false,
      importWriting: null,
      importNotice: null,
      logHeight: LOG_HEIGHT.default,
      logFilter: 'all',
      logActor: null,
      mapCamera: 'follow',
      mapFocus: null,
      autoPause: [],
      autoPauseEnabled: true,
      autoPaused: null,
      targeting: null,
      palette: null,
      helpOpen: false,
      actionNotice: null,
      mapVfx: true,
      promptWait: PROMPT_WAIT.default,
      promptsByTactics: [],
      mapHighlight: null,
      startOverOpen: false,
      setStartOverOpen: (startOverOpen) => set({ startOverOpen }),
      dismissing: null,
      setDismissing: (dismissing) => set({ dismissing }),
      resetForNewGame: () =>
        set({
          selected: null,
          dismissing: null,
          heroTab: 'stats',
          drawerOpen: false,
          openWindow: null,
          justImported: false,
          importWriting: null,
          importNotice: null,
          logFilter: 'all',
          logActor: null,
          mapFocus: null,
          autoPaused: null,
          targeting: null,
          palette: null,
          helpOpen: false,
          actionNotice: null,
          mapHighlight: null,
        }),
      select: (selected) => set({ selected, mapFocus: null }),
      setHeroTab: (heroTab) => set({ heroTab }),
      setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
      setSidePanelCollapsed: (sidePanelCollapsed) => set({ sidePanelCollapsed }),
      setLogCollapsed: (logCollapsed) => set({ logCollapsed }),
      setOpenWindow: (openWindow) => set({ openWindow }),
      imported: () => set((s) => ({ imports: s.imports + 1, justImported: true, importWriting: s.imports + 1, importNotice: s.imports + 1 })),
      importSettled: (id) => set((s) => (s.importWriting === id ? { importWriting: null } : {})),
      dropImportNotice: (id) => set((s) => (s.importNotice === id ? { importNotice: null } : {})),
      seenImport: () => set({ justImported: false }),
      setLogHeight: (height) => set({ logHeight: clampLogHeight(height) }),
      setMapCamera: (mapCamera) => set({ mapCamera, mapFocus: null }),
      setLogFilter: (logFilter) => set({ logFilter }),
      setLogActor: (logActor) => set({ logActor }),
      focusMap: (mapFocus) => set({ mapFocus }),
      noteAutoPause: (autoPaused) => set({ autoPaused }),
      setAutoPauseEnabled: (autoPauseEnabled) => set((state) => (state.autoPauseEnabled === autoPauseEnabled ? state : { autoPauseEnabled })),
      setAutoPause: (kind, on) =>
        set((state) => {
          const has = state.autoPause.includes(kind);
          if (has === on) return state;
          return { autoPause: on ? [...state.autoPause, kind] : state.autoPause.filter((k) => k !== kind) };
        }),
      setPromptWait: (seconds) => set({ promptWait: clampPromptWait(seconds) }),
      setPromptAsked: (kind, asked) =>
        set((state) => {
          if (state.promptsByTactics.includes(kind) !== asked) return state;
          return { promptsByTactics: asked ? state.promptsByTactics.filter((k) => k !== kind) : [...state.promptsByTactics, kind] };
        }),
      startTargeting: (targeting) => set({ targeting, palette: null, actionNotice: null }),
      moveTargetCursor: (cursor) =>
        set((state) =>
          state.targeting === null
            ? state
            : state.targeting.cursor.x === cursor.x && state.targeting.cursor.y === cursor.y
              ? state
              : { targeting: { ...state.targeting, cursor } },
        ),
      // The notice is feedback for the picker's last try ("No enemy on this tile"): it goes with the picker.
      cancelTargeting: () =>
        set((state) => (state.targeting === null && state.actionNotice === null ? state : { targeting: null, actionNotice: null })),
      openPalette: (palette) => set({ palette, targeting: null, actionNotice: null }),
      closePalette: () => set({ palette: null }),
      setHelpOpen: (helpOpen) => set({ helpOpen }),
      setActionNotice: (actionNotice) => set({ actionNotice }),
      setMapVfx: (mapVfx) => set({ mapVfx }),
      setMapHighlight: (mapHighlight) => set({ mapHighlight }),
    }),
    {
      name: UI_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state): Remembered => ({
        logHeight: state.logHeight,
        logCollapsed: state.logCollapsed,
        sidePanelCollapsed: state.sidePanelCollapsed,
        mapCamera: state.mapCamera,
        autoPause: state.autoPause,
        autoPauseEnabled: state.autoPauseEnabled,
        mapVfx: state.mapVfx,
        promptWait: state.promptWait,
        promptsByTactics: state.promptsByTactics,
      }),
      merge: (saved, current) => ({ ...current, ...readRemembered(saved) }),
    },
  ),
);
