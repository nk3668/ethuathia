/**
 * Stance parameters (ETH-071): the numbers a party stance replaces in the baseline. Each reads the
 * actor's picked stance (`AiPart.tactics.stance`) and returns the baseline's own constant when the
 * stance has no such key, an actor has no picks (a monster, a hand-built actor) or the stance is
 * Steady. No imports from the rest of the sim, so combat, floors and items can all read them.
 */
import { DEFAULT_FORMATION, NEUTRAL_CLOSE, NEUTRAL_LEASH, TACTICS } from '../../content';
import type { StanceParamKey } from '../../content';
import { BASELINE_FLEE_PERCENT, FLEE_RELEASE_PERCENT } from '../combat/fleeConfig';
import { CAUTIOUS_FLEE_BELOW, CAUTIOUS_FLEE_RELEASE, RECKLESS_FLEE_BELOW, RECKLESS_FLEE_RELEASE } from '../../content/stances';
import type { AiActor, TacticPicks } from './types';

/** The stance parameter `key` for `actor`, or `fallback` when its stance doesn't set it. */
export function stanceParamOf(actor: AiActor, key: StanceParamKey, fallback: number): number {
  return stanceParamOfPicks(actor.ai.tactics, key, fallback);
}

/** `stanceParamOf` for a set of picks (or none), so the harness can read it without an entity. */
function stanceParamOfPicks(picks: TacticPicks | undefined, key: StanceParamKey, fallback: number): number {
  if (picks === undefined || !TACTICS.has(picks.stance)) return fallback;
  const value = TACTICS.get(picks.stance).params?.[key];
  return typeof value === 'number' ? value : fallback;
}

/** The id of `actor`'s picked stance (or `''` when it has none), for a trace that names it. */
export function stanceOf(actor: AiActor): string {
  return actor.ai.tactics?.stance ?? '';
}

/** The leash and close distance (tiles) in force for an actor's party cohesion, and the formation it comes from. */
export interface PartyCohesion {
  readonly leash: number;
  readonly close: number;
  /** The formation option's id and name, for the trace. */
  readonly formation: { readonly id: string; readonly name: string };
}

/**
 * How far `actor` may stray from the party's lead (ETH-151): its picked formation's `leash` and
 * `close`, scaled by its stance's `leashPercent` (100 when the stance has none). An actor with no
 * picks (a monster, a hand-built actor) gets the default formation, Spread out. Exported so
 * other rules (the Scout, ETH-193) can range by the same numbers.
 */
export function partyCohesionOf(actor: AiActor): PartyCohesion {
  return cohesionOfPicks(actor.ai.tactics);
}

/** `partyCohesionOf` for a set of picks (or none): the same numbers, read without an entity (the balance harness). */
export function cohesionOfPicks(picks: TacticPicks | undefined): PartyCohesion {
  const picked = picks !== undefined && TACTICS.has(picks.formation) ? TACTICS.get(picks.formation) : undefined;
  const formation = picked?.axis === 'formation' ? picked : TACTICS.get(DEFAULT_FORMATION);
  const { id, name } = formation;
  const leashBase = formation.params?.leash;
  const closeBase = formation.params?.close;
  const base = { leash: typeof leashBase === 'number' ? leashBase : NEUTRAL_LEASH, close: typeof closeBase === 'number' ? closeBase : NEUTRAL_CLOSE };
  const percent = stanceParamOfPicks(picks, 'leashPercent', 100);
  if (percent === 100) return { ...base, formation: { id, name } };
  const leash = Math.max(2, Math.round((base.leash * percent) / 100));
  const close = Math.max(2, Math.min(leash, Math.round((base.close * percent) / 100)));
  return { leash, close, formation: { id, name } };
}

/** The HP percent below which `actor` starts to flee (the baseline's, unless its stance says otherwise). */
export function fleeBelowOf(actor: AiActor): number {
  return stanceParamOf(actor, 'fleeBelow', BASELINE_FLEE_PERCENT);
}

/** The level fleeing starts at, as Codex text: the baseline's, and the stances that set their own. */
export const FLEE_BELOW_TEXT = `${BASELINE_FLEE_PERCENT}% (Cautious ${CAUTIOUS_FLEE_BELOW}%, Reckless ${RECKLESS_FLEE_BELOW}%)`;

/** The release level as Codex text: the baseline's, and the stances that set their own. */
export const FLEE_RELEASE_TEXT = `${FLEE_RELEASE_PERCENT}% (Cautious ${CAUTIOUS_FLEE_RELEASE}%, Reckless ${RECKLESS_FLEE_RELEASE}%)`;

/** The HP percent at which `actor` stops fleeing. */
export function fleeReleaseOf(actor: AiActor): number {
  return stanceParamOf(actor, 'fleeRelease', FLEE_RELEASE_PERCENT);
}
