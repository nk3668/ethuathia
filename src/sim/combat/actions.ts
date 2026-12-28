/**
 * The combat domain's actions (`attack`, `flee`, `throw`, `shoot`, `cast`,
 * `consumeCorpse`) and their request types.
 *
 * Never import `domains.ts` or `index.ts` from this folder.
 */
import type { Pos } from '../../core';
import { CAST_ACTION } from '../abilities/cast';
import type { CastRequest } from '../abilities/cast';
import type { ActionRecord } from '../actions';
import { isStep } from '../coreActions';
import { actorsAt, getFloor } from '../entities';
import { canSee } from '../perception';
import type { ActorEntity, RunState } from '../state';
import { CONSUME_CORPSE_ACTION } from './corpses';
import type { ConsumeCorpseRequest } from './corpses';
import { FLEE_ACTION } from './flee';
import type { FleeRequest } from './flee';
import { isHostile } from './rules';
import { SHOOT_ACTION, wieldedRanged } from './shoot';
import type { ShootRequest } from './shoot';
import { POINT_BLANK_PENALTY, strike } from './strike';
import { THROW_ACTION } from './throw';
import type { ThrowRequest } from './throw';

/** Strike the creature one step away in `dir`. */
export interface AttackRequest {
  id: 'attack';
  dir: Pos;
}

/** The action requests this domain defines. */
export type CombatRequest = AttackRequest | FleeRequest | ThrowRequest | ShootRequest | CastRequest | ConsumeCorpseRequest;

function targetAt(state: RunState, actor: ActorEntity, dir: Pos): ActorEntity | undefined {
  const pos = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
  const floor = getFloor(state, actor.floor);
  if (pos.x < 0 || pos.y < 0 || pos.x >= floor.terrain.width || pos.y >= floor.terrain.height) return undefined;
  return actorsAt(state, actor.floor, pos).find((e): e is ActorEntity => e.actor !== undefined && e.actor.hp > 0 && isHostile(actor, e) &&
    ((actor.groveKeeper === undefined && e.groveKeeper === undefined) || canSee(state, actor, pos)));
}

export const COMBAT_ACTIONS: ActionRecord<CombatRequest> = {
  attack: {
    id: 'attack',
    name: 'Attack',
    description:
      'Strike an enemy on a neighboring tile, diagonals included. The chance to hit is 70% plus 5% for each point ' +
      'of accuracy over the target’s evasion (5% to 95%). A blow that lands does 1 to 3 plus the damage stat, ' +
      'less the target’s armor, but always at least 1. At 0 HP the target dies.',
    tags: [],
    cost: 100,
    parse: (raw) =>
      isStep(raw.dir) ? { id: 'attack', dir: { x: raw.dir.x, y: raw.dir.y } } : 'The direction must be one step: x and y each -1, 0 or 1, not both 0',
    validate: ({ state, actor }, { dir }) => (targetAt(state, actor, dir) === undefined ? 'There is no enemy there' : null),
    execute: ({ state, actor, emit }, { dir }) => {
      const target = targetAt(state, actor, dir);
      if (target === undefined) return;
      // A ranged weapon in hand is never swung (ETH-208): an adjacent foe gets a point-blank shot.
      const weapon = wieldedRanged(actor);
      if (weapon === null) strike(state, actor, target, emit);
      else strike(state, actor, target, emit, { ranged: true, weapon: weapon.def, accuracyPenalty: POINT_BLANK_PENALTY });
    },
  },
  flee: FLEE_ACTION,
  throw: THROW_ACTION,
  shoot: SHOOT_ACTION,
  cast: CAST_ACTION,
  consumeCorpse: CONSUME_CORPSE_ACTION,
};
