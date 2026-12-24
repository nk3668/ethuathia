import { useEffect, useState } from 'react';
import { Button } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import { AUTO_RESTART_MS, useRunStore } from '../stores/runStore';
import styles from './RunSummary.module.css';

/** The auto-restart toggle (mirrored in Options) and, while it counts down, a cancel button. */
export function AutoRestart() {
  const on = useProfileStore((s) => s.profile.settings.autoRestart);
  const updateSettings = useProfileStore((s) => s.updateSettings);
  const restartAt = useRunStore((s) => s.restartAt);
  const cancelRestart = useRunStore((s) => s.cancelRestart);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (restartAt === null) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [restartAt]);

  // `now` may predate the countdown until the first tick, so the count is capped at its length.
  const seconds =
    restartAt === null ? null : Math.min(AUTO_RESTART_MS / 1000, Math.max(0, Math.ceil((restartAt - now) / 1000)));
  return (
    <div className={styles.restart}>
      <label className={styles.toggle}>
        <input type="checkbox" checked={on} onChange={(e) => updateSettings({ autoRestart: e.currentTarget.checked })} />
        <span>Auto-restart</span>
      </label>
      {seconds !== null && (
        <>
          <span role="status" className={styles.countdown}>
            Next run in {seconds} s
          </span>
          <Button variant="ghost" onClick={cancelRestart}>
            Cancel
          </Button>
        </>
      )}
    </div>
  );
}
