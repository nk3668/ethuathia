import { partyColorStyle } from '../partyColors';
import { cx } from '../kit/cx';
import styles from './SlotBadge.module.css';

export interface SlotBadgeProps {
  /** 1-based party slot. */
  slot: number;
  className?: string;
}

/**
 * A party member's slot number on their color (ETH-380). Hidden from assistive technology: it
 * always sits beside the member's name.
 */
export function SlotBadge({ slot, className }: SlotBadgeProps) {
  return (
    <span className={cx(styles.badge, className)} style={partyColorStyle(slot)} data-slot={slot} aria-hidden="true">
      {slot}
    </span>
  );
}
