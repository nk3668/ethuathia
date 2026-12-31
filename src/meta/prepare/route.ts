/**
 * The route section (ETH-298): what the party takes at a fork. It is one pick for every dungeon, shown
 * once the party has read a sign in any run (`routeSettingFor`), and remembered like the others, so
 * auto-restart and Rematch keep it.
 */
import { z } from 'zod';
import { DEFAULT_ROUTE_PREFERENCE, isRoutePreference, ROUTE_TYPES } from '../../content';
import type { DungeonDef, RoutePreference, RouteTypeDef } from '../../content';
import type { Profile } from '../profile';
import { defineRunChoice } from './choice';

export interface RouteChoice {
  readonly preference: RoutePreference;
}

/** What Prepare can offer to favor: the route types found so far, and whether some are still unknown. */
export interface RouteSetting {
  readonly types: readonly RouteTypeDef[];
  readonly missing: boolean;
}

/** The route setting for `dungeon`, or `null`: no fork there, or no sign has been read yet. */
export function routeSettingFor(profile: Profile, dungeon: DungeonDef): RouteSetting | null {
  if (!(dungeon.strata ?? []).some((s) => s.alternate !== undefined)) return null;
  const all = ROUTE_TYPES.all();
  // A sign names both branches' types, which is what puts them in the Codex.
  const types = all.filter((t) => profile.codex.entries[t.id] !== undefined);
  return types.length === 0 ? null : { types, missing: types.length < all.length };
}

/** An undiscovered route type takes effect only after the player finds it. */
export function effectiveRoutePreference(profile: Profile, preference: RoutePreference): RoutePreference {
  return ROUTE_TYPES.has(preference) && profile.codex.entries[preference] === undefined
    ? DEFAULT_ROUTE_PREFERENCE
    : preference;
}

export const ROUTE_CHOICE = defineRunChoice<RouteChoice>({
  schema: z.object({ preference: z.custom<RoutePreference>(isRoutePreference) }),
  init: () => ({ preference: DEFAULT_ROUTE_PREFERENCE }),
  // Draws nothing, and leaves the default out of the config, where the sim assumes it.
  apply({ profile, config }, choice) {
    const preference = effectiveRoutePreference(profile, choice.preference);
    if (preference !== DEFAULT_ROUTE_PREFERENCE) config.routePreference = preference;
  },
});
