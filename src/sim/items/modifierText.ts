import type { Bundle, Modifier } from '../../content';
import { isStatId, STAT_INFO } from '../stats/statIds';

/** "Damage +2", "Evasion −1", "Speed ×1.1": one modifier in words. */
export function modifierText(m: Pick<Modifier, 'stat' | 'op' | 'value'>): string {
  const label = isStatId(m.stat) ? STAT_INFO[m.stat].label : m.stat;
  // Products of multipliers (a training penalty, ETH-372) carry float noise like 1.0150000000000001.
  if (m.op === 'mul') return `${label} ×${Number(m.value.toFixed(4))}`;
  // Attribute formulas make fractions (ETH-177): round off float noise like 2.4000000000000004.
  return `${label} ${m.value < 0 ? '−' : '+'}${Number(Math.abs(m.value).toFixed(2))}`;
}

/** The Codex and tooltips use this to describe the plain modifiers on a definition. */
export function bundleStatsText(bundles: readonly Bundle[]): string | null {
  const parts = bundles.flatMap((b) => (b.modifiers ?? []).map(modifierText));
  return parts.length === 0 ? null : parts.join(', ');
}
