/**
 * Prepare screen panels (ETH-064, ETH-384, docs/VISUAL-DESIGN.md §6.1). Each panel is one `.ts`
 * file in `panels/` whose default export is a `definePreparePanel` result (its component lives in
 * `components/`, so fast refresh keeps working); `registry.ts` picks every file up on its own.
 * A later feature (contracts, bounties, Omens, the patron) adds its panel and component with no
 * edit to the screen, next to its choice section in `src/meta/prepare/`.
 */
import type { ComponentType, Dispatch, SetStateAction } from 'react';
import type { AdventurerBuildId, Profile, RunChoiceKey, RunChoices } from '../../meta';

/** Top-level tabs of the Prepare Expedition Hub (ETH-384). */
export type PrepareHubTab = 'embark' | 'builds' | 'town' | 'stats' | 'roster' | 'graveyard' | 'options';

/** Tabs that render registered `PREPARE_PANELS`. */
export type PreparePanelTab = 'embark' | 'builds';

/** Columns shown on the Embark tab. */
export const EMBARK_COLUMNS = [
  { id: 'party', label: 'Party' },
  { id: 'risk', label: 'Where & how hard' },
] as const;

/** Columns shown on the Builds tab. */
export const BUILDS_COLUMNS = [
  { id: 'loadout', label: 'Loadout & tactics' },
  { id: 'talents', label: 'Talents' },
] as const;

/** All Prepare panel columns, in decision order. */
export const PREPARE_COLUMNS = [
  { id: 'party', label: 'Party' },
  { id: 'loadout', label: 'Loadout & tactics' },
  { id: 'talents', label: 'Talents' },
  { id: 'risk', label: 'Where & how hard' },
] as const;

export type PrepareColumn = (typeof PREPARE_COLUMNS)[number]['id'];

export type PrepareBuildLinks = ReadonlyMap<number, { readonly buildId: AdventurerBuildId; readonly classId: string }>;

export interface PreparePanelProps {
  readonly profile: Profile;
  /** The remembered choices, every section filled in. */
  readonly choices: RunChoices;
  readonly linkedBuilds: PrepareBuildLinks;
  readonly setLinkedBuilds: Dispatch<SetStateAction<PrepareBuildLinks>>;
  unlinkBuildSlot(slot: number): void;
  /** Replaces one section's choice; the profile remembers it for the next run and auto-restart. */
  update<K extends RunChoiceKey>(key: K, value: RunChoices[K]): void;
  /** Active party slot for synced editors (e.g. `TalentsPanel` and `TacticsPanel`). */
  readonly activeSlot?: number;
  readonly onSelectSlot?: (slot: number) => void;
  /** When true, slot editors render only `activeSlot` (shared Builds slot switcher owns navigation). */
  readonly singleSlot?: boolean;
  /** Switches to another Expedition Hub tab, optionally focusing a party slot. */
  readonly onOpenTab?: (tab: PrepareHubTab, slot?: number) => void;
}

export interface PreparePanelDef {
  /** Unique; also the panel's test id (`prepare-<id>`). */
  readonly id: string;
  /** The panel heading. */
  readonly title: string;
  /** Hub tab that displays this panel. Defaults to `'embark'`. */
  readonly tab?: PreparePanelTab;
  readonly column: PrepareColumn;
  /** Order within the column: lower first. */
  readonly order: number;
  readonly Component: ComponentType<PreparePanelProps>;
  /** Leave the panel out for this profile (e.g. Omens before any is unlocked). Default: shown. */
  shown?(profile: Profile, choices?: RunChoices): boolean;
}

/** Declares a panel. Make it the default export of a `.ts` file in `ui/prepare/panels/`. */
export function definePreparePanel(def: PreparePanelDef): PreparePanelDef {
  return def;
}
