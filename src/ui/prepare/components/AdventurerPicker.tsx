/**
 * Who goes in a party slot (ETH-068): a new recruit, or an adventurer from the roster, whose class
 * and race come with them. Shown once anyone is on the roster.
 */
import { CLASSES, RACES } from '../../../content';
import { canGo, lockedBy, partySize, resolveSlots, rosterRecords, withoutBuild } from '../../../meta';
import styles from '../panels.module.css';
import type { HeroRowProps } from './HeroRow';

const RECRUIT = '';

export function AdventurerPicker({ slot, profile, pick, onPick, unlinkBuildSlot }: HeroRowProps) {
  const roster = rosterRecords(profile).sort((a, b) => a.name.localeCompare(b.name));
  if (roster.length === 0) return null;
  const inSlot = resolveSlots(profile, profile.prepare.choices.party).slots.slice(0, partySize(profile));
  const named = pick.recordId !== undefined;

  /** Why `id` can't be picked for this slot, or nothing. */
  const why = (id: string, record: (typeof roster)[number]): string => {
    const other = inSlot.findIndex((p, i) => i !== slot && p.recordId === id);
    if (other >= 0) return ` (in slot ${other + 1})`;
    return canGo(profile, record) ? '' : ` (locked: buy ${lockedBy(profile, record).join(' and ')})`;
  };

  return (
    <label className={styles.field}>
      <span className={styles.label}>Adventurer</span>
      <select
        name={`slot-${slot}-adventurer`}
        value={pick.recordId ?? RECRUIT}
        onChange={(e) => {
          const chosen = roster.find((r) => r.id === e.currentTarget.value);
          if (chosen === undefined) onPick(withoutBuild(pick));
          else {
            const stamp = pick.stamp === undefined ? {} : { stamp: pick.stamp };
            onPick({ classId: chosen.classId, raceId: chosen.raceId, recordId: chosen.id, ...stamp });
          }
          unlinkBuildSlot(slot);
        }}
      >
        <option value={RECRUIT}>New recruit</option>
        {roster.map((r) => {
          const reason = why(r.id, r);
          const what = `${RACES.has(r.raceId) ? RACES.get(r.raceId).name : r.raceId} ${CLASSES.has(r.classId) ? CLASSES.get(r.classId).name : r.classId}`;
          return (
            <option key={r.id} value={r.id} disabled={reason !== ''}>
              {`${r.name}, ${what}${reason}`}
            </option>
          );
        })}
      </select>
      {named && <span className={styles.note}>Their class and race can’t change. Tactics and talents you set are saved to them.</span>}
    </label>
  );
}
