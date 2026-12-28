/** The run summary's Renown breakdown: what each floor, the turns and the contracts paid (ETH-085). */
import { formatNumber } from '../../core';
import type { RunReport } from '../../sim';
import styles from './RunSummaryCurrencies.module.css';
import { renownBreakdown, TURN_FORMAT } from './runSummaryText';
import { RenownSourceBar } from './RunSummaryVisuals';

/** Nothing for a run with no breakdown, such as a saved run that predates the formula. */
export function RunSummaryRenown({ report }: { readonly report: RunReport }) {
  const renown = renownBreakdown(report);
  if (renown === null) return null;
  const sources = [
    renown.floors.length === 0 && (renown.turns > 0 || renown.contracts > 0 || renown.contractBonus > 0 || renown.other > 0) ? 'Floor 1: 0' : null,
    renown.turns > 0 ? `Turns (${TURN_FORMAT.format(renown.turnCount)}): +${formatNumber(renown.turns)}` : null,
    renown.contracts > 0 ? `Contracts: +${formatNumber(renown.contracts)}` : null,
    renown.contractBonus > 0 ? `Contract bonus: +${formatNumber(renown.contractBonus)}` : null,
    renown.other > 0 ? `Modifiers & other: +${formatNumber(renown.other)}` : null,
  ].filter((line): line is string => line !== null);
  if (renown.floors.length === 0 && sources.length === 0) return null;
  const maxFloorRenown = Math.max(1, ...renown.floors.map((f) => f.renown));

  return (
    <div className={styles.renownBreakdown}>
      <div className={styles.breakdownHead}>
        <span>Renown breakdown</span>
        {renown.floors.length > 0 && <span className={styles.breakdownTotal}>Depth: +{formatNumber(renown.depth)}</span>}
      </div>
      {renown.floors.length > 0 && (
        <ul className={styles.floorList} aria-label="Renown per floor">
          {renown.floors.map((f) => (
            <li key={f.depth} className={styles.floorItem}>
              <span className={styles.floorLabel}>Floor {f.depth}</span>
              <span className={styles.floorBarTrack} aria-hidden="true">
                <span
                  className={styles.floorBarFill}
                  style={{ width: `${Math.max(4, Math.round((f.renown / maxFloorRenown) * 100))}%` }}
                />
              </span>
              <span className={styles.floorAmount}>+{formatNumber(f.renown)}</span>
            </li>
          ))}
        </ul>
      )}
      <RenownSourceBar renown={renown} />
      {sources.length > 0 && <p className={styles.breakdownSources}>{sources.join(' · ')}</p>}
    </div>
  );
}
