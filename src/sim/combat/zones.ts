/**
 * Ground zones (ETH-209): lasting floor-tile effects created by abilities (or other effects) that
 * act each active turn on living allies, foes, or both standing within their area.
 *
 * Stored sparsely in `CombatState.zones` (omitted when empty, like `CombatState.corpses`) so runs
 * that create no zones keep an identical state hash.
 *
 * - **Shape:** centered on a floor tile with integer `radius` (`0..MAX_ZONE_RADIUS`), covering
 *   open tiles in line of sight (`computeFov` + `sightBlockers` filtered to `!blocksSight`). Walls
 *   and closed doors clip the zone.
 * - **Duration & ticking:** on creation the zone emits `zoneCreated` and runs pulse #1 immediately.
 *   Each subsequent elapsed `state.turn` on a floor with at least one living party member ticks
 *   `turnsLeft` down by 1 and pulses if still `> 0`, emitting `zoneExpired` at `0`. Vacated floors
 *   freeze; held possession steps (`elapsed === 0`) do not tick.
 * - **Stacking on overlap:** different `(source, faction)` zones coexist and all apply; placing
 *   the same `(source, faction)` on the same tile refreshes in place; two separate zones of the
 *   same `(source, faction)` overlapping on a tile apply at most once per actor (highest
 *   `turnsLeft`, tie-break highest `id`).
 */
import type { Pos } from '../../core';
import {
  MAX_ZONE_RADIUS,
  MAX_ZONE_TURNS,
  MONSTERS,
  removalText,
  STATUSES,
  ZONE_AFFECTS,
} from '../../content';
import type { Effect, ZoneAffects, ZoneTickEffect } from '../../content';
import type { DecisionCache } from '../ai/types';
import { getFloor, inFloorBounds } from '../entities';
import { computeFov } from '../fov';
import { cachedBlocksSight, partyVisible, sightBlockers } from '../perception';
import type { Emit } from '../events';
import type { ActorEntity, EntityId, Faction, FloorId, RunState } from '../state';
import { curtainsOn, inClearing, onCurtain } from '../shelter';
import { harmsKeeper, zoneCanAffectKeeper } from '../floors/keeperSafety';
import { FEATURE_GROVE_KEEPERS } from '../../content';
import { Terrain } from '../state';
import { runEffect } from '../stats/effects';
import type { EffectHandler, StatusSource } from '../stats/types';
import { killActor, reapDead } from './death';
import { broadcastAlert } from './groupAi';
import { distance, hostileFactions, isHostile } from './rules';
import { wakeUp, wakeDormant } from './wake';

/** Maximum concurrent zones allowed on one floor; oldest/shortest is evicted if exceeded. */
export const MAX_ZONES_PER_FLOOR = 16;

/** How a ground zone reads from the party's perspective for map rendering and tooltips. */
export type ZoneDisposition = 'helpful' | 'harmful' | 'foes';

/** One active ground zone on a floor (`CombatState.zones`, ETH-209). */
export interface GroundZoneRecord {
  readonly id: number;
  readonly floor: FloorId;
  readonly pos: Pos;
  readonly radius: number;
  readonly name: string;
  readonly source: string;
  readonly faction: Faction;
  readonly owner: EntityId;
  readonly keeperOwner?: true;
  readonly affects: ZoneAffects;
  readonly effects: readonly ZoneTickEffect[];
  turnsLeft: number;
  lastTurn: number;
}

/** Visible ground zone data exposed in `CombatSnapshot` (`ETH-209`). */
export interface GroundZoneView {
  readonly id: number;
  readonly pos: Pos;
  readonly radius: number;
  readonly name: string;
  readonly source: string;
  readonly faction: Faction;
  readonly affects: ZoneAffects;
  readonly disposition: ZoneDisposition;
  readonly turnsLeft: number;
  readonly tiles: readonly Pos[];
  readonly summary: string;
}

export interface CreateZoneInput {
  readonly floor: FloorId;
  readonly pos: Pos;
  readonly radius: number;
  readonly turns: number;
  readonly name: string;
  readonly source: string;
  readonly faction: Faction;
  readonly owner: EntityId;
  readonly affects: ZoneAffects;
  readonly effects: readonly ZoneTickEffect[];
}

function cloneTickEffect(e: ZoneTickEffect): ZoneTickEffect {
  return { ...e };
}

/**
 * Every open floor tile covered by a zone centered at `center` with `radius`, clipped by walls
 * and closed doors (`sightBlockers`), in deterministic `y * width + x` order.
 */
export function zoneTiles(
  state: RunState,
  floorId: FloorId,
  center: Pos,
  radius: number,
  blocksSight: (x: number, y: number) => boolean = sightBlockers(state, floorId),
): Pos[] {
  const floor = state.floors[floorId];
  if (floor === undefined || !inFloorBounds(floor, center)) return [];
  // A curtain blocks sight but its tile is open ground: a zone covers it, and one centered on it
  // never reaches into the clearing behind (ETH-305).
  const curtains = curtainsOn(state, floorId);
  const fromCurtain = onCurtain(curtains, center.x, center.y);
  if (!fromCurtain && blocksSight(center.x, center.y)) return [];
  const { width } = floor.terrain;
  const clamped = Math.max(0, Math.min(MAX_ZONE_RADIUS, Math.floor(radius)));
  const indices = computeFov({ width, height: floor.terrain.height, origin: center, radius: clamped, blocksSight });
  const open = indices.filter((i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    return blocksSight(x, y) ? onCurtain(curtains, x, y) : !(fromCurtain && inClearing(curtains, x, y));
  });
  open.sort((a, b) => a - b);
  return open.map((i) => ({ x: i % width, y: Math.floor(i / width) }));
}

/** `zoneTiles` backed by a per-decision `DecisionCache` (`ETH-219`). */
export function cachedZoneTiles(
  state: RunState,
  floorId: FloorId,
  center: Pos,
  radius: number,
  cache?: DecisionCache,
): Pos[] {
  const floor = state.floors[floorId];
  if (floor === undefined || !inFloorBounds(floor, center)) return [];
  const clamped = Math.max(0, Math.min(MAX_ZONE_RADIUS, Math.floor(radius)));
  const usable = cache !== undefined && (cache.floor === undefined || cache.floor === floorId);
  if (!usable) return zoneTiles(state, floorId, center, clamped);
  cache.floor = floorId;
  const key = (center.y * floor.terrain.width + center.x) * (MAX_ZONE_RADIUS + 1) + clamped;
  const map = (cache.zoneTiles ??= new Map());
  const hit = map.get(key);
  if (hit !== undefined) return hit;
  const tiles = zoneTiles(state, floorId, center, clamped, cachedBlocksSight(state, floorId, cache));
  map.set(key, tiles);
  return tiles;
}

/** Tile-key set (`y * width + x`) for `cachedZoneTiles` (`ETH-219`). */
export function cachedZoneTileKeys(
  state: RunState,
  floorId: FloorId,
  center: Pos,
  radius: number,
  cache?: DecisionCache,
): Set<number> {
  const floor = state.floors[floorId];
  if (floor === undefined || !inFloorBounds(floor, center)) return new Set();
  const clamped = Math.max(0, Math.min(MAX_ZONE_RADIUS, Math.floor(radius)));
  const { width } = floor.terrain;
  const usable = cache !== undefined && (cache.floor === undefined || cache.floor === floorId);
  if (!usable) return new Set(zoneTiles(state, floorId, center, clamped).map((t) => t.y * width + t.x));
  cache.floor = floorId;
  const key = (center.y * width + center.x) * (MAX_ZONE_RADIUS + 1) + clamped;
  const map = (cache.zoneTileKeys ??= new Map());
  const hit = map.get(key);
  if (hit !== undefined) return hit;
  const keys = new Set(cachedZoneTiles(state, floorId, center, clamped, cache).map((t) => t.y * width + t.x));
  map.set(key, keys);
  return keys;
}

/** True when `zone` covers `pos` on `zone.floor` (excluding tiles behind walls/closed doors). */
export function zoneCovers(state: RunState, zone: Pick<GroundZoneRecord, 'floor' | 'pos' | 'radius'>, pos: Pos): boolean {
  if (distance(pos, zone.pos) > zone.radius) return false;
  return zoneTiles(state, zone.floor, zone.pos, zone.radius).some((t) => t.x === pos.x && t.y === pos.y);
}

/** True when `zone` acts on actors of `faction`. */
export function zoneAffectsFaction(zone: Pick<GroundZoneRecord, 'faction' | 'affects'>, faction: Faction): boolean {
  if (zone.affects === 'both') return true;
  return zone.affects === 'allies' ? faction === zone.faction : faction !== zone.faction;
}

/** True when a `removeStatus` effect strips helpful statuses (either by `which` or explicit status list). */
function isHarmfulRemoval(e: Extract<ZoneTickEffect, { kind: 'removeStatus' }>): boolean {
  return e.which === 'helpful' || (e.statuses?.some((id) => !STATUSES.has(id) || !STATUSES.get(id).harmful) === true);
}

/** Polarity summary of a zone's tick effects. */
export function zoneEffectsPolarity(effects: readonly ZoneTickEffect[]): { helpful: boolean; harmful: boolean; heals: boolean } {
  let helpful = false;
  let harmful = false;
  let heals = false;
  for (const e of effects) {
    switch (e.kind) {
      case 'heal':
        helpful = true;
        heals = true;
        break;
      case 'ward':
      case 'identify':
      case 'uncurse':
        helpful = true;
        break;
      case 'damage':
      case 'pushBack':
        harmful = true;
        break;
      case 'removeStatus':
        // Stripping helpful statuses hurts; cleansing harmful statuses helps.
        if (e.which === 'helpful') harmful = true;
        else if (e.which === 'harmful') helpful = true;
        else {
          for (const id of e.statuses ?? []) {
            if (STATUSES.has(id) && STATUSES.get(id).harmful) helpful = true;
            else harmful = true;
          }
        }
        break;
      case 'applyStatus':
        if (STATUSES.has(e.status) && STATUSES.get(e.status).harmful) harmful = true;
        else helpful = true;
        break;
    }
  }
  return { helpful, harmful, heals };
}

/** True when `zone` applies helpful effects to `actor`. */
export function zoneHelpfulFor(zone: Pick<GroundZoneRecord, 'faction' | 'affects' | 'effects'>, actor: ActorEntity): boolean {
  return zoneAffectsFaction(zone, actor.actor.faction) && zoneEffectsPolarity(zone.effects).helpful;
}

/** True when `zone` applies harmful effects to `actor`. */
export function zoneHarmfulFor(zone: Pick<GroundZoneRecord, 'faction' | 'affects' | 'effects'>, actor: ActorEntity): boolean {
  if (actor.groveKeeper !== undefined && zone.faction === 'party') return false;
  return zoneAffectsFaction(zone, actor.actor.faction) && zoneEffectsPolarity(zone.effects).harmful;
}

/** True when `zone` restores HP to `actor`. */
export function zoneHealsActor(zone: Pick<GroundZoneRecord, 'faction' | 'affects' | 'effects'>, actor: ActorEntity): boolean {
  return zoneAffectsFaction(zone, actor.actor.faction) && zoneEffectsPolarity(zone.effects).heals;
}

/** Disposition from the party's point of view for map rendering and hover inspect. */
export function zoneDispositionForParty(zone: Pick<GroundZoneRecord, 'faction' | 'affects' | 'effects'>): ZoneDisposition {
  const pol = zoneEffectsPolarity(zone.effects);
  const hitsParty = zoneAffectsFaction(zone, 'party');
  if (hitsParty && pol.harmful) return 'harmful';
  if (hitsParty && pol.helpful) return 'helpful';
  return 'foes';
}

function tickEffectPhrase(e: ZoneTickEffect): string {
  switch (e.kind) {
    case 'heal':
      return `heal ${e.amount}/turn`;
    case 'damage':
      return `take ${e.amount} damage/turn`;
    case 'ward':
      return `gain Ward (${e.amount})`;
    case 'applyStatus':
      return `gain ${STATUSES.has(e.status) ? STATUSES.get(e.status).name : e.status}`;
    case 'pushBack':
      return `pushed ${e.tiles}`;
    case 'identify':
      return 'identify';
    case 'uncurse':
      return 'uncurse';
    case 'removeStatus':
      return removalText(e);
  }
}

/** Concise plain-text summary of a zone's per-turn effect for tooltips and hover inspect. */
export function zoneSummaryText(affects: ZoneAffects, effects: readonly ZoneTickEffect[], faction?: Faction): string {
  // "foes" reads from the party's side: a party zone's foes are the monsters ("foes", as before); a monster's cloud lands on adventurers.
  const foes = faction === undefined || faction === 'party' ? 'foes' : 'adventurers';
  const who = affects === 'both' ? 'all' : affects === 'foes' ? foes : affects;
  return `${who}: ${effects.map(tickEffectPhrase).join(', ')}`;
}

/** True when at least one open tile of `zone` is currently visible to the party (`ETH-219`). */
export function zoneVisibleToParty(state: RunState, zone: Pick<GroundZoneRecord, 'floor' | 'pos' | 'radius'>): boolean {
  const visible = partyVisible(state, zone.floor);
  const { width } = getFloor(state, zone.floor).terrain;
  return zoneTiles(state, zone.floor, zone.pos, zone.radius).some((t) => visible.cells[t.y * width + t.x] === 1);
}

function emitZoneCreated(state: RunState, emit: Emit, zone: GroundZoneRecord): void {
  emit({
    type: 'zoneCreated',
    zoneId: zone.id,
    name: zone.name,
    source: zone.source,
    faction: zone.faction,
    affects: zone.affects,
    disposition: zoneDispositionForParty(zone),
    radius: zone.radius,
    turns: zone.turnsLeft,
    floor: zone.floor,
    pos: { x: zone.pos.x, y: zone.pos.y },
    ...(zoneVisibleToParty(state, zone) ? {} : { visible: false as const }),
  });
}

function emitZoneExpired(state: RunState, emit: Emit, zone: GroundZoneRecord): void {
  emit({
    type: 'zoneExpired',
    zoneId: zone.id,
    name: zone.name,
    source: zone.source,
    disposition: zoneDispositionForParty(zone),
    floor: zone.floor,
    pos: { x: zone.pos.x, y: zone.pos.y },
    ...(zoneVisibleToParty(state, zone) ? {} : { visible: false as const }),
  });
}

/** For ground a dead monster left (ETH-414), who a status it puts on is from: nobody living, named for the ground. */
function groundSource(zone: GroundZoneRecord): { ground?: StatusSource } {
  const left = MONSTERS.has(zone.source) ? MONSTERS.get(zone.source).onDeath : undefined;
  if (zone.keeperOwner === true) return { ground: { id: zone.owner, def: FEATURE_GROVE_KEEPERS.id } };
  return left === undefined ? {} : { ground: { id: zone.owner, def: zone.source, ground: zone.name } };
}

/**
 * Runs one tick pulse for `zonesToPulse` on `floorId`.
 * Overlapping zones with the same `(source, faction)` apply at most once per actor (highest
 * `turnsLeft`, tie-broken by highest `id`).
 */
export function pulseZonesOnFloor(
  state: RunState,
  floorId: FloorId,
  zonesToPulse: readonly GroundZoneRecord[],
  emit: Emit,
  /**
   * False for a zone placed in the middle of a death (ETH-414): the caller still has its own dead to
   * settle, with their killers, and this zone can't have hurt a monster.
   */
  reap = true,
): void {
  if (zonesToPulse.length === 0) return;
  const floor = getFloor(state, floorId);
  const actors = floor.entities
    .map((id) => state.entities[id])
    .filter((e): e is ActorEntity => e?.actor !== undefined && e.actor.hp > 0)
    .sort((a, b) => a.id - b.id);

  // Precompute covered tile keys per zone once per pulse.
  const { width } = floor.terrain;
  const coveredByZone = new Map<number, Set<number>>();
  for (const z of zonesToPulse) {
    coveredByZone.set(
      z.id,
      new Set(zoneTiles(state, floorId, z.pos, z.radius).map((t) => t.y * width + t.x)),
    );
  }

  const wakes: { actor: ActorEntity; zone: GroundZoneRecord }[] = [];
  const kills: { actor: ActorEntity; zone: GroundZoneRecord }[] = [];

  for (const actor of actors) {
    if (state.entities[actor.id] === undefined || actor.actor.hp <= 0) continue;
    const key = actor.pos.y * width + actor.pos.x;
    const bestByGroup = new Map<string, GroundZoneRecord>();
    for (const z of zonesToPulse) {
      if (z.floor !== floorId) continue;
      if (!zoneAffectsFaction(z, actor.actor.faction)) continue;
      if (actor.groveKeeper !== undefined && !zoneCanAffectKeeper(z.faction, z.effects)) continue;
      if (!coveredByZone.get(z.id)?.has(key)) continue;
      const group = `${z.source}\0${z.faction}`;
      const prev = bestByGroup.get(group);
      if (prev === undefined || z.turnsLeft > prev.turnsLeft || (z.turnsLeft === prev.turnsLeft && z.id > prev.id)) {
        bestByGroup.set(group, z);
      }
    }
    if (bestByGroup.size === 0) continue;

    const winners = [...bestByGroup.values()].sort((a, b) => a.id - b.id);
    for (const z of winners) {
      if (state.entities[actor.id] === undefined || actor.actor.hp <= 0) break;
      const prevHp = actor.actor.hp;
      let stirred = false;
      for (const eff of z.effects) {
        if (state.entities[actor.id] === undefined || actor.actor.hp <= 0) break;
        if (actor.groveKeeper !== undefined && z.faction === 'party' && harmsKeeper(eff)) continue;
        const asOther: Effect = { ...eff, to: 'other' };
        const applied = runEffect(
          {
            state,
            emit,
            self: z.owner,
            other: actor.id,
            source: z.source,
            origin: { kind: 'zone', actor: z.owner },
            sourceFaction: z.faction,
            potency: 1,
            pos: z.pos,
            ...groundSource(z),
          },
          asOther,
        );
        if (
          eff.kind === 'damage' ||
          eff.kind === 'pushBack' ||
          (eff.kind === 'applyStatus' && applied === true && STATUSES.get(eff.status).harmful) ||
          (eff.kind === 'removeStatus' && isHarmfulRemoval(eff))
        ) {
          stirred = true;
        }
      }
      // Its damage is all of a zone that wakes a dormant monster (ETH-306), friend's zone or foe's.
      if (actor.actor.hp < prevHp) wakeDormant(state, actor, { zoneName: z.name }, emit);
      if ((actor.actor.hp < prevHp || stirred) && actor.monster !== undefined &&
          hostileFactions(z.faction, actor.actor.faction)) {
        wakes.push({ actor, zone: z });
      }
      if (actor.actor.hp <= 0 && actor.actor.hp < prevHp) {
        kills.push({ actor, zone: z });
      }
    }
  }
  for (const { actor, zone: z } of wakes) {
    if (state.entities[actor.id] === undefined) continue;
    const ownerEntity = state.entities[z.owner];
    const casterHere = ownerEntity?.actor !== undefined && ownerEntity.actor.hp > 0 &&
      ownerEntity.floor === z.floor && isHostile(ownerEntity, actor);
    wakeUp(state, actor, { zoneName: z.name }, emit);
    broadcastAlert(state, actor, casterHere ? ownerEntity.pos : z.pos);
  }
  for (const { actor, zone: z } of kills) {
    if (state.entities[actor.id] === undefined) continue;
    const ownerEntity = state.entities[z.owner];
    const hostileKiller =
      ownerEntity?.actor !== undefined && isHostile(ownerEntity as ActorEntity, actor) ? ownerEntity : null;
    killActor(state, actor, emit, {
      cause: z.source,
      killer: hostileKiller,
      ...(z.keeperOwner === true ? { byKeeper: true as const } : {}),
    });
  }
  if (reap) reapDead(state, floorId, emit);
}

/**
 * Places (or refreshes in place when `(floor, pos, source, faction)` matches) a ground zone,
 * emits `zoneCreated`, and immediately runs its first pulse on matching actors.
 */
export function createGroundZone(state: RunState, input: CreateZoneInput, emit: Emit, reap = true): GroundZoneRecord {
  const radius = Math.max(0, Math.min(MAX_ZONE_RADIUS, Math.floor(input.radius)));
  const turns = Math.max(1, Math.min(MAX_ZONE_TURNS, Math.floor(input.turns)));
  const pos = { x: input.pos.x, y: input.pos.y };
  const effects = input.effects.map(cloneTickEffect);
  const keeperOwner = state.entities[input.owner]?.groveKeeper === undefined ? {} : { keeperOwner: true as const };

  let list = state.domains.combat.zones;
  if (list === undefined) {
    list = [];
    state.domains.combat.zones = list;
  }

  const existingIndex = list.findIndex(
    (z) =>
      z.floor === input.floor &&
      z.pos.x === pos.x &&
      z.pos.y === pos.y &&
      z.source === input.source &&
      z.faction === input.faction,
  );
  if (existingIndex >= 0) {
    const prev = list[existingIndex] as GroundZoneRecord;
    const updated: GroundZoneRecord = {
      id: prev.id,
      floor: input.floor,
      pos,
      radius: Math.max(prev.radius, radius),
      name: input.name,
      source: input.source,
      faction: input.faction,
      owner: input.owner,
      ...keeperOwner,
      affects: input.affects,
      effects,
      turnsLeft: Math.max(prev.turnsLeft, turns),
      lastTurn: state.turn,
    };
    list[existingIndex] = updated;
    emitZoneCreated(state, emit, updated);
    pulseZonesOnFloor(state, input.floor, [updated], emit, reap);
    return updated;
  }

  // Enforce per-floor cap by evicting the zone with fewest turns left (tie-break lowest id).
  while (list.filter((z) => z.floor === input.floor).length >= MAX_ZONES_PER_FLOOR) {
    let victimIdx = -1;
    for (let i = 0; i < list.length; i++) {
      const z = list[i] as GroundZoneRecord;
      if (z.floor !== input.floor) continue;
      const best = victimIdx < 0 ? undefined : (list[victimIdx] as GroundZoneRecord);
      if (best === undefined || z.turnsLeft < best.turnsLeft || (z.turnsLeft === best.turnsLeft && z.id < best.id)) {
        victimIdx = i;
      }
    }
    if (victimIdx < 0) break;
    const [evicted] = list.splice(victimIdx, 1);
    if (evicted !== undefined) emitZoneExpired(state, emit, evicted);
  }

  const id = state.domains.combat.nextZoneId ?? 1;
  state.domains.combat.nextZoneId = id + 1;
  const record: GroundZoneRecord = {
    id,
    floor: input.floor,
    pos,
    radius,
    name: input.name,
    source: input.source,
    faction: input.faction,
    owner: input.owner,
    ...keeperOwner,
    affects: input.affects,
    effects,
    turnsLeft: turns,
    lastTurn: state.turn,
  };
  list.push(record);
  emitZoneCreated(state, emit, record);
  pulseZonesOnFloor(state, input.floor, [record], emit, reap);
  return record;
}

/**
 * Ticks ground zones by elapsed `state.turn` on active floors (floors with at least one living
 * party member). Vacated floors freeze; held possession steps (`elapsed === 0`) do not tick.
 * Emits `zoneExpired` when a zone's duration reaches 0 and deletes `zones` when empty.
 */
export function tickGroundZones(state: RunState, emit: Emit): void {
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return;

  const activeFloors = new Set<FloorId>();
  for (const id of state.party) {
    const e = state.entities[id];
    if (e?.actor !== undefined && e.actor.hp > 0) activeFloors.add(e.floor);
  }

  const byFloor = new Map<FloorId, { zone: GroundZoneRecord; steps: number }[]>();
  for (const z of list) {
    const elapsed = Math.max(0, state.turn - z.lastTurn);
    if (elapsed > 0) z.lastTurn = state.turn;
    const steps = activeFloors.has(z.floor) ? elapsed : 0;
    const group = byFloor.get(z.floor) ?? [];
    group.push({ zone: z, steps });
    byFloor.set(z.floor, group);
  }

  for (const [floorId, entries] of byFloor) {
    const maxSteps = entries.reduce((m, e) => Math.max(m, e.steps), 0);
    for (let step = 0; step < maxSteps; step++) {
      const toPulse: GroundZoneRecord[] = [];
      for (const entry of entries) {
        if (entry.steps <= 0 || entry.zone.turnsLeft <= 0) continue;
        entry.steps--;
        entry.zone.turnsLeft--;
        if (entry.zone.turnsLeft > 0) toPulse.push(entry.zone);
        else emitZoneExpired(state, emit, entry.zone);
      }
      if (toPulse.length > 0) pulseZonesOnFloor(state, floorId, toPulse, emit);
    }
  }

  const kept = list.filter((z) => z.turnsLeft > 0);
  if (kept.length === 0) delete state.domains.combat.zones;
  else state.domains.combat.zones = kept;
}

/** Every active ground zone on `floorId`. */
export function zonesOnFloor(state: RunState, floorId: FloorId): readonly GroundZoneRecord[] {
  const list = state.domains.combat.zones;
  return list === undefined ? [] : list.filter((z) => z.floor === floorId);
}

/** Effect handler for `createZone` registered in `COMBAT_DOMAIN.effectHandlers`. */
export const EFFECT_CREATE_ZONE: EffectHandler<'createZone'> = {
  kind: 'createZone',
  run(ctx, target, effect) {
    const caster = ctx.state.entities[ctx.self];
    if (caster?.actor === undefined) return;
    const turns = Math.max(1, Math.min(MAX_ZONE_TURNS, Math.round(effect.turns * ctx.potency)));
    // Ground left by a kill (ETH-461) lies where the foe fell.
    const center = ctx.fallen?.pos ?? ctx.pos ?? target.pos;
    createGroundZone(
      ctx.state,
      {
        floor: ctx.fallen?.floor ?? target.floor,
        pos: center,
        radius: effect.radius,
        turns,
        name: effect.name,
        source: ctx.source,
        faction: caster.actor.faction,
        owner: caster.id,
        affects: effect.affects,
        effects: effect.effects,
      },
      ctx.emit,
      // Placed in the middle of a death, it leaves the other fallen for the caller to settle, with their killers.
      ctx.fallen === undefined,
    );
  },
};

/** Projects active ground zones on `floor` filtered to tiles currently visible to the party (§11.6). */
export function zonesSnapshot(state: RunState, floor: FloorId): GroundZoneView[] | undefined {
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return undefined;
  const visible = partyVisible(state, floor);
  const { width } = getFloor(state, floor).terrain;
  const views: GroundZoneView[] = [];
  for (const z of list) {
    if (z.floor !== floor) continue;
    const tiles = zoneTiles(state, floor, z.pos, z.radius).filter((t) => visible.cells[t.y * width + t.x] === 1);
    if (tiles.length === 0) continue;
    views.push({
      id: z.id,
      pos: { x: z.pos.x, y: z.pos.y },
      radius: z.radius,
      name: z.name,
      source: z.source,
      faction: z.faction,
      affects: z.affects,
      disposition: zoneDispositionForParty(z),
      turnsLeft: z.turnsLeft,
      tiles,
      summary: zoneSummaryText(z.affects, z.effects, z.faction),
    });
  }
  return views.length === 0 ? undefined : views;
}

/** Invariant check for `state.domains.combat.zones` and `nextZoneId`. */
export function zoneInvariantProblems(state: RunState): string[] {
  const list = state.domains.combat.zones;
  const nextId = state.domains.combat.nextZoneId;
  const problems: string[] = [];
  if (nextId !== undefined && (!Number.isInteger(nextId) || nextId < 1)) {
    problems.push(`combat.nextZoneId has invalid value ${String(nextId)}`);
  }
  if (list === undefined) return problems;
  if (list.length === 0) {
    problems.push('combat.zones must be omitted when empty');
    return problems;
  }
  const seenIds = new Set<number>();
  for (let i = 0; i < list.length; i++) {
    const z = list[i] as GroundZoneRecord;
    if (!Number.isInteger(z.id) || z.id < 1) problems.push(`zone ${i} has invalid id ${String(z.id)}`);
    else if (seenIds.has(z.id)) problems.push(`zone ${i} duplicates id ${z.id}`);
    else seenIds.add(z.id);
    if (nextId !== undefined && z.id >= nextId) {
      problems.push(`zone ${i} id ${z.id} is >= nextZoneId ${nextId}`);
    }
    const floor = state.floors[z.floor];
    if (floor === undefined) {
      problems.push(`zone ${i} lies on unbuilt floor "${z.floor}"`);
      continue;
    }
    const { width, height } = floor.terrain;
    if (!Number.isInteger(z.pos.x) || !Number.isInteger(z.pos.y) || z.pos.x < 0 || z.pos.y < 0 || z.pos.x >= width || z.pos.y >= height) {
      problems.push(`zone ${i} at (${z.pos.x},${z.pos.y}) is outside floor "${z.floor}"`);
    } else if (floor.terrain.cells[z.pos.y * width + z.pos.x] === Terrain.Wall) {
      problems.push(`zone ${i} at (${z.pos.x},${z.pos.y}) on "${z.floor}" sits inside a wall`);
    }
    if (!Number.isInteger(z.radius) || z.radius < 0 || z.radius > MAX_ZONE_RADIUS) {
      problems.push(`zone ${i} has invalid radius ${String(z.radius)}`);
    }
    if (!Number.isInteger(z.turnsLeft) || z.turnsLeft < 1 || z.turnsLeft > MAX_ZONE_TURNS) {
      problems.push(`zone ${i} has invalid turnsLeft ${String(z.turnsLeft)}`);
    }
    if (!Number.isInteger(z.lastTurn) || z.lastTurn < 0 || z.lastTurn > state.turn) {
      problems.push(`zone ${i} has invalid lastTurn ${String(z.lastTurn)} at turn ${state.turn}`);
    }
    if (!ZONE_AFFECTS.includes(z.affects)) {
      problems.push(`zone ${i} has invalid affects "${String(z.affects)}"`);
    }
    if (z.name.length === 0 || z.source.length === 0) {
      problems.push(`zone ${i} must have non-empty name and source`);
    }
    if (z.effects.length === 0) {
      problems.push(`zone ${i} has empty effects`);
    } else {
      for (const eff of z.effects) {
        if (eff.kind === 'applyStatus' && !STATUSES.has(eff.status)) {
          problems.push(`zone ${i} names unknown status "${eff.status}"`);
        } else if (eff.kind === 'removeStatus') {
          for (const id of eff.statuses ?? []) {
            if (!STATUSES.has(id)) problems.push(`zone ${i} names unknown status "${id}"`);
          }
        }
      }
    }
  }
  return problems;
}
