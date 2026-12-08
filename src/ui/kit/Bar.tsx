import type { CSSProperties } from 'react';
import { cx } from './cx';
import styles from './Bar.module.css';

export type BarTone = 'hp' | 'mp' | 'xp' | 'accent' | 'good' | 'warn' | 'danger';

export interface BarProps {
  /** Short visible label, e.g. "HP". It names the bar, so color is never the only cue. */
  label: string;
  value: number;
  max: number;
  /** Optional Ward / shield absorb pool drawn as a distinct striped segment after HP (ETH-223). */
  shield?: number;
  /** Fill color. Defaults to the accent. */
  tone?: BarTone;
  /** Show "value / max" after the bar. On by default. */
  showValue?: boolean;
  /** A longer accessible name when the visible label is not enough, e.g. "Mira's HP". */
  ariaLabel?: string;
  className?: string;
}

/** A labelled horizontal meter for HP, MP, XP and progress. */
export function Bar({ label, value, max, shield = 0, tone = 'accent', showValue = true, ariaLabel, className }: BarProps) {
  const safeMax = max > 0 ? max : 0;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const safeShield = shield > 0 ? shield : 0;
  const fraction = safeMax > 0 ? clamped / safeMax : 0;
  const shieldFraction = safeMax > 0 ? Math.min(1, safeShield / safeMax) : 0;
  const shieldLeft = Math.min(fraction, 1 - shieldFraction);
  const trackStyle = {
    '--bar-fraction': fraction,
    '--shield-left': shieldLeft,
    '--shield-fraction': shieldFraction,
  } as CSSProperties;

  return (
    <div
      role="meter"
      aria-label={ariaLabel ?? label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      aria-valuetext={safeShield > 0 ? `${clamped} of ${safeMax}, plus ${safeShield} ward` : `${clamped} of ${safeMax}`}
      className={cx(styles.bar, styles[tone], className)}
    >
      <span className={styles.label} aria-hidden="true">
        {label}
      </span>
      <span className={styles.track} aria-hidden="true" style={trackStyle}>
        <span className={styles.fill} />
        {safeShield > 0 && <span className={styles.shieldFill} />}
      </span>
      {showValue && (
        <span className={styles.value} aria-hidden="true">
          {clamped} / {safeMax}
          {safeShield > 0 && <span className={styles.shield}> +{safeShield} ⛨</span>}
        </span>
      )}
    </div>
  );
}
