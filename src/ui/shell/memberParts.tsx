import { NEAR_DEATH_FRACTION } from '../../sim';
import { Tooltip } from '../kit';
import type { Member } from './useMember';
import styles from './memberParts.module.css';

/** The words for a teaser recruit, on their card's tooltip and in their details. */
export const UNTRAINED_TEXT =
  "A teaser recruit: a class or race a run has revealed but the town hasn't bought yet. It plays normally and earns Mastery for its class.";

/** What an adventurer is doing, in one paragraph: the order waited for, or their intent and its rule. */
export function IntentLine({ member, className }: { member: Member; className?: string }) {
  const full = member.awaitingInput
    ? 'Waiting for your command · player'
    : member.intent === null
      ? 'Getting ready'
      : `${member.intent} · ${member.rule}`;
  return (
    <p className={className} title={full}>
      <span aria-hidden="true">➤ </span>
      {member.awaitingInput ? (
        <>
          Waiting for your command
          <span className={styles.rule}> · player</span>
        </>
      ) : member.intent === null ? (
        'Getting ready'
      ) : (
        <>
          {member.intent}
          <span className={styles.rule}> · {member.rule}</span>
        </>
      )}
    </p>
  );
}

/**
 * Which floor a member is on while a living member is on another (ETH-381). The floor the map shows is marked
 * with a ring glyph and a border, and says so to screen readers.
 */
export function FloorTag({ member }: { member: Member }) {
  const { name, alive, depth, onMap } = member;
  if (depth === null) return null;
  const where = `${name} ${alive ? 'is' : 'fell'} on floor ${depth}`;
  return (
    <Tooltip
      content={
        onMap ? `${where}, the floor the map shows.` : `${where}, not the floor the map shows. Select their card to show it.`
      }
    >
      <span className={styles.floorTag} data-on-map={onMap || undefined} tabIndex={0}>
        {onMap && <span aria-hidden="true">◉ </span>}
        Floor {depth}
        {onMap && <span className="sr-only">, on the map</span>}
      </span>
    </Tooltip>
  );
}

/** The Low HP mark: a word, a warning glyph and a dashed outline, never color alone. */
export function LowHpFlag() {
  return (
    <Tooltip content={`Low HP: under ${Math.round(NEAR_DEATH_FRACTION * 100)}% of max HP.`}>
      <span className={styles.lowHp} tabIndex={0}>
        ⚠ Low HP
      </span>
    </Tooltip>
  );
}
