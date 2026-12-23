import { Explain } from '../codex/Explain';
import { partyColorStyle } from '../partyColors';
import styles from './LogParts.module.css';
import { contentName } from './text';
import type { LogPart } from './text';

export interface LogPartsProps {
  parts: readonly LogPart[];
  /** Show content mentions as words, for a sentence inside a button or one with no links. */
  plain?: boolean;
  /** The sentence is set in the monospaced font, which has its own name weight. */
  mono?: boolean;
}

/** A sentence's parts: party members' names in their color (ETH-380), content mentions as `Explain` links. */
export function LogParts({ parts, plain = false, mono = false }: LogPartsProps) {
  return parts.map((part, i) => {
    if (typeof part === 'string') return part;
    if ('member' in part) {
      return (
        <span key={i} className={styles.member} style={partyColorStyle(part.slot)} data-slot={part.slot} data-mono={mono || undefined}>
          {part.text}
        </span>
      );
    }
    if (plain) return part.label ?? contentName(part.ref);
    return (
      <Explain key={i} id={part.ref}>
        {part.label}
      </Explain>
    );
  });
}
