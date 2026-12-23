import { useEffect, useId, useRef, useState } from 'react';
import { DEFAULT_STANCE, TACTICS, tacticsOn } from '../../content';
import { isTacticAvailable } from '../../meta';
import { Button, Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import { useRunStore } from '../stores/runStore';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import { optionLabel, lockText, sortTacticOptions, unlockSource } from '../tactics/optionInfo';
import { OptionTooltip } from '../tactics/OptionTooltip';
import { HIGHLIGHT_KINDS } from './text';
import styles from './TopBarControls.module.css';

const RETREAT_ARM_MS = 3000;
export const RETREAT_CONFIRM_MIN_MS = 450;

/**
 * Compact party stance picker in the top bar (ETH-222). Respects Library unlocks (`isTacticAvailable`)
 * and dispatches `{ type: 'setTactics', stance }` without leaving the active side tab.
 */
export function QuickStance({ narrow }: { narrow: boolean }) {
  const screen = useRunStore((s) => s.screen);
  const profile = useProfileStore((s) => s.profile);
  const hits = useSimStore((s) => s.optionHits);
  const stanceState = useSimStore((s) => {
    const snap = s.snapshot;
    if (snap === null || snap.domains.run.end !== null) return null;
    const withTactics = snap.party.find((m) => m.tactics !== null);
    if (withTactics === undefined) return null;
    return withTactics.tactics?.stance ?? DEFAULT_STANCE;
  });

  if (screen !== 'run' || stanceState === null) return null;

  const options = tacticsOn('stance');
  const picked = TACTICS.has(stanceState) ? TACTICS.get(stanceState) : options.find((o) => o.id === stanceState);
  const lockedLines: string[] = [];
  for (const def of options) {
    if (def.id === stanceState || isTacticAvailable(profile, def.id)) continue;
    const src = unlockSource(def.id);
    lockedLines.push(src === undefined ? def.name : `${def.name} (${src.node}, ${src.building})`);
  }

  const selectEl = (
    <select
      aria-label="Party stance"
      className={styles.stanceSelect}
      value={stanceState}
      onChange={(e) => useSimStore.getState().send({ type: 'setTactics', stance: e.currentTarget.value })}
    >
      {picked === undefined && <option value={stanceState}>{stanceState}</option>}
      {sortTacticOptions(options, (def) => def.id !== stanceState && !isTacticAvailable(profile, def.id)).map((def) => {
        const locked = def.id !== stanceState && !isTacticAvailable(profile, def.id);
        return (
          <option key={def.id} value={def.id} disabled={locked} title={locked ? lockText(def.id) : def.description}>
            {optionLabel(def, locked, null)}
          </option>
        );
      })}
    </select>
  );

  return (
    <div className={styles.stanceWrap}>
      {!narrow && (
        <span className={styles.stanceLabel} aria-hidden="true">
          Stance
        </span>
      )}
      {picked === undefined ? (
        selectEl
      ) : (
        <Tooltip
          placement="bottom"
          content={
            <>
              <OptionTooltip def={picked} hits={hits} />
              {lockedLines.length > 0 && (
                <>
                  <br />
                  Locked: {lockedLines.join('; ')}.
                </>
              )}
            </>
          }
        >
          {selectEl}
        </Tooltip>
      )}
    </div>
  );
}

/**
 * Two-click Emergency Retreat button (ETH-222): sends `{ type: 'retreat' }` from Run 1 so the player
 * can always pull the party out to bank at-risk earnings. Shows `Heading out` once leaving.
 */
export function EmergencyRetreat() {
  const screen = useRunStore((s) => s.screen);
  const leaving = useSimStore((s) => {
    const snap = s.snapshot;
    if (snap === null || snap.domains.run.end !== null) return null;
    return snap.domains.run.leaving;
  });

  if (screen !== 'run' || leaving === null) return null;

  if (leaving) {
    return (
      <Button
        variant="ghost"
        disabledReason="The party is already climbing out of the dungeon."
        tooltipPlacement="bottom"
        className={styles.retreatButton}
      >
        <span aria-hidden="true">⇡ </span>Heading out
      </Button>
    );
  }

  return <RetreatButton />;
}

function RetreatButton() {
  const [armed, setArmed] = useState(false);
  const armedAtRef = useRef(0);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), RETREAT_ARM_MS);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        setArmed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [armed]);

  return (
    <Tooltip
      placement="bottom"
      content={
        armed
          ? 'Click again within 3 seconds to head for the exit, or press Escape to cancel.'
          : 'Head for the exit. Earnings bank when the party leaves; a wipe on the way still loses 25%. Click twice to confirm; cannot be undone.'
      }
    >
      <Button
        variant={armed ? 'primary' : 'ghost'}
        className={armed ? `${styles.retreatButton} ${styles.retreatArmed}` : styles.retreatButton}
        aria-label={armed ? 'Confirm retreat from dungeon' : 'Retreat from dungeon'}
        onClick={() => {
          if (!armed) {
            armedAtRef.current = performance.now();
            setArmed(true);
            return;
          }
          if (performance.now() - armedAtRef.current < RETREAT_CONFIRM_MIN_MS) return;
          setArmed(false);
          useSimStore.getState().send({ type: 'retreat' });
        }}
      >
        <span aria-hidden="true">⇡ </span>
        {armed ? 'Confirm retreat?' : 'Retreat'}
      </Button>
    </Tooltip>
  );
}

/**
 * Quick Auto-Pause popover in the top bar (ETH-222): toggles highlight auto-pause triggers mid-run
 * without switching away from the active side tab.
 */
export function AutoPauseQuickMenu({ narrow = false }: { narrow?: boolean }) {
  const screen = useRunStore((s) => s.screen);
  const autoPause = useUiStore((s) => s.autoPause);
  const setAutoPause = useUiStore((s) => s.setAutoPause);
  const enabled = useUiStore((s) => s.autoPauseEnabled);
  const setEnabled = useUiStore((s) => s.setAutoPauseEnabled);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  if (screen !== 'run') return null;

  const kindCount = autoPause.length;
  const armedCount = enabled ? kindCount : 0;

  return (
    <div ref={rootRef} className={styles.autoPauseWrap}>
      <Tooltip
        placement="bottom"
        content={
          !enabled
            ? 'Auto-pause off: the run will not pause by itself. Your chosen triggers are kept. Click to turn it back on. (A display preference, not logged.)'
            : armedCount === 0
            ? 'Configure auto-pause highlight triggers without leaving your current tab.'
            : `${armedCount} auto-pause ${armedCount === 1 ? 'trigger' : 'triggers'} armed. Click to edit.`
        }
      >
        <Button
          ref={triggerRef}
          variant="ghost"
          pressed={open || armedCount > 0}
          className={styles.autoButton}
          aria-expanded={open}
          aria-controls={open ? popoverId : undefined}
          aria-haspopup="dialog"
          aria-label={enabled ? `Auto-pause triggers${armedCount > 0 ? ` (${armedCount} active)` : ''}` : 'Auto-pause off'}
          onClick={() => setOpen((v) => !v)}
        >
          <svg
            aria-hidden="true"
            className={styles.bellIcon}
            viewBox="0 0 16 16"
            width="13"
            height="13"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4.5 6.5a3.5 3.5 0 0 1 7 0c0 2.5 1 3.5 1.5 4H3c.5-.5 1.5-1.5 1.5-4Z" />
            <path d="M6.5 12.5a1.5 1.5 0 0 0 3 0" />
          </svg>
          {!narrow && <span>Auto</span>}
          {!enabled && <span className={styles.countBadge}>off</span>}
          {armedCount > 0 && <span className={styles.countBadge}>({armedCount})</span>}
        </Button>
      </Tooltip>

      {open && (
        <div id={popoverId} role="dialog" aria-label="Auto-pause triggers" className={styles.popover}>
          <label className={styles.checkItem}>
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.currentTarget.checked)} />
            <span>Auto-pause</span>
          </label>
          {!enabled && <p className={styles.empty}>Off: your triggers are kept but inactive.</p>}
          <div className={styles.popoverHead}>
            <span className={styles.popoverTitle}>Auto-pause on</span>
            {kindCount > 0 && (
              <button
                type="button"
                className={styles.clearButton}
                onClick={() => {
                  for (const id of autoPause) setAutoPause(id, false);
                }}
              >
                Clear all
              </button>
            )}
          </div>
          {HIGHLIGHT_KINDS.length === 0 ? (
            <p className={styles.empty}>No highlight triggers available.</p>
          ) : (
            <ul className={styles.checkList} style={enabled ? undefined : { opacity: 0.5 }}>
              {HIGHLIGHT_KINDS.map((kind) => (
                <li key={kind.id}>
                  <label className={styles.checkItem} title={kind.description}>
                    <input
                      type="checkbox"
                      checked={autoPause.includes(kind.id)}
                      onChange={(e) => setAutoPause(kind.id, e.currentTarget.checked)}
                    />
                    <span>{kind.label}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
