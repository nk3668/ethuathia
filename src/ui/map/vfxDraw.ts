/**
 * Canvas 2D drawing routines for overlay VFX (ETH-223): rays, AoE/zone pulses, and floating or
 * reduced-motion static combat callouts.
 */
import type { CalloutTone, TileRectFn, VfxPalette, VfxRayKind, VfxState } from './vfxModel';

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

/**
 * Draws active rays, pulses, and combat callouts onto the overlay 2D context (CSS pixels).
 * Under `reducedMotion`, rays and pulses are skipped and callouts render statically without floating.
 */
export function drawVfx(
  ctx: CanvasRenderingContext2D,
  state: VfxState,
  tileRect: TileRectFn,
  now: number,
  palette: VfxPalette,
  fontFamily: string,
  reducedMotion = false,
): void {
  if (!reducedMotion) {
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
  }

  // 3. Floating (or static under reduced motion) callouts
  for (const c of state.callouts) {
    const t = Math.min(1, Math.max(0, (now - c.startMs) / c.durationMs));
    if (t >= 1) continue;
    const rect = tileRect(c.pos);
    if (rect === null) continue;
    const alpha = reducedMotion ? 1 : t < 0.65 ? 1 : Math.max(0, (1 - t) / 0.35);
    const floatPx = reducedMotion ? 0 : t * 18;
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
