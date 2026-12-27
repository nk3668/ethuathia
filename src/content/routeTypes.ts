/**
 * Route types (ETH-413): each branch of a fork has one, with one risk and one reward, applied to
 * every floor generated on that branch. The words for both are built from the numbers here, so they
 * can't drift from what generation does (`src/sim/floors/routeTypes.ts`).
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind } from './kind';
import { defShape, positiveInt } from './schema';

/** One thing a route type does to a branch floor. */
export type RouteEffect =
  /** Multiplies the room encounter threat budget. */
  | { readonly kind: 'monsters'; readonly mul: number }
  /** Multiplies the number of items scattered on the floor. */
  | { readonly kind: 'items'; readonly mul: number }
  /** Added to the chance a monster rolls elite traits, where that chance is already above zero. */
  | { readonly kind: 'elites'; readonly bonus: number }
  /** Says what those elites bring: each may carry from the elite loot table, by tier. */
  | { readonly kind: 'eliteLoot' }
  | { readonly kind: 'noSleep' }
  /** Multiplies the number of corridor patrols. */
  | { readonly kind: 'patrols'; readonly mul: number }
  /** Floor gear is magical as often as with this many more ranks of Prospector's Eye. */
  | { readonly kind: 'magic'; readonly ranks: number }
  /** Multiplies the chance of a monster from deeper floors. */
  | { readonly kind: 'deeper'; readonly mul: number }
  /** Extra Mending draughts on the floor. */
  | { readonly kind: 'potions'; readonly count: number };

export interface RouteTypeDef extends Def {
  readonly risk: readonly RouteEffect[];
  readonly reward: readonly RouteEffect[];
}

const mul = z.number().positive('must be above 0');
const effectSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('monsters'), mul }),
  z.strictObject({ kind: z.literal('items'), mul }),
  z.strictObject({ kind: z.literal('elites'), bonus: z.number().positive().max(1) }),
  z.strictObject({ kind: z.literal('eliteLoot') }),
  z.strictObject({ kind: z.literal('noSleep') }),
  z.strictObject({ kind: z.literal('patrols'), mul }),
  z.strictObject({ kind: z.literal('magic'), ranks: positiveInt }),
  z.strictObject({ kind: z.literal('deeper'), mul }),
  z.strictObject({ kind: z.literal('potions'), count: positiveInt }),
]);

export const ROUTE_TYPES = new Registry<RouteTypeDef>('route type');

export const ROUTE_TYPE_KIND: ContentKind<RouteTypeDef> = {
  registry: ROUTE_TYPES,
  schema: z.strictObject({ ...defShape('route'), risk: z.array(effectSchema).min(1), reward: z.array(effectSchema).min(1) }),
  check: (defs) => (defs.length === 1 ? ['route types: a fork needs two different ones'] : []),
};

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five'];
const word = (n: number) => WORDS[n] ?? String(n);

/** "a quarter more", "half again as many": how much `by` times as many is. */
function amount(by: number): string {
  if (by === 0.75) return 'a quarter fewer';
  if (by === 1.25) return 'a quarter more';
  if (by === 1.5) return 'half again as many';
  if (by === 2) return 'twice as many';
  const percent = Math.round(Math.abs(by - 1) * 100);
  return `${percent}% ${by < 1 ? 'fewer' : 'more'}`;
}

/** One effect in words, lower case unless it starts with a name. */
function effectText(e: RouteEffect): string {
  switch (e.kind) {
    case 'monsters':
      return `${amount(e.mul)} monsters`;
    case 'items':
      return `${amount(e.mul)} items on the floor`;
    case 'elites':
      return `elites are ${Math.round(e.bonus * 100)} points more likely`;
    case 'eliteLoot':
      return 'those elites often carry elite loot';
    case 'noSleep':
      return 'nothing starts asleep';
    case 'patrols':
      return `${amount(e.mul)} patrols`;
    case 'magic':
      return `floor gear is magical more often, like ${word(e.ranks)} ${e.ranks === 1 ? 'rank' : 'ranks'} of Prospector’s Eye`;
    case 'deeper':
      // No number: only the floor's base chance is multiplied, so what an Omen adds dilutes it.
      return `monsters from deeper floors turn up ${e.mul >= 2 ? 'much more' : 'more'} often`;
    case 'potions':
      return `${word(e.count)} extra healing ${e.count === 1 ? 'potion' : 'potions'} on each floor`;
  }
}

function sentence(effects: readonly RouteEffect[]): string {
  const text = effects.map(effectText).join(', and ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const routeRiskText = (def: RouteTypeDef): string => sentence(def.risk);
export const routeRewardText = (def: RouteTypeDef): string => sentence(def.reward);

/**
 * The roll (`forkRouteTypes`) shuffles this whole list and isn't stored, so adding a type, even at
 * the end, changes the pair in runs already going. Adding one needs the pair stored or a migration.
 */
function defineRouteType(id: string, name: string, risk: readonly RouteEffect[], reward: readonly RouteEffect[]): RouteTypeDef {
  const description =
    'A kind of route below a fork, with one risk and one reward. It shapes the branch’s floors as they are built, ' +
    'but not the mini-boss, a bonus section or monsters that arrive later. Once the party has found a fork’s stairs and read its signs, you are ' +
    'asked which to take, and you can click either staircase to order the party down it.';
  return ROUTE_TYPES.register({ id, name, tags: [], hint: 'Read a fork’s sign that names it.', description, risk, reward });
}

export const ROUTE_QUIET = defineRouteType('route.quiet', 'Quiet Way', [{ kind: 'items', mul: 0.75 }], [{ kind: 'monsters', mul: 0.75 }]);
export const ROUTE_LADEN = defineRouteType('route.laden', 'Laden Way', [{ kind: 'monsters', mul: 1.25 }], [{ kind: 'items', mul: 1.5 }]);
export const ROUTE_BLOODED = defineRouteType('route.blooded', 'Blooded Way', [{ kind: 'elites', bonus: 0.15 }], [{ kind: 'eliteLoot' }]);
export const ROUTE_WAKEFUL = defineRouteType('route.wakeful', 'Wakeful Way', [{ kind: 'noSleep' }, { kind: 'patrols', mul: 1.5 }], [{ kind: 'magic', ranks: 2 }]);
export const ROUTE_PROVISIONED = defineRouteType('route.provisioned', 'Provisioned Way', [{ kind: 'deeper', mul: 2 }], [{ kind: 'potions', count: 1 }]);
