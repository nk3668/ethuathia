/**
 * The targeting picker's overlays on the map (ETH-206): the line of fire, the cursor brackets and
 * each tile's marks (range wash, valid-target ticks, area footprint, affected ring, cursor
 * validity). `MapRenderer` calls these between tiles; they hold no state.
 *
 * Every mark has a shape of its own (solid, dashed or dotted strokes, corner ticks, a cross on an
 * invalid cursor), so color is never the only cue (CLAUDE.md §8). Colors come from the design
 * tokens, passed in as `TargetColors`.
 */
import type { Pos } from '../../core';
import type { View } from './camera';
import { parseHex } from './color';
import { TargetMark } from './scene';
import type { MapContext } from './theme';

/** The design-token colors the overlays are drawn in (`MapPalette` supplies them). */
export interface TargetTokens {
  /** Text color (`--text`): the range wash. */
  hover: string;
  /** Accent (`--accent`): valid targets, the cursor and the valid line. */
  selection: string;
  /** Danger (`--danger`): invalid cursor and harmful areas. */
  danger: string;
  /** Good (`--good`): helpful areas. */
  good: string;
  /** Warning (`--warn`): areas that help and harm. */
  warn: string;
  /** Blue (`--mp`): the ring around an affected sleeper. */
  sleeper: string;
}

/** The tokens with the transparencies the overlays use, worked out once. */
export interface TargetColors {
  selection: string;
  danger: string;
  good: string;
  sleeper: string;
  rangeWash: string;
  helpfulFill: string;
  helpfulLine: string;
  harmfulFill: string;
  harmfulLine: string;
  mixedFill: string;
  mixedLine: string;
}

function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function targetColors(tokens: TargetTokens): TargetColors {
  return {
    selection: tokens.selection,
    danger: tokens.danger,
    good: tokens.good,
    sleeper: tokens.sleeper,
    rangeWash: withAlpha(tokens.hover, 0.06),
    helpfulFill: withAlpha(tokens.good, 0.18),
    helpfulLine: withAlpha(tokens.good, 0.78),
    harmfulFill: withAlpha(tokens.danger, 0.2),
    harmfulLine: withAlpha(tokens.danger, 0.8),
    mixedFill: withAlpha(tokens.warn, 0.18),
    mixedLine: withAlpha(tokens.warn, 0.8),
  };
}

/** What every call needs: the context, the camera's cell geometry, the pixel ratio and the colors. */
export interface OverlayCtx {
  ctx: MapContext;
  view: View;
  dpr: number;
  colors: TargetColors;
}

/** Line of fire from caster to targeting cursor (solid accent when valid, dashed danger when invalid). */
export function drawTargetLine({ ctx, view, dpr, colors }: OverlayCtx, from: Pos, to: Pos, valid: boolean): void {
  const line = Math.max(1, Math.round(dpr));
  ctx.save();
  ctx.strokeStyle = valid ? colors.selection : colors.danger;
  ctx.lineWidth = valid ? line * 1.5 : line;
  ctx.setLineDash(valid ? [] : [line * 3, line * 3]);
  ctx.beginPath();
  ctx.moveTo(view.originX + (from.x + 0.5) * view.cellW, view.originY + (from.y + 0.5) * view.cellH);
  ctx.lineTo(view.originX + (to.x + 0.5) * view.cellW, view.originY + (to.y + 0.5) * view.cellH);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** Double corner brackets around a valid targeting cursor, optionally pulsing smoothly. */
export function drawTargetCursor(
  { ctx, view, dpr, colors }: OverlayCtx,
  cursor: Pos,
  floor: { width: number; height: number },
  pulse: number | null | undefined,
): void {
  const line = Math.max(1, Math.round(dpr));
  const width = line * 2;
  const spread = pulse === null || pulse === undefined ? 0.15 : 0.05 + 0.25 * ((1 - Math.cos(2 * Math.PI * pulse)) / 2);
  const spreadX = Math.round(spread * view.cellW);
  const spreadY = Math.round(spread * view.cellH);
  const half = width / 2;
  const fx0 = view.originX;
  const fy0 = view.originY;
  const fx1 = view.originX + floor.width * view.cellW;
  const fy1 = view.originY + floor.height * view.cellH;
  const x0 = Math.max(fx0, view.originX + cursor.x * view.cellW - spreadX) + half;
  const y0 = Math.max(fy0, view.originY + cursor.y * view.cellH - spreadY) + half;
  const x1 = Math.min(fx1, view.originX + (cursor.x + 1) * view.cellW + spreadX) - half;
  const y1 = Math.min(fy1, view.originY + (cursor.y + 1) * view.cellH + spreadY) - half;
  const arm = Math.max(line * 2, Math.round(Math.min(x1 - x0, y1 - y0) / 3));
  ctx.setLineDash([]);
  ctx.lineWidth = width;
  ctx.strokeStyle = colors.selection;
  for (const [cx, cy, dx, dy] of [
    [x0, y0, 1, 1],
    [x1, y0, -1, 1],
    [x0, y1, 1, -1],
    [x1, y1, -1, -1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * arm, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * arm);
    ctx.stroke();
  }
  ctx.lineWidth = line;
}

/**
 * One tile's targeting marks: range wash, valid-target corner ticks, area footprint with
 * tone-distinct strokes, affected-actor ring, and cursor validity cues.
 */
export function drawTargetMarks({ ctx, dpr, colors }: OverlayCtx, px: number, py: number, w: number, h: number, mask: number): void {
  const line = Math.max(1, Math.round(dpr));
  const tick = Math.max(2, Math.round(Math.min(w, h) * 0.24));
  const inset = line / 2;
  ctx.lineWidth = line;

  if (mask & TargetMark.InRange) {
    ctx.fillStyle = colors.rangeWash;
    ctx.fillRect(px, py, w, h);
  }

  if (mask & TargetMark.AreaHelpful) {
    ctx.fillStyle = colors.helpfulFill;
    ctx.fillRect(px, py, w, h);
    ctx.strokeStyle = colors.helpfulLine;
    ctx.setLineDash([]);
    ctx.strokeRect(px + inset, py + inset, w - line, h - line);
  } else if (mask & TargetMark.AreaHarmful) {
    ctx.fillStyle = colors.harmfulFill;
    ctx.fillRect(px, py, w, h);
    ctx.strokeStyle = colors.harmfulLine;
    ctx.setLineDash([line * 2, line * 2]);
    ctx.strokeRect(px + inset, py + inset, w - line, h - line);
    ctx.setLineDash([]);
  } else if (mask & TargetMark.AreaMixed) {
    ctx.fillStyle = colors.mixedFill;
    ctx.fillRect(px, py, w, h);
    ctx.strokeStyle = colors.mixedLine;
    ctx.setLineDash([line, line * 2]);
    ctx.strokeRect(px + inset, py + inset, w - line, h - line);
    ctx.setLineDash([]);
  }

  if (mask & TargetMark.ValidTarget) {
    ctx.strokeStyle = colors.selection;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(px + inset, py + tick);
    ctx.lineTo(px + inset, py + inset);
    ctx.lineTo(px + tick, py + inset);
    ctx.moveTo(px + w - tick, py + h - inset);
    ctx.lineTo(px + w - inset, py + h - inset);
    ctx.lineTo(px + w - inset, py + h - tick);
    ctx.stroke();
  }

  if (mask & TargetMark.CursorValid) {
    ctx.strokeStyle = colors.selection;
    ctx.setLineDash([]);
    ctx.lineWidth = line * 2;
    ctx.strokeRect(px + line, py + line, w - line * 2, h - line * 2);
    ctx.lineWidth = line;
  } else if (mask & TargetMark.CursorInvalid) {
    ctx.strokeStyle = colors.danger;
    ctx.setLineDash([line * 2, line * 2]);
    ctx.lineWidth = line * 2;
    ctx.strokeRect(px + line, py + line, w - line * 2, h - line * 2);
    ctx.setLineDash([]);
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.moveTo(px + line * 2, py + line * 2);
    ctx.lineTo(px + line * 2 + tick, py + line * 2 + tick);
    ctx.moveTo(px + w - line * 2, py + line * 2);
    ctx.lineTo(px + w - line * 2 - tick, py + line * 2 + tick);
    ctx.stroke();
  }

  if (mask & TargetMark.Affected) {
    ctx.strokeStyle = mask & TargetMark.AffectedSleeper ? colors.sleeper : mask & TargetMark.AreaHelpful ? colors.good : colors.selection;
    ctx.setLineDash([]);
    ctx.lineWidth = line * 2;
    ctx.strokeRect(px + line * 1.5, py + line * 1.5, w - line * 3, h - line * 3);
    ctx.lineWidth = line;
  }
}
