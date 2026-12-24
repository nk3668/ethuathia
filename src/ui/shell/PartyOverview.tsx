import { optionName } from '../../sim';
import type { EntityId } from '../../sim';
import { PartyTactics, ResetTactics } from '../tactics/PartyTactics';
import { useMembers } from '../tactics/useTactics';
import type { BuildLinks, MemberRow } from '../tactics/useTactics';
import styles from './PartyOverview.module.css';
import { SlotBadge } from './SlotBadge';
import { contentName } from './text';

export interface PartyOverviewProps {
  links: BuildLinks;
  /** Called with each adventurer's line, so focus can go back to it. */
  lineRef(id: EntityId, line: HTMLButtonElement | null): void;
  onOpen(id: EntityId): void;
}

/** A line's words after the name: class, then role, range and focus, and the habit count. */
function summary(member: MemberRow): string {
  const picks = member.tactics;
  const parts = [contentName(member.classId)];
  if (picks !== null) {
    parts.push(optionName(picks.role), optionName(picks.range), optionName(picks.focus));
    if (picks.habits.length > 0) parts.push(`${picks.habits.length} ${picks.habits.length === 1 ? 'habit' : 'habits'}`);
  }
  return parts.join(' · ');
}

/**
 * The right panel with nobody selected (docs/VISUAL-DESIGN.md §3.3, ETH-395): the party's loadout,
 * stance and formation, and a line per adventurer that opens their details.
 */
export function PartyOverview({ links, lineRef, onOpen }: PartyOverviewProps) {
  const members = useMembers();
  if (members.length === 0) {
    return (
      <p className={styles.note}>
        Tactics are picked here once a run is going, and swapped freely during it. Set the first picks for the next run on the Prepare
        screen, under Loadout &amp; tactics.
      </p>
    );
  }
  return (
    <div className={styles.party} data-testid="tactics-panel">
      <PartyTactics links={links} />
      <ul className={styles.lines} aria-label="Adventurers">
        {members.map((m, i) => (
          <li key={m.id}>
            <button
              type="button"
              ref={(line) => lineRef(m.id, line)}
              className={styles.line}
              data-dead={!m.alive || undefined}
              onClick={() => onOpen(m.id)}
            >
              <SlotBadge slot={i + 1} />
              <span className={styles.who}>
                <span className={styles.name}>
                  {m.name}
                  {!m.alive && ' (fallen)'}
                </span>
                <span className={styles.picks}>{summary(m)}</span>
              </span>
              <span aria-hidden="true">›</span>
              <span className="sr-only">. Open details</span>
            </button>
          </li>
        ))}
      </ul>
      <ResetTactics links={links} />
    </div>
  );
}
