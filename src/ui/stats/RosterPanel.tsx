/**
 * The Roster tab on Prepare (ETH-068): everyone who has come back, with their title, history and
 * traits, who is in which party slot, who can't go yet, and the Keep and Dismiss controls.
 */
import { useState } from 'react';
import type { ReactNode } from 'react';
import { CLASSES, RACES } from '../../content';
import { KEEP_LIMIT, keptCount, lockedBy, resolveSlots, ROSTER_SIZE, rosterRecords, setKeep } from '../../meta';
import type { AdventurerRecord } from '../../meta';
import { Button, Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import { useRunActive } from '../stores/runStore';
import { useUiStore } from '../stores/uiStore';
import styles from './RosterPanel.module.css';

type SortKey = 'name' | 'class' | 'runs' | 'level';

const SORTS: readonly { readonly id: SortKey; readonly label: string }[] = [
  { id: 'name', label: 'Name' },
  { id: 'class', label: 'Class' },
  { id: 'runs', label: 'Runs survived' },
  { id: 'level', label: 'Peak level' },
];

const className = (id: string): string => (CLASSES.has(id) ? CLASSES.get(id).name : id);
const raceName = (id: string): string => (RACES.has(id) ? RACES.get(id).name : id);

const byName = (a: AdventurerRecord, b: AdventurerRecord) => a.name.localeCompare(b.name);

const COMPARE: Readonly<Record<SortKey, (a: AdventurerRecord, b: AdventurerRecord) => number>> = {
  name: byName,
  class: (a, b) => className(a.classId).localeCompare(className(b.classId)) || byName(a, b),
  runs: (a, b) => b.history.runs - a.history.runs || byName(a, b),
  level: (a, b) => b.peakLevel - a.peakLevel || byName(a, b),
};

/** A number and its unit, with what it counts on hover and focus. */
function Fact({ hint, children }: { readonly hint: string; readonly children: ReactNode }) {
  return (
    <Tooltip content={hint}>
      <span tabIndex={0}>{children}</span>
    </Tooltip>
  );
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

export function RosterPanel() {
  const profile = useProfileStore((s) => s.profile);
  const editRoster = useProfileStore((s) => s.editRoster);
  const askDismiss = useUiStore((s) => s.setDismissing);
  const runActive = useRunActive();
  const [sort, setSort] = useState<SortKey>('name');
  const roster = rosterRecords(profile).sort(COMPARE[sort]);
  const kept = keptCount(profile);
  const slots = resolveSlots(profile, profile.prepare.choices.party).slots;

  return (
    <section className={styles.roster} aria-label="Roster">
      <div className={styles.top}>
        <p className={styles.count}>
          <Fact hint={`The guild keeps up to ${ROSTER_SIZE}. Past that, whoever has survived the fewest runs leaves after a run, unless they are in a party slot or kept.`}>
            {roster.length} of {ROSTER_SIZE} adventurers
          </Fact>
          {' · '}
          <Fact hint={`Kept adventurers never leave a full roster. Up to ${KEEP_LIMIT} can be kept, so someone can always make room.`}>
            {kept} of {KEEP_LIMIT} kept
          </Fact>
        </p>
        <label className={styles.sort}>
          <span>Sort by</span>
          <select name="roster-sort" value={sort} onChange={(e) => setSort(e.currentTarget.value as SortKey)}>
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className={styles.list}>
        {roster.map((r) => {
          const slot = slots.findIndex((pick) => pick.recordId === r.id);
          const locked = lockedBy(profile, r);
          const keep = r.keep === true;
          const { history } = r;
          return (
            <li key={r.id} className={styles.card} aria-label={r.name}>
              <div className={styles.head}>
                <strong className={styles.name}>{r.name}</strong>
                <span className={styles.identity}>
                  {raceName(r.raceId)} {className(r.classId)} ·{' '}
                  <Fact hint="The highest level reached in any run. Levels start at 1 again each run.">Lv {r.peakLevel}</Fact>
                </span>
              </div>
              {r.title !== undefined && (
                <p className={styles.title}>
                  <Fact hint="Earned by surviving a fifth run.">{r.title}</Fact>
                </p>
              )}
              {slot >= 0 && <p className={styles.slot}>In party slot {slot + 1}</p>}
              {locked.length > 0 && (
                <p className={styles.locked}>
                  <span aria-hidden="true">🔒 </span>Can’t go until the guild buys {locked.join(' and ')}.
                </p>
              )}
              <p className={styles.stats}>
                <Fact hint="Runs they went on and came back from.">{plural(history.runs, 'run')}</Fact>
                {' · '}
                <Fact hint="Runs won.">{plural(history.victories, 'victory').replace('victorys', 'victories')}</Fact>
                {' · '}
                <Fact hint="The deepest floor any of their parties reached.">Deepest floor {history.deepest}</Fact>
                {' · '}
                <Fact hint="Monsters they killed, over all their runs.">{plural(history.kills, 'kill')}</Fact>
                {' · '}
                <Fact hint="Game turns they have lived through in the dungeon.">{plural(history.turns, 'turn')}</Fact>
              </p>
              <p className={styles.stats}>Traits: {r.traits.length === 0 ? 'none' : r.traits.join(', ')}</p>
              <div className={styles.actions}>
                <Tooltip content={`A kept adventurer never leaves when the roster is full. Up to ${KEEP_LIMIT} can be kept.`}>
                  <span className={styles.action}>
                    <Button
                      variant="secondary"
                      pressed={keep}
                      aria-label={`Keep ${r.name}`}
                      disabledReason={!keep && kept >= KEEP_LIMIT ? `${KEEP_LIMIT} are kept already, the most there can be.` : null}
                      onClick={() => editRoster((p) => setKeep(p, r.id, !keep))}
                    >
                      {keep ? '✓ Kept' : 'Keep'}
                    </Button>
                  </span>
                </Tooltip>
                <Button
                  variant="ghost"
                  aria-label={`Dismiss ${r.name}`}
                  disabledReason={runActive ? 'Adventurers can be dismissed between runs.' : null}
                  onClick={() => askDismiss(r.id)}
                >
                  Dismiss
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
