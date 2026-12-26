/** What the run moved forward: class Mastery and the things its milestones opened. */
import { masteryOf, masteryProgress, masteryStepCost } from '../../meta';
import { Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import { useRunStore } from '../stores/runStore';
import { masteryBreakdown, masteryLine, MASTERY_HELP } from './masteryText';
import styles from './RunSummary.module.css';
import { tierOpenText, unlockLines } from './runSummaryText';

/**
 * What the run added to each class's Mastery (ETH-087): one line per class in the party, with a
 * tooltip of the breakdown. The numbers are the snapshot `runStore` took when the run ended
 * (`masteryGainBanked`, read once the profile had banked it), so spending in Town afterwards, Field
 * Instructors included, never changes them. Only for the run that just ended.
 */
export function Mastery() {
  const gains = useRunStore((s) => s.masteryGains);
  const profile = useProfileStore((s) => s.profile);
  if (gains.length === 0) return null;
  return (
    <section aria-label="Class Mastery">
      <h3 className={styles.heading}>Class Mastery</h3>
      <ul className={styles.masteryList}>
        {gains.map((gain) => {
          const prog = masteryProgress(masteryOf(profile, gain.classId).xp);
          const step = masteryStepCost(gain.levelAfter);
          const fillPct = Math.min(100, Math.round((prog.into / Math.max(1, step)) * 100));
          return (
            <li key={gain.classId} className={styles.masteryItem}>
              <Tooltip
                content={
                  <>
                    {masteryBreakdown(gain).map((line) => (
                      <div key={line}>{line}</div>
                    ))}
                    <br />
                    {MASTERY_HELP}
                  </>
                }
              >
                <span tabIndex={0}>{masteryLine(gain)}</span>
              </Tooltip>
              <span className={styles.masteryTrack} aria-hidden="true">
                <span className={styles.masteryFill} style={{ width: `${fillPct}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * What this run's milestones opened (ETH-074), e.g. "Smithy: you reached floor 3". The profile
 * has already banked the run when the summary opens, so these are its latest unlocks. For a past
 * run (`run`, from the run history) they are the unlocks recorded under that run's number.
 */
export function Unlocked({ run }: { run?: number }) {
  const profile = useProfileStore((s) => s.profile);
  const lines = unlockLines(profile, run);
  if (lines.length === 0) return null;
  return (
    <section aria-label="Unlocked" className={styles.unlocked}>
      <h3 className={styles.heading}>Unlocked</h3>
      <ul className={styles.list}>
        {lines.map((line) => (
          <li key={line.id}>
            <span aria-hidden="true">🔓 </span>
            {line.omen === true ? (
              <>
                The <span className={styles.name}>{line.name}</span> Omen can now be switched on in Prepare: {line.why}.
              </>
            ) : line.reveals !== undefined ? (
              <>
                The {line.reveals.building} now offers <span className={styles.name}>{line.name}</span>: {line.why}.
              </>
            ) : line.tier === undefined ? (
              <>
                <span className={styles.name}>{line.name}</span> opens in town: {line.why}.
              </>
            ) : (
              <>
                <span className={styles.name}>{tierOpenText(line.tier)}</span>: {line.why}.
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
