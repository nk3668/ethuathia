/**
 * Pure targeting & readiness helpers for possessed casting, shooting, and throwing (ETH-206).
 *
 * Uses per-actor FOV (`computeFov` intersected with `snapshot.floor.visible`) rather than the
 * party's shared sight mask so targets around corners seen only by an ally are flagged as out of
 * sight, matching `castProblem`, `THROW_ACTION`, and `SHOOT_ACTION` in the sim.
 */
import type { Pos } from '../../core';
import {
  ABILITIES,
  isThrown,
  ITEMS,
  MAX_ZONE_RADIUS,
  STATUSES,
  THROW_RANGE,
  weaponRange,
} from '../../content';
import type { AbilityDef, Effect, ZoneTickEffect } from '../../content';
import {
  BASE_SIGHT_RADIUS,
  computeFov,
  distance,
  POINT_BLANK_PENALTY,
  Terrain,
  zoneAffectsOf,
} from '../../sim';
import type {
  AbilityView,
  ActionRequest,
  ActorView,
  EntityId,
  FloorId,
  ItemView,
  PartyMemberView,
  Snapshot,
} from '../../sim';

export type TargetingSource =
  | { kind: 'cast'; abilityId: string; slot?: number }
  | { kind: 'throw'; packIndex: number; itemDef: string; itemName: string }
  | { kind: 'shoot'; weaponDef: string; weaponName: string };

export type TargetMode = 'enemy' | 'ally' | 'tile' | 'areaSelf';

export interface TargetingState {
  actor: EntityId;
  floor: FloorId;
  source: TargetingSource;
  mode: TargetMode;
  range: number;
  radius: number;
  cursor: Pos;
  /** Hotkey that opened this targeting state; pressing it again confirms. */
  hotkey?: { code: string; shift?: boolean };
}

export type PaletteState =
  | null
  | { kind: 'abilities'; actor: EntityId; selectedIndex: number }
  | { kind: 'throw'; actor: EntityId; selectedIndex: number };

export type ShootInfo =
  | { ok: true; weaponDef: string; weaponName: string; range: number }
  | { ok: false; reason: string; packRangedName?: string };

export interface ThrowableEntry {
  index: number;
  item: ItemView;
}

export type AreaTone = 'helpful' | 'harmful' | 'mixed';

export interface CursorEvaluation {
  valid: boolean;
  reason?: string;
  targetActor?: ActorView;
  affected: ActorView[];
  warnings: string[];
  areaTiles: Pos[];
  areaTone: AreaTone;
  request?: ActionRequest;
}

/** Active (non-triggered) abilities in card order. */
export function activeAbilities(member: PartyMemberView): AbilityView[] {
  return member.abilities.filter((a) => !a.triggered);
}

/** Name of the silencing status on `actorId`, or `null` if not silenced. */
export function silencingStatusOn(snap: Snapshot, actorId: EntityId): string | null {
  const statuses = snap.domains.stats.members[actorId]?.statuses ?? [];
  for (const s of statuses) {
    if (STATUSES.has(s.status) && STATUSES.get(s.status).disables === 'abilities') {
      return STATUSES.get(s.status).name;
    }
  }
  return null;
}

/** Plain-English reason an adventurer with `mp` and `silenced` cannot cast `view`, or `null` when ready. */
export function abilityBlockerFrom(view: AbilityView, mp: number, silenced: string | null): string | null {
  if (!ABILITIES.has(view.id)) return 'Unknown ability';
  const def = ABILITIES.get(view.id);
  if (view.triggered || def.trigger !== undefined) return `${def.name} works by itself and can't be cast`;
  if (view.usedThisFloor === true) return `${def.name} was already used on this floor`;
  if (silenced !== null) return `${silenced}: cannot use abilities`;
  if (view.cooldown > 0) return `${def.name} is recovering: ${view.cooldown} ${view.cooldown === 1 ? 'turn' : 'turns'}`;
  if (mp < view.mp) return `${def.name} needs ${view.mp} MP, has ${mp}`;
  if (def.strike?.weapon === 'ranged' && view.range < 1) return `${def.name} needs a ranged weapon in hand`;
  return null;
}

/** Plain-English reason `member` cannot cast `view` right now, or `null` when ready. */
export function abilityBlocker(snap: Snapshot, member: PartyMemberView, view: AbilityView): string | null {
  return abilityBlockerFrom(view, member.mp, silencingStatusOn(snap, member.id));
}

/** Whether `member` has a ranged weapon wielded to shoot, plus its effective range. */
export function shootInfo(snap: Snapshot, member: PartyMemberView): ShootInfo {
  const pack = snap.domains.items.members[member.id];
  const main = pack?.equipped.find((w) => w.slot === 'mainHand');
  if (main !== undefined && ITEMS.has(main.def) && weaponRange(ITEMS.get(main.def)) !== undefined) {
    const base = weaponRange(ITEMS.get(main.def)) ?? 0;
    const bonus = snap.domains.stats.members[member.id]?.stats.range?.value ?? 0;
    return { ok: true, weaponDef: main.def, weaponName: main.name, range: Math.max(1, base + bonus) };
  }
  const carried = pack?.items.find((item) => ITEMS.has(item.def) && weaponRange(ITEMS.get(item.def)) !== undefined);
  return {
    ok: false,
    reason:
      carried === undefined
        ? 'No ranged weapon in hand'
        : `No ranged weapon in hand (${carried.name} is in the pack — equip it first)`,
    ...(carried === undefined ? {} : { packRangedName: carried.name }),
  };
}

/** Carried flasks that can be thrown (`throw` action). */
export function throwableEntries(snap: Snapshot, memberId: EntityId): ThrowableEntry[] {
  const items = snap.domains.items.members[memberId]?.items ?? [];
  const out: ThrowableEntry[] = [];
  items.forEach((item, index) => {
    if (item.throwable === true || (ITEMS.has(item.def) && isThrown(ITEMS.get(item.def)))) {
      out.push({ index, item });
    }
  });
  return out;
}

/** Returns true for tiles that block sight/targeting: non-floor tiles (walls/unknown) and closed doors. */
export function openFloorBlocker(snap: Snapshot): (x: number, y: number) => boolean {
  const { width, height, terrain, features } = snap.floor;
  const closedDoors = new Set<number>();
  for (const f of features) {
    if (f.feature.kind === 'door' && !f.feature.open) closedDoors.add(f.pos.y * width + f.pos.x);
  }
  return (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return true;
    const i = y * width + x;
    const code = terrain[i] ?? 0;
    return code === 0 || code - 1 !== Terrain.Floor || closedDoors.has(i);
  };
}

/** Tile keys (`y * width + x`) in `actorId`'s own field of view and currently visible on `snap.floor`. */
export function actorSightSet(snap: Snapshot, actorId: EntityId): Set<number> {
  const member = snap.party.find((m) => m.id === actorId);
  if (member === undefined || !member.alive || member.floor !== snap.floor.id) return new Set();
  const { width, height, visible } = snap.floor;
  if (member.pos.x < 0 || member.pos.y < 0 || member.pos.x >= width || member.pos.y >= height) return new Set();
  const sight = Math.max(0, snap.domains.stats.members[actorId]?.stats.sight?.value ?? BASE_SIGHT_RADIUS);
  const blocksSight = openFloorBlocker(snap);
  const indices = computeFov({ width, height, origin: member.pos, radius: sight, blocksSight });
  const out = new Set<number>();
  for (const i of indices) {
    if (visible[i] === 1) out.add(i);
  }
  return out;
}

function samePos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

function inBounds(snap: Snapshot, p: Pos): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < snap.floor.width && p.y < snap.floor.height;
}

/** Every open tile within `targeting.range` and the caster's own sight. */
export function reachableTiles(snap: Snapshot, targeting: TargetingState): Pos[] {
  const member = snap.party.find((m) => m.id === targeting.actor);
  if (member === undefined || member.floor !== snap.floor.id) return [];
  const { width } = snap.floor;
  const blocks = openFloorBlocker(snap);
  const sight = actorSightSet(snap, member.id);
  const out: Pos[] = [];
  for (const i of sight) {
    const x = i % width;
    const y = (i - x) / width;
    if (blocks(x, y)) continue;
    if (distance({ x, y }, member.pos) <= targeting.range) out.push({ x, y });
  }
  return out;
}

/** Candidate enemy `ActorView`s in range and per-actor sight, nearest first. */
function candidateEnemies(snap: Snapshot, actor: PartyMemberView, range: number, sight: Set<number>): ActorView[] {
  const { width } = snap.floor;
  const partyIds = new Set(snap.party.map((m) => m.id));
  return snap.floor.actors
    .filter(
      (a) =>
        a.faction !== 'party' &&
        !partyIds.has(a.id) &&
        a.hp > 0 &&
        sight.has(a.pos.y * width + a.pos.x) &&
        distance(a.pos, actor.pos) <= range,
    )
    .sort((a, b) => distance(a.pos, actor.pos) - distance(b.pos, actor.pos) || a.id - b.id);
}

/** Candidate ally `ActorView`s in range and per-actor sight, most wounded first. */
function candidateAllies(
  snap: Snapshot,
  actor: PartyMemberView,
  range: number,
  sight: Set<number>,
  notSelf: boolean,
): ActorView[] {
  const { width } = snap.floor;
  const partyById = new Map(snap.party.map((m) => [m.id, m]));
  return snap.floor.actors
    .filter((a) => {
      const m = partyById.get(a.id);
      if (m === undefined || !m.alive || m.floor !== snap.floor.id) return false;
      if (notSelf && m.id === actor.id) return false;
      if (m.id !== actor.id && distance(a.pos, actor.pos) > range) return false;
      return sight.has(a.pos.y * width + a.pos.x);
    })
    .sort(
      (a, b) =>
        a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp) ||
        distance(a.pos, actor.pos) - distance(b.pos, actor.pos) ||
        a.id - b.id,
    );
}

function abilityDefOf(source: TargetingSource): AbilityDef | undefined {
  return source.kind === 'cast' && ABILITIES.has(source.abilityId) ? ABILITIES.get(source.abilityId) : undefined;
}

/** Legal target tiles for cycling and map markers. */
export function validTargetsFor(snap: Snapshot, targeting: TargetingState): Pos[] {
  const member = snap.party.find((m) => m.id === targeting.actor);
  if (member === undefined || !member.alive || member.floor !== snap.floor.id) return [];
  const sight = actorSightSet(snap, member.id);
  const def = abilityDefOf(targeting.source);
  switch (targeting.mode) {
    case 'enemy':
      return candidateEnemies(snap, member, targeting.range, sight).map((a) => ({ x: a.pos.x, y: a.pos.y }));
    case 'ally':
      return candidateAllies(snap, member, targeting.range, sight, def?.notSelf === true).map((a) => ({
        x: a.pos.x,
        y: a.pos.y,
      }));
    case 'tile':
      return reachableTiles(snap, targeting);
    case 'areaSelf':
      return [{ x: member.pos.x, y: member.pos.y }];
  }
}

/** Initial auto-snap cursor position when opening targeting. */
export function initialCursor(snap: Snapshot, targeting: Omit<TargetingState, 'cursor'>): Pos {
  const member = snap.party.find((m) => m.id === targeting.actor);
  if (member === undefined) return { x: 0, y: 0 };
  const dummy: TargetingState = { ...targeting, cursor: member.pos };
  const sight = actorSightSet(snap, member.id);
  const def = abilityDefOf(targeting.source);
  if (targeting.mode === 'enemy') {
    const first = candidateEnemies(snap, member, targeting.range, sight)[0];
    return first ? { x: first.pos.x, y: first.pos.y } : { x: member.pos.x, y: member.pos.y };
  }
  if (targeting.mode === 'ally') {
    const first = candidateAllies(snap, member, targeting.range, sight, def?.notSelf === true)[0];
    return first ? { x: first.pos.x, y: first.pos.y } : { x: member.pos.x, y: member.pos.y };
  }
  if (targeting.mode === 'tile' && def !== undefined) {
    const affects = zoneAffectsOf(def);
    if (affects === 'allies') {
      const ally = candidateAllies(snap, member, targeting.range, sight, false)[0];
      if (ally) return { x: ally.pos.x, y: ally.pos.y };
    } else {
      const enemy = candidateEnemies(snap, member, targeting.range, sight)[0];
      if (enemy) return { x: enemy.pos.x, y: enemy.pos.y };
    }
    return { x: member.pos.x, y: member.pos.y };
  }
  return dummy.cursor;
}

/** Cycles `[` / `]` through valid targets (for `tile`, cycles visible actors in range). */
export function cycleTarget(snap: Snapshot, targeting: TargetingState, step: 1 | -1): Pos {
  const member = snap.party.find((m) => m.id === targeting.actor);
  if (member === undefined || !member.alive || member.floor !== snap.floor.id) return targeting.cursor;
  let candidates: Pos[];
  if (targeting.mode === 'tile') {
    const sight = actorSightSet(snap, member.id);
    const def = abilityDefOf(targeting.source);
    const affects = def === undefined ? 'foes' : zoneAffectsOf(def);
    const actors =
      affects === 'allies'
        ? candidateAllies(snap, member, targeting.range, sight, false)
        : affects === 'foes'
          ? candidateEnemies(snap, member, targeting.range, sight)
          : [
              ...candidateEnemies(snap, member, targeting.range, sight),
              ...candidateAllies(snap, member, targeting.range, sight, false),
            ];
    candidates = actors.map((a) => a.pos);
  } else {
    candidates = validTargetsFor(snap, targeting);
  }
  if (candidates.length === 0) return targeting.cursor;
  const idx = candidates.findIndex((p) => samePos(p, targeting.cursor));
  if (idx === -1) return candidates[step === 1 ? 0 : candidates.length - 1] ?? targeting.cursor;
  const next = (((idx + step) % candidates.length) + candidates.length) % candidates.length;
  return candidates[next] ?? targeting.cursor;
}

/** Footprint tiles around `cursor` (or around the caster for `areaSelf`). */
export function areaTilesAt(snap: Snapshot, targeting: TargetingState, cursor: Pos): Pos[] {
  const member = snap.party.find((m) => m.id === targeting.actor);
  if (member === undefined || member.floor !== snap.floor.id) return [];
  const blocks = openFloorBlocker(snap);
  const { width, height } = snap.floor;

  if (targeting.mode === 'tile') {
    if (!inBounds(snap, cursor) || blocks(cursor.x, cursor.y)) return [];
    const clamped = Math.max(0, Math.min(MAX_ZONE_RADIUS, Math.floor(targeting.radius)));
    const indices = computeFov({ width, height, origin: cursor, radius: clamped, blocksSight: blocks })
      .filter((i) => !blocks(i % width, Math.floor(i / width)))
      .sort((a, b) => a - b);
    return indices.map((i) => ({ x: i % width, y: Math.floor(i / width) }));
  }

  if (targeting.mode === 'enemy' && targeting.radius > 0) {
    if (!inBounds(snap, cursor) || blocks(cursor.x, cursor.y)) return [];
    const sight = actorSightSet(snap, member.id);
    const out: Pos[] = [];
    for (const i of sight) {
      const x = i % width;
      const y = (i - x) / width;
      if (!blocks(x, y) && distance({ x, y }, cursor) <= targeting.radius) out.push({ x, y });
    }
    return out;
  }

  if (targeting.mode === 'areaSelf') {
    const sight = actorSightSet(snap, member.id);
    const out: Pos[] = [];
    for (const i of sight) {
      const x = i % width;
      const y = (i - x) / width;
      if (!blocks(x, y) && distance({ x, y }, member.pos) <= targeting.radius) out.push({ x, y });
    }
    return out;
  }

  return [];
}

function areaToneFor(targeting: TargetingState): AreaTone {
  const def = abilityDefOf(targeting.source);
  if (def === undefined) return 'harmful';
  if (targeting.mode === 'ally' || targeting.mode === 'areaSelf' && def.target === 'alliesAround') return 'helpful';
  if (targeting.mode === 'tile') {
    const affects = zoneAffectsOf(def);
    return affects === 'allies' ? 'helpful' : affects === 'both' ? 'mixed' : 'harmful';
  }
  return 'harmful';
}

function appliedStatusesOf(source: TargetingSource): string[] {
  const list: string[] = [];
  const collect = (effects: readonly (Effect | ZoneTickEffect)[]) => {
    for (const e of effects) {
      if (e.kind === 'applyStatus' && !list.includes(e.status)) list.push(e.status);
      if (e.kind === 'createZone') collect(e.effects);
    }
  };
  if (source.kind === 'cast' && ABILITIES.has(source.abilityId)) {
    collect(ABILITIES.get(source.abilityId).effects.map((entry) => entry.effect));
  } else if (source.kind === 'throw' && ITEMS.has(source.itemDef)) {
    collect(ITEMS.get(source.itemDef).bundle?.effects ?? []);
  }
  return list;
}

function tacticalWarnings(
  snap: Snapshot,
  member: PartyMemberView,
  targeting: TargetingState,
  cursor: Pos,
  affected: ActorView[],
  areaTone: AreaTone,
): string[] {
  const warnings: string[] = [];
  const pushUnique = (msg: string) => {
    if (!warnings.includes(msg)) warnings.push(msg);
  };

  const def = abilityDefOf(targeting.source);
  const isRangedStrike = targeting.source.kind === 'shoot' || def?.strike?.weapon === 'ranged';
  if (isRangedStrike && affected.length > 0 && distance(cursor, member.pos) <= 1) {
    pushUnique(`Point-blank (−${POINT_BLANK_PENALTY} accuracy)`);
  }

  const statuses = appliedStatusesOf(targeting.source);
  for (const actor of affected) {
    const active = actor.statuses ?? [];
    for (const stId of statuses) {
      if (!STATUSES.has(stId)) continue;
      const stDef = STATUSES.get(stId);
      const blocker = active.find((s) => stDef.blockedBy?.includes(s.status) === true);
      if (blocker !== undefined) {
        const blockerName = STATUSES.has(blocker.status) ? STATUSES.get(blocker.status).name : blocker.status;
        pushUnique(`${actor.name} is ${blockerName} — ${stDef.name} will not land`);
        continue;
      }
      const existing = active.find((s) => s.status === stId);
      if (existing !== undefined) {
        pushUnique(`${actor.name} already has ${stDef.name} (${existing.remaining}t left)`);
      }
    }
  }

  if (targeting.mode === 'tile' && areaTone === 'mixed') {
    const partyIds = new Set(snap.party.map((m) => m.id));
    const alliesHit = affected.filter((a) => partyIds.has(a.id)).map((a) => a.name);
    if (alliesHit.length > 0) pushUnique(`Also hits ally: ${alliesHit.join(', ')}`);
  }

  return warnings;
}

/** Validates `cursor` against the sim's rules, returning the request and live tactical feedback. */
export function evaluateCursor(snap: Snapshot, targeting: TargetingState, cursor: Pos): CursorEvaluation {
  const member = snap.party.find((m) => m.id === targeting.actor);
  const areaTone = areaToneFor(targeting);
  const emptyFail = (reason: string): CursorEvaluation => ({
    valid: false,
    reason,
    affected: [],
    warnings: [],
    areaTiles: [],
    areaTone,
  });

  if (member === undefined || !member.alive || member.floor !== snap.floor.id) {
    return emptyFail('Adventurer is no longer on this floor');
  }

  const def = abilityDefOf(targeting.source);
  const sight = actorSightSet(snap, member.id);
  const blocks = openFloorBlocker(snap);
  const { width } = snap.floor;
  const partyIds = new Set(snap.party.map((m) => m.id));

  if (targeting.mode === 'areaSelf') {
    const areaTiles = areaTilesAt(snap, targeting, member.pos);
    const tileKeys = new Set(areaTiles.map((p) => p.y * width + p.x));
    const affected = snap.floor.actors
      .filter((a) => {
        if (!tileKeys.has(a.pos.y * width + a.pos.x) || a.hp <= 0) return false;
        return def?.target === 'alliesAround' ? partyIds.has(a.id) : !partyIds.has(a.id);
      })
      .sort((a, b) => a.id - b.id);
    if (affected.length === 0) {
      return {
        valid: false,
        reason:
          def?.target === 'enemiesAround'
            ? `No foes within ${targeting.radius} ${targeting.radius === 1 ? 'tile' : 'tiles'}`
            : 'Nothing in range to affect',
        affected: [],
        warnings: [],
        areaTiles,
        areaTone,
      };
    }
    return {
      valid: true,
      affected,
      warnings: tacticalWarnings(snap, member, targeting, member.pos, affected, areaTone),
      areaTiles,
      areaTone,
      request: { id: 'cast', ability: (targeting.source as Extract<TargetingSource, { kind: 'cast' }>).abilityId },
    };
  }

  if (!inBounds(snap, cursor) || blocks(cursor.x, cursor.y)) {
    return emptyFail('Blocked tile');
  }

  const dist = distance(cursor, member.pos);
  if (dist > targeting.range) {
    return emptyFail(`Out of range (${dist} tiles; max ${targeting.range})`);
  }

  if (!sight.has(cursor.y * width + cursor.x)) {
    return emptyFail('Out of sight');
  }

  const areaTiles = areaTilesAt(snap, targeting, cursor);

  if (targeting.mode === 'tile') {
    const tileKeys = new Set(areaTiles.map((p) => p.y * width + p.x));
    const affects = def === undefined ? 'foes' : zoneAffectsOf(def);
    const affected = snap.floor.actors
      .filter((a) => {
        if (!tileKeys.has(a.pos.y * width + a.pos.x) || a.hp <= 0) return false;
        if (affects === 'allies') return partyIds.has(a.id);
        if (affects === 'foes') return !partyIds.has(a.id);
        return true;
      })
      .sort((a, b) => a.id - b.id);
    return {
      valid: true,
      affected,
      warnings: tacticalWarnings(snap, member, targeting, cursor, affected, areaTone),
      areaTiles,
      areaTone,
      request: {
        id: 'cast',
        ability: (targeting.source as Extract<TargetingSource, { kind: 'cast' }>).abilityId,
        pos: { x: cursor.x, y: cursor.y },
      },
    };
  }

  const actorsHere = snap.floor.actors.filter((a) => a.pos.x === cursor.x && a.pos.y === cursor.y && a.hp > 0);

  if (targeting.mode === 'ally') {
    const ally = actorsHere.find((a) => partyIds.has(a.id));
    if (ally === undefined) return { ...emptyFail('No ally on this tile'), areaTiles };
    if (def?.notSelf === true && ally.id === member.id) {
      return { ...emptyFail('Cannot target yourself'), targetActor: ally, areaTiles };
    }
    const affected = [ally];
    return {
      valid: true,
      targetActor: ally,
      affected,
      warnings: tacticalWarnings(snap, member, targeting, cursor, affected, areaTone),
      areaTiles,
      areaTone,
      request: {
        id: 'cast',
        ability: (targeting.source as Extract<TargetingSource, { kind: 'cast' }>).abilityId,
        target: ally.id,
      },
    };
  }

  // targeting.mode === 'enemy'
  const foe = actorsHere.find((a) => !partyIds.has(a.id));
  if (foe === undefined) return { ...emptyFail('No enemy on this tile'), areaTiles };

  let affected: ActorView[] = [foe];
  if (targeting.radius > 0) {
    const tileKeys = new Set(areaTiles.map((p) => p.y * width + p.x));
    affected = snap.floor.actors
      .filter((a) => a.hp > 0 && !partyIds.has(a.id) && (a.id === foe.id || tileKeys.has(a.pos.y * width + a.pos.x)))
      .sort((a, b) => a.id - b.id);
  }

  const request: ActionRequest =
    targeting.source.kind === 'shoot'
      ? { id: 'shoot', target: foe.id }
      : targeting.source.kind === 'throw'
        ? { id: 'throw', index: targeting.source.packIndex, target: foe.id }
        : { id: 'cast', ability: targeting.source.abilityId, target: foe.id };

  return {
    valid: true,
    targetActor: foe,
    affected,
    warnings: tacticalWarnings(snap, member, targeting, cursor, affected, areaTone),
    areaTiles,
    areaTone,
    request,
  };
}

/** Label of the action currently being targeted. */
export function targetingLabel(source: TargetingSource): string {
  switch (source.kind) {
    case 'cast':
      return ABILITIES.has(source.abilityId) ? ABILITIES.get(source.abilityId).name : source.abilityId;
    case 'throw':
      return `Throw ${source.itemName}`;
    case 'shoot':
      return `Shoot (${source.weaponName})`;
  }
}

export { THROW_RANGE };
