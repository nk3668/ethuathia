/**
 * Who an ability can be aimed at and who it then affects (ETH-037). Line of fire is sight plus
 * range, as monster bolts and throws use it: `distance <= range` and `canSee`; bodies in between
 * don't block. The affected set is what the effects run on, one member at a time.
 */
import type { Pos } from '../../core';
import type { AbilityDef, ZoneAffects } from '../../content';
import type { DecisionCache } from '../ai/types';
import { isHostile, distance, visibleEnemies } from '../combat/rules';
import { isAlly, visibleAllies } from '../combat/roles';
import { cachedZoneTileKeys, cachedZoneTiles, zoneAffectsFaction } from '../combat/zones';
import { getFloor, inFloorBounds } from '../entities';
import { harmsKeeper, zoneCanAffectKeeper } from '../floors/keeperSafety';
import { curtainsOn, onCurtain } from '../shelter';
import { cachedBlocksSight, cachedFov, cachedFovSet, canSee, partyVisible, sightBlockers } from '../perception';
import type { ActorEntity, Entity, RunState } from '../state';
import type { ResolvedAbility } from './state';

const living = (e: Entity | undefined): e is ActorEntity => e?.actor !== undefined && e.actor.hp > 0;

/** True when `target` is in the caster's line of fire at `range` tiles. */
export function inLineOfFire(state: RunState, caster: ActorEntity, target: Entity, range: number): boolean {
  return target.floor === caster.floor && distance(target.pos, caster.pos) <= range && canSee(state, caster, target.pos);
}

/** True when `def` takes an entity target in its request (an ally, fallen ally or one enemy). */
export function takesTarget(def: AbilityDef): boolean {
  return def.target === 'ally' || def.target === 'fallenAlly' || def.target === 'enemy';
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
  if (sightBlockers(state, caster.floor)(pos.x, pos.y) && !onCurtain(curtainsOn(state, caster.floor), pos.x, pos.y)) return false;
  return distance(pos, caster.pos) <= res.range && canSee(state, caster, pos);
}

/** Who a `tile` ability affects, inferred from its `createZone` effect (else its tags). */
export function zoneAffectsOf(def: AbilityDef): ZoneAffects {
  for (const entry of def.effects) {
    if (entry.effect.kind === 'createZone') return entry.effect.affects;
  }
  return def.abilityTags.some((t) => t === 'heal' || t === 'buff') ? 'allies' : 'foes';
}

/** Whether a party ability has an effect its living keeper target can receive. */
export function abilityCanAffectKeeper(def: AbilityDef): boolean {
  return def.effects.some(({ effect }) => effect.kind === 'createZone'
    ? zoneCanAffectKeeper('party', effect.effects)
    : effect.to === 'other' && !harmsKeeper(effect));
}

/** Deduplicated, id-sorted pool of living visible actors that `def` could affect (`ETH-219`). */
export function tileActorPool(state: RunState, caster: ActorEntity, def: AbilityDef, cache?: DecisionCache): ActorEntity[] {
  const affects = zoneAffectsOf(def);
  const raw: ActorEntity[] = [];
  if (affects === 'allies' || affects === 'both') raw.push(caster, ...visibleAllies(state, caster, cache));
  if (affects === 'foes' || affects === 'both') raw.push(...visibleEnemies(state, caster, cache));
  const seen = new Set<number>();
  const pool: ActorEntity[] = [];
  for (const a of raw) {
    if (seen.has(a.id) || (a.groveKeeper !== undefined && caster.actor.faction === 'party' && !abilityCanAffectKeeper(def))) continue;
    seen.add(a.id);
    pool.push(a);
  }
  return pool.sort((a, b) => a.id - b.id);
}

/**
 * Living visible actors (plus `caster` when standing in the area) that a `tile` ability aimed
 * at `pos` would affect, sorted by entity id.
 */
export function affectedAtTile(
  state: RunState,
  caster: ActorEntity,
  def: AbilityDef,
  res: ResolvedAbility,
  pos: Pos,
  cache?: DecisionCache,
  prebuiltPool?: readonly ActorEntity[],
): ActorEntity[] {
  const covered = cachedZoneTileKeys(state, caster.floor, pos, res.radius, cache);
  if (covered.size === 0) return [];
  const { width } = getFloor(state, caster.floor).terrain;
  const pool = prebuiltPool ?? tileActorPool(state, caster, def, cache);
  return pool.filter((a) => covered.has(a.pos.y * width + a.pos.x));
}

/** Zone occupants that the party can see and the cast event can name. */
export function visibleZoneTargets(state: RunState, caster: ActorEntity, def: AbilityDef, res: ResolvedAbility, pos: Pos): ActorEntity[] {
  const floor = getFloor(state, caster.floor);
  const { width } = floor.terrain;
  const covered = cachedZoneTileKeys(state, caster.floor, pos, res.radius);
  const visible = partyVisible(state, caster.floor).cells;
  const keeperSight = floor.section?.grove === undefined ? null : partyVisible(state, caster.floor, true).cells;
  const zone = { faction: caster.actor.faction, affects: zoneAffectsOf(def) };
  const targets: ActorEntity[] = [];
  for (const id of floor.entities) {
    const target = state.entities[id];
    if (!living(target) || !zoneAffectsFaction(zone, target.actor.faction)) continue;
    if (target.groveKeeper !== undefined && caster.actor.faction === 'party' && !abilityCanAffectKeeper(def)) continue;
    const key = target.pos.y * width + target.pos.x;
    const sight = target.groveKeeper === undefined ? visible : keeperSight;
    if (covered.has(key) && sight?.[key] === 1) targets.push(target);
  }
  return targets.sort((a, b) => a.id - b.id);
}

/**
 * Candidate tile targets for an AI-cast `tile` ability: open visible floor tiles within
 * `res.range` of `caster` that lie within `res.radius` of at least one relevant living actor.
 */
export function validTileTargets(
  state: RunState,
  caster: ActorEntity,
  def: AbilityDef,
  res: ResolvedAbility,
  cache?: DecisionCache,
  prebuiltPool?: readonly ActorEntity[],
): Pos[] {
  const blocksSight = cachedBlocksSight(state, caster.floor, cache);
  const relevant = prebuiltPool ?? tileActorPool(state, caster, def, cache);
  if (relevant.length === 0) return [];
  const curtains = curtainsOn(state, caster.floor);
  const candidates: Pos[] = [];
  for (const p of cachedFov(state, caster, cache)) {
    if ((blocksSight(p.x, p.y) && !onCurtain(curtains, p.x, p.y)) || distance(p, caster.pos) > res.range) continue;
    if (relevant.some((a) => distance(p, a.pos) <= res.radius)) candidates.push(p);
  }
  return candidates;
}

export interface TileAffected {
  pos: Pos;
  affected: ActorEntity[];
}

/**
 * Candidate tiles and their exact `affected` sets for a `tile` ability, computed via symmetric FOV
 * (`computeFov`) from the prebuilt, id-sorted `pool` (`ETH-219`). When `requiredIds` is passed,
 * only tiles covering at least one actor in `requiredIds` are returned (still keeping all `pool`
 * members on that tile in `affected`).
 */
export function tileCandidatesWithAffected(
  state: RunState,
  caster: ActorEntity,
  res: ResolvedAbility,
  pool: readonly ActorEntity[],
  cache?: DecisionCache,
  requiredIds?: ReadonlySet<number>,
): TileAffected[] {
  if (pool.length === 0 || (requiredIds !== undefined && requiredIds.size === 0)) return [];
  const { width } = getFloor(state, caster.floor).terrain;
  const blocksSight = cachedBlocksSight(state, caster.floor, cache);
  const fov = cachedFov(state, caster, cache);
  const fovSet = cachedFovSet(state, caster, cache);

  const curtains = curtainsOn(state, caster.floor);
  const byTile = new Map<number, ActorEntity[]>();
  for (const a of pool) {
    if (blocksSight(a.pos.x, a.pos.y) && !onCurtain(curtains, a.pos.x, a.pos.y)) continue;
    for (const t of cachedZoneTiles(state, caster.floor, a.pos, res.radius, cache)) {
      if (distance(t, caster.pos) > res.range) continue;
      const k = t.y * width + t.x;
      if (!fovSet.has(k)) continue;
      let list = byTile.get(k);
      if (list === undefined) {
        list = [];
        byTile.set(k, list);
      }
      list.push(a);
    }
  }
  if (byTile.size === 0) return [];

  const out: TileAffected[] = [];
  for (const p of fov) {
    const affected = byTile.get(p.y * width + p.x);
    if (affected === undefined) continue;
    if (requiredIds !== undefined && !affected.some((m) => requiredIds.has(m.id))) continue;
    out.push({ pos: p, affected });
  }
  return out;
}

/** Fallen party members on `caster`'s floor (excluding `caster`), in party order (ETH-173). */
export function fallenAlliesOnFloor(state: RunState, caster: ActorEntity): ActorEntity[] {
  const out: ActorEntity[] = [];
  for (const id of state.party) {
    if (id === caster.id) continue;
    const e = state.entities[id];
    if (e?.actor !== undefined && e.actor.hp <= 0 && e.floor === caster.floor) out.push(e as ActorEntity);
  }
  return out;
}

/**
 * The entities a request may name for `def`: allies (and the caster, unless `notSelf`) in line of
 * fire for `ally`, fallen allies on the floor for `fallenAlly`, foes in line of fire for `enemy`.
 * Empty for the kinds that take no target.
 */
export function validTargets(state: RunState, caster: ActorEntity, def: AbilityDef, res: ResolvedAbility): ActorEntity[] {
  if (def.target === 'ally') {
    const out = visibleAllies(state, caster).filter((a) => distance(a.pos, caster.pos) <= res.range && (a.groveKeeper === undefined || abilityCanAffectKeeper(def)));
    return def.notSelf === true ? out : [caster, ...out];
  }
  if (def.target === 'fallenAlly') {
    return fallenAlliesOnFloor(state, caster).filter((a) => distance(a.pos, caster.pos) <= res.range && canSee(state, caster, a.pos));
  }
  if (def.target === 'enemy') return visibleEnemies(state, caster).filter((e) => distance(e.pos, caster.pos) <= res.range);
  return [];
}

/** True when `target` is a valid target for `def` from `caster`. */
export function isValidTarget(state: RunState, caster: ActorEntity, def: AbilityDef, res: ResolvedAbility, target: Entity): boolean {
  if (target.floor !== caster.floor || target.actor === undefined) return false;
  if (def.target === 'fallenAlly') {
    return (
      target.actor.hp <= 0 &&
      target.id !== caster.id &&
      state.party.includes(target.id) &&
      inLineOfFire(state, caster, target, res.range)
    );
  }
  if (!living(target)) return false;
  if (def.target === 'ally') {
    if (target.id === caster.id) return def.notSelf !== true;
    return isAlly(caster, target) && inLineOfFire(state, caster, target, res.range) && (target.groveKeeper === undefined || abilityCanAffectKeeper(def));
  }
  if (def.target === 'enemy') return isHostile(caster, target) && inLineOfFire(state, caster, target, res.range);
  return false;
}

/** A cast can reach sleeping hostiles without treating them as threats during AI planning. */
export function hostilesInArea(state: RunState, caster: ActorEntity, center: Pos, radius: number): ActorEntity[] {
  const floor = getFloor(state, caster.floor);
  const { width } = floor.terrain;
  const cache: DecisionCache = { floor: caster.floor };
  const blocksSight = cachedBlocksSight(state, caster.floor, cache);
  const sight = cachedFovSet(state, caster, cache);
  const curtains = curtainsOn(state, caster.floor);
  const out: ActorEntity[] = [];
  for (const id of floor.entities) {
    const target = state.entities[id];
    if (!living(target) || !isHostile(caster, target) || distance(center, target.pos) > radius) continue;
    const { x, y } = target.pos;
    if (sight.has(y * width + x) && (!blocksSight(x, y) || onCurtain(curtains, x, y))) out.push(target);
  }
  return out;
}

/**
 * Everyone `def` would affect: the caster for `self`, the one ally, every ally (and the caster)
 * around the caster, the one foe and any splash around it, or every foe around the caster.
 * Members are in entity id order. `primary` is the target of `ally` and `enemy`.
 * AI decisions use awake foes for scoring. Cast resolution includes sleepers.
 */
export function affectedSet(
  state: RunState,
  caster: ActorEntity,
  def: AbilityDef,
  res: ResolvedAbility,
  primary?: ActorEntity,
  purpose: 'cast' | 'ai' = 'cast',
): ActorEntity[] {
  const nearbyHostiles = (center: Pos) =>
    purpose === 'ai'
      ? visibleEnemies(state, caster).filter((e) => distance(e.pos, center) <= res.radius)
      : hostilesInArea(state, caster, center, res.radius);
  let members: ActorEntity[];
  switch (def.target) {
    case 'self':
      members = [caster];
      break;
    case 'ally':
    case 'fallenAlly':
      members = primary === undefined ? [] : [primary];
      break;
    case 'alliesAround':
      members = [caster, ...visibleAllies(state, caster).filter((a) => distance(a.pos, caster.pos) <= res.radius && (a.groveKeeper === undefined || abilityCanAffectKeeper(def)))];
      break;
    case 'enemy':
      members = primary === undefined ? [] : [primary];
      if (primary !== undefined && res.radius > 0) {
        members = [primary, ...nearbyHostiles(primary.pos).filter((e) => e.id !== primary.id)];
      }
      break;
    case 'enemiesAround':
      members = nearbyHostiles(caster.pos);
      break;
    default:
      members = [];
  }
  return members.sort((a, b) => a.id - b.id);
}
