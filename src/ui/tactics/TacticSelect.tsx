import { useId } from 'react';
import type { TacticDef, TacticWielder } from '../../content';
import { Tooltip } from '../kit';
import type { OptionHits } from '../stores/optionHits';
import { OptionTooltip } from './OptionTooltip';
import { optionLabel, sortTacticOptions, unfitLabel } from './optionInfo';
import styles from './tactics.module.css';

export interface TacticSelectProps {
  /** The picker's label: "Role", "Stance". */
  label: string;
  /** The picked option's id. */
  value: string;
  /** Every option on the axis, in the order to list them. */
  options: readonly TacticDef[];
  /** True for an option the profile hasn't unlocked. It is listed, disabled, with its unlock. */
  isLocked(id: string): boolean;
  onChange(id: string): void;
  /** Who is picking (class and talents), for class-only options and good fits (ETH-038). Left out for the party's axes. */
  who?: TacticWielder;
  hits: OptionHits;
  disabled?: boolean;
  /** The test id and name the select gets, e.g. `tactics-4-role`. */
  name: string;
}

/**
 * One tactic axis as a native select (so keyboard and screen readers work as they do anywhere),
 * with the picked option's description under it. The description row is focusable and opens the
 * option's full tooltip. A locked option stays in the list, disabled, marked "locked" in its text
 * with the node that unlocks it, so the lock never rests on color alone.
 */
export function TacticSelect({ label, value, options, isLocked, onChange, who, hits, disabled, name }: TacticSelectProps) {
  const id = useId();
  const picked = options.find((o) => o.id === value);
  const sorted = sortTacticOptions(
    options,
    (def) => def.id !== value && (isLocked(def.id) || unfitLabel(def, who) !== null),
  );
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <select id={id} name={name} value={value} disabled={disabled} onChange={(e) => onChange(e.currentTarget.value)}>
        {picked === undefined && <option value={value}>{value}</option>}
        {sorted.map((def) => {
          const locked = def.id !== value && isLocked(def.id);
          const unfit = def.id !== value && unfitLabel(def, who) !== null;
          return (
            <option key={def.id} value={def.id} disabled={locked || unfit} title={def.description}>
              {optionLabel(def, locked, null, who)}
            </option>
          );
        })}
      </select>
      {picked !== undefined && (
        <Tooltip content={<OptionTooltip def={picked} hits={hits} {...(who === undefined ? {} : { who })} />}>
          <p className={styles.info} tabIndex={0}>
            {picked.description}
          </p>
        </Tooltip>
      )}
    </div>
  );
}
