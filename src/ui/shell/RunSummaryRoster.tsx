/** What the run just ended did to the roster (ETH-068): titles earned, and who left a full one. */
import type { PartyMemberRecord } from '../../sim';
import { recordOf, ROSTER_SIZE, TITLE_RUNS } from '../../meta';
import { useProfileStore } from '../stores/profileStore';
import styles from './RunSummary.module.css';

export function RunSummaryRoster({ recorded }: { readonly recorded: readonly PartyMemberRecord[] }) {
  const profile = useProfileStore((s) => s.profile);
  const titled = recorded.flatMap((m) => {
    const record = m.recordId === undefined ? undefined : recordOf(profile, m.recordId);
    return record?.status === 'active' && record.title !== undefined && record.history.runs === TITLE_RUNS ? [record] : [];
  });
  const notice = profile.adventurers.notice;
  const left = notice?.reason === 'full' && notice.run === profile.history.totals.runs ? notice.names : [];
  if (titled.length === 0 && left.length === 0) return null;
  return (
    <section aria-label="The roster">
      <h3 className={styles.heading}>The roster</h3>
      {titled.map((r) => (
        <p key={r.id} className={styles.facts}>
          <span aria-hidden="true">★ </span>
          {r.name} has earned a title: {r.title}.
        </p>
      ))}
      {left.length > 0 && (
        <p className={styles.facts}>
          The roster is full at {ROSTER_SIZE}. {left.join(', ')} left to make room.
        </p>
      )}
    </section>
  );
}
