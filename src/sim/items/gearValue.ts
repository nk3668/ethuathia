/**
 * Weighing gear with a tradeoff (ETH-211). `compareGear` calls two items `mixed` when one wins some
 * stats and loses others; this turns that into a number so `act.equip_upgrade` can take riveted mail
 * (+2 armor, +6 HP, -2 evasion). Each changed stat is worth its weight in "evasion points"
 * (`BASE_GEAR_WEIGHTS`, overridden by the wearer's Role pick, `TacticDef.gearWeights`), and the item
 * wins when the net is above zero.
 *
 * The weighing is a plain difference of linear sums, so it never flaps: if A beats B, B does not beat
 * A. A stat with no weight (speed, sight, ...) or a multiplier that differs makes the pair unweighable,
 * and the item stays held back for the player to decide.
 */
import { BASE_GEAR_WEIGHTS, TACTICS, WEIGHED_STATS, weighedStatLabel } from '../../content';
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
  /** The sum of the parts' values: above zero means the first item is worth more. */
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
  for (const stat of WEIGHED_STATS) {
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
    // Only an `add:` change to a weighed stat can be weighed; a multiplier or any other op makes the pair unweighable.
    const stat = key.slice(4);
    if (!key.startsWith('add:') || !(WEIGHED_STATS as readonly string[]).includes(stat)) return null;
    parts.push({ stat: stat as WeighedStat, delta, value: delta * weights[stat as WeighedStat] });
  }
  parts.sort((x, y) => WEIGHED_STATS.indexOf(x.stat) - WEIGHED_STATS.indexOf(y.stat));
  const net = parts.reduce((sum, p) => sum + p.value, 0);
  // The Role is named only when its weights changed a stat that is part of this weighing.
  const named = role !== undefined && parts.some((p) => weights[p.stat] !== BASE_GEAR_WEIGHTS[p.stat]);
  return { parts, net, ...(named ? { role } : {}) };
}

/** `4`, `-0.5`, `+2`: a number to at most two decimals, with a sign when `plus` is set. */
function num(n: number, plus: boolean): string {
  const v = Number(n.toFixed(2));
  return `${v < 0 ? '-' : plus ? '+' : ''}${Math.abs(v)}`;
}

/** "Riveted mail (Tank weights): armor +2 (5.2), evasion -2 (-1.6), HP +6 (2.7), net +6.3": the trace line for a weighed pick. */
export function weighingText(name: string, w: GearWeighing): string {
  const head = `${name.charAt(0).toUpperCase()}${name.slice(1)}${w.role === undefined ? '' : ` (${w.role} weights)`}`;
  const parts = w.parts.map((p) => `${weighedStatLabel(p.stat)} ${num(p.delta, true)} (${num(p.value, false)})`);
  return `${head}: ${parts.join(', ')}, net ${num(w.net, true)}`;
}
