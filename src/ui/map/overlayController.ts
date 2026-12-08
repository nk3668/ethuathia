/**
 * Imperative controller for the non-interactive map overlay `<canvas>` (ETH-223).
 * Owns overlay sizing, single-loop rAF / reduced-motion static expiry scheduling,
 * VFX extraction, micro HP/Ward bars, hover highlights, and off-screen edge pips.
 */
import type { Pos } from '../../core';
import type { FloorId, Snapshot, Speed } from '../../sim';
import type { SimStoreState } from '../stores/simStore';
import type { CameraMode } from './camera';
import { computeEdgePips, drawActorMicroBars, drawEdgePips, drawMapHighlights } from './edgePips';
import type { EdgePipPalette } from './edgePips';
import { drawVfx, emptyVfxState, extractVfxFromEvents, hasActiveVfx, pruneVfx, updateActorPosCache } from './vfx';
import type { ActorPosCache, TileRectFn, VfxPalette, VfxState } from './vfx';

export interface OverlayControllerConfig {
  overlayCanvas: HTMLCanvasElement | null;
  tileRect: TileRectFn;
  palette: VfxPalette & EdgePipPalette;
  fontFamily: string;
  getSnapshot: () => Snapshot | null;
  getSpeed: () => Speed;
  getMode: () => CameraMode;
  initialSeq: number;
  reducedMotion: boolean;
  mapVfx: boolean;
  mapHighlight: readonly Pos[] | null;
}

export interface OverlaySyncResult {
  shouldScheduleMap: boolean;
  shouldScheduleOverlay: boolean;
}

function get2dContext(canvas: HTMLCanvasElement | null): CanvasRenderingContext2D | null {
  try {
    return canvas?.getContext('2d') ?? null;
  } catch {
    return null;
  }
}

export class MapOverlayController {
  private readonly overlayCanvas: HTMLCanvasElement | null;
  private readonly overlayCtx: CanvasRenderingContext2D | null;
  private readonly tileRect: TileRectFn;
  private readonly palette: VfxPalette & EdgePipPalette;
  private readonly fontFamily: string;
  private readonly getSnapshot: () => Snapshot | null;
  private readonly getSpeed: () => Speed;
  private readonly getMode: () => CameraMode;
  private readonly actorPosCache: ActorPosCache = new Map();

  private vfx: VfxState = emptyVfxState();
  private lastSeq: number;
  private reducedMotion: boolean;
  private mapVfx: boolean;
  private mapHighlight: readonly Pos[] | null;
  private overlaySize = { cssW: 0, cssH: 0, dpr: 1 };
  private overlayFrame = 0;
  private staticExpiryTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(config: OverlayControllerConfig) {
    this.overlayCanvas = config.overlayCanvas;
    this.overlayCtx = get2dContext(config.overlayCanvas);
    this.tileRect = config.tileRect;
    this.palette = config.palette;
    this.fontFamily = config.fontFamily;
    this.getSnapshot = config.getSnapshot;
    this.getSpeed = config.getSpeed;
    this.getMode = config.getMode;
    this.lastSeq = config.initialSeq;
    this.reducedMotion = config.reducedMotion;
    this.mapVfx = config.mapVfx;
    this.mapHighlight = config.mapHighlight;
    updateActorPosCache(this.actorPosCache, config.getSnapshot());
  }

  private clearPendingSchedules(): void {
    if (this.overlayFrame !== 0) {
      cancelAnimationFrame(this.overlayFrame);
      this.overlayFrame = 0;
    }
    if (this.staticExpiryTimer !== undefined) {
      clearTimeout(this.staticExpiryTimer);
      this.staticExpiryTimer = undefined;
    }
  }

  private onOverlayFrame = (): void => {
    this.overlayFrame = 0;
    this.render();
  };

  private render(): void {
    if (this.overlayCtx === null || this.overlaySize.cssW <= 0 || this.overlaySize.cssH <= 0) return;
    if (this.staticExpiryTimer !== undefined) {
      clearTimeout(this.staticExpiryTimer);
      this.staticExpiryTimer = undefined;
    }
    const snap = this.getSnapshot();
    const now = performance.now();
    this.overlayCtx.setTransform(this.overlaySize.dpr, 0, 0, this.overlaySize.dpr, 0, 0);
    this.overlayCtx.clearRect(0, 0, this.overlaySize.cssW, this.overlaySize.cssH);
    if (snap === null) return;

    const speed = this.getSpeed();
    const vfxEnabled = this.mapVfx && speed !== 'max';
    if (!vfxEnabled) {
      this.vfx = emptyVfxState();
    } else {
      this.vfx = pruneVfx(this.vfx, now);
      if (this.reducedMotion && (this.vfx.rays.length > 0 || this.vfx.pulses.length > 0)) {
        this.vfx = { ...this.vfx, rays: [], pulses: [] };
      }
    }

    drawMapHighlights(this.overlayCtx, this.mapHighlight, this.tileRect, this.palette.accent);
    drawActorMicroBars(this.overlayCtx, snap, this.tileRect, this.palette);
    if (vfxEnabled && hasActiveVfx(this.vfx)) {
      drawVfx(this.overlayCtx, this.vfx, this.tileRect, now, this.palette, this.fontFamily, this.reducedMotion);
    }
    if (this.getMode() === 'follow') {
      const pips = computeEdgePips(
        snap,
        this.tileRect,
        { width: this.overlaySize.cssW, height: this.overlaySize.cssH },
        this.palette,
      );
      if (pips.length > 0) drawEdgePips(this.overlayCtx, pips, this.palette, this.fontFamily);
    }

    if (vfxEnabled && hasActiveVfx(this.vfx)) {
      if (this.reducedMotion) {
        let earliestUntil = Infinity;
        for (const c of this.vfx.callouts) {
          const until = c.startMs + c.durationMs;
          if (until < earliestUntil) earliestUntil = until;
        }
        if (Number.isFinite(earliestUntil)) {
          this.staticExpiryTimer = setTimeout(() => {
            this.staticExpiryTimer = undefined;
            this.render();
          }, Math.max(1, earliestUntil - now));
        }
      } else if (this.overlayFrame === 0) {
        this.overlayFrame = requestAnimationFrame(this.onOverlayFrame);
      }
    }
  }

  /** Resizes the backing overlay canvas to match the main map canvas. */
  resize(pixelW: number, pixelH: number, ratio: number): void {
    if (this.overlayCanvas !== null) {
      this.overlayCanvas.width = Math.max(0, Math.round(pixelW));
      this.overlayCanvas.height = Math.max(0, Math.round(pixelH));
    }
    this.overlaySize = { cssW: pixelW / ratio, cssH: pixelH / ratio, dpr: ratio };
  }

  /** Cancels any pending overlay frame and draws the overlay immediately (e.g. inline from `MapCanvas.draw`). */
  drawNow(): void {
    this.clearPendingSchedules();
    this.render();
  }

  /** Schedules a single overlay frame if one is not already pending. */
  schedule(): void {
    if (this.overlayFrame === 0 && this.overlayCtx !== null) {
      this.overlayFrame = requestAnimationFrame(this.onOverlayFrame);
    }
  }

  setOptions(reducedMotion: boolean, mapVfx: boolean): void {
    this.reducedMotion = reducedMotion;
    this.mapVfx = mapVfx;
    if (!mapVfx) {
      this.vfx = emptyVfxState();
    } else if (reducedMotion && (this.vfx.rays.length > 0 || this.vfx.pulses.length > 0)) {
      this.vfx = { ...this.vfx, rays: [], pulses: [] };
    }
  }

  setHighlight(highlight: readonly Pos[] | null): void {
    this.mapHighlight = highlight;
  }

  /** Synchronizes VFX and hit-flash state from a `simStore` update. */
  syncSim(
    s: SimStoreState,
    prev: SimStoreState,
    onHitFlash: (floor: FloorId, pos: Pos) => void,
    onResetFlashes: () => void,
  ): OverlaySyncResult {
    let shouldScheduleMap = s.snapshot !== prev.snapshot;
    let shouldScheduleOverlay = false;

    if (s.snapshot !== prev.snapshot) {
      updateActorPosCache(this.actorPosCache, s.snapshot);
      shouldScheduleOverlay = true;
    }

    if (s.nextSeq < this.lastSeq) {
      this.lastSeq = 0;
      this.actorPosCache.clear();
      updateActorPosCache(this.actorPosCache, s.snapshot);
      this.vfx = emptyVfxState();
      shouldScheduleOverlay = true;
      onResetFlashes();
    }

    if (s.speed === 'max' && hasActiveVfx(this.vfx)) {
      this.vfx = emptyVfxState();
      shouldScheduleOverlay = true;
    }

    if (s.nextSeq > this.lastSeq) {
      const fromSeq = this.lastSeq;
      this.lastSeq = s.nextSeq;
      if (!this.reducedMotion) {
        for (const item of s.events) {
          if (item.seq < fromSeq || item.event.type !== 'attacked') continue;
          onHitFlash(item.event.floor, item.event.pos);
          shouldScheduleMap = true;
        }
      }
      if (this.mapVfx && s.speed !== 'max') {
        this.vfx = extractVfxFromEvents(
          this.vfx,
          s.events,
          fromSeq,
          s.snapshot,
          this.actorPosCache,
          performance.now(),
          s.speed,
          { reducedMotion: this.reducedMotion },
        );
        shouldScheduleOverlay = true;
      }
    }

    return { shouldScheduleMap, shouldScheduleOverlay };
  }

  dispose(): void {
    this.clearPendingSchedules();
    this.vfx = emptyVfxState();
    this.actorPosCache.clear();
  }
}
