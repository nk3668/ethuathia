/**
 * Bosses and rally foes (ETH-238). A boss is a unique with the `boss` flag on its def (the stratum mini-bosses and the slay contracts' foes, ETH-026);
 * an elite is a non-boss monster with an elite tier of 1 or more (ETH-052: the loot tier its non-Omen templates earn).
 * The Rally on bosses formation (`rally.ts`) gathers the party before taking on a boss or a tier 2+ elite, and
 * `cond.tough_foe_sighted` reads the boss flag first.
 *
 * `isRallyFoe` is the one place that says which foes the party rallies on.
 */
import { MONSTERS } from '../../content';
import type { Entity } from '../state';
import { eliteTier } from './elite';
import { isCompanion } from './companionParts';

/** The lowest elite tier the party rallies on: a tier 1 elite is a fight like any other. */
export const RALLY_MIN_ELITE_TIER = 2;

/** True for a monster def that carries the boss flag: a stratum's mini-boss or a slay contract's foe. */
export function isBossDef(defId: string): boolean {
  return MONSTERS.has(defId) && MONSTERS.get(defId).boss === true;
}

/** True for a monster whose def carries the boss flag. */
export function isBoss(foe: Entity): boolean {
  return foe.actor !== undefined && !isCompanion(foe) && isBossDef(foe.def);
}

/** True for an elite: a non-boss monster with an elite tier of 1 or more (ETH-052). */
export function isElite(foe: Entity): boolean {
  return foe.actor !== undefined && !isCompanion(foe) && MONSTERS.has(foe.def) && !isBoss(foe) && eliteTier(foe) > 0;
}

/** True for a foe the party rallies on before engaging: a boss or a tier 2+ elite. */
export function isRallyFoe(foe: Entity): boolean {
  return isBoss(foe) || (isElite(foe) && eliteTier(foe) >= RALLY_MIN_ELITE_TIER);
}
