/**
 * Who an ability can be aimed at and who it then affects (ETH-037). Line of fire is sight plus
 * range, as monster bolts and throws use it: `distance <= range` and `canSee`; bodies in between
 * don't block. The affected set is what the effects run on, one member at a time.
 */
import type { AbilityDef } from '../../content';
import { isHostile, distance, visibleEnemies } from '../combat/rules';
import { canSee, isAlly, visibleAllies } from '../combat/roles';
import type { ActorEntity, Entity, RunState } from '../state';
import type { ResolvedAbility } from './state';

const living = (e: Entity | undefined): e is ActorEntity => e?.actor !== undefined && e.actor.hp > 0;

/** True when `target` is in the caster's line of fire at `range` tiles. */
export function inLineOfFire(state: RunState, caster: ActorEntity, target: Entity, range: number): boolean {
  return distance(target.pos, caster.pos) <= range && canSee(state, caster, target);
}

/** True when `def` takes a target in its request (an ally or one enemy). */
export function takesTarget(def: AbilityDef): boolean {
  return def.target === 'ally' || def.target === 'enemy';
}

/**
 * The entities a request may name for `def`: allies (and the caster, unless `notSelf`) in line of
 * fire for `ally`, foes in line of fire for `enemy`. Empty for the kinds that take no target.
 */
export function validTargets(state: RunState, caster: ActorEntity, def: AbilityDef, res: ResolvedAbility): ActorEntity[] {
  if (def.target === 'ally') {
    const out = visibleAllies(state, caster).filter((a) => distance(a.pos, caster.pos) <= res.range);
    return def.notSelf === true ? out : [caster, ...out];
  }
  if (def.target === 'enemy') return visibleEnemies(state, caster).filter((e) => distance(e.pos, caster.pos) <= res.range);
  return [];
}

/** True when `target` is a valid target for `def` from `caster`. */
export function isValidTarget(state: RunState, caster: ActorEntity, def: AbilityDef, res: ResolvedAbility, target: Entity): boolean {
  if (!living(target) || target.floor !== caster.floor) return false;
  if (def.target === 'ally') {
    if (target.id === caster.id) return def.notSelf !== true;
    return isAlly(caster, target) && inLineOfFire(state, caster, target, res.range);
  }
  if (def.target === 'enemy') return isHostile(caster, target) && inLineOfFire(state, caster, target, res.range);
  return false;
}

/**
 * Everyone `def` would affect: the caster for `self`, the one ally, every ally (and the caster)
 * around the caster, the one foe and any splash around it, or every foe around the caster.
 * Members are in entity id order. `primary` is the target of `ally` and `enemy`.
 */
export function affectedSet(state: RunState, caster: ActorEntity, def: AbilityDef, res: ResolvedAbility, primary?: ActorEntity): ActorEntity[] {
  let members: ActorEntity[];
  switch (def.target) {
    case 'self':
      members = [caster];
      break;
    case 'ally':
      members = primary === undefined ? [] : [primary];
      break;
    case 'alliesAround':
      members = [caster, ...visibleAllies(state, caster).filter((a) => distance(a.pos, caster.pos) <= res.radius)];
      break;
    case 'enemy':
      members = primary === undefined ? [] : [primary];
      if (primary !== undefined && res.radius > 0) {
        members = [primary, ...visibleEnemies(state, caster).filter((e) => e.id !== primary.id && distance(e.pos, primary.pos) <= res.radius)];
      }
      break;
    case 'enemiesAround':
      members = visibleEnemies(state, caster).filter((e) => distance(e.pos, caster.pos) <= res.radius);
      break;
    default:
      members = [];
  }
  return members.sort((a, b) => a.id - b.id);
}
