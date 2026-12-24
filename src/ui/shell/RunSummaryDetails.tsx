/**
 * The run summary's folded part: the descent floor by floor, the combat comparison (only for the
 * run that just ended; a saved run keeps no combat figures) and the Renown breakdown. Closed until
 * the player opens it.
 */
import type { RunReport } from '../../sim';
import type { CompareMember } from '../stats/PartyMetricsCompare';
import type { RunMetrics } from '../stores/runMetrics';
import styles from './RunSummary.module.css';
import { fallenOf } from './runSummaryText';
import { RunSummaryRenown } from './RunSummaryRenown';
import { CombatOverview, DescentTrack } from './RunSummaryVisuals';

export function RunSummaryDetails({
  report,
  party,
  metrics,
}: {
  readonly report: RunReport;
  readonly party: readonly CompareMember[];
  readonly metrics: RunMetrics | null;
}) {
  return (
    <details className={styles.details}>
      <summary>{metrics === null ? 'Floor details' : 'Floor and combat details'}</summary>
      <div className={styles.detailsBody}>
        <DescentTrack depth={report.end.depth} outcome={report.end.outcome} fallen={fallenOf(report)} />
        {metrics !== null && party.length > 0 && <CombatOverview party={party} metrics={metrics} />}
        <RunSummaryRenown report={report} />
      </div>
    </details>
  );
}
