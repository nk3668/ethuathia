import { tacticsOn } from '../../content';
import type { AdventurerPicks, TacticWielder } from '../../content';
import type { OptionHits } from '../stores/optionHits';
import { HabitPicker } from './HabitPicker';
import { TacticSelect } from './TacticSelect';
import styles from './tactics.module.css';

export interface PicksEditorProps {
  /** An adventurer's picks as shown. */
  picks: AdventurerPicks;
  /** How many habits they may carry. */
  slots: number;
  isLocked(id: string): boolean;
  /** The picks that changed, as `setTactics` fields. */
  onChange(patch: Partial<AdventurerPicks>): void;
  hits: OptionHits;
  disabled?: boolean;
  /** Prefix for the pickers' names, e.g. `tactics-4`. */
  name: string;
  /** The adventurer's class and talents: class-only and talent-gated options they can't take are listed disabled with why (ETH-038). */
  who?: TacticWielder;
}

/**
 * An adventurer's four picks (role, range, focus, habits): the same editor in the Tactics tab,
 * where a change is sent as `setTactics`, and on the Prepare screen, where it is stored with the
 * slot (ETH-196).
 */
export function PicksEditor({ picks, slots, isLocked, onChange, hits, disabled, name, who }: PicksEditorProps) {
  const shared = { isLocked, hits, disabled, ...(who === undefined ? {} : { who }) };
  return (
    <div className={styles.picks}>
      <div className={styles.row}>
        <TacticSelect {...shared} label="Role" name={`${name}-role`} value={picks.role} options={tacticsOn('role')} onChange={(role) => onChange({ role })} />
        <TacticSelect {...shared} label="Range" name={`${name}-range`} value={picks.range} options={tacticsOn('range')} onChange={(range) => onChange({ range })} />
        <TacticSelect {...shared} label="Focus" name={`${name}-focus`} value={picks.focus} options={tacticsOn('focus')} onChange={(focus) => onChange({ focus })} />
      </div>
      <HabitPicker {...shared} name={`${name}-habit`} habits={picks.habits} slots={slots} options={tacticsOn('habit')} onChange={(habits) => onChange({ habits })} />
    </div>
  );
}
