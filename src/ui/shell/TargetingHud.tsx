import { useEffect, useRef } from 'react';
import { ABILITIES, ENCOUNTERS, THROW_RANGE } from '../../content';
import type { ActorView } from '../../sim';
import { confirmTargeting, triggerAbility, triggerChoice, triggerThrow } from '../input/actions';
import { cursorEvaluation } from '../input/targetPreview';
import { abilityBlocker, activeAbilities, targetingLabel, throwableEntries } from '../input/targeting';
import type { PaletteState, TargetingState } from '../input/targeting';
import { Button } from '../kit';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import styles from './TargetingHud.module.css';

const LETTERS = 'abcdefghi';
const TARGET_NAMES = new Intl.ListFormat('en');

function targetName(actor: ActorView): string {
  if (actor.groveKeeper === true) return `${actor.name} (friendly)`;
  return actor.asleep === true ? `${actor.name} (asleep)` : actor.name;
}

/**
 * In-map targeting banner, ability/flask palette chooser, and action-blocker notice (ETH-206).
 *
 * This root is always mounted, so it reads only the small UI-store fields. Each part that needs
 * the snapshot is its own component, mounted just while that part is showing, so an idle run's
 * ticks don't re-render the HUD.
 */
export function TargetingHud() {
  const targeting = useUiStore((s) => s.targeting);
  const palette = useUiStore((s) => s.palette);
  const actionNotice = useUiStore((s) => s.actionNotice);
  const setActionNotice = useUiStore((s) => s.setActionNotice);

  if (targeting !== null) return <TargetingBanner targeting={targeting} />;
  if (palette !== null) return <Palette palette={palette} />;
  if (actionNotice !== null) {
    return (
      <div role="status" aria-live="polite" className={styles.notice}>
        <span aria-hidden="true">⊘</span>
        <span>{actionNotice}</span>
        <Button variant="ghost" onClick={() => setActionNotice(null)} aria-label="Dismiss notice">
          ✕
        </Button>
      </div>
    );
  }
  return null;
}

function TargetingBanner({ targeting }: { targeting: TargetingState }) {
  const snap = useSimStore((s) => s.snapshot);
  const cancelTargeting = useUiStore((s) => s.cancelTargeting);
  if (snap === null) return null;

  const evalRes = cursorEvaluation(snap, targeting);
  const title = targetingLabel(targeting.source);
  const castCost =
    targeting.source.kind === 'cast'
      ? snap.party
          .find((m) => m.id === targeting.actor)
          ?.abilities.find((a) => a.id === (targeting.source as { abilityId: string }).abilityId)?.mp ?? 0
      : 0;
  const reachText =
    targeting.mode === 'areaSelf'
      ? `Radius ${targeting.radius}`
      : targeting.radius > 0
        ? `Range ${targeting.range} · Radius ${targeting.radius}`
        : `Range ${targeting.range}`;

  const count = evalRes.affected.length;
  const affectedText = `Affects ${TARGET_NAMES.format(evalRes.affected.map(targetName))} · ${count} ${count === 1 ? 'target' : 'targets'}`;
  let summaryLine: string;
  if (!evalRes.valid) {
    summaryLine = evalRes.reason ?? 'Invalid target';
  } else if (evalRes.targetBody !== undefined) {
    summaryLine = `Target: ${evalRes.targetBody.name} (fallen)`;
  } else if (evalRes.targetActor !== undefined) {
    const target = evalRes.targetActor;
    const base = `Target: ${targetName(target)} (${target.hp}/${target.maxHp} HP)`;
    summaryLine = count > 1 ? `${base} · ${affectedText}` : base;
  } else if (count > 0) {
    summaryLine = affectedText;
  } else {
    summaryLine = `Ground tile (${targeting.cursor.x}, ${targeting.cursor.y}) — no targets inside yet`;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Targeting"
      className={styles.banner}
      data-invalid={!evalRes.valid || undefined}
    >
      <div className={styles.topRow}>
        <div className={styles.titleGroup}>
          <span className={styles.actionTitle}>{title}</span>
          <span className={styles.meta}>
            {castCost > 0 ? `${castCost} MP · ` : ''}
            {reachText}
          </span>
        </div>
        <div className={styles.actions}>
          <Button
            variant="primary"
            disabledReason={evalRes.valid ? undefined : (evalRes.reason ?? 'Invalid target')}
            onClick={() => confirmTargeting()}
          >
            Confirm
          </Button>
          <Button variant="ghost" onClick={cancelTargeting}>
            Cancel
          </Button>
        </div>
      </div>
      <p className={evalRes.valid ? styles.targetLine : styles.invalidLine}>
        {!evalRes.valid && <span aria-hidden="true">⊘ </span>}
        {summaryLine}
      </p>
      {evalRes.warnings.length > 0 && (
        <ul className={styles.warnings} aria-label="Tactical warnings">
          {evalRes.warnings.map((w) => (
            <li key={w}>
              <span aria-hidden="true">⚠ </span>
              {w}
            </li>
          ))}
        </ul>
      )}
      <p className={styles.hint}>
        {targeting.mode === 'areaSelf'
          ? evalRes.valid ? 'Enter or Confirm to cast · Esc or Right-click to cancel' : 'Esc or Right-click to cancel'
          : 'WASD / Hover move cursor · [ / ] cycle targets · Enter / Click confirm · Esc / Right-click cancel'}
      </p>
    </div>
  );
}

/**
 * The ability, flask or encounter choice chooser. It takes focus when it opens, so a screen reader announces it and
 * its buttons are a Tab away, and gives focus back to what had it when it closes. Its keys (a letter
 * or digit to pick, arrows, Enter, Esc) are handled by `useKeymap`.
 */
function Palette({ palette }: { palette: Exclude<PaletteState, null> }) {
  const snap = useSimStore((s) => s.snapshot);
  const closePalette = useUiStore((s) => s.closePalette);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.focus();
    return () => {
      // Not when focus has already moved on to something else the player chose.
      const now = document.activeElement;
      if (before !== null && before.isConnected && (now === document.body || dialog?.contains(now) === true)) {
        before.focus();
      }
    };
  }, []);

  const member = snap?.party.find((m) => m.id === palette.actor && m.possessed && m.alive);
  if (snap === null || member === undefined) return null;

  if (palette.kind === 'abilities') {
    const active = activeAbilities(member);
    return (
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Cast ability" className={styles.palette}>
        <div className={styles.paletteHeader}>
          <h3 className={styles.paletteTitle}>Cast ability ({member.name})</h3>
          <Button variant="ghost" onClick={closePalette}>
            Esc
          </Button>
        </div>
        <ul className={styles.paletteList}>
          {active.map((ab, idx) => {
            const name = ABILITIES.has(ab.id) ? ABILITIES.get(ab.id).name : ab.id;
            const blocker = abilityBlocker(ab);
            const keyChar = LETTERS[idx] ?? String(idx + 1);
            const status = blocker !== null ? blocker : ab.mp > 0 ? `${ab.mp} MP` : 'Ready';
            return (
              <li key={ab.id}>
                <button
                  type="button"
                  className={styles.paletteItem}
                  data-selected={palette.selectedIndex === idx || undefined}
                  disabled={blocker !== null}
                  onClick={() => {
                    closePalette();
                    triggerAbility(ab.id, idx);
                  }}
                >
                  <span className={styles.paletteName}>
                    <span className={styles.key}>{keyChar}</span>
                    <span>{name}</span>
                  </span>
                  <span className={styles.meta}>{status}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  if (palette.kind === 'interact') {
    const view = snap.domains.floors.interact?.[member.id];
    if (view === undefined) return null;
    const name = ENCOUNTERS.has(view.encounter) ? ENCOUNTERS.get(view.encounter).name : view.encounter;
    return (
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={name} className={styles.palette}>
        <div className={styles.paletteHeader}>
          <h3 className={styles.paletteTitle}>
            {name} ({member.name})
          </h3>
          <Button variant="ghost" onClick={closePalette}>
            Esc
          </Button>
        </div>
        <ul className={styles.paletteList}>
          {view.choices.map((choice, idx) => {
            const keyChar = LETTERS[idx] ?? String(idx + 1);
            const status = choice.blocker ?? (choice.gold === undefined ? 'Ready' : `${choice.gold} gold`);
            return (
              <li key={choice.id}>
                <button
                  type="button"
                  className={styles.paletteItem}
                  data-selected={palette.selectedIndex === idx || undefined}
                  disabled={choice.blocker !== undefined}
                  title={choice.description}
                  onClick={() => triggerChoice(idx)}
                >
                  <span className={styles.paletteName}>
                    <span className={styles.key}>{keyChar}</span>
                    <span>{choice.label}</span>
                  </span>
                  <span className={styles.meta}>{status}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const flasks = throwableEntries(snap, member.id);
  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Throw flask" className={styles.palette}>
      <div className={styles.paletteHeader}>
        <h3 className={styles.paletteTitle}>Throw flask ({member.name})</h3>
        <Button variant="ghost" onClick={closePalette}>
          Esc
        </Button>
      </div>
      <ul className={styles.paletteList}>
        {flasks.map(({ index, item }, idx) => {
          const keyChar = LETTERS[idx] ?? String(idx + 1);
          return (
            <li key={`${item.def}-${index}`}>
              <button
                type="button"
                className={styles.paletteItem}
                data-selected={palette.selectedIndex === idx || undefined}
                onClick={() => {
                  closePalette();
                  triggerThrow(index);
                }}
              >
                <span className={styles.paletteName}>
                  <span className={styles.key}>{keyChar}</span>
                  <span>
                    {item.name}
                    {item.qty > 1 ? ` ×${item.qty}` : ''}
                  </span>
                </span>
                <span className={styles.meta}>{THROW_RANGE} tiles</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
