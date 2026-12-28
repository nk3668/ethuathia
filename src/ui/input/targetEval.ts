/**
 * Judging a targeting cursor (ETH-206): whether the tile under it is a legal target for the
 * action being aimed, the request that would be sent, who and what it affects, and the tactical
 * warnings (point-blank penalty, status immunity, friendly fire).
 */
import type { Pos } from '../../core';
import { ABILITIES, ITEMS, STATUSES } from '../../content';
import type { Effect, ZoneTickEffect } from '../../content';
import { abilityCanAffectKeeper, distance, hostileFactions, NOISE_RADIUS, POINT_BLANK_PENALTY, zoneAffectsFaction, zoneAffectsOf } from '../../sim';
import type { ActionRequest, ActorView, PartyMemberView, Snapshot } from '../../sim';
import type { AreaTone, CursorEvaluation, TargetingSource, TargetingState } from './targeting';
import { isThrowOrder, throwableEntries } from './targeting';
import { abilityDefOf, actorSightSet, areaTilesAt, fallenBodiesIn, inBounds, openFloorBlocker } from './targetSight';
import { statusLeft } from '../shell/statusLeft';

function areaToneFor(targeting: TargetingState): AreaTone {
  const def = abilityDefOf(targeting.source);
  if (def === undefined) return 'harmful';
  if (targeting.mode === 'ally' || targeting.mode === 'fallenAlly' || (targeting.mode === 'areaSelf' && def.target === 'alliesAround')) return 'helpful';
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
        pushUnique(`${actor.name} already has ${stDef.name} (${statusLeft(existing.status, existing.remaining, 't left')})`);
      }
    }
  }

  if (targeting.mode === 'tile' && areaTone === 'mixed') {
    const partyIds = new Set(snap.party.map((m) => m.id));
    const alliesHit = affected.filter((a) => partyIds.has(a.id)).map((a) => a.name);
    if (alliesHit.length > 0) pushUnique(`Also hits ally: ${alliesHit.join(', ')}`);
  }

  if (
    (targeting.source.kind === 'cast' || targeting.source.kind === 'throw') &&
    snap.floor.actors.some((a) => a.hp > 0 && a.asleep === true && a.dormant !== true && distance(a.pos, cursor) <= NOISE_RADIUS)
  ) {
    pushUnique(
      targeting.source.kind === 'throw'
        ? 'Throw noise may wake nearby sleepers.'
        : 'Cast noise may wake nearby sleepers.',
    );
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

  const { source } = targeting;
  const aimedOrder = isThrowOrder(source);
  if (aimedOrder && snap.floor.id !== targeting.floor) {
    return emptyFail('Return to the floor where you opened Throw');
  }
  if (member === undefined || !member.alive || member.floor !== snap.floor.id) {
    return emptyFail('Adventurer is no longer on this floor');
  }

  if (aimedOrder) {
    const flask = throwableEntries(snap, member.id).find((entry) => entry.index === source.packIndex)?.item;
    if (flask?.def !== source.itemDef || flask.name !== source.itemName) {
      return emptyFail('The flask changed in the pack. Reopen Throw from the current pack.');
    }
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
        return def?.target === 'alliesAround'
          ? partyIds.has(a.id) || (a.groveKeeper === true && abilityCanAffectKeeper(def))
          : hostileFactions('party', a.faction);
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
        if (a.groveKeeper === true && (def === undefined || !abilityCanAffectKeeper(def))) return false;
        return zoneAffectsFaction({ faction: 'party', affects }, a.faction);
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

  if (targeting.mode === 'fallenAlly') {
    const body = fallenBodiesIn(snap, member, targeting.range, sight).find((m) => m.pos.x === cursor.x && m.pos.y === cursor.y);
    if (body === undefined) return { ...emptyFail('No fallen ally on this tile'), areaTiles };
    return {
      valid: true,
      targetBody: body,
      affected: [],
      warnings: tacticalWarnings(snap, member, targeting, cursor, [], areaTone),
      areaTiles,
      areaTone,
      request: { id: 'cast', ability: (targeting.source as Extract<TargetingSource, { kind: 'cast' }>).abilityId, target: body.id },
    };
  }

  const actorsHere = snap.floor.actors.filter((a) => a.pos.x === cursor.x && a.pos.y === cursor.y && a.hp > 0);

  if (targeting.mode === 'ally') {
    const ally = actorsHere.find((a) => partyIds.has(a.id) || (a.groveKeeper === true && def !== undefined && abilityCanAffectKeeper(def)));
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
  const foe = actorsHere.find((a) => hostileFactions('party', a.faction));
  if (foe === undefined) return { ...emptyFail('No enemy on this tile'), areaTiles };

  let affected: ActorView[] = [foe];
  if (targeting.radius > 0) {
    const tileKeys = new Set(areaTiles.map((p) => p.y * width + p.x));
    affected = snap.floor.actors
      .filter((a) => a.hp > 0 && hostileFactions('party', a.faction) && (a.id === foe.id || tileKeys.has(a.pos.y * width + a.pos.x)))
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
