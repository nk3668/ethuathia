import { Button, Tooltip } from '../kit';
import { useRunStore } from '../stores/runStore';
import styles from './RunSummary.module.css';
import { OUTCOME_LOOK } from './runSummaryText';

/** Tooltip for the Rematch button (ETH-084): explains what repeats and what can still change. */
export const REMATCH_TOOLTIP =
  'Replay this dungeon with the same seed and your current upgrades and rules. The layout repeats, but outcomes may differ if upgrades or rules changed.';

/** Over the map once a run has ended and the summary is closed: show it again, rematch, start the next run, or go to Prepare. */
export function RunOverBanner() {
  const report = useRunStore((s) => s.report);
  const open = useRunStore((s) => s.summaryOpen);
  const setSummaryOpen = useRunStore((s) => s.setSummaryOpen);
  const startNext = useRunStore((s) => s.startNext);
  const rematch = useRunStore((s) => s.rematch);
  const openPrepare = useRunStore((s) => s.openPrepare);
  if (report === null || open) return null;
  const look = OUTCOME_LOOK[report.end.outcome];
  return (
    <div className={styles.banner} data-slot="run-over">
      <span aria-hidden="true" className={styles.icon}>
        {look.icon}
      </span>
      <span className={styles.bannerText}>The run is over: {look.title.toLowerCase()}.</span>
      <Button variant="ghost" onClick={() => setSummaryOpen(true)}>
        Show summary
      </Button>
      <Tooltip content={REMATCH_TOOLTIP}>
        <Button variant="secondary" onClick={rematch}>
          Rematch
        </Button>
      </Tooltip>
      <Button variant="secondary" onClick={startNext}>
        Start next run
      </Button>
      <Button variant="primary" onClick={openPrepare}>
        Continue
      </Button>
    </div>
  );
}
