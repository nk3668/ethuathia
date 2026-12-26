/**
 * Tactics on the Prepare side (ETH-196, CLAUDE.md §5.2): what the player may pick for a run and
 * what a stored pick turns into when the profile no longer allows it.
 *
 * An option is locked when some upgrade node unlocks it (`isAvailable`, the same rule as classes
 * and races) and that node isn't owned. The Library (ETH-163) locks options by granting
 * `{ kind: 'unlock', id: 'tactic.*' }`; until then nothing is locked.
 */
import { tacticFitProblem, TACTICS } from '../../content';
import type { AdventurerPicks, TacticAxis, TacticDef, TacticWielder } from '../../content';
import type { Profile } from '../profile';
import { isAvailable } from './available';
import { habitSlotsOf } from './habits';

/** The adventurer-pick axes, as the keys of `AdventurerPicks`. */
export const SINGLE_PICK_AXES = ['role', 'range', 'focus'] as const;

/** True if the profile may pick option `id`: it exists and no unowned node unlocks it. */
export function isTacticAvailable(profile: Profile, id: string): boolean {
  return TACTICS.has(id) && isAvailable(profile, id);
}

/** A stored party pick on the requested axis, if the profile can still play it. */
export function playablePartyTactic(profile: Profile, axis: 'stance' | 'formation', id: string | undefined): string | undefined {
  return id !== undefined && isTacticAvailable(profile, id) && TACTICS.get(id).axis === axis ? id : undefined;
}

/** The options on `axis` the profile may pick, in registration order. */
export function availableTactics(profile: Profile, axis: TacticAxis): TacticDef[] {
  return TACTICS.all().filter((def) => def.axis === axis && isTacticAvailable(profile, def.id));
}

/**
 * `picks` cut down to what the profile can play, so a stored pick never fails a run start: an
 * option on the wrong axis, unknown or locked is dropped (the class's default applies in its
 * place), habits are kept in order while they are playable, free of exclusive pairs and within
 * the profile's habit slots. Returns `undefined` when nothing is left, so a config with no picks
 * stays exactly as it was. With `who` (the adventurer's class and talents, ETH-038), an option they can't
 * take (class-only, or gated by a talent they lack) is dropped the same way.
 */
export function playablePicks(
  profile: Profile,
  picks: Partial<AdventurerPicks> | undefined,
  who?: TacticWielder,
): Partial<AdventurerPicks> | undefined {
  const fits = (id: string) => who === undefined || tacticFitProblem(TACTICS.get(id), who) === null;
  if (picks === undefined) return undefined;
  const out: { role?: string; range?: string; focus?: string; habits?: string[] } = {};
  for (const axis of SINGLE_PICK_AXES) {
    const id = picks[axis];
    if (id !== undefined && TACTICS.has(id) && TACTICS.get(id).axis === axis && isTacticAvailable(profile, id) && fits(id)) out[axis] = id;
  }
  if (picks.habits !== undefined) {
    const slots = habitSlotsOf(profile);
    const habits: string[] = [];
    for (const id of picks.habits) {
      if (habits.length >= slots || habits.includes(id)) continue;
      if (!TACTICS.has(id) || TACTICS.get(id).axis !== 'habit' || !isTacticAvailable(profile, id) || !fits(id)) continue;
      if ((TACTICS.get(id).exclusiveWith ?? []).some((other) => habits.includes(other))) continue;
      habits.push(id);
    }
    // An empty list the player chose stays empty (no habits); a list that filtered down to nothing is dropped, so the class default applies.
    if (habits.length > 0 || picks.habits.length === 0) out.habits = habits;
  }
  return Object.keys(out).length === 0 ? undefined : out;
}
