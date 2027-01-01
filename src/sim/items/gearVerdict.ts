/**
 * Comparing gear (ETH-043): an item's stat totals, whether one piece beats another for a wearer, the
 * weighing of a tradeoff and the stat text. What the AI then puts on is `gearUpgrade.ts`.
 *
 * - `compareGear`, `gearBeats` and `bestUpgrade` decide what an upgrade is, for the baseline's
 *   `act.equip_upgrade`: one that is at least as good in every stat and better in one, or (ETH-211)
 *   one with a tradeoff whose weighed net is above zero (`gearValue.ts`: per-stat weights, changed by
 *   the wearer's Role pick). Every stat gear changes has a weight (ETH-363), so only gear with
 *   triggers or effects is left to the player's rules or to possession. A legendary's effect (ETH-351) is the
 *   exception: once identified it counts as its `gearPoints`, added to the weighed net.
 */
import { ARTIFACTS } from '../../content';
import type { Bundle, Modifier } from '../../content';
import type { Entity, RunState } from '../state';
import { scaleModifier } from '../stats/getStat';
import { isStatId, STAT_INFO } from '../stats/statIds';
import { gearBundleParts } from './equipment';
import { GEAR_VALUE_EPSILON, weighTotals, withEffects } from './gearValue';
import type { GearWeighing } from './gearValue';
import type { ItemInstance } from './instance';
import { legendaryPoints } from './legendaryPoints';
import { worthPair } from './worthTiebreak';

/** "Damage +2", "Evasion −1", "Speed ×1.1": one modifier in words. */
export function modifierText(m: Pick<Modifier, 'stat' | 'op' | 'value'>): string {
  const label = isStatId(m.stat) ? STAT_INFO[m.stat].label : m.stat;
  // Products of multipliers (a training penalty, ETH-372) carry float noise like 1.0150000000000001.
  if (m.op === 'mul') return `${label} ×${Number(m.value.toFixed(4))}`;
  // Attribute formulas make fractions (ETH-177): round off float noise like 2.4000000000000004.
  return `${label} ${m.value < 0 ? '−' : '+'}${Number(Math.abs(m.value).toFixed(2))}`;
}

/**
 * An item's stat changes, keyed `add:<stat>` / `mul:<stat>`; `null` if it has triggers or effects. A legendary's own
 * effect doesn't count here (ETH-351): `legendaryPoints` says what it is worth.
 */
export function statTotals(state: RunState, wearer: Entity | undefined, item: ItemInstance | null, knownOnly = false, skipTraining = false, stripTriggers = false): Map<string, number> | null {
  const totals = new Map<string, number>();
  if (item === null) return totals;
  for (const part of gearBundleParts(state, wearer, item, knownOnly, skipTraining)) {
    const bundle = part.bundle;
    if (!stripTriggers && part.legendary !== true && ((bundle.triggers?.length ?? 0) > 0 || (bundle.effects?.length ?? 0) > 0)) return null;
    const potency = part.potency ?? 1;
    for (const m of bundle.modifiers ?? []) {
      const scaled = scaleModifier(m.op, m.value, potency);
      const key = `${m.op}:${m.stat}`;
      const before = totals.get(key) ?? (m.op === 'mul' ? 1 : 0);
      totals.set(key, m.op === 'mul' ? before * scaled : before + scaled);
    }
  }
  return totals;
}

/** How `a` compares with `b` as gear for one slot (either may be an empty slot, `null`). */
export type GearComparison = 'better' | 'worse' | 'same' | 'mixed';

/**
 * Compares two pieces of gear stat by stat: `better` if `a` is at least as good in every stat
 * and better in one, `worse` the other way round, `same` if equal, `mixed` for a tradeoff. Gear
 * with triggers is always `mixed` (against anything but nothing at all on both sides): the AI
 * can't tell whether a trigger helps. Every stat counts higher as better. Both are weighed as
 * `wearer` would wear them (`gearBundles`), item properties included. When `knownOnly` is true,
 * unidentified hidden properties are ignored so the AI doesn't peek. `skipTraining` leaves gear
 * training (ETH-035) out of one side or the other, to weigh an item as if its wearer were trained
 * while the other side stays as it really is.
 */
export function compareGear(
  state: RunState,
  wearer: Entity | undefined,
  a: ItemInstance | null,
  b: ItemInstance | null,
  knownOnly = false,
  skipTraining: { a?: boolean; b?: boolean } = {},
): GearComparison {
  const ta = statTotals(state, wearer, a, knownOnly, skipTraining.a === true);
  const tb = statTotals(state, wearer, b, knownOnly, skipTraining.b === true);
  return compareTotals(ta, tb);
}

export function compareTotals(ta: Map<string, number> | null, tb: Map<string, number> | null): GearComparison {
  if (ta === null || tb === null) return 'mixed';
  let up = false;
  let down = false;
  for (const key of new Set([...ta.keys(), ...tb.keys()])) {
    const neutral = key.startsWith('mul:') ? 1 : 0;
    const va = ta.get(key) ?? neutral;
    const vb = tb.get(key) ?? neutral;
    // Fractional totals (weapon scaling, ETH-177) carry float dust: 3.8 − 1.8 is not exactly 2.
    if (va - vb > 1e-9) up = true;
    else if (vb - va > 1e-9) down = true;
  }
  if (up && down) return 'mixed';
  return up ? 'better' : down ? 'worse' : 'same';
}

/**
 * True if `a` is worth putting on in place of `b` (ETH-211): `compareGear` says `better`, or it says
 * `mixed` and the weighing (`gearValue.ts`) nets above zero for `wearer`. Exact opposites never both
 * hold, so two mixed items never swap back and forth.
 * Worth breaks a tie (ETH-045, `worthTiebreak.ts`), with triggers set aside; `gearVerdict` also returns the worths.
 * A legendary's effect adds `legendaryPoints` to its side of the net (ETH-351), so where the two sides' points differ the
 * net alone decides, not `better` or `worse`. It is still a plain difference of sums, so it can't flap.
 */
export function gearBeats(state: RunState, wearer: Entity | undefined, a: ItemInstance | null, b: ItemInstance | null, knownOnly = false, skipTraining: { a?: boolean; b?: boolean } = {}): boolean {
  return gearVerdict(state, wearer, a, b, knownOnly, skipTraining).beats;
}

export function gearVerdict(state: RunState, wearer: Entity | undefined, a: ItemInstance | null, b: ItemInstance | null, knownOnly = false, skipTraining: { a?: boolean; b?: boolean } = {}): { beats: boolean; worth?: { a: number; b: number } } {
  const points = legendaryPoints(state, wearer, a) - legendaryPoints(state, wearer, b);
  const worth = worthPair(state, a, b);
  const strip = worth !== null;
  const ta = statTotals(state, wearer, a, knownOnly, skipTraining.a === true, strip);
  const tb = statTotals(state, wearer, b, knownOnly, skipTraining.b === true, strip);
  const cmp = compareTotals(ta, tb);
  if (points === 0 && cmp === 'better') return { beats: true };
  if (points === 0 && cmp === 'worse') return { beats: false };
  const w = points !== 0 || cmp === 'mixed' ? weighGearTotals(ta, tb, wearer) : null;
  if (w !== null && Math.abs(w.net + points) > GEAR_VALUE_EPSILON) return { beats: w.net + points > 0 };
  // Stats that can't be weighed still decide with the effect when they don't pull against it (ETH-351).
  if (w === null && points !== 0 && (cmp === 'same' || cmp === (points > 0 ? 'better' : 'worse'))) return { beats: points > 0 };
  if (worth !== null && ((points === 0 && cmp === 'same') || w !== null)) return { beats: worth.a > worth.b, ...(worth.a > worth.b ? { worth } : {}) };
  return { beats: false };
}

function weighGearTotals(ta: Map<string, number> | null, tb: Map<string, number> | null, wearer: Entity | undefined): GearWeighing | null {
  return ta === null || tb === null ? null : weighTotals(ta, tb, wearer);
}

/** The weighing of `a` against `b` as `wearer` would wear them, or `null` if they can't be weighed (triggers, a change with no weight). */
export function weighGear(state: RunState, wearer: Entity | undefined, a: ItemInstance | null, b: ItemInstance | null, knownOnly = false): GearWeighing | null {
  const pa = legendaryPoints(state, wearer, a);
  const pb = legendaryPoints(state, wearer, b);
  // With an effect to count, triggers are set aside as `gearVerdict` sets them aside, so the line can be written.
  const strip = pa !== pb && worthPair(state, a, b) !== null;
  const weighed = weighGearTotals(statTotals(state, wearer, a, knownOnly, false, strip), statTotals(state, wearer, b, knownOnly, false, strip), wearer);
  return weighed === null || pa === pb ? weighed : withEffects(weighed, legendaryEffects(state, wearer, a, b));
}

/** What putting `a` on in place of `b` gains and gives up in legendary effects, named for the trace (ETH-351). */
export function legendaryEffects(state: RunState, wearer: Entity | undefined, a: ItemInstance | null, b: ItemInstance | null): { name: string; value: number }[] {
  return [
    { item: a, value: legendaryPoints(state, wearer, a) },
    { item: b, value: -legendaryPoints(state, wearer, b) },
  ].flatMap((e) => (e.item === null || e.value === 0 ? [] : [{ name: ARTIFACTS.get(e.item.artifact as string).name, value: e.value }]));
}

/**
 * "Damage +2, Accuracy +1": an item's stat modifiers (as `wearer` would wear it) in words, or
 * `null` if it has none. Modifiers of one stat and op are summed into one (weapon scaling's
 * parts net into the damage, ETH-082), and one that sums to nothing is left out.
 */
export function gearStatsText(state: RunState, wearer: Entity | undefined, item: ItemInstance, knownOnly = false, skipTraining = false): string | null {
  const totals = new Map<string, Pick<Modifier, 'stat' | 'op' | 'value'>>();
  for (const part of gearBundleParts(state, wearer, item, knownOnly, skipTraining)) {
    const potency = part.potency ?? 1;
    for (const m of part.bundle.modifiers ?? []) {
      const scaled = scaleModifier(m.op, m.value, potency);
      const key = `${m.op}:${m.stat}`;
      const before = totals.get(key);
      const value = before === undefined ? scaled : m.op === 'mul' ? before.value * scaled : before.value + scaled;
      totals.set(key, { stat: m.stat, op: m.op, value });
    }
  }
  const parts = [...totals.values()].filter((m) => (m.op === 'mul' ? Math.abs(m.value - 1) > 1e-9 : m.value !== 0)).map(modifierText);
  return parts.length === 0 ? null : parts.join(', ');
}

/** "Damage +2, Accuracy +1": the stat modifiers of `bundles` in words, or `null` if there are none. The Codex uses it on a def's bundle. */
export function bundleStatsText(bundles: readonly Bundle[]): string | null {
  const parts = bundles.flatMap((b) => (b.modifiers ?? []).map(modifierText));
  return parts.length === 0 ? null : parts.join(', ');
}
