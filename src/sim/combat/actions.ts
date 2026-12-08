/**
 * The combat domain's actions (`attack`, `bolt`, `aid`, `flee`, `throw`, `shoot`, `cast`,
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
import type { ActorEntity, EntityId, RunState } from '../state';
import { runEffect } from '../stats/effects';
import { applyStatus, silencingStatus } from '../stats/statuses';
import { CONSUME_CORPSE_ACTION } from './corpses';
import type { ConsumeCorpseRequest } from './corpses';
import { FLEE_ACTION } from './flee';
import type { FleeRequest } from './flee';
import { namesOf } from './overlay';
import { boltable, canSee, isAlly, rolePowers } from './roles';
import { distance, hpPercent, isHostile } from './rules';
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

/** Attack an enemy from a distance with the actor's bolt power (casters, ETH-040). */
export interface BoltRequest {
  id: 'bolt';
  target: EntityId;
}

/** A support power: `mend` heals an ally, `bolster` spurs one on. */
export type AidPower = 'mend' | 'bolster';

/** Use a support power on an ally (supports, ETH-040). */
export interface AidRequest {
  id: 'aid';
  target: EntityId;
  power: AidPower;
}

/** The action requests this domain defines. */
export type CombatRequest = AttackRequest | BoltRequest | AidRequest | FleeRequest | ThrowRequest | ShootRequest | CastRequest | ConsumeCorpseRequest;

function targetAt(state: RunState, actor: ActorEntity, dir: Pos): ActorEntity | undefined {
  const pos = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
  const floor = getFloor(state, actor.floor);
  if (pos.x < 0 || pos.y < 0 || pos.x >= floor.terrain.width || pos.y >= floor.terrain.height) return undefined;
  return actorsAt(state, actor.floor, pos).find((e): e is ActorEntity => e.actor !== undefined && e.actor.hp > 0 && isHostile(actor, e));
}

function isEntityId(value: unknown): value is EntityId {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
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
  bolt: {
    id: 'bolt',
    name: 'Bolt',
    description:
      'Attack an enemy in sight from a distance, up to the attacker’s bolt range. Hits and damage are worked out ' +
      'as for a blow; creatures in between don’t block it. Only creatures with a ranged attack (casters) can do this.',
    tags: [],
    cost: 100,
    parse: (raw) => (isEntityId(raw.target) ? { id: 'bolt', target: raw.target } : 'The target must be an entity id'),
    validate: ({ state, actor }, { target }) => {
      if (silencingStatus(actor) !== null) return 'Silenced: cannot use powers';
      const { bolt } = rolePowers(actor);
      if (bolt === undefined) return 'Only creatures with a ranged attack can do that';
      const t = state.entities[target];
      if (t === undefined || !boltable(actor, t)) return 'There is no enemy to bolt there';
      if (distance(t.pos, actor.pos) > bolt.range || !canSee(state, actor, t)) return 'That enemy is out of sight or range';
      return null;
    },
    execute: ({ state, actor, emit }, { target }) => {
      const t = state.entities[target];
      if (t?.actor !== undefined) strike(state, actor, t as ActorEntity, emit, { ranged: true });
    },
  },
  aid: {
    id: 'aid',
    name: 'Aid',
    description:
      'Use a support power on an ally in sight and within reach: mend heals them, bolster spurs them on with a ' +
      'status. Only creatures with that power (supports) can do this.',
    tags: [],
    cost: 100,
    parse: (raw) => {
      if (!isEntityId(raw.target)) return 'The target must be an entity id';
      return raw.power === 'mend' || raw.power === 'bolster'
        ? { id: 'aid', target: raw.target, power: raw.power }
        : 'The power must be "mend" or "bolster"';
    },
    validate: ({ state, actor }, { target, power }) => {
      if (silencingStatus(actor) !== null) return 'Silenced: cannot use powers';
      const powers = rolePowers(actor);
      const reach = power === 'mend' ? powers.mend?.range : powers.bolster?.range;
      if (reach === undefined) return `Only creatures that can ${power} can do that`;
      const t = state.entities[target];
      if (t === undefined || !isAlly(actor, t)) return 'There is no ally there';
      if (distance(t.pos, actor.pos) > reach || !canSee(state, actor, t)) return 'That ally is out of sight or reach';
      if (power === 'mend' && hpPercent(state, t as ActorEntity) >= 100) return 'That ally isn’t hurt';
      return null;
    },
    execute: ({ state, actor, emit }, { target, power }) => {
      const t = state.entities[target];
      if (t === undefined) return;
      emit({
        type: 'aided',
        actor: actor.id,
        actorDef: actor.def,
        target: t.id,
        targetDef: t.def,
        power,
        floor: t.floor,
        pos: { x: t.pos.x, y: t.pos.y },
        ...namesOf(actor, t),
      });
      const { mend, bolster } = rolePowers(actor);
      if (power === 'mend' && mend !== undefined) {
        runEffect({ state, emit, self: actor.id, other: t.id, source: actor.def, potency: 1 }, { kind: 'heal', amount: mend.amount, to: 'other' });
      } else if (power === 'bolster' && bolster !== undefined) {
        applyStatus(state, t, bolster.status, bolster.turns, emit, 1, true, actor);
      }
    },
  },
  flee: FLEE_ACTION,
  throw: THROW_ACTION,
  shoot: SHOOT_ACTION,
  cast: CAST_ACTION,
  consumeCorpse: CONSUME_CORPSE_ACTION,
};
