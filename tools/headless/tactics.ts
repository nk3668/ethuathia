/**
 * Fielding tactics in a headless run (ETH-165): turns the tactics flags into each party member's
 * picks. Each member starts from their class's default build (or the neutral picks with
 * `--tactics none`), then a loadout's slot for them, then the per-axis flags, each over the last.
 *
 * Tactics named here need not be unlocked in the Library, so a sweep can measure any option alone.
 * A loadout goes through `applyPartyLoadout`, the Prepare screen's own path, so the harness plays
 * what a player would get; options it skips are returned for the report to print.
 */
import { CLASSES, classTactics, LOADOUTS, NEUTRAL_PICKS, picksProblems } from '../../src/content';
import type { AdventurerPicks } from '../../src/content';
import { applyPartyLoadout, formatSkippedOptions, habitSlotsOf } from '../../src/meta';
import type { Profile, SkippedOption } from '../../src/meta';
import type { AdventurerConfig, RunConfig } from '../../src/sim';

/** What `--tactics` picks: the plain baseline AI, or each class's default build. */
export type TacticsMode = 'none' | 'defaults';

/** The tactics half of `HeadlessOptions`. */
export interface TacticsOptions {
  /** `none`: every adventurer plays the neutral picks, no habits. Default `defaults`: each class's own build. */
  tactics?: TacticsMode;
  /** The party stance and formation every adventurer starts with, over a loadout's. */
  stance?: string;
  formation?: string;
  /** Per-axis picks for every adventurer, over a loadout's and the class's. */
  role?: string;
  range?: string;
  focus?: string;
  /** The habits every adventurer carries (at most `habitSlots`). */
  habits?: readonly string[];
  /** Habit slots for the run, 1 to `MAX_HABITS`. Default: the profile's (1 to start). */
  habitSlots?: number;
  /** A shipped loadout id: its stance, formation and slot *i* for party member *i*. */
  loadout?: string;
}

/** The tactics half of a run config, and what a loadout skipped. */
export interface TacticsSetup {
  party: AdventurerConfig[];
  tactics?: NonNullable<RunConfig['tactics']>;
  habitSlots?: number;
  skipped: SkippedOption[];
}

/** The habit slots a run has: `--habit-slots`, else the profile's. */
export function runHabitSlots(options: TacticsOptions, profile: Profile): number {
  return options.habitSlots ?? habitSlotsOf(profile);
}

/** Whether any tactics option is set, so a plain run stays untouched. */
export function hasTactics(options: TacticsOptions): boolean {
  return (
    options.tactics === 'none' ||
    [options.stance, options.formation, options.role, options.range, options.focus, options.habitSlots, options.loadout].some((v) => v !== undefined) ||
    options.habits !== undefined
  );
}

/** Applies `options` to `party`. Throws, naming the adventurer, when a member's picks can't be played. */
export function setupTactics(party: readonly AdventurerConfig[], options: TacticsOptions, profile: Profile): TacticsSetup {
  const slots = runHabitSlots(options, profile);
  const loadout = options.loadout === undefined ? undefined : LOADOUTS.get(options.loadout);
  const applied = loadout === undefined ? undefined : applyPartyLoadout(profile, loadout, { slotCount: party.length, habitSlots: slots });
  const none = options.tactics === 'none';
  const flags: Partial<AdventurerPicks> = {
    ...(options.role === undefined ? {} : { role: options.role }),
    ...(options.range === undefined ? {} : { range: options.range }),
    ...(options.focus === undefined ? {} : { focus: options.focus }),
    ...(options.habits === undefined ? {} : { habits: [...options.habits] }),
  };

  const members = party.map((member, i): AdventurerConfig => {
    const slot = applied?.slots[i];
    const slotPicks: Partial<AdventurerPicks> = slot?.applied === true ? slot.picks : {};
    if (!none && Object.keys(slotPicks).length === 0 && Object.keys(flags).length === 0) return { ...member };
    const base = none || !CLASSES.has(member.classId) ? NEUTRAL_PICKS : classTactics(CLASSES.get(member.classId));
    const own: Partial<AdventurerPicks> = none ? {} : (member.tactics ?? {});
    const picks: AdventurerPicks = {
      role: flags.role ?? slotPicks.role ?? own.role ?? base.role,
      range: flags.range ?? slotPicks.range ?? own.range ?? base.range,
      focus: flags.focus ?? slotPicks.focus ?? own.focus ?? base.focus,
      habits: [...(flags.habits ?? slotPicks.habits ?? own.habits ?? base.habits)],
    };
    const problems = picksProblems(picks, undefined, slots);
    if (problems.length > 0) throw new Error(`${member.name}'s tactics can't be played: ${problems.join('; ')}`);
    // Without --tactics none or a loadout, store only what was overridden: `RunConfig` is hashed, so
    // a full pick set would make `--compare` show a diff against a run that stores `{ role }` alone.
    const sparse = !none && Object.keys(slotPicks).length === 0;
    return { ...member, tactics: sparse ? { ...own, ...flags } : picks };
  });

  const stance = options.stance ?? applied?.stance;
  const formation = options.formation ?? applied?.formation;
  return {
    party: members,
    ...(stance === undefined && formation === undefined
      ? {}
      : { tactics: { ...(stance === undefined ? {} : { stance }), ...(formation === undefined ? {} : { formation }) } }),
    ...(options.habitSlots === undefined ? {} : { habitSlots: options.habitSlots }),
    skipped: applied?.skipped === undefined ? [] : [...applied.skipped],
  };
}

/** The line printed above the report when a loadout had options skipped, or `null` when it applied whole. */
/** `named` is false when the party varies per seed (`--recruits`): the note then says "Slot 2" rather than a name. */
export function loadoutNote(options: TacticsOptions, party: readonly AdventurerConfig[], profile: Profile, named = true): string | null {
  if (options.loadout === undefined) return null;
  const { skipped } = setupTactics(party, options, profile);
  if (skipped.length === 0) return null;
  return `Loadout ${options.loadout} skipped options: ${formatSkippedOptions(skipped, named ? party.map((m) => m.name) : undefined)}`;
}
