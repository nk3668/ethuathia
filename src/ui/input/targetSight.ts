/**
 * Where an adventurer can aim (ETH-206): per-actor sight, reachable tiles, target candidates,
 * cursor snapping and cycling, and the footprint of an area. Uses per-actor FOV (`computeFov`
 * intersected with `snapshot.floor.visible`) rather than the party's shared sight mask, so a
 * target around a corner that only an ally sees is out of sight, as in `castProblem`,
 * `THROW_ACTION` and `SHOOT_ACTION` in the sim.
 */
import type { Pos } from '../../core';
import { ABILITIES, MAX_ZONE_RADIUS, THROW_RANGE } from '../../content';
import type { AbilityDef } from '../../content';
import { BASE_SIGHT_RADIUS, computeFov, distance, hostileFactions, isWalkable, zoneAffectsOf } from '../../sim';
import type { ActorView, EntityId, PartyMemberView, SightBlocker, Snapshot } from '../../sim';
import type { TargetingSource, TargetingState } from './targeting';

/** Returns true for tiles that block sight: non-floor tiles (walls/unknown), closed doors and curtains (ETH-305). */
export function openFloorBlocker(snap: Snapshot): SightBlocker {
  const { width, height, terrain, features } = snap.floor;
  const blocked = new Set<number>();
  for (const f of features) {
    if (f.feature.kind === 'curtain' || (f.feature.kind === 'door' && !f.feature.open)) blocked.add(f.pos.y * width + f.pos.x);
  }
  const blocks: SightBlocker = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return true;
    const i = y * width + x;
    const code = terrain[i] ?? 0;
    return code === 0 || !isWalkable(code - 1) || blocked.has(i);
  };
  // As the sim's `sightBlockers`: a curtain is seen only when the view to it is symmetric (ETH-305).
  if (features.some((f) => f.feature.kind === 'curtain')) blocks.standable = (x, y) => curtainAt(snap, x, y);
  return blocks;
}

/** True for the tile a curtain hangs on: it blocks sight, but can be stood on and aimed at (ETH-305). */
const curtainAt = (snap: Snapshot, x: number, y: number): boolean => snap.floor.features.some((f) => f.feature.kind === 'curtain' && f.pos.x === x && f.pos.y === y);

/** True if `actorId` sees a living, awake enemy within `THROW_RANGE` now: whether a throw order would fire at once (ETH-246). */
export function enemyInThrowSight(snap: Snapshot, actorId: EntityId): boolean {
  const me = snap.party.find((m) => m.id === actorId);
  if (me === undefined || !me.alive || me.floor !== snap.floor.id) return false;
  const sight = actorSightSet(snap, actorId);
  const partyIds = new Set(snap.party.map((m) => m.id));
  return snap.floor.actors.some((a) => a.hp > 0 && a.asleep !== true && !partyIds.has(a.id) && a.faction !== 'neutral' && distance(a.pos, me.pos) <= THROW_RANGE && sight.has(a.pos.y * snap.floor.width + a.pos.x));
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

export function inBounds(snap: Snapshot, p: Pos): boolean {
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
    if (blocks(x, y) && !curtainAt(snap, x, y)) continue;
    if (distance({ x, y }, member.pos) <= targeting.range) out.push({ x, y });
  }
  return out;
}

/** Candidate enemy `ActorView`s in range and per-actor sight, nearest first. */
function candidateEnemies(snap: Snapshot, actor: PartyMemberView, range: number, sight: Set<number>): ActorView[] {
  const { width } = snap.floor;
  return snap.floor.actors
    .filter(
      (a) =>
        hostileFactions('party', a.faction) &&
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

/**
 * Fallen party members on this floor within 
ange of ctor whose tile is in ctor's sight,
 * nearest first: the bodies a `fallenAlly` ability may name (the sim's `validTargets`).
 */
export function fallenBodiesIn(snap: Snapshot, actor: PartyMemberView, range: number, sight: Set<number>): PartyMemberView[] {
  const { width } = snap.floor;
  return snap.party
    .filter((m) => !m.alive && m.id !== actor.id && m.floor === snap.floor.id && distance(m.pos, actor.pos) <= range && sight.has(m.pos.y * width + m.pos.x))
    .sort((a, b) => distance(a.pos, actor.pos) - distance(b.pos, actor.pos) || a.id - b.id);
}

/** The ability a cast source names, if any. */
export function abilityDefOf(source: TargetingSource): AbilityDef | undefined {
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
    case 'fallenAlly':
      return fallenBodiesIn(snap, member, targeting.range, sight).map((m) => ({ x: m.pos.x, y: m.pos.y }));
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
  if (targeting.mode === 'fallenAlly') {
    const first = fallenBodiesIn(snap, member, targeting.range, sight)[0];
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
    // As the sim's `zoneTiles`: a curtain's tile is covered, and nothing laid on it reaches the clearing behind.
    const curtain = snap.floor.features.find((f) => f.pos.x === cursor.x && f.pos.y === cursor.y && f.feature.kind === 'curtain')?.feature;
    if (!inBounds(snap, cursor) || (blocks(cursor.x, cursor.y) && curtain === undefined)) return [];
    const clamped = Math.max(0, Math.min(MAX_ZONE_RADIUS, Math.floor(targeting.radius)));
    const indices = computeFov({ width, height, origin: cursor, radius: clamped, blocksSight: blocks })
      .filter((i) => {
        const x = i % width;
        const y = Math.floor(i / width);
        if (blocks(x, y)) return curtainAt(snap, x, y);
        const r = curtain?.kind === 'curtain' ? curtain.inside : undefined;
        return r === undefined || x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h;
      })
      .sort((a, b) => a - b);
    return indices.map((i) => ({ x: i % width, y: Math.floor(i / width) }));
  }

  if (targeting.mode === 'enemy' && targeting.radius > 0) {
    if (!inBounds(snap, cursor) || (blocks(cursor.x, cursor.y) && !curtainAt(snap, cursor.x, cursor.y))) return [];
    const sight = actorSightSet(snap, member.id);
    const out: Pos[] = [];
    for (const i of sight) {
      const x = i % width;
      const y = (i - x) / width;
      if ((!blocks(x, y) || curtainAt(snap, x, y)) && distance({ x, y }, cursor) <= targeting.radius) out.push({ x, y });
    }
    return out;
  }

  if (targeting.mode === 'areaSelf') {
    const sight = actorSightSet(snap, member.id);
    const out: Pos[] = [];
    for (const i of sight) {
      const x = i % width;
      const y = (i - x) / width;
      if ((!blocks(x, y) || curtainAt(snap, x, y)) && distance({ x, y }, member.pos) <= targeting.radius) out.push({ x, y });
    }
    return out;
  }

  return [];
}
