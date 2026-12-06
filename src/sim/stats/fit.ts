/**
 * Good-fit bonuses (ETH-038, CLAUDE.md §5.2): while an adventurer has a tactic option picked that
 * `favors` their class, the option's small flat `bonus` applies, named "Good fit: <option>" in the
 * stat tooltip. Derived from the picks on every read, so a swap adds or removes it at once and
 * nothing is stored. One favored pick per axis counts (`favoredPicks`). A run with `config.noFitBonus`
 * (the harness's `--tactics none`) grants nothing; picks the player makes still do.
 */
import { favoredPicks, fitBonus } from '../../content';
import type { BundleSource } from './types';

export const SOURCE_FIT: BundleSource = {
  id: 'stats.fit',
  visit(state, entity, visit) {
    if (state.config.noFitBonus === true) return;
    const picks = entity.ai?.tactics;
    const classId = entity.adventurer?.classId;
    if (picks === undefined || classId === undefined) return;
    for (const def of favoredPicks(picks, classId)) {
      visit({ modifiers: fitBonus(def, classId) }, def.id, 1, `Good fit: ${def.name}`);
    }
  },
};
