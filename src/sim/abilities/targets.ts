/**
 * Who an ability can be aimed at and who it then affects (ETH-037). Line of fire is sight plus
 * range, as monster bolts and throws use it: `distance <= range` and `canSee`; bodies in between
 * don't block. The affected set is what the effects run on, one member at a time.
 */
import type { Pos } from '../../core';
import type { AbilityDef, ZoneAffects } from '../../content';
import { isHostile, distance, visibleEnemies } from '../combat/rules';
import { isAlly, visibleAllies } from '../combat/roles';
import { zoneTiles } from '../combat/zones';
import { getFloor, inFloorBounds } from '../entities';
import { canSee, fieldOfView, sightBlockers } from '../perception';
import type { ActorEntity, Entity, RunState } from '../state';
import type { ResolvedAbility } from './state';

const living = (e: Entity | undefined): e is ActorEntity => e?.actor !== undefined && e.actor.hp > 0;

/** True when `target` is in the caster's line of fire at `range` tiles. */
export function inLineOfFire(state: RunState, caster: ActorEntity, target: Entity, range: number): boolean {
  return target.floor === caster.floor && distance(target.pos, caster.pos) <= range && canSee(state, caster, target.pos);
}

/** True when `def` takes an entity target in its request (an ally or one enemy). */
export function takesTarget(def: AbilityDef): boolean {
  return def.target === 'ally' || def.target === 'enemy';
}

/** True when `def` aims at a floor tile (`pos`) in line of sight (`ETH-209`). */
export function takesTile(def: AbilityDef): boolean {
  return def.target === 'tile';
}

/** True when `pos` is a valid non-wall, non-closed-door tile in `caster`'s line of fire at `res.range`. */
export function isValidTileTarget(state: RunState, caster: ActorEntity, res: ResolvedAbility, pos: Pos): boolean {
  if (!Number.isSafeInteger(pos.x) || !Number.isSafeInteger(pos.y)) return false;
  const floor = getFloor(state, caster.floor);
  if (!inFloorBounds(floor, pos)) return false;
  if (sightBlockers(state, caster.floor)(pos.x, pos.y)) return false;
  return distance(pos, caster.pos) <= res.range && canSee(state, caster, pos);
}

/** Who a `tile` ability affects, inferred from its `createZone` effect (else its tags). */
export function zoneAffectsOf(def: AbilityDef): ZoneAffects {
  for (const entry of def.effects) {
    if (entry.effect.kind === 'createZone') return entry.effect.affects;
  }
  return def.abilityTags.some((t) => t === 'heal' || t === 'buff') ? 'allies' : 'foes';
}

/**
 * Living visible actors (plus `caster` when standing in the area) that a `tile` ability aimed
 * at `pos` would affect, sorted by entity id.
 */
export function affectedAtTile(state: RunState, caster: ActorEntity, def: AbilityDef, res: ResolvedAbility, pos: Pos): ActorEntity[] {
  const tiles = zoneTiles(state, caster.floor, pos, res.radius);
  if (tiles.length === 0) return [];
  const { width } = getFloor(state, caster.floor).terrain;
  const covered = new Set(tiles.map((t) => t.y * width + t.x));
  const affects = zoneAffectsOf(def);
  const pool: ActorEntity[] = [];
  if (affects === 'allies' || affects === 'both') pool.push(caster, ...visibleAllies(state, caster));
  if (affects === 'foes' || affects === 'both') pool.push(...visibleEnemies(state, caster));
  const seen = new Set<number>();
  const out: ActorEntity[] = [];
  for (const a of pool) {
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    if (covered.has(a.pos.y * width + a.pos.x)) out.push(a);
  }
  return out.sort((a, b) => a.id - b.id);
}

/**
 * Candidate tile targets for an AI-cast `tile` ability: open visible floor tiles within
 * `res.range` of `caster` that lie within `res.radius` of at least one relevant living actor.
 */
export function validTileTargets(state: RunState, caster: ActorEntity, def: AbilityDef, res: ResolvedAbility): Pos[] {
  const blocksSight = sightBlockers(state, caster.floor);
  const affects = zoneAffectsOf(def);
  const relevant: ActorEntity[] = [];
  if (affects === 'allies' || affects === 'both') relevant.push(caster, ...visibleAllies(state, caster));
  if (affects === 'foes' || affects === 'both') relevant.push(...visibleEnemies(state, caster));
  if (relevant.length === 0) return [];
  const candidates: Pos[] = [];
  for (const p of fieldOfView(state, caster, blocksSight)) {
    if (blocksSight(p.x, p.y) || distance(p, caster.pos) > res.range) continue;
    if (relevant.some((a) => distance(p, a.pos) <= res.radius)) candidates.push(p);
  }
  return candidates;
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
