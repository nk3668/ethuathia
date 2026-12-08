/**
 * Spatial awareness overlays drawn onto the map overlay canvas (ETH-223):
 * - Off-screen directional edge pips in `Follow` mode (party members, stairs, contract relics).
 * - Non-animated 2px micro HP / Ward bars under wounded or warded visible actors (`cellH >= 14`).
 * - Hover tile highlights from UI panels (e.g. Foes in Sight & Active Zones strip).
 */
import type { Pos } from '../../core';
import { CONTRACTS, ITEMS } from '../../content';
import { NEAR_DEATH_FRACTION } from '../../sim';
import type { Snapshot } from '../../sim';
import { parseHex } from './color';
import { PARTY_HUES } from './glyphs';
import type { TileRectFn } from './vfx';

export type EdgePipKind = 'ally' | 'stairsUp' | 'stairsDown' | 'relic';

export interface EdgePip {
  readonly kind: EdgePipKind;
  readonly label: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
  /** Angle in radians pointing from the viewport center toward the off-screen target. */
  readonly angle: number;
  readonly urgent?: boolean;
}

export interface EdgePipPalette {
  readonly text: string;
  readonly accent: string;
  readonly danger: string;
  readonly good: string;
  readonly mp: string;
  readonly renown: string;
  readonly background: string;
  readonly panel: string;
  readonly borderStrong: string;
}

function rgbaFromHex(hex: string, alpha: number): string {
  try {
    const [r, g, b] = parseHex(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  } catch {
    return hex;
  }
}

export const MIN_MICRO_BAR_CELL_H = 14;

/** Inner padding (CSS pixels) keeping edge pips clear of the TopBar/RunStatusPill & bottom strips. */
const PIP_PAD = { left: 16, right: 16, top: 38, bottom: 44 } as const;

function contractRelicIds(snap: Snapshot): Set<string> {
  const ids = new Set<string>();
  for (const c of snap.domains.quests.contracts) {
    if (c.complete || !CONTRACTS.has(c.contract)) continue;
    const obj = CONTRACTS.get(c.contract).objective;
    if (obj.kind === 'recover') ids.add(obj.item);
  }
  return ids;
}

function clampToEdge(
  cx: number,
  cy: number,
  tx: number,
  ty: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
): { x: number; y: number; angle: number } {
  const dx = tx - cx;
  const dy = ty - cy;
  const angle = Math.atan2(dy, dx);
  let t = Infinity;
  if (dx > 0) t = Math.min(t, (bounds.maxX - cx) / dx);
  else if (dx < 0) t = Math.min(t, (bounds.minX - cx) / dx);
  if (dy > 0) t = Math.min(t, (bounds.maxY - cy) / dy);
  else if (dy < 0) t = Math.min(t, (bounds.minY - cy) / dy);
  if (!Number.isFinite(t)) return { x: bounds.minX, y: bounds.minY, angle };
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, cx + dx * t)),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, cy + dy * t)),
    angle,
  };
}

/**
 * Computes edge pips for off-screen living allies, remembered stairs (`<`, `>`), and spotted/
 * remembered contract relics on `snap.floor.id`.
 */
export function computeEdgePips(
  snap: Snapshot,
  tileRect: TileRectFn,
  viewportCss: { width: number; height: number },
  palette: EdgePipPalette,
): EdgePip[] {
  const { width, height } = viewportCss;
  if (width <= PIP_PAD.left + PIP_PAD.right || height <= PIP_PAD.top + PIP_PAD.bottom) return [];

  const bounds = {
    minX: PIP_PAD.left,
    maxX: width - PIP_PAD.right,
    minY: PIP_PAD.top,
    maxY: height - PIP_PAD.bottom,
  };
  const vcx = width / 2;
  const vcy = height / 2;
  const pips: EdgePip[] = [];

  const maybePush = (kind: EdgePipKind, pos: Pos, label: string, color: string, urgent = false) => {
    const rect = tileRect(pos);
    if (rect === null) return;
    const tx = rect.x + rect.w / 2;
    const ty = rect.y + rect.h / 2;
    // Consider visible if the tile overlaps the inner map viewport.
    if (tx >= 4 && tx <= width - 4 && ty >= 4 && ty <= height - 4) return;
    const edge = clampToEdge(vcx, vcy, tx, ty, bounds);
    pips.push({ kind, label, color, x: edge.x, y: edge.y, angle: edge.angle, ...(urgent ? { urgent: true } : {}) });
  };

  // 1. Off-screen living party members on the shown floor.
  snap.party.forEach((m, idx) => {
    if (!m.alive || m.floor !== snap.floor.id) return;
    const slot = idx + 1;
    const lowHp = m.maxHp > 0 && m.hp / m.maxHp < NEAR_DEATH_FRACTION;
    const hue = PARTY_HUES[idx % PARTY_HUES.length] as string;
    maybePush('ally', m.pos, lowHp ? `${slot}!` : String(slot), lowHp ? palette.danger : hue, lowHp);
  });

  // 2. Remembered stairs on the shown floor.
  const allContractsDone = snap.domains.quests.contracts.length > 0 && snap.domains.quests.contracts.every((c) => c.complete);
  const headingOut = snap.domains.run.leaving || allContractsDone;
  for (const f of snap.floor.features) {
    if (f.def === 'feature.stairs_up') {
      maybePush('stairsUp', f.pos, '<', headingOut ? palette.accent : palette.text, headingOut);
    } else if (f.def === 'feature.stairs_down') {
      maybePush('stairsDown', f.pos, '>', palette.text);
    }
  }

  // 3. Spotted / remembered contract relics on the floor.
  const relicIds = contractRelicIds(snap);
  for (const item of snap.domains.items.floor) {
    const isRelic =
      relicIds.has(item.def) ||
      (item.typeUnknown !== true && ITEMS.has(item.def) && ITEMS.get(item.def).category === 'relic');
    if (isRelic) maybePush('relic', item.pos, '&', palette.renown);
  }

  return pips;
}

/** Draws directional edge pips with dark pill backing and directional chevron. */
export function drawEdgePips(
  ctx: CanvasRenderingContext2D,
  pips: readonly EdgePip[],
  palette: EdgePipPalette,
  fontFamily: string,
): void {
  for (const pip of pips) {
    const pillW = pip.label.length > 1 ? 30 : 24;
    const pillH = 18;
    const rx = Math.round(pip.x - pillW / 2);
    const ry = Math.round(pip.y - pillH / 2);
    ctx.save();
    ctx.fillStyle = rgbaFromHex(palette.panel, 0.9);
    ctx.strokeStyle = pip.urgent === true ? pip.color : palette.borderStrong;
    ctx.lineWidth = pip.urgent === true ? 1.5 : 1;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(rx, ry, pillW, pillH, 9);
    else ctx.rect(rx, ry, pillW, pillH);
    ctx.fill();
    ctx.stroke();

    // Directional chevron placed slightly toward the off-screen target on the pill's outer edge.
    const ax = pip.x + Math.cos(pip.angle) * (pillW / 2 + 3);
    const ay = pip.y + Math.sin(pip.angle) * (pillH / 2 + 3);
    ctx.translate(ax, ay);
    ctx.rotate(pip.angle);
    ctx.fillStyle = pip.color;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(-2, -3);
    ctx.lineTo(-2, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.font = `700 11px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pip.color;
    ctx.fillText(pip.label, pip.x, pip.y + 0.5);
    ctx.restore();
  }
}

/**
 * Draws non-animated 2px micro HP + Ward bars at the bottom of wounded or warded visible actors'
 * tiles when cells are tall enough (`rect.h >= MIN_MICRO_BAR_CELL_H`).
 */
export function drawActorMicroBars(
  ctx: CanvasRenderingContext2D,
  snap: Snapshot,
  tileRect: TileRectFn,
  palette: Pick<EdgePipPalette, 'danger' | 'good' | 'mp' | 'background'>,
): void {
  const partyIds = new Set(snap.party.map((m) => m.id));
  for (const a of snap.floor.actors) {
    if (a.hp <= 0 || a.maxHp <= 0) continue;
    let shield = 0;
    const statuses = partyIds.has(a.id)
      ? (snap.domains.stats.members[a.id]?.statuses ?? a.statuses ?? [])
      : (a.statuses ?? []);
    for (const s of statuses) {
      if (s.shield !== undefined && s.shield > 0) shield += s.shield;
    }
    if (a.hp >= a.maxHp && shield <= 0) continue;
    const rect = tileRect(a.pos);
    if (rect === null || rect.h < MIN_MICRO_BAR_CELL_H || rect.w < 6) continue;

    const barW = Math.max(4, Math.round(rect.w - 2));
    const x = Math.round(rect.x + 1);
    const y = Math.round(rect.y + rect.h - 3);
    const hpW = Math.round((Math.min(Math.max(0, a.hp), a.maxHp) / a.maxHp) * barW);
    const shieldW = shield > 0 ? Math.max(1, Math.min(barW, Math.round((shield / a.maxHp) * barW))) : 0;

    ctx.save();
    ctx.fillStyle = palette.background;
    ctx.fillRect(x, y, barW, 2);
    if (hpW > 0) {
      ctx.fillStyle = partyIds.has(a.id) ? palette.good : palette.danger;
      ctx.fillRect(x, y, hpW, 2);
    }
    if (shieldW > 0) {
      const shieldX = x + Math.min(hpW, barW - shieldW);
      ctx.fillStyle = palette.mp;
      ctx.fillRect(shieldX, y, shieldW, 2);
    }
    ctx.restore();
  }
}

/** Draws subtle highlight frames over tiles hovered in the Foes & Zones strip. */
export function drawMapHighlights(
  ctx: CanvasRenderingContext2D,
  tiles: readonly Pos[] | null,
  tileRect: TileRectFn,
  accent: string,
): void {
  if (tiles === null || tiles.length === 0) return;
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.fillStyle = rgbaFromHex(accent, 0.16);
  ctx.lineWidth = 1.5;
  for (const pos of tiles) {
    const rect = tileRect(pos);
    if (rect === null) continue;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeRect(rect.x + 0.75, rect.y + 0.75, Math.max(1, rect.w - 1.5), Math.max(1, rect.h - 1.5));
  }
  ctx.restore();
}
