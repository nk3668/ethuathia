/**
 * Pure data model, constants, and lifecycle helpers for canvas overlay VFX (ETH-223).
 */
import type { Pos } from '../../core';
import type { EntityId, FloorId, Snapshot, Speed, ZoneDisposition } from '../../sim';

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
export const STAGGER_WINDOW_MS = 250;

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

/** Refreshes the cached actor positions from the current visible snapshot, dropping actors no longer in view. */
export function updateActorPosCache(cache: ActorPosCache, snap: Snapshot | null): void {
  cache.clear();
  if (snap === null) return;
  const floor = snap.floor.id;
  for (const m of snap.party) {
    if (m.alive) cache.set(m.id, { floor: m.floor, pos: { x: m.pos.x, y: m.pos.y } });
  }
  for (const a of snap.floor.actors) {
    cache.set(a.id, { floor, pos: { x: a.pos.x, y: a.pos.y } });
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
