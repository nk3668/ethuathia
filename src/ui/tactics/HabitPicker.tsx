import { useId } from 'react';
import { MAX_HABITS, TACTICS } from '../../content';
import type { TacticDef, TacticWielder } from '../../content';
import { Tooltip } from '../kit';
import type { OptionHits } from '../stores/optionHits';
import { OptionTooltip } from './OptionTooltip';
import { exclusiveReason, optionLabel, sortTacticOptions, unfitLabel } from './optionInfo';
import styles from './tactics.module.css';

export interface HabitPickerProps {
  /** The adventurer's habits, in pick order. */
  habits: readonly string[];
  /** How many habits they may carry: the run's habit slots. */
  slots: number;
  /** Every habit option, in the order to list them. */
  options: readonly TacticDef[];
  isLocked(id: string): boolean;
  onChange(habits: string[]): void;
  /** Who is picking, for class-only and talent-gated habits and good fits (ETH-038). */
  who?: TacticWielder;
  hits: OptionHits;
  disabled?: boolean;
  name: string;
}

/**
 * An adventurer's habits (ETH-196): chips with a remove button, "used / total" slots, and a select
 * to add one. A habit that is locked or can't be taken with one already picked is listed disabled
 * with the reason in its text. Slots the profile doesn't have yet are said to be locked.
 */
export function HabitPicker({ habits, slots, options, isLocked, onChange, who, hits, disabled, name }: HabitPickerProps) {
  const id = useId();
  const full = habits.length >= slots;
  const moreSlots = MAX_HABITS - slots;
  return (
    <div className={styles.habits} role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} className={styles.label}>
        Habits{' '}
        <Tooltip content="How many habits this adventurer carries out of the slots the guild has. Slots come from upgrades in Town.">
          <span className={styles.count} tabIndex={0} aria-label={`${habits.length} of ${slots} habit slots used`}>
            {habits.length} / {slots}
          </span>
        </Tooltip>
      </span>
      <ul className={styles.chips} aria-label="Picked habits">
        {habits.length === 0 && <li className={styles.none}>None</li>}
        {habits.map((habit) => {
          const def = TACTICS.has(habit) ? TACTICS.get(habit) : undefined;
          const label = def?.name ?? habit;
          return (
            <li key={habit} className={styles.chip}>
              <Tooltip content={def === undefined ? habit : <OptionTooltip def={def} hits={hits} {...(who === undefined ? {} : { who })} />}>
                <span tabIndex={0}>{label}</span>
              </Tooltip>
              <button
                type="button"
                className={styles.remove}
                disabled={disabled}
                aria-label={`Remove ${label}`}
                onClick={() => onChange(habits.filter((h) => h !== habit))}
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          );
        })}
      </ul>
      <select
        name={name}
        aria-label="Add a habit"
        value=""
        disabled={disabled || full}
        onChange={(e) => {
          if (e.currentTarget.value !== '') onChange([...habits, e.currentTarget.value]);
        }}
      >
        <option value="">{full ? 'No free habit slot' : '+ Add a habit'}</option>
        {sortTacticOptions(
          options.filter((def) => !habits.includes(def.id)),
          (def) => isLocked(def.id) || exclusiveReason(def, habits) !== null || unfitLabel(def, who) !== null,
        ).map((def) => {
          const locked = isLocked(def.id);
          const blocked = exclusiveReason(def, habits);
          const unfit = unfitLabel(def, who) !== null;
          return (
            <option key={def.id} value={def.id} disabled={locked || blocked !== null || unfit} title={def.description}>
              {optionLabel(def, locked, blocked, who)}
            </option>
          );
        })}
      </select>
      {moreSlots > 0 && (
        <p className={styles.slotNote}>
          <span aria-hidden="true">🔒 </span>
          {moreSlots === 1 ? '1 more slot' : `${moreSlots} more slots`}
          <span className="sr-only"> (locked)</span> come from upgrades in Town.
        </p>
      )}
    </div>
  );
}
