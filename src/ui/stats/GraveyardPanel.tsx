/**
 * Graveyard list (ETH-384): displays fallen adventurers newest death first, reading from
 * `fallenRecords(profile)`. Used in both the Prepare Hub Graveyard tab and the in-run SidePanel.
 */
import { CLASSES, RACES } from '../../content';
import { fallenRecords } from '../../meta';
import type { AdventurerRecord } from '../../meta';
import { Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import styles from './GraveyardPanel.module.css';

function bestText(best: AdventurerRecord['best']): string {
  if (best === undefined) return 'Best item not recorded';
  return best === null ? 'Wore nothing beyond starting kit' : `Best item: ${best.name}`;
}

export function GraveyardPanel() {
  const profile = useProfileStore((s) => s.profile);
  const fallen = fallenRecords(profile);

  if (fallen.length === 0) {
    return <p className={styles.empty}>No one has fallen yet.</p>;
  }

  return (
    <section className={styles.graveyard} aria-label="Graveyard">
      <p className={styles.count}>
        {fallen.length} fallen {fallen.length === 1 ? 'adventurer' : 'adventurers'}
      </p>
      <ul className={styles.list}>
        {fallen.map((r) => {
          const className = CLASSES.has(r.classId) ? CLASSES.get(r.classId).name : r.classId;
          const raceName = RACES.has(r.raceId) ? RACES.get(r.raceId).name : r.raceId;
          return (
            <li key={r.id} className={styles.card}>
              <div className={styles.head}>
                <strong className={styles.name}>{r.title ?? r.name}</strong>
                <span className={styles.identity}>
                  {raceName} {className} · Lv {r.peakLevel}
                </span>
              </div>
              {r.death !== undefined && (
                <p className={styles.death}>
                  Run {r.death.run} · Floor {r.death.depth} · {r.death.cause}
                </p>
              )}
              {r.epitaph !== undefined && <p className={styles.epitaph}>{r.epitaph}</p>}
              <p className={styles.stats}>
                <Tooltip content="The most valuable gear they were wearing when they fell. Starting kit doesn’t count.">
                  <span tabIndex={0}>{bestText(r.best)}</span>
                </Tooltip>
              </p>
              <p className={styles.stats}>
                {r.history.runs} {r.history.runs === 1 ? 'run' : 'runs'} · {r.history.kills} kills · Deepest floor {r.history.deepest}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
