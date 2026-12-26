/**
 * How a content kind shows in the Codex and in `Explain` tooltips (docs/ARCHITECTURE.md §8.5).
 *
 * Each kind has one renderer file in `renderers/`, whose default export is a `defineCodexRenderer`
 * result. `registry.ts` picks every file there up on its own, so a new kind (or a richer view of
 * one) is one file and no edit to the Codex tab.
 */
import type { Glyph } from '../../content';
import type { Def, Registry } from '../../core';
import type { Profile } from '../../meta';
import type { CodexDiscoveries, CodexMark } from '../../sim';
import type { ReactNode } from 'react';

/** One labeled value in an entry's stat table, e.g. `{ label: 'HP', value: 18 }`. */
export interface CodexField {
  readonly label: string;
  readonly value: ReactNode;
  /** What the value means, shown as the row's tooltip. */
  readonly hint?: string;
  /** Also shown in `Explain` tooltips. Keep it to the two or three fields that matter most. */
  readonly key?: boolean;
  /** Minimum kills of this entry required before the Codex or `Explain` reveals this row (ETH-091). */
  readonly minKills?: number;
}

/** One kill-count threshold for tiered entries such as monsters (ETH-091). */
export interface CodexKillTier {
  readonly kills: number;
  readonly label: string;
}

export interface CodexRenderer<T extends Def = Def> {
  /** The kind's registry. Its `kind` (`monster`) is the section's id. */
  readonly registry: Registry<T>;
  /** The section title, plural: `Monsters`. */
  readonly label: string;
  /** Where the section sits in the Codex: lower first. */
  readonly order: number;
  /** Fallback hint on an undiscovered entry when the def has none of its own. */
  readonly hint?: string;
  /** Every entry counts as discovered (terrain, which anyone sees on the first step). */
  readonly alwaysKnown?: boolean;
  /** List only entries the party has met: no locked rows or totals, so the entry order can't leak (strata, ETH-229). */
  readonly discoveredOnly?: boolean;
  /** Left out of the Codex (but still shown by `Explain`). */
  readonly hidden?: boolean;
  /**
   * False keeps an entry out of the Codex list for this profile, such as a dungeon still behind a milestone (ETH-295).
   * `discovered` is the banked discoveries with the current run's, for a rule that must not wait for the run to be banked.
   */
  visible?(def: T, profile: Profile, discovered: CodexDiscoveries): boolean;
  /** Kill-count tiers for kinds that reveal more as the player slays more of them (ETH-091). */
  killTiers?(def: T): readonly CodexKillTier[];
  /** A short note and tooltip shown beside the tier summary, such as "Rare: reveals faster" (ETH-150). */
  tierNote?(def: T): { readonly text: string; readonly hint: string } | undefined;
  /** Kills required before the entry's full `description` lore replaces its `hint` (ETH-091). */
  loreKills?(def: T): number;
  /** Marks the entry gets from other entries' marks, for one with no events of its own or found before they existed (a family from its monsters, ETH-042). */
  derivedMarks?(def: T, discovered: CodexDiscoveries): readonly CodexMark[];
  /** The entry's look. Defaults to the def's own `glyph` field, if it has one. */
  glyph?(def: T): Glyph | undefined;
  /** The subheading the entry is listed under, e.g. a monster's family. */
  group?(def: T): string | undefined;
  /** The entry's stat table, in order. `profile` is for a value that depends on what the player has opened; without one, assume nothing is. */
  fields?(def: T, profile?: Profile): readonly CodexField[];
}

/**
 * Declares a kind's renderer, typed by its registry so `fields` and `group` see the real def
 * type. Make it the default export of a file in `ui/codex/renderers/`.
 */
export function defineCodexRenderer<T extends Def>(renderer: CodexRenderer<T>): CodexRenderer {
  return renderer as unknown as CodexRenderer;
}
