/**
 * Pure canvas-overlay VFX model & renderer for combat feel (ETH-223): floating combat callouts,
 * ranged/spell rays, and expanding AoE / ground-zone pulses. Kept React- and DOM-free so it can be
 * unit-tested directly without a 2D canvas.
 */
import type { Pos } from '../../core';
import { ABILITIES, STATUSES } from '../../content';
import { distance } from '../../sim';
import type { EntityId, FloorId, SimEvent, Snapshot, Speed, ZoneDisposition } from '../../sim';
import type { LoggedEvent } from '../stores/simStore';
import { contentName } from '../shell/text';

export type CalloutTone = 'damage' | 'partyDamage' | 'heal' | 'ward' | 'warn' | 'muted' | 'gold' | 'accent';

export type VfxRayKind = 'arrow' | 'hostileBolt' | 'thrown' | 'spell' | 'helpful' | 'push';

export interface FloatingCallout {
  readonly id: number;
  readonly pos: Pos;
  readonly text: string;
  readonly tone: CalloutTone;
  /** Vertical stagger slot (0, 1, 2...) when several callouts land on the same tile at once. */
  readonly slot: number;
  readonly startMs: number;
  readonly durationMs: number;
}

export interface VfxRay {
  readonly id: number;
  readonly from: Pos;
  readonly to: Pos;
  readonly kind: VfxRayKind;
  readonly startMs: number;
  readonly durationMs: number;
}

export interface VfxPulse {
  readonly id: number;
  readonly pos: Pos;
  readonly radius: number;
  readonly disposition: ZoneDisposition;
  readonly startMs: number;
  readonly durationMs: number;
}

export interface VfxState {
  readonly callouts: readonly FloatingCallout[];
  readonly rays: readonly VfxRay[];
  readonly pulses: readonly VfxPulse[];
  readonly nextId: number;
}

export type ActorPosCache = Map<EntityId, { floor: FloorId; pos: Pos }>;

export interface TileRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export type TileRectFn = (pos: Pos) => TileRect | null;

export interface VfxPalette {
  readonly text: string;
  readonly textMuted: string;
  readonly danger: string;
  readonly good: string;
  readonly mp: string;
  readonly warn: string;
  readonly accent: string;
  readonly renown: string;
  readonly background: string;
}

export const MAX_CALLOUTS = 24;
export const MAX_RAYS = 12;
export const MAX_PULSES = 12;

export const CALLOUT_MS = 750;
export const LEVELUP_CALLOUT_MS = 1100;
export const RAY_MS = 260;
export const PULSE_MS = 360;
const STAGGER_WINDOW_MS = 250;

export function emptyVfxState(): VfxState {
  return { callouts: [], rays: [], pulses: [], nextId: 1 };
}

/** Scales VFX lifetimes down at faster sim speeds; returns `0` at `'max'` to auto-suppress. */
export function speedDurationScale(speed: Speed): number {
  if (speed === 'max') return 0;
  if (speed === 8) return 0.55;
  if (speed === 4) return 0.75;
  return 1;
}

/** Refreshes the cached actor positions from the current visible snapshot. */
export function updateActorPosCache(cache: ActorPosCache, snap: Snapshot | null): void {
  if (snap === null) {
    cache.clear();
    return;
  }
  const floor = snap.floor.id;
  for (const m of snap.party) {
    if (m.alive) cache.set(m.id, { floor: m.floor, pos: { x: m.pos.x, y: m.pos.y } });
  }
  for (const a of snap.floor.actors) {
    cache.set(a.id, { floor, pos: { x: a.pos.x, y: a.pos.y } });
  }
}

function noteEventPositions(cache: ActorPosCache, batchPos: Map<EntityId, { floor: FloorId; pos: Pos }>, event: SimEvent, currentFloor: FloorId): void {
  const put = (id: EntityId, floor: FloorId, pos: Pos) => {
    const entry = { floor, pos: { x: pos.x, y: pos.y } };
    batchPos.set(id, entry);
    cache.set(id, entry);
  };
  switch (event.type) {
    case 'attacked':
      put(event.target, event.floor, event.pos);
      break;
    case 'died':
    case 'fell':
    case 'leveledUp':
    case 'abilityUsed':
    case 'guarded':
    case 'corpseConsumed':
      put(event.actor, event.floor, event.pos);
      break;
    case 'thrown':
    case 'aided':
      put(event.target, event.floor, event.pos);
      break;
    case 'pushedBack':
      put(event.actor, event.floor, event.to);
      break;
    case 'moved': {
      const prevFloor = batchPos.get(event.actor)?.floor ?? cache.get(event.actor)?.floor ?? currentFloor;
      put(event.actor, prevFloor, event.to);
      break;
    }
    case 'swapped': {
      const floorA = batchPos.get(event.actor)?.floor ?? cache.get(event.actor)?.floor ?? currentFloor;
      const floorB = batchPos.get(event.other)?.floor ?? cache.get(event.other)?.floor ?? currentFloor;
      put(event.actor, floorA, event.to);
      put(event.other, floorB, event.from);
      break;
    }
    default:
      break;
  }
}

/** Drops expired VFX entries relative to `now`. */
export function pruneVfx(state: VfxState, now: number): VfxState {
  const callouts = state.callouts.filter((c) => now - c.startMs < c.durationMs);
  const rays = state.rays.filter((r) => now - r.startMs < r.durationMs);
  const pulses = state.pulses.filter((p) => now - p.startMs < p.durationMs);
  if (callouts.length === state.callouts.length && rays.length === state.rays.length && pulses.length === state.pulses.length) {
    return state;
  }
  return { ...state, callouts, rays, pulses };
}

export function hasActiveVfx(state: VfxState): boolean {
  return state.callouts.length > 0 || state.rays.length > 0 || state.pulses.length > 0;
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
): VfxState {
  updateActorPosCache(cache, snap);
  const scale = speedDurationScale(speed);
  if (snap === null || scale === 0) return emptyVfxState();

  const floor = snap.floor.id;
  const partyIds = new Set(snap.party.map((m) => m.id));
  const cleaned = pruneVfx(prev, now);
  const callouts = [...cleaned.callouts];
  const rays = [...cleaned.rays];
  const pulses = [...cleaned.pulses];
  let nextId = cleaned.nextId;

  const batchPos = new Map<EntityId, { floor: FloorId; pos: Pos }>();
  const resolveActor = (id: EntityId): { floor: FloorId; pos: Pos } | undefined => batchPos.get(id) ?? cache.get(id);

  // Pre-scan the incoming batch so events without `pos` (e.g. `damaged` before `died`) resolve accurately.
  for (const item of events) {
    if (item.seq < fromSeq) continue;
    noteEventPositions(cache, batchPos, item.event, floor);
  }

  const pushCallout = (pos: Pos, text: string, tone: CalloutTone, baseMs = CALLOUT_MS) => {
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
    if (from.x === to.x && from.y === to.y) return;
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
          const origin = resolveActor(ev.actor);
          if (origin !== undefined && origin.floor === floor && distance(origin.pos, ev.pos) > 1) {
            pushRay(origin.pos, ev.pos, partyIds.has(ev.actor) ? 'arrow' : 'hostileBolt');
          }
        }
        break;
      }
      case 'damaged': {
        if (ev.amount <= 0) break;
        const loc = resolveActor(ev.actor);
        if (loc === undefined || loc.floor !== floor) break;
        pushCallout(loc.pos, `-${ev.amount}`, partyIds.has(ev.actor) ? 'partyDamage' : 'damage');
        break;
      }
      case 'healed': {
        if (ev.amount <= 0) break;
        const loc = resolveActor(ev.actor);
        if (loc === undefined || loc.floor !== floor) break;
        pushCallout(loc.pos, `+${ev.amount}`, 'heal');
        break;
      }
      case 'corpseConsumed': {
        if (ev.floor === floor && ev.healed > 0) {
          pushCallout(ev.pos, `+${ev.healed}`, 'heal');
        }
        break;
      }
      case 'shieldAbsorbed': {
        const loc = resolveActor(ev.actor);
        if (loc === undefined || loc.floor !== floor) break;
        if (ev.remaining === 0) pushCallout(loc.pos, '⛨ SHATTER', 'warn');
        else pushCallout(loc.pos, `⛨ -${ev.amount}`, 'ward');
        break;
      }
      case 'guarded': {
        if (ev.floor === floor) pushCallout(ev.pos, '⛨ GUARD', 'accent');
        break;
      }
      case 'missed': {
        const targetLoc = resolveActor(ev.target);
        if (targetLoc === undefined || targetLoc.floor !== floor) break;
        pushCallout(targetLoc.pos, 'MISS', 'muted');
        if (ev.ranged === true) {
          const origin = resolveActor(ev.actor);
          if (origin !== undefined && origin.floor === floor && distance(origin.pos, targetLoc.pos) > 1) {
            pushRay(origin.pos, targetLoc.pos, partyIds.has(ev.actor) ? 'arrow' : 'hostileBolt');
          }
        }
        break;
      }
      case 'statusApplied': {
        const loc = resolveActor(ev.actor);
        if (loc === undefined || loc.floor !== floor) break;
        if (ev.shield !== undefined && ev.shield > 0) {
          pushCallout(loc.pos, `⛨ +${ev.shield}`, 'ward');
        } else if (ev.mode !== 'refreshed') {
          const def = STATUSES.has(ev.status) ? STATUSES.get(ev.status) : undefined;
          const label = def?.name ?? contentName(ev.status);
          pushCallout(loc.pos, `+${label}`, def?.harmful === true ? 'partyDamage' : 'heal');
        }
        break;
      }
      case 'statusResisted': {
        const loc = resolveActor(ev.actor);
        if (loc === undefined || loc.floor !== floor) break;
        pushCallout(loc.pos, ev.by !== undefined ? 'IMMUNE' : 'RESIST', 'muted');
        break;
      }
      case 'turnLost': {
        const loc = resolveActor(ev.actor);
        if (loc === undefined || loc.floor !== floor) break;
        const name = STATUSES.has(ev.status) ? STATUSES.get(ev.status).name.toUpperCase() : 'STUNNED';
        pushCallout(loc.pos, name, 'warn');
        break;
      }
      case 'leveledUp': {
        if (ev.floor === floor) pushCallout(ev.pos, `★ LV ${ev.level}`, 'gold', LEVELUP_CALLOUT_MS);
        break;
      }
      case 'abilityTriggered': {
        if (ev.floor !== floor) break;
        const abName = ABILITIES.has(ev.ability) ? ABILITIES.get(ev.ability).name : contentName(ev.ability);
        pushCallout(ev.pos, `⚡ ${abName}`, 'accent');
        break;
      }
      case 'thrown': {
        if (ev.floor !== floor) break;
        const origin = resolveActor(ev.actor);
        if (origin !== undefined && origin.floor === floor) {
          pushRay(origin.pos, ev.pos, 'thrown');
        }
        break;
      }
      case 'abilityUsed': {
        if (ev.floor !== floor) break;
        const def = ABILITIES.has(ev.ability) ? ABILITIES.get(ev.ability) : undefined;
        const isHelpful = def !== undefined && (def.tags.includes('heal') || def.tags.includes('buff'));
        const nonSelf = ev.targets.filter((id) => id !== ev.actor);
        if (nonSelf.length > 0) {
          const primaryLoc = resolveActor(nonSelf[0] as EntityId);
          if (primaryLoc !== undefined && primaryLoc.floor === floor && distance(ev.pos, primaryLoc.pos) > 1) {
            pushRay(ev.pos, primaryLoc.pos, isHelpful ? 'helpful' : 'spell');
          }
        }
        const createsZone = def?.effects.some((e) => e.effect.kind === 'createZone') === true;
        if (def !== undefined && !createsZone && typeof def.radius === 'number' && def.radius > 0) {
          const center =
            def.target === 'enemiesAround' || def.target === 'alliesAround'
              ? ev.pos
              : nonSelf[0] !== undefined
                ? (resolveActor(nonSelf[0] as EntityId)?.pos ?? ev.pos)
                : ev.pos;
          pushPulse(center, def.radius, isHelpful ? 'helpful' : 'harmful');
        }
        break;
      }
      case 'pushedBack': {
        if (ev.floor === floor && ev.tiles > 0) {
          pushRay(ev.from, ev.to, 'push');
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

function calloutColor(tone: CalloutTone, palette: VfxPalette): string {
  switch (tone) {
    case 'damage':
      return palette.text;
    case 'partyDamage':
      return palette.danger;
    case 'heal':
      return palette.good;
    case 'ward':
      return palette.mp;
    case 'warn':
      return palette.warn;
    case 'muted':
      return palette.textMuted;
    case 'gold':
      return palette.renown;
    case 'accent':
      return palette.accent;
  }
}

function rayColor(kind: VfxRayKind, palette: VfxPalette): string {
  switch (kind) {
    case 'arrow':
      return palette.text;
    case 'hostileBolt':
      return palette.danger;
    case 'thrown':
      return palette.warn;
    case 'helpful':
      return palette.good;
    case 'spell':
      return palette.accent;
    case 'push':
      return palette.textMuted;
  }
}

/** Draws active rays, pulses, and floating combat callouts onto the overlay 2D context (CSS pixels). */
export function drawVfx(
  ctx: CanvasRenderingContext2D,
  state: VfxState,
  tileRect: TileRectFn,
  now: number,
  palette: VfxPalette,
  fontFamily: string,
): void {
  // 1. Rays
  for (const ray of state.rays) {
    const t = Math.min(1, Math.max(0, (now - ray.startMs) / ray.durationMs));
    if (t >= 1) continue;
    const fromRect = tileRect(ray.from);
    const toRect = tileRect(ray.to);
    if (fromRect === null || toRect === null) continue;
    const x0 = fromRect.x + fromRect.w / 2;
    const y0 = fromRect.y + fromRect.h / 2;
    const x1 = toRect.x + toRect.w / 2;
    const y1 = toRect.y + toRect.h / 2;
    ctx.save();
    ctx.globalAlpha = 1 - t * 0.85;
    ctx.strokeStyle = rayColor(ray.kind, palette);
    ctx.lineWidth = ray.kind === 'push' ? 1.5 : 2;
    ctx.setLineDash(ray.kind === 'spell' || ray.kind === 'helpful' ? [4, 4] : [3, 3]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // Small tip dot at destination or traveling along segment.
    const headT = Math.min(1, t * 1.6);
    const hx = x0 + (x1 - x0) * headT;
    const hy = y0 + (y1 - y0) * headT;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. AoE / Zone pulses (stroke style echoes ZoneMark so color is never sole cue)
  for (const pulse of state.pulses) {
    const t = Math.min(1, Math.max(0, (now - pulse.startMs) / pulse.durationMs));
    if (t >= 1) continue;
    const center = tileRect(pulse.pos);
    if (center === null) continue;
    const reach = (pulse.radius + 0.5) * (0.45 + 0.55 * t);
    const rx = reach * center.w;
    const ry = reach * center.h;
    const cx = center.x + center.w / 2;
    const cy = center.y + center.h / 2;
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.9;
    ctx.lineWidth = 2;
    if (pulse.disposition === 'helpful') {
      ctx.strokeStyle = palette.good;
      ctx.setLineDash([]);
    } else if (pulse.disposition === 'foes') {
      ctx.strokeStyle = palette.warn;
      ctx.setLineDash([5, 4]);
    } else {
      ctx.strokeStyle = palette.danger;
      ctx.setLineDash([2, 3]);
    }
    ctx.strokeRect(cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.restore();
  }

  // 3. Floating callouts
  for (const c of state.callouts) {
    const t = Math.min(1, Math.max(0, (now - c.startMs) / c.durationMs));
    if (t >= 1) continue;
    const rect = tileRect(c.pos);
    if (rect === null) continue;
    const alpha = t < 0.65 ? 1 : Math.max(0, (1 - t) / 0.35);
    const floatPx = t * 18;
    const staggerPx = c.slot * 13;
    const x = rect.x + rect.w / 2;
    const y = rect.y - 2 - floatPx - staggerPx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 11px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = palette.background;
    ctx.strokeText(c.text, x, y);
    ctx.fillStyle = calloutColor(c.tone, palette);
    ctx.fillText(c.text, x, y);
    ctx.restore();
  }
}
