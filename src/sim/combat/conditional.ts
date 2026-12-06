/**
 * Conditional modifiers (ETH-218): bonuses in a bundle's `conditional` list that hold only while a
 * foe or the holder is in a given state. They are read at the point of a blow (`strike`) or an
 * ability effect (`runCast`), where the target is known, never by `statValue`.
 *
 * A modifier with no `abilities` touches only plain weapon blows; with `'all'`, plain blows and
 * every ability's blows and effects; with a list, only those abilities' blows and effects. Each
 * spent talent rank visits the bundle once, so ranks add. The AI's scoring does not read these
 * bonuses (it weighs the base numbers).
 */
import { ITEMS, gearFamily } from '../../content';
import type { Condition, ConditionalStat, Effect } from '../../content';
import type { Emit } from '../events';
import { equippedIn } from '../items/equipment';
import type { ActorEntity, Entity, RunState } from '../state';
import { forEachBundle, scaleModifier, statValue } from '../stats/getStat';

/** One modifier that applied, by the content that gave it (a talent id). */
export interface AppliedBonus {
  readonly source: string;
  readonly op: 'add' | 'mul';
  readonly value: number;
}

/** What the applicable modifiers of one stat come to: add them first, then multiply. */
export interface ConditionalResult {
  add: number;
  mul: number;
  parts: AppliedBonus[];
}

/** True if `entity` has any of the statuses. */
function hasAnyStatus(entity: Entity, ids: readonly string[]): boolean {
  return entity.stats?.statuses.some((s) => ids.includes(s.status)) === true;
}

/** True if `condition` holds for `holder` striking or helping `target`. */
export function conditionHolds(state: RunState, condition: Condition, holder: Entity, target: Entity): boolean {
  if (condition.kind === 'weapon') {
    const weapon = equippedIn(holder, 'mainHand');
    const family = weapon !== null && ITEMS.has(weapon.def) ? gearFamily(ITEMS.get(weapon.def)) : undefined;
    return family !== undefined && condition.families.includes(family);
  }
  const who = condition.who === 'self' ? holder : target;
  if (condition.kind === 'status') return hasAnyStatus(who, condition.statuses);
  const actor = who.actor;
  return actor !== undefined && actor.hp * 100 < condition.pct * statValue(state, who, 'hp');
}

/**
 * The conditional modifiers of `stat` that apply to `holder` against `target`. `ability` is the
 * ability whose blow or effect it is, or `undefined` for a plain weapon blow.
 */
export function conditionalFor(
  state: RunState,
  holder: Entity,
  target: Entity,
  stat: ConditionalStat,
  ability?: string,
): ConditionalResult {
  const out: ConditionalResult = { add: 0, mul: 1, parts: [] };
  forEachBundle(state, holder, (bundle, source, potency) => {
    for (const m of bundle.conditional ?? []) {
      if (m.stat !== stat) continue;
      const matchesAbility =
        m.abilities === 'all'
          ? true
          : m.abilities === undefined
            ? ability === undefined
            : ability !== undefined && m.abilities.includes(ability);
      if (!matchesAbility) continue;
      if (!m.when.every((c) => conditionHolds(state, c, holder, target))) continue;
      const value = scaleModifier(m.op, m.value, potency);
      if (m.op === 'add') out.add += value;
      else out.mul *= value;
      // A talent visited once per rank counts as one part ("+4", not "+2, +2").
      const same = out.parts.find((p) => p.source === source && p.op === m.op);
      if (same === undefined) out.parts.push({ source, op: m.op, value });
      else out.parts[out.parts.indexOf(same)] = { source, op: m.op, value: m.op === 'add' ? same.value + value : same.value * value };
    }
  });
  return out;
}

/** `base` with the result applied: add first, then multiply, rounded. */
export function applyConditional(base: number, result: ConditionalResult): number {
  return Math.round((base + result.add) * result.mul);
}

/**
 * `effect` of `ability`, run by `caster` on `recipient`, with the conditional `damage` or `healing`
 * bonuses applied to its amount (each applied bonus emits `bonusApplied`). Other effects pass
 * through untouched. Called after the amount's roll, so the RNG draws do not change.
 */
export function conditionalEffect(
  state: RunState,
  caster: ActorEntity,
  recipient: Entity,
  ability: string,
  effect: Effect,
  emit: Emit,
): Effect {
  const stat = effect.kind === 'damage' ? 'damage' : effect.kind === 'heal' ? 'healing' : undefined;
  if (stat === undefined || !('amount' in effect)) return effect;
  const result = conditionalFor(state, caster, recipient, stat, ability);
  if (result.parts.length === 0) return effect;
  for (const p of result.parts) {
    const amount = p.op === 'add' ? p.value : Math.round((effect.amount + result.add) * (p.value - 1));
    if (amount !== 0) emit({ type: 'bonusApplied', actor: caster.id, actorDef: caster.def, ability, source: p.source, stat, amount });
  }
  return { ...effect, amount: Math.max(1, applyConditional(effect.amount, result)) };
}
