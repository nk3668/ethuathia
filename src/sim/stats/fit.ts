/**
 * Good-fit bonuses (ETH-038, CLAUDE.md §5.2): while an adventurer has a tactic option picked that
 * `favors` their class, the option's small flat `bonus` applies, named "Good fit: <option>" in the
 * stat tooltip. Derived from the picks on every read, so a swap adds or removes it at once and
 * nothing is stored. One favored pick per axis counts (`favoredPicks`). A run with `config.noFitBonus`
 * (the harness's `--tactics none`) grants nothing; picks the player makes still do.
 */
import { favoredPicks, fitBonus, TACTICS } from '../../content';
import type { Bundle } from '../../content';
import type { TacticPicks } from '../ai/types';
import type { BundleSource } from './types';

/** The good-fit bonuses of one set of picks, and the values they were worked out from. */
interface FitBonuses {
  /** `TACTICS.size` then, so an option registered later is picked up. */
  readonly known: number;
  readonly classId: string;
  readonly role: string;
  readonly range: string;
  readonly focus: string;
  readonly habits: readonly string[];
  readonly visits: readonly { readonly bundle: Bundle; readonly id: string; readonly label: string }[];
}

/** Each picks object's last bonuses (ETH-352). The values are compared, so a change in place is seen. */
const cache = new WeakMap<TacticPicks, FitBonuses>();

function fitBonuses(picks: TacticPicks, classId: string): FitBonuses {
  const cached = cache.get(picks);
  if (
    cached !== undefined &&
    cached.known === TACTICS.size &&
    cached.classId === classId &&
    cached.role === picks.role &&
    cached.range === picks.range &&
    cached.focus === picks.focus &&
    cached.habits.length === picks.habits.length &&
    cached.habits.every((habit, i) => habit === picks.habits[i])
  ) {
    return cached;
  }
  const out: FitBonuses = {
    known: TACTICS.size,
    classId,
    role: picks.role,
    range: picks.range,
    focus: picks.focus,
    habits: [...picks.habits],
    visits: favoredPicks(picks, classId).map((def) => ({ bundle: { modifiers: fitBonus(def, classId) }, id: def.id, label: `Good fit: ${def.name}` })),
  };
  cache.set(picks, out);
  return out;
}

export const SOURCE_FIT: BundleSource = {
  id: 'stats.fit',
  visit(state, entity, visit) {
    if (state.config.noFitBonus === true) return;
    const picks = entity.ai?.tactics;
    const classId = entity.adventurer?.classId;
    if (picks === undefined || classId === undefined) return;
    for (const { bundle, id, label } of fitBonuses(picks, classId).visits) visit(bundle, id, 1, label);
  },
};
