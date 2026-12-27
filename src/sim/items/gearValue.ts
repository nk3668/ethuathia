/**
 * Weighing gear with a tradeoff (ETH-211). `compareGear` calls two items `mixed` when one wins some
 * stats and loses others; this turns that into a number so `act.equip_upgrade` can take riveted mail
 * (+2 armor, +6 HP, -2 evasion). Each changed stat is worth its weight in "evasion points"
 * (`BASE_GEAR_WEIGHTS`, overridden by the wearer's Role pick, `TacticDef.gearWeights`), and the item
 * wins when the net is above zero.
 *
 * The weighing is a plain difference of linear sums, so it never flaps: if A beats B, B does not beat
 * A, and there are no longer cycles. Every stat gear changes has a weight (ETH-363); speed, a
 * multiplier, is weighed by the difference of the two multipliers. A change with no weight (content has
 * none, and its check keeps it so) still makes the pair unweighable, and so do triggers.
 */
import { BASE_GEAR_WEIGHTS, isWeighedChange, ROLE_WEIGHED_STATS, TACTICS, WEIGHED_STAT_OPS, WEIGHED_STATS, weighedStatLabel } from '../../content';
import type { GearWeights, WeighedStat } from '../../content';
import type { Entity } from '../state';

/** Net worth above this counts as an upgrade: float dust from scaled bundles never decides. */
export const GEAR_VALUE_EPSILON = 1e-6;

/** One changed stat in a weighing. */
export interface WeighedPart {
  stat: WeighedStat;
  /** How much the stat changes if the candidate replaces the other side. */
  delta: number;
  /** `delta` times the stat's weight. */
  value: number;
}

/** A weighing of one item against another (or against nothing). */
export interface GearWeighing {
  parts: WeighedPart[];
  /** Legendary effects counted in `net` (ETH-351): positive for the first item's, negative for the other's. */
  effects?: { name: string; value: number }[];
  /** The sum of the parts' and effects' values: above zero means the first item is worth more. */
  net: number;
  /** The Role's name when its weights differ from the base table, for the trace. */
  role?: string;
}

/** The weights `entity` weighs gear by, and the Role's name when its override changes any. */
export function gearWeightsFor(entity: Entity | undefined): { weights: Record<WeighedStat, number>; role?: string } {
  const weights = { ...BASE_GEAR_WEIGHTS };
  const id = entity?.ai?.tactics?.role;
  if (id === undefined || !TACTICS.has(id)) return { weights };
  const def = TACTICS.get(id);
  const over: GearWeights = def.gearWeights ?? {};
  let changed = false;
  for (const stat of ROLE_WEIGHED_STATS) {
    const w = over[stat];
    if (w !== undefined && w !== weights[stat]) {
      weights[stat] = w;
      changed = true;
    }
  }
  return changed ? { weights, role: def.name } : { weights };
}

/**
 * Weighs stat totals `ta` (the candidate) against `tb` (what it replaces), the maps `statTotals` makes.
 * `null` if any stat that differs has no weight, or a multiplier differs: the pair can't be weighed.
 */
export function weighTotals(ta: ReadonlyMap<string, number>, tb: ReadonlyMap<string, number>, entity: Entity | undefined): GearWeighing | null {
  const { weights, role } = gearWeightsFor(entity);
  const parts: WeighedPart[] = [];
  for (const key of new Set([...ta.keys(), ...tb.keys()])) {
    const neutral = key.startsWith('mul:') ? 1 : 0;
    const delta = (ta.get(key) ?? neutral) - (tb.get(key) ?? neutral);
    if (Math.abs(delta) <= 1e-9) continue;
    // Each stat is weighed by its one operation (speed multiplies, the rest adds); anything else makes the pair unweighable.
    const [op = '', stat = ''] = key.split(':');
    if (!isWeighedChange(op, stat)) return null;
    parts.push({ stat, delta, value: delta * weights[stat] });
  }
  parts.sort((x, y) => WEIGHED_STATS.indexOf(x.stat) - WEIGHED_STATS.indexOf(y.stat));
  const net = parts.reduce((sum, p) => sum + p.value, 0);
  // The Role is named only when its weights changed a stat that is part of this weighing.
  const named = role !== undefined && parts.some((p) => weights[p.stat] !== BASE_GEAR_WEIGHTS[p.stat]);
  return { parts, net, ...(named ? { role } : {}) };
}

/** `weighed` with the legendary effects the two items bring or take away (ETH-351). */
export function withEffects(weighed: GearWeighing, effects: { name: string; value: number }[]): GearWeighing {
  return { ...weighed, effects, net: effects.reduce((net, e) => net + e.value, weighed.net) };
}

/** "Hushcord: Hushcord’s effect (+12)": the trace line for a pick an effect decided where no stat could be weighed. */
export function effectsText(name: string, effects: { name: string; value: number }[]): string {
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}: ${effects.map((e) => `${e.name}’s effect (${num(e.value, true)})`).join(', ')}`;
}

/** `4`, `-0.5`, `+2`: a number to at most two decimals, with a sign when `plus` is set. */
function num(n: number, plus: boolean): string {
  const v = Number(n.toFixed(2));
  return `${v < 0 ? '-' : plus ? '+' : ''}${Math.abs(v)}`;
}

/** "Riveted mail (Tank weights): armor +2 (5.2), evasion -2 (-1.6), HP +6 (2.7), net +6.3": the trace line for a weighed pick. */
export function weighingText(name: string, w: GearWeighing): string {
  const head = `${name.charAt(0).toUpperCase()}${name.slice(1)}${w.role === undefined ? '' : ` (${w.role} weights)`}`;
  // A multiplier's change and status resistance are percentages.
  const change = (p: WeighedPart) => (WEIGHED_STAT_OPS[p.stat] === 'mul' ? `${num(p.delta * 100, true)}%` : `${num(p.delta, true)}${p.stat === 'statusResist' ? '%' : ''}`);
  const parts = w.parts.map((p) => `${weighedStatLabel(p.stat)} ${change(p)} (${num(p.value, false)})`);
  const effects = (w.effects ?? []).map((e) => `${e.name}’s effect (${num(e.value, true)})`);
  return `${head}: ${[...parts, ...effects].join(', ')}, net ${num(w.net, true)}`;
}
