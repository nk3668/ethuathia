import { MONSTERS, RUN_GATE_INFO } from '../../content';
import { BOSS_TROPHIES, bossTrophyOf } from '../../content/bossTrophies';
import { STAT_INFO, isStatId } from '../../sim/stats/statIds';
import { useProfileStore } from '../stores/profileStore';
import { useRunActive } from '../stores/runStore';
import styles from './TrophyRoom.module.css';

const OUTCOMES = {
  victory: 'The expedition returned victorious.',
  retreat: 'The expedition retreated.',
  wipe: 'The party was wiped out.',
} as const;

function passiveText(monster: string): string {
  const trophy = bossTrophyOf(monster);
  if (trophy === undefined || !isStatId(trophy.stat)) return '';
  const stat = STAT_INFO[trophy.stat];
  const when = trophy.when === undefined ? '' : ` ${RUN_GATE_INFO[trophy.when].name}`;
  return `+${trophy.amount}${stat.percent === true ? '%' : ''} ${stat.label}${when}`;
}

export function TrophyRoom() {
  const { trophyRoom, kills } = useProfileStore((state) => state.profile.codex);
  const setPlace = useProfileStore((state) => state.setHonourPlace);
  const runActive = useRunActive();
  const owned = Object.entries(trophyRoom.records).sort(([a], [b]) => MONSTERS.get(a).name.localeCompare(MONSTERS.get(b).name));

  return (
    <section className={styles.room} aria-labelledby="trophy-room">
      <header>
        <div className={styles.heading}>
          <h3 id="trophy-room">Trophy Room</h3>
          <p>{owned.length} / {Object.keys(BOSS_TROPHIES).length} collected</p>
        </div>
        <p>Displayed trophies lend their bonuses to the next expedition.</p>
      </header>
      <fieldset className={styles.display} disabled={runActive || owned.length === 0}>
        <legend>Places of Honour</legend>
        <div className={styles.places}>
          {trophyRoom.places.map((monster, place) => (
            <label className={styles.place} key={place}>
              <span>Place {place + 1}</span>
              <select value={monster ?? ''} onChange={(event) => setPlace(place, event.currentTarget.value || null)}>
                <option value="">Empty hook</option>
                {owned.map(([id]) => <option key={id} value={id}>{bossTrophyOf(id)?.name}</option>)}
              </select>
              {monster === null ? null : <span>{passiveText(monster)}</span>}
            </label>
          ))}
        </div>
      </fieldset>
      {runActive && <p>The display can be changed between expeditions.</p>}
      {owned.length === 0 ? <p>The hooks are bare. Defeat a unique foe to bring back a trophy.</p> : (
        <ul className={styles.collection} aria-label="Collected trophies">
          {owned.map(([monster, record]) => {
            const trophy = bossTrophyOf(monster);
            if (trophy === undefined) return null;
            const first = record.first;
            const legacyCount = record.unknownLegacyKills === true;
            const count = (kills[monster] ?? 0) + (legacyCount ? 1 : 0);
            return (
              <li className={styles.plaque} key={monster}>
                <h4>{trophy.name}</h4>
                <p>{MONSTERS.get(monster).name} · {legacyCount ? 'At least ' : ''}{count} {count === 1 ? 'kill' : 'kills'}</p>
                <p className={styles.passive}>{passiveText(monster)}</p>
                <p className={styles.inscription}>{trophy.inscription}</p>
                {first === null ? <p>Weathered plaque. The first expedition’s account has been lost.</p> : (
                  <details>
                    <summary>First kill on floor {first.depth}</summary>
                    <p>{first.party.join(', ')} defeated {MONSTERS.get(monster).name}. {OUTCOMES[first.outcome]}</p>
                    <p>Survivors · {first.survivors.length === 0 ? 'None' : first.survivors.join(', ')}</p>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
