/**
 * How the party chooses at a route fork (ETH-298): the route preference picked on Prepare, else the route types each
 * party stance takes first. The pick that counts is the party lead's; the sim reads it in `sim/floors/routeChoice.ts`.
 */
import { ROUTE_TYPES } from './routeTypes';

/** The preference set before a run: the lead's stance, one side of every fork, or a route type to favor (`route.*`). */
export type RoutePreference = 'stance' | 'usual' | 'alternate' | `route.${string}`;

export const DEFAULT_ROUTE_PREFERENCE: RoutePreference = 'stance';

/** True for a preference a run can start with: a favored type must be a registered one. */
export function isRoutePreference(value: unknown): value is RoutePreference {
  return value === 'stance' || value === 'usual' || value === 'alternate' || (typeof value === 'string' && ROUTE_TYPES.has(value));
}

/** The route types a stance takes, best first; with none of them on offer it takes the usual stratum. */
const WANTED: Readonly<Record<string, readonly string[]>> = {
  'tactic.cautious': ['route.quiet', 'route.provisioned'],
  'tactic.delve': ['route.quiet'],
  'tactic.plunder': ['route.laden', 'route.wakeful'],
  'tactic.reckless': ['route.blooded', 'route.wakeful'],
};

/** The stance whose order is to go home, so it never goes down at a fork. */
const NEVER_DOWN = 'tactic.fall_back';

/** What `stance` takes at a fork, or `null` for one that never goes down. Any stance not listed (Steady) takes the usual stratum. */
export function routeTypesWanted(stance: string): readonly string[] | null {
  return stance === NEVER_DOWN ? null : (WANTED[stance] ?? []);
}

/** The stance's fork rule for its Codex text. */
export function routeRuleText(stance: string): string {
  const wanted = routeTypesWanted(stance);
  if (wanted === null) return 'Never goes down at a fork.';
  const [first, second] = wanted.map((id) => `the ${ROUTE_TYPES.get(id).name}`);
  if (first === undefined) return 'Takes the usual stratum.';
  return `Takes ${first}${second === undefined ? '' : `, else ${second}`}, else the usual stratum.`;
}
