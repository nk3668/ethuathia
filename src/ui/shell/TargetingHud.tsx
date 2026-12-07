import { ABILITIES, THROW_RANGE } from '../../content';
import { confirmTargeting, triggerAbility, triggerThrow } from '../input/actions';
import {
  abilityBlocker,
  activeAbilities,
  evaluateCursor,
  targetingLabel,
  throwableEntries,
} from '../input/targeting';
import { Button } from '../kit';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import styles from './TargetingHud.module.css';

const LETTERS = 'abcdefghi';

/**
 * In-map targeting banner, ability/flask palette chooser, and action-blocker notice (ETH-206).
 */
export function TargetingHud() {
  const snap = useSimStore((s) => s.snapshot);
  const targeting = useUiStore((s) => s.targeting);
  const palette = useUiStore((s) => s.palette);
  const actionNotice = useUiStore((s) => s.actionNotice);
  const cancelTargeting = useUiStore((s) => s.cancelTargeting);
  const closePalette = useUiStore((s) => s.closePalette);
  const setActionNotice = useUiStore((s) => s.setActionNotice);

  if (snap === null) return null;

  if (targeting !== null) {
    const evalRes = evaluateCursor(snap, targeting, targeting.cursor);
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

    const affectedNames = evalRes.affected.map((a) => a.name).join(', ');
    let summaryLine: string;
    if (!evalRes.valid) {
      summaryLine = evalRes.reason ?? 'Invalid target';
    } else if (evalRes.targetActor !== undefined) {
      const base = `Target: ${evalRes.targetActor.name} (${evalRes.targetActor.hp}/${evalRes.targetActor.maxHp} HP)`;
      summaryLine =
        evalRes.affected.length > 1 ? `${base} · Affects ${evalRes.affected.length}: ${affectedNames}` : base;
    } else if (evalRes.affected.length > 0) {
      summaryLine = `Affects ${evalRes.affected.length}: ${affectedNames}`;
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
            ? 'Enter or Confirm to cast · Esc or Right-click to cancel'
            : 'WASD / Hover move cursor · [ / ] cycle targets · Enter / Click confirm · Esc / Right-click cancel'}
        </p>
      </div>
    );
  }

  if (palette !== null) {
    const member = snap.party.find((m) => m.id === palette.actor && m.possessed && m.alive);
    if (member !== undefined) {
      if (palette.kind === 'abilities') {
        const active = activeAbilities(member);
        return (
          <div role="dialog" aria-label="Cast ability" className={styles.palette}>
            <div className={styles.paletteHeader}>
              <h3 className={styles.paletteTitle}>Cast ability ({member.name})</h3>
              <Button variant="ghost" onClick={closePalette}>
                Esc
              </Button>
            </div>
            <ul className={styles.paletteList}>
              {active.map((ab, idx) => {
                const name = ABILITIES.has(ab.id) ? ABILITIES.get(ab.id).name : ab.id;
                const blocker = abilityBlocker(snap, member, ab);
                const keyChar = LETTERS[idx] ?? String(idx + 1);
                const status =
                  blocker !== null
                    ? blocker
                    : ab.mp > 0
                      ? `${ab.mp} MP`
                      : 'Ready';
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

      const flasks = throwableEntries(snap, member.id);
      return (
        <div role="dialog" aria-label="Throw flask" className={styles.palette}>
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
  }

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
