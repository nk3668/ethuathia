/**
 * Bosses and rally foes (ETH-238). A boss is a unique with the `boss` flag on its def (the three stratum mini-bosses);
 * an elite is a monster that carries at least one template (ETH-117, the way ETH-052 builds them). The Rally on bosses
 * formation (`rally.ts`) gathers the party before taking either on, and `cond.tough_foe_sighted` reads the boss flag first.
 *
 * `isRallyFoe` is the one place that says which foes the party rallies on, so a later tier rule for elites
 * (ETH-052's elite tier) is a change to `isElite` alone.
 */
import { MONSTERS } from '../../content';
import type { Entity } from '../state';
import { templatesOf } from './overlay';

/** True for a monster whose def carries the boss flag: a stratum's mini-boss. */
export function isBoss(foe: Entity): boolean {
  return foe.actor !== undefined && MONSTERS.has(foe.def) && MONSTERS.get(foe.def).boss === true;
}

/** True for an elite: a monster marked with at least one template. Refine here when elites get tiers (ETH-052). */
export function isElite(foe: Entity): boolean {
  return foe.actor !== undefined && MONSTERS.has(foe.def) && templatesOf(foe).length > 0;
}

/** True for a foe the party rallies on before engaging: a boss or an elite. */
export function isRallyFoe(foe: Entity): boolean {
  return isBoss(foe) || isElite(foe);
}
