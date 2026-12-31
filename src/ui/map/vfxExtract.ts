/**
 * Extracts floating callouts, ranged/spell rays, and AoE/zone pulses from `SimEvent` batches
 * while enforcing current tile visibility (no fog leaks) and chronological actor positions.
 */
import type { Pos } from '../../core';
import { ABILITIES, STATUSES } from '../../content';
import { distance } from '../../sim';
import type { EntityId, Snapshot, Speed, ZoneDisposition } from '../../sim';
import type { LoggedEvent } from '../stores/simStore';
import { contentName } from '../shell/text';
import {
  CALLOUT_MS,
  emptyVfxState,
  LEVELUP_CALLOUT_MS,
  MAX_CALLOUTS,
  MAX_PULSES,
  MAX_RAYS,
  pruneVfx,
  PULSE_MS,
  RAY_MS,
  speedDurationScale,
  STAGGER_WINDOW_MS,
  updateActorPosCache,
} from './vfxModel';
import type { ActorPosCache, CalloutTone, VfxRayKind, VfxState } from './vfxModel';

export interface ExtractVfxOptions {
  /** When true, keeps static callouts while suppressing rays and pulses. */
  reducedMotion?: boolean;
}

/** True when `pos` is inside `snap.floor` and currently visible to the party. */
export function isTileVisible(snap: Snapshot, pos: Pos): boolean {
  const { width, height, visible } = snap.floor;
  if (pos.x < 0 || pos.y < 0 || pos.x >= width || pos.y >= height) return false;
  return visible[pos.y * width + pos.x] === 1;
}

/**
 * Extracts floating callouts, ranged/spell rays, and AoE/zone pulses from newly arrived events
 * (`seq >= fromSeq`) on `snap.floor.id`. Auto-clears at `'max'` speed.
 */
export function extractVfxFromEvents(
  prev: VfxState,
  events: readonly LoggedEvent[],
  fromSeq: number,
  snap: Snapshot | null,
  cache: ActorPosCache,
  now: number,
  speed: Speed,
  options: ExtractVfxOptions = {},
): VfxState {
  updateActorPosCache(cache, snap);
  const scale = speedDurationScale(speed);
  if (snap === null || scale === 0) return emptyVfxState();

  const reducedMotion = options.reducedMotion === true;
  const floor = snap.floor.id;
  const partyIds = new Set(snap.party.map((m) => m.id));
  const cleaned = pruneVfx(prev, now);
  const callouts = [...cleaned.callouts];
  const rays = reducedMotion ? [] : [...cleaned.rays];
  const pulses = reducedMotion ? [] : [...cleaned.pulses];
  let nextId = cleaned.nextId;

  // Visible actors from the current snapshot only (no fogged monsters).
  const visibleActors = new Map<EntityId, Pos>();
  for (const a of snap.floor.actors) {
    visibleActors.set(a.id, { x: a.pos.x, y: a.pos.y });
  }
  for (const m of snap.party) {
    if (m.alive && m.floor === floor && isTileVisible(snap, m.pos)) {
      visibleActors.set(m.id, { x: m.pos.x, y: m.pos.y });
    }
  }

  // Reconstruct start-of-batch positions for visible actors so rays originate where actors stood
  // at the moment of attack/cast rather than where they moved later in the same batch.
  const livePos = new Map<EntityId, Pos>(visibleActors);
  const seenStart = new Set<EntityId>();
  const fallenVisible = new Map<EntityId, Pos>();

  const recordStartPos = (id: EntityId, pos: Pos) => {
    if (!visibleActors.has(id) || seenStart.has(id)) return;
    seenStart.add(id);
    livePos.set(id, { x: pos.x, y: pos.y });
  };

  for (const item of events) {
    if (item.seq < fromSeq) continue;
    const ev = item.event;
    switch (ev.type) {
      case 'moved':
        recordStartPos(ev.actor, ev.from);
        break;
      case 'swapped':
        recordStartPos(ev.actor, ev.from);
        recordStartPos(ev.other, ev.to);
        break;
      case 'pushedBack':
      case 'pulled':
        if (ev.floor === floor) recordStartPos(ev.actor, ev.from);
        break;
      case 'died':
      case 'fell':
        if (ev.floor === floor && isTileVisible(snap, ev.pos)) {
          fallenVisible.set(ev.actor, { x: ev.pos.x, y: ev.pos.y });
        }
        break;
      default:
        break;
    }
  }

  const resolveActor = (id: EntityId): Pos | undefined => livePos.get(id) ?? fallenVisible.get(id);
  const resolveRayOrigin = (id: EntityId): Pos | undefined => (visibleActors.has(id) ? livePos.get(id) : undefined);

  const pushCallout = (pos: Pos, text: string, tone: CalloutTone, baseMs = CALLOUT_MS) => {
    if (!isTileVisible(snap, pos)) return;
    const usedSlots = new Set(
      callouts
        .filter((c) => c.pos.x === pos.x && c.pos.y === pos.y && now - c.startMs < STAGGER_WINDOW_MS)
        .map((c) => c.slot),
    );
    let slot = 0;
    while (usedSlots.has(slot)) slot++;
    callouts.push({
      id: nextId++,
      pos: { x: pos.x, y: pos.y },
      text,
      tone,
      slot,
      startMs: now,
      durationMs: Math.max(120, Math.round(baseMs * scale)),
    });
  };

  const pushRay = (from: Pos, to: Pos, kind: VfxRayKind) => {
    if (reducedMotion) return;
    if (from.x === to.x && from.y === to.y) return;
    if (!isTileVisible(snap, from) || !isTileVisible(snap, to)) return;
    rays.push({
      id: nextId++,
      from: { x: from.x, y: from.y },
      to: { x: to.x, y: to.y },
      kind,
      startMs: now,
      durationMs: Math.max(80, Math.round(RAY_MS * scale)),
    });
  };

  const pushPulse = (pos: Pos, radius: number, disposition: ZoneDisposition) => {
    if (reducedMotion || !isTileVisible(snap, pos)) return;
    pulses.push({
      id: nextId++,
      pos: { x: pos.x, y: pos.y },
      radius: Math.max(0, radius),
      disposition,
      startMs: now,
      durationMs: Math.max(100, Math.round(PULSE_MS * scale)),
    });
  };

  for (const item of events) {
    if (item.seq < fromSeq) continue;
    const ev = item.event;

    switch (ev.type) {
      case 'moved':
        if (visibleActors.has(ev.actor)) livePos.set(ev.actor, { x: ev.to.x, y: ev.to.y });
        break;
      case 'swapped':
        if (visibleActors.has(ev.actor)) livePos.set(ev.actor, { x: ev.to.x, y: ev.to.y });
        if (visibleActors.has(ev.other)) livePos.set(ev.other, { x: ev.from.x, y: ev.from.y });
        break;
      case 'attacked': {
        if (ev.floor !== floor) break;
        // Skip 0-damage blows wholly absorbed by a Ward so shieldAbsorbed isn't paired with -0.
        if (ev.damage > 0) {
          const hasBonus = ev.bonuses !== undefined && ev.bonuses.length > 0;
          const isPartyTarget = partyIds.has(ev.target);
          const tone: CalloutTone = isPartyTarget ? 'partyDamage' : hasBonus ? 'accent' : 'damage';
          pushCallout(ev.pos, `-${ev.damage}${hasBonus ? '✦' : ''}`, tone);
        }
        if (ev.ranged === true) {
          const origin = resolveRayOrigin(ev.actor);
          if (origin !== undefined && distance(origin, ev.pos) > 1) {
            pushRay(origin, ev.pos, partyIds.has(ev.actor) ? 'arrow' : 'hostileBolt');
          }
        }
        break;
      }
      case 'damaged': {
        if (ev.visible === false || ev.amount <= 0) break;
        const loc = resolveActor(ev.actor);
        if (loc === undefined) break;
        pushCallout(loc, `-${ev.amount}`, partyIds.has(ev.actor) ? 'partyDamage' : 'damage');
        break;
      }
      case 'healed': {
        if (ev.visible === false || ev.amount <= 0) break;
        const loc = resolveActor(ev.actor);
        if (loc === undefined) break;
        pushCallout(loc, `+${ev.amount}`, 'heal');
        break;
      }
      case 'corpseConsumed': {
        if (ev.floor === floor && ev.healed > 0) {
          pushCallout(ev.pos, `+${ev.healed}`, 'heal');
        }
        break;
      }
      case 'shieldAbsorbed': {
        if (ev.visible === false) break;
        const loc = resolveActor(ev.actor);
        if (loc === undefined) break;
        if (ev.remaining === 0) pushCallout(loc, '⛨ SHATTER', 'warn');
        else pushCallout(loc, `⛨ -${ev.amount}`, 'ward');
        break;
      }
      case 'guarded': {
        if (ev.floor === floor) pushCallout(ev.pos, '⛨ GUARD', 'accent');
        break;
      }
      case 'missed': {
        const targetLoc = resolveActor(ev.target);
        if (targetLoc === undefined) break;
        pushCallout(targetLoc, 'MISS', 'muted');
        if (ev.ranged === true) {
          const origin = resolveRayOrigin(ev.actor);
          if (origin !== undefined && distance(origin, targetLoc) > 1) {
            pushRay(origin, targetLoc, partyIds.has(ev.actor) ? 'arrow' : 'hostileBolt');
          }
        }
        break;
      }
      case 'statusApplied': {
        if (ev.visible === false) break;
        const loc = resolveActor(ev.actor);
        if (loc === undefined) break;
        if (ev.shield !== undefined && ev.shield > 0) {
          pushCallout(loc, `⛨ +${ev.shield}`, 'ward');
        } else if (ev.mode !== 'refreshed') {
          const def = STATUSES.has(ev.status) ? STATUSES.get(ev.status) : undefined;
          const label = def?.name ?? contentName(ev.status);
          pushCallout(loc, `+${label}`, def?.harmful === true ? 'partyDamage' : 'heal');
        }
        break;
      }
      case 'statusResisted': {
        if (ev.visible === false) break;
        const loc = resolveActor(ev.actor);
        if (loc === undefined) break;
        pushCallout(loc, ev.by !== undefined ? 'IMMUNE' : 'RESIST', 'muted');
        break;
      }
      case 'turnLost': {
        if (ev.visible === false) break;
        const loc = resolveActor(ev.actor);
        if (loc === undefined) break;
        const name = STATUSES.has(ev.status) ? STATUSES.get(ev.status).name.toUpperCase() : 'STUNNED';
        pushCallout(loc, name, 'warn');
        break;
      }
      case 'leveledUp': {
        if (ev.floor === floor) pushCallout(ev.pos, `★ LV ${ev.level}`, 'gold', LEVELUP_CALLOUT_MS);
        break;
      }
      case 'abilityTriggered': {
        if (ev.floor !== floor || ev.visible === false) break;
        const abName = ABILITIES.has(ev.ability) ? ABILITIES.get(ev.ability).name : contentName(ev.ability);
        pushCallout(ev.pos, `⚡ ${abName}`, 'accent');
        break;
      }
      case 'thrown': {
        if (ev.floor !== floor) break;
        const origin = resolveRayOrigin(ev.actor);
        if (origin !== undefined) {
          pushRay(origin, ev.pos, 'thrown');
        }
        break;
      }
      case 'abilityUsed': {
        if (ev.floor !== floor || ev.visible === false) break;
        const def = ABILITIES.has(ev.ability) ? ABILITIES.get(ev.ability) : undefined;
        const isHelpful = def !== undefined && (def.tags.includes('heal') || def.tags.includes('buff'));
        const nonSelf = ev.targets.filter((id) => id !== ev.actor);
        const casterLoc = resolveRayOrigin(ev.actor);
        if (casterLoc !== undefined && nonSelf.length > 0) {
          const primaryLoc = resolveActor(nonSelf[0] as EntityId);
          if (primaryLoc !== undefined && distance(casterLoc, primaryLoc) > 1) {
            pushRay(casterLoc, primaryLoc, isHelpful ? 'helpful' : 'spell');
          }
        }
        const createsZone = def?.effects.some((e) => e.effect.kind === 'createZone') === true;
        if (def !== undefined && !createsZone && typeof def.radius === 'number' && def.radius > 0) {
          const center =
            def.target === 'enemiesAround' || def.target === 'alliesAround'
              ? ev.pos
              : nonSelf[0] !== undefined
                ? (resolveActor(nonSelf[0] as EntityId) ?? ev.pos)
                : ev.pos;
          pushPulse(center, def.radius, isHelpful ? 'helpful' : 'harmful');
        }
        break;
      }
      case 'pushedBack':
      case 'pulled': {
        if (ev.floor === floor && ev.tiles > 0) {
          if (ev.type !== 'pulled' || ev.visible !== false) {
            pushRay(ev.from, ev.to, 'push');
          }
          if (visibleActors.has(ev.actor)) livePos.set(ev.actor, { x: ev.to.x, y: ev.to.y });
        }
        break;
      }
      case 'zoneCreated': {
        if (ev.floor === floor && ev.visible !== false) {
          pushPulse(ev.pos, ev.radius, ev.disposition);
        }
        break;
      }
      default:
        break;
    }
  }

  return {
    callouts: callouts.slice(-MAX_CALLOUTS),
    rays: rays.slice(-MAX_RAYS),
    pulses: pulses.slice(-MAX_PULSES),
    nextId,
  };
}
