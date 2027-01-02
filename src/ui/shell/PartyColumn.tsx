import { useShallow } from 'zustand/react/shallow';
import { keyHint } from '../input/keymap';
import { runKeyAction } from '../input/useKeymap';
import { Button, Panel, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import { PartyCard } from './PartyCard';
import styles from './PartyColumn.module.css';

export interface PartyColumnProps {
  /** One line per member (number, name, HP) instead of the full card. */
  compact: boolean;
}

/** The party column (docs/VISUAL-DESIGN.md §3.2): a short card for every adventurer, always visible. */
export function PartyColumn({ compact }: PartyColumnProps) {
  const ids = useSimStore(useShallow((s) => s.snapshot?.party.map((m) => m.id) ?? []));
  const fallbackLeader = useSimStore((s) => s.snapshot?.party.filter((m) => m.alive).at(-1)?.id ?? s.snapshot?.party.at(-1)?.id);
  const companions = useSimStore((s) => s.snapshot?.domains.combat.companions);
  return (
    <Panel
      title="Party"
      className={styles.column}
      actions={
        ids.length > 0 ? (
          <div role="group" aria-label="Cycle adventurers" className={styles.cycle}>
            <CycleButton step={-1} />
            <CycleButton step={1} />
          </div>
        ) : undefined
      }
    >
      {ids.length === 0 ? (
        <p className={styles.empty}>No adventurers yet.</p>
      ) : (
        <ol className={styles.list}>
          {ids.map((id, slot) => (
            <li key={id}>
              <PartyCard
                id={id}
                slot={slot + 1}
                compact={compact}
                companions={companions?.filter((c) => (c.leader ?? fallbackLeader) === id)}
              />
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

const CYCLE_TEXT = {
  [-1]: { glyph: '‹', label: 'Previous adventurer' },
  [1]: { glyph: '›', label: 'Next adventurer' },
} as const;

/**
 * Selects the previous or next living adventurer, the same as its keys in the keymap (`Q`/`[` and
 * `E`/`]`). The map's follow camera, the selected card and the details move with the selection.
 */
function CycleButton({ step }: { step: 1 | -1 }) {
  const { glyph, label } = CYCLE_TEXT[step];
  const keys = keyHint({ type: 'cycleSelection', step });
  return (
    <Tooltip
      placement="bottom"
      content={
        <>
          <strong>{label}</strong>
          <br />
          Select and follow the {step === 1 ? 'next' : 'previous'} living adventurer.
          {keys.hint && (
            <>
              <br />
              {keys.hint}
            </>
          )}
        </>
      }
    >
      <Button
        variant="ghost"
        className={styles.cycleButton}
        onClick={() => runKeyAction({ type: 'cycleSelection', step })}
        aria-keyshortcuts={keys.keys || undefined}
      >
        <span aria-hidden="true">{glyph}</span>
        <span className="sr-only">{label}</span>
      </Button>
    </Tooltip>
  );
}
