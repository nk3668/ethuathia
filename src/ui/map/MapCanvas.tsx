import { flip, FloatingPortal, offset, shift, useFloating } from '@floating-ui/react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Pos } from '../../core';
import type { Snapshot } from '../../sim';
import { ExplainCard } from '../codex/Explain';
import { confirmTargeting } from '../input/actions';
import { aimTiles, cursorEvaluation } from '../input/targetPreview';
import type { TargetingState } from '../input/targeting';
import { possessedId, togglePossession } from '../input/useKeymap';
import { useMediaQuery } from '../shell/useMediaQuery';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import type { MapFocus } from '../stores/uiStore';
import { followTarget } from './camera';
import styles from './MapCanvas.module.css';
import { MapRenderer } from './MapRenderer';
import type { MapTargetingView, MapView } from './MapRenderer';
import { describeTile, tileSubject } from './scene';
import { AsciiTheme } from './theme';
import { computeEdgePips, drawActorMicroBars, drawEdgePips, drawMapHighlights } from './edgePips';
import type { EdgePipPalette } from './edgePips';
import { drawVfx, emptyVfxState, extractVfxFromEvents, hasActiveVfx, pruneVfx, updateActorPosCache } from './vfx';
import type { ActorPosCache, VfxPalette, VfxState } from './vfx';

/** One focus-marker pulse, in milliseconds. */
export const FOCUS_PULSE_MS = 1200;

/** How long a hit flash tints a struck tile, in milliseconds (`--duration-fast`). */
export const HIT_FLASH_MS = 120;

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const NO_LINES: readonly string[] = [];

const FOG_NOTE = { visible: 'In view', remembered: 'Remembered, not in view', unknown: '' } as const;

/** The tooltip's lines for the hovered tile: what is there, then whether it is in view. */
function useTileLines(hover: Pos | null): readonly string[] {
  return useSimStore(
    useShallow((s) => {
      if (!hover || !s.snapshot) return NO_LINES;
      const info = describeTile(s.snapshot, hover);
      if (!info) return NO_LINES;
      return info.fog === 'unknown' ? info.things : [...info.things, FOG_NOTE[info.fog]];
    }),
  );
}

function samePos(a: Pos | null, b: Pos | null): boolean {
  return a === b || (a !== null && b !== null && a.x === b.x && a.y === b.y);
}

function buildMapTargeting(
  snap: Snapshot,
  targeting: TargetingState | null,
  pulse: number | null,
): MapTargetingView | null {
  if (targeting === null || targeting.floor !== snap.floor.id) return null;
  const member = snap.party.find((m) => m.id === targeting.actor && m.alive && m.floor === snap.floor.id);
  if (member === undefined) return null;
  // Cached per snapshot and targeting state, so the cursor's pulse frames only redraw.
  const evalRes = cursorEvaluation(snap, targeting);
  const aim = aimTiles(snap, targeting);
  return {
    origin: member.pos,
    inRange: aim.inRange,
    validTargets: aim.validTargets,
    areaTiles: evalRes.areaTiles,
    areaTone: evalRes.areaTone,
    affected: [...evalRes.affected.map((a) => a.pos), ...(evalRes.targetBody === undefined ? [] : [evalRes.targetBody.pos])],
    cursor: targeting.cursor,
    cursorValid: evalRes.valid,
    pulse,
  };
}

interface HitFlash {
  floor: string;
  pos: Pos;
  until: number;
}

function pushFlash(flashes: HitFlash[], floor: string, pos: Pos, until: number): void {
  const existing = flashes.find((f) => f.floor === floor && f.pos.x === pos.x && f.pos.y === pos.y);
  if (existing) existing.until = Math.max(existing.until, until);
  else flashes.push({ floor, pos: { x: pos.x, y: pos.y }, until });
}

const ARROWS: Readonly<Record<string, Pos>> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

/**
 * The dungeon map (docs/VISUAL-DESIGN.md §4): owns the canvas and hands it to a `MapRenderer`.
 * Snapshots from `simStore` are drawn at most once per animation frame, outside React's render,
 * so a fast sim never re-renders this component.
 *
 * Hovering a tile (or moving the keyboard cursor with the arrow keys while the map has focus)
 * outlines it and shows a tooltip naming what is there. Clicking an adventurer, or pressing
 * Enter on one, selects it. A map focus from `uiStore` (a clicked highlight) is centered and
 * marked with corner brackets while it is on the shown floor; Escape clears it. While the run is
 * auto-paused on it the brackets pulse, unless the player prefers reduced motion.
 */
export function MapCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<MapRenderer | null>(null);
  const scheduleRef = useRef<() => void>(() => undefined);
  const scheduleOverlayRef = useRef<() => void>(() => undefined);
  const mode = useUiStore((s) => s.mapCamera);
  const selected = useUiStore((s) => s.selected);
  const select = useUiStore((s) => s.select);
  const focus = useUiStore((s) => s.mapFocus);
  const focusMap = useUiStore((s) => s.focusMap);
  const targeting = useUiStore((s) => s.targeting);
  const moveTargetCursor = useUiStore((s) => s.moveTargetCursor);
  const cancelTargeting = useUiStore((s) => s.cancelTargeting);
  const mapVfx = useUiStore((s) => s.mapVfx);
  const mapHighlight = useUiStore((s) => s.mapHighlight);
  const autoPaused = useUiStore((s) => s.autoPaused !== null);
  const paused = useSimStore((s) => s.speed === 0);
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const reducedMotionRef = useRef(reducedMotion);
  const mapVfxRef = useRef(mapVfx);
  const mapHighlightRef = useRef(mapHighlight);
  /** The focus/targeting marker's pulse phase, or `null` while it is still. Read by `draw`. */
  const pulseRef = useRef<number | null>(null);
  const flashesRef = useRef<HitFlash[]>([]);
  const vfxRef = useRef<VfxState>(emptyVfxState());
  const actorPosCacheRef = useRef<ActorPosCache>(new Map());
  const lastSeqRef = useRef(0);
  const clearFlashTimerRef = useRef<() => void>(() => undefined);
  const depth = useSimStore((s) => s.snapshot?.floor.depth ?? null);
  const [hover, setHover] = useState<Pos | null>(null);
  const viewRef = useRef<Omit<MapView, 'focus' | 'targeting'> & { focus: MapFocus | null; targeting: TargetingState | null }>({
    mode,
    selected,
    hover,
    focus,
    targeting,
  });
  /** The pointer's position over the canvas in CSS pixels, or `null` when it is elsewhere. */
  const pointerRef = useRef<{ x: number; y: number } | null>(null);

  // Camera mode, selection, hover, and targeting are drawn on the next frame. A layout effect
  // declared before `useFloating`, so the tooltip's anchor already reads the new hover tile.
  useLayoutEffect(() => {
    viewRef.current = { mode, selected, hover, focus, targeting };
    scheduleRef.current();
  }, [mode, selected, hover, focus, targeting]);

  // Clear active hit flashes & VFX immediately if reduced motion is enabled or mapVfx is turned off.
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
    mapVfxRef.current = mapVfx;
    if (!reducedMotion && mapVfx) {
      scheduleOverlayRef.current();
      return;
    }
    if (reducedMotion) {
      flashesRef.current = [];
      clearFlashTimerRef.current();
    }
    vfxRef.current = emptyVfxState();
    scheduleRef.current();
    scheduleOverlayRef.current();
  }, [reducedMotion, mapVfx]);

  useLayoutEffect(() => {
    mapHighlightRef.current = mapHighlight;
    scheduleOverlayRef.current();
  }, [mapHighlight]);

  // Pulse the focus or targeting cursor marker: one redraw per animation frame.
  const pulsing = ((focus !== null && autoPaused && paused) || targeting !== null) && !reducedMotion;
  useEffect(() => {
    if (!pulsing) {
      pulseRef.current = null;
      scheduleRef.current();
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      pulseRef.current = ((now - start) % FOCUS_PULSE_MS) / FOCUS_PULSE_MS;
      scheduleRef.current();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      pulseRef.current = null;
      scheduleRef.current();
    };
  }, [pulsing]);

  const lines = useTileLines(hover);
  const subject = useSimStore((s) => (hover && s.snapshot ? tileSubject(s.snapshot, hover) : null));
  const tooltipOpen = targeting === null && hover !== null && lines.length > 0;
  const tooltipId = useId();
  const [tooltip, setTooltip] = useState<HTMLElement | null>(null);
  // Anchored to the hovered tile, read when Floating UI positions the tooltip.
  const [anchor] = useState(() => ({
    getBoundingClientRect: (): DOMRect => {
      const canvas = canvasRef.current;
      const tile = viewRef.current.hover;
      const rect = tile ? rendererRef.current?.tileRect(tile) : null;
      if (!canvas || !rect) return new DOMRect();
      const box = canvas.getBoundingClientRect();
      return new DOMRect(box.left + rect.x, box.top + rect.y, rect.w, rect.h);
    },
  }));
  const { floatingStyles, update, refs } = useFloating({
    open: tooltipOpen,
    placement: 'right-start',
    elements: { floating: tooltip },
    // Floating UI takes plain numbers: 8 is --space-2.
    middleware: [offset(8), flip(), shift({ padding: 8 })],
  });
  const updateRef = useRef(update);

  useEffect(() => {
    updateRef.current = update;
  }, [update]);

  useEffect(() => {
    refs.setPositionReference(anchor);
  }, [refs, anchor]);

  // Set up the renderer once the canvas exists.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const css = getComputedStyle(canvas);
    const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const fontFamily = token('--font-mono', 'monospace');
    const background = token('--bg-app', '#0e1116');
    const vfxPalette: VfxPalette & EdgePipPalette = {
      text: token('--text', '#e3e8ee'),
      textMuted: token('--text-muted', '#97a3b3'),
      danger: token('--danger', '#e3706b'),
      good: token('--good', '#6fbf73'),
      mp: token('--mp', '#5a96db'),
      warn: token('--warn', '#e0a84a'),
      accent: token('--accent', '#e8a33d'),
      renown: token('--renown', '#e6c35c'),
      background,
      borderStrong: token('--border-strong', '#3a4656'),
    };
    const overlayCanvas = overlayRef.current;
    let overlayCtx: CanvasRenderingContext2D | null = null;
    try {
      overlayCtx = overlayCanvas?.getContext('2d') ?? null;
    } catch {
      overlayCtx = null;
    }
    let renderer: MapRenderer;
    try {
      renderer = new MapRenderer(
        canvas,
        new AsciiTheme({ fontFamily, background, badgeColor: vfxPalette.text }),
        {
          background,
          selection: vfxPalette.accent,
          hover: vfxPalette.text,
          danger: vfxPalette.danger,
          good: vfxPalette.good,
          warn: vfxPalette.warn,
        },
      );
    } catch {
      return; // No 2D canvas (e.g. a test DOM): nothing to draw on.
    }
    rendererRef.current = renderer;
    const actorPosCache = actorPosCacheRef.current;
    const initSim = useSimStore.getState();
    lastSeqRef.current = initSim.nextSeq;
    updateActorPosCache(actorPosCache, initSim.snapshot);

    let frame = 0;
    let overlayFrame = 0;
    let overlaySize = { cssW: 0, cssH: 0, dpr: 1 };
    let flashTimer: ReturnType<typeof setTimeout> | undefined;
    const clearFlashTimer = () => {
      if (flashTimer !== undefined) {
        clearTimeout(flashTimer);
        flashTimer = undefined;
      }
    };
    clearFlashTimerRef.current = clearFlashTimer;

    const drawOverlay = () => {
      overlayFrame = 0;
      if (overlayCtx === null || overlaySize.cssW <= 0 || overlaySize.cssH <= 0) return;
      const snap = useSimStore.getState().snapshot;
      const now = performance.now();
      overlayCtx.setTransform(overlaySize.dpr, 0, 0, overlaySize.dpr, 0, 0);
      overlayCtx.clearRect(0, 0, overlaySize.cssW, overlaySize.cssH);
      if (!snap) return;

      const tileRect = (pos: Pos) => renderer.tileRect(pos);
      const speed = useSimStore.getState().speed;
      const vfxEnabled = mapVfxRef.current && !reducedMotionRef.current && speed !== 'max';
      if (!vfxEnabled) {
        vfxRef.current = emptyVfxState();
      } else {
        vfxRef.current = pruneVfx(vfxRef.current, now);
      }

      drawMapHighlights(overlayCtx, mapHighlightRef.current, tileRect, vfxPalette.accent);
      drawActorMicroBars(overlayCtx, snap, tileRect, vfxPalette);
      if (vfxEnabled && hasActiveVfx(vfxRef.current)) {
        drawVfx(overlayCtx, vfxRef.current, tileRect, now, vfxPalette, fontFamily);
      }
      if (viewRef.current.mode === 'follow') {
        const pips = computeEdgePips(snap, tileRect, { width: overlaySize.cssW, height: overlaySize.cssH }, vfxPalette);
        if (pips.length > 0) drawEdgePips(overlayCtx, pips, vfxPalette, fontFamily);
      }

      if (vfxEnabled && hasActiveVfx(vfxRef.current) && overlayFrame === 0) {
        overlayFrame = requestAnimationFrame(drawOverlay);
      }
    };

    const scheduleOverlay = () => {
      if (overlayFrame === 0 && overlayCtx !== null) overlayFrame = requestAnimationFrame(drawOverlay);
    };
    scheduleOverlayRef.current = scheduleOverlay;

    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(draw);
    };
    scheduleRef.current = schedule;

    const draw = () => {
      frame = 0;
      const snap = useSimStore.getState().snapshot;
      if (!snap) {
        drawOverlay();
        return;
      }
      const start = performance.now();
      const activeFlashes = reducedMotionRef.current ? [] : flashesRef.current.filter((f) => f.until > start);
      flashesRef.current = activeFlashes;
      const floorFlashes = activeFlashes.filter((f) => f.floor === snap.floor.id).map((f) => f.pos);
      clearFlashTimer();
      if (activeFlashes.length > 0) {
        let earliestUntil = Infinity;
        for (const f of activeFlashes) if (f.until < earliestUntil) earliestUntil = f.until;
        flashTimer = setTimeout(() => {
          flashTimer = undefined;
          schedule();
        }, Math.max(1, earliestUntil - start));
      }
      const { focus: place, targeting: activeTarget, ...view } = viewRef.current;
      // A focus on another floor can't be shown; the camera follows as usual.
      renderer.draw(snap, {
        ...view,
        hover: activeTarget !== null ? null : view.hover,
        focus: place && place.floor === snap.floor.id ? place.pos : null,
        pulse: pulseRef.current,
        flashes: floorFlashes,
        targeting: buildMapTargeting(snap, activeTarget, pulseRef.current),
      });
      drawOverlay();
      if (import.meta.env.DEV) canvas.dataset.frameMs = (performance.now() - start).toFixed(2);
      // The floor may have moved under a resting pointer.
      const pointer = pointerRef.current;
      if (pointer) {
        const tile = renderer.tileAt(pointer.x, pointer.y);
        if (!samePos(tile, viewRef.current.hover)) setHover(tile);
      }
      if (viewRef.current.hover) void updateRef.current();
    };

    const dpr = () => window.devicePixelRatio || 1;
    const measure = (deviceSize?: { inlineSize: number; blockSize: number }) => {
      const ratio = dpr();
      let width = Math.round(canvas.clientWidth * ratio);
      let height = Math.round(canvas.clientHeight * ratio);
      // The exact device size, unless it disagrees with the pixel ratio (as under DevTools'
      // device emulation), when the cells would come out the wrong size.
      if (deviceSize && Math.abs(deviceSize.inlineSize - width) <= 1 && Math.abs(deviceSize.blockSize - height) <= 1) {
        width = deviceSize.inlineSize;
        height = deviceSize.blockSize;
      }
      renderer.resize(width, height, ratio);
      if (overlayCanvas !== null) {
        overlayCanvas.width = Math.max(0, Math.round(width));
        overlayCanvas.height = Math.max(0, Math.round(height));
      }
      overlaySize = { cssW: width / ratio, cssH: height / ratio, dpr: ratio };
      // Drawn now rather than next frame, so a resize never shows a cleared canvas.
      if (frame !== 0) cancelAnimationFrame(frame);
      if (overlayFrame !== 0) {
        cancelAnimationFrame(overlayFrame);
        overlayFrame = 0;
      }
      draw();
    };

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(([entry]) => measure(entry?.devicePixelContentBoxSize?.[0]));
      try {
        // Exact device pixels where supported, and a callback when only the pixel ratio changes.
        observer.observe(canvas, { box: 'device-pixel-content-box' });
      } catch {
        observer.observe(canvas);
      }
    }
    measure();

    // Moving to a screen with another pixel ratio doesn't resize the canvas in CSS pixels.
    let ratioQuery: MediaQueryList | null = null;
    const onRatioChange = () => {
      ratioQuery?.removeEventListener('change', onRatioChange);
      ratioQuery = window.matchMedia?.(`(resolution: ${dpr()}dppx)`) ?? null;
      ratioQuery?.addEventListener('change', onRatioChange);
      measure();
    };
    ratioQuery = window.matchMedia?.(`(resolution: ${dpr()}dppx)`) ?? null;
    ratioQuery?.addEventListener('change', onRatioChange);

    // Glyphs drawn before the bundled font loads use a fallback font; draw them again after.
    let disposed = false;
    const fonts = document.fonts as FontFaceSet | undefined;
    if (fonts) {
      void Promise.all([fonts.load(`400 16px ${fontFamily}`), fonts.load(`700 16px ${fontFamily}`)])
        .catch(() => undefined)
        .then(() => {
          if (disposed) return;
          renderer.invalidate();
          schedule();
        });
    }

    const unsubscribe = useSimStore.subscribe((s, prev) => {
      let shouldSchedule = s.snapshot !== prev.snapshot;
      let shouldOverlay = false;
      if (s.snapshot !== prev.snapshot) {
        updateActorPosCache(actorPosCache, s.snapshot);
        shouldOverlay = true;
      }
      if (s.nextSeq < lastSeqRef.current) {
        lastSeqRef.current = 0;
        actorPosCache.clear();
        updateActorPosCache(actorPosCache, s.snapshot);
        vfxRef.current = emptyVfxState();
        shouldOverlay = true;
        if (flashesRef.current.length > 0) {
          flashesRef.current = [];
          clearFlashTimer();
          shouldSchedule = true;
        }
      }
      if (s.speed === 'max' && hasActiveVfx(vfxRef.current)) {
        vfxRef.current = emptyVfxState();
        shouldOverlay = true;
      }
      if (s.nextSeq > lastSeqRef.current) {
        const fromSeq = lastSeqRef.current;
        lastSeqRef.current = s.nextSeq;
        if (!reducedMotionRef.current) {
          const until = performance.now() + HIT_FLASH_MS;
          for (const item of s.events) {
            if (item.seq < fromSeq || item.event.type !== 'attacked') continue;
            pushFlash(flashesRef.current, item.event.floor, item.event.pos, until);
            shouldSchedule = true;
          }
          if (mapVfxRef.current && s.speed !== 'max') {
            vfxRef.current = extractVfxFromEvents(
              vfxRef.current,
              s.events,
              fromSeq,
              s.snapshot,
              actorPosCache,
              performance.now(),
              s.speed,
            );
            shouldOverlay = true;
          }
        }
      }
      if (shouldSchedule) schedule();
      if (shouldOverlay) scheduleOverlay();
    });
    return () => {
      disposed = true;
      unsubscribe();
      clearFlashTimer();
      clearFlashTimerRef.current = () => undefined;
      flashesRef.current = [];
      vfxRef.current = emptyVfxState();
      actorPosCache.clear();
      observer?.disconnect();
      ratioQuery?.removeEventListener('change', onRatioChange);
      if (frame !== 0) cancelAnimationFrame(frame);
      if (overlayFrame !== 0) cancelAnimationFrame(overlayFrame);
      scheduleRef.current = () => undefined;
      scheduleOverlayRef.current = () => undefined;
      rendererRef.current = null;
    };
  }, []);

  const tileFromPointer = (e: MouseEvent<HTMLCanvasElement>): Pos | null => {
    const box = e.currentTarget.getBoundingClientRect();
    pointerRef.current = { x: e.clientX - box.left, y: e.clientY - box.top };
    return rendererRef.current?.tileAt(pointerRef.current.x, pointerRef.current.y) ?? null;
  };

  /** Selects the living adventurer on `tile`, if there is one. */
  const selectAt = (tile: Pos | null) => {
    const snap = useSimStore.getState().snapshot;
    if (!tile || !snap) return;
    const member = snap.party.find(
      (m) => m.alive && m.floor === snap.floor.id && m.pos.x === tile.x && m.pos.y === tile.y,
    );
    if (member) select(member.id);
  };

  /** Possesses the living adventurer on `tile` (ETH-066), or releases them if already possessed. */
  const possessAt = (tile: Pos | null) => {
    const snap = useSimStore.getState().snapshot;
    if (!tile || !snap) return;
    const member = snap.party.find(
      (m) => m.alive && m.floor === snap.floor.id && m.pos.x === tile.x && m.pos.y === tile.y,
    );
    if (!member) return;
    select(member.id);
    togglePossession();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const ui = useUiStore.getState();
    if (ui.targeting !== null || ui.palette !== null || ui.helpOpen) return;
    const snap = useSimStore.getState().snapshot;
    // While someone is possessed the arrows move them (the keymap), not the inspect cursor.
    const step = possessedId(snap) === null ? ARROWS[e.key] : undefined;
    if (step && snap) {
      e.preventDefault();
      pointerRef.current = null;
      const from = hover ?? followTarget(snap, selected)?.pos ?? { x: 0, y: 0 };
      setHover({
        x: Math.min(Math.max(from.x + (hover ? step.x : 0), 0), snap.floor.width - 1),
        y: Math.min(Math.max(from.y + (hover ? step.y : 0), 0), snap.floor.height - 1),
      });
    } else if (e.key === 'Escape' && (hover || focus)) {
      e.preventDefault();
      if (hover) setHover(null);
      else focusMap(null);
    } else if (e.key === 'Enter') {
      selectAt(hover);
    }
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        tabIndex={0}
        role="application"
        aria-roledescription="map"
        aria-label={`Dungeon map${depth === null ? '' : `, floor ${depth}`}. Arrow keys inspect tiles; Enter selects an adventurer; double-click one to possess it.`}
        aria-describedby={tooltipOpen ? tooltipId : undefined}
        onPointerMove={(e) => {
          const tile = tileFromPointer(e);
          if (!samePos(tile, hover)) setHover(tile);
          const cur = useUiStore.getState().targeting;
          if (cur !== null && tile !== null && cur.mode !== 'areaSelf') {
            moveTargetCursor(tile);
          }
        }}
        onPointerLeave={() => {
          pointerRef.current = null;
          setHover(null);
        }}
        onClick={(e) => {
          const tile = tileFromPointer(e);
          if (useUiStore.getState().targeting !== null) {
            if (tile !== null) confirmTargeting(tile);
            return;
          }
          selectAt(tile);
        }}
        onDoubleClick={(e) => {
          if (useUiStore.getState().targeting !== null) return;
          possessAt(tileFromPointer(e));
        }}
        onContextMenu={(e) => {
          if (useUiStore.getState().targeting !== null) {
            e.preventDefault();
            cancelTargeting();
          }
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          if (pointerRef.current === null) setHover(null);
        }}
      />
      <canvas ref={overlayRef} className={styles.overlay} aria-hidden="true" />
      {tooltipOpen && (
        <FloatingPortal>
          <div ref={setTooltip} id={tooltipId} role="tooltip" className={styles.tooltip} style={floatingStyles}>
            {lines.map((line, i) => (
              <div key={i} className={i === lines.length - 1 && lines.length > 1 ? styles.note : undefined}>
                {line}
              </div>
            ))}
            {subject !== null && <ExplainCard id={subject} heading={false} className={styles.explain} />}
          </div>
        </FloatingPortal>
      )}
    </>
  );
}
