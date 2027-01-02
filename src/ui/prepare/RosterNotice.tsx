/** The one-time notice for an older save whose roster was over the limit (ETH-068). */
import { closeRosterNotice, ROSTER_SIZE } from '../../meta';
import { Button } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import styles from './PrepareScreen.module.css';

export function RosterNotice() {
  const notice = useProfileStore((s) => s.profile.adventurers.notice);
  const editRoster = useProfileStore((s) => s.editRoster);
  if (notice?.reason !== 'upgrade') return null;
  const count = notice.names.length;
  return (
    <div role="region" aria-label="Roster notice" className={styles.rosterNotice}>
      <div className={styles.rosterNoticeText}>
        <p>
          The guild now keeps a roster of {ROSTER_SIZE}. It kept those who have survived the most runs, and {count}{' '}
          {count === 1 ? 'adventurer has' : 'adventurers have'} left:
        </p>
        <p tabIndex={0} className={styles.rosterNoticeNames}>
          {notice.names.join(', ')}
        </p>
      </div>
      <Button variant="ghost" aria-label="Close roster notice" onClick={() => editRoster(closeRosterNotice)}>
        <span aria-hidden="true">✕</span>
      </Button>
    </div>
  );
}
