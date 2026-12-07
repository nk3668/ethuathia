import { ABILITIES } from '../../content';
import { triggerAbility, triggerShoot, triggerThrow } from '../input/actions';
import { abilityBlocker, activeAbilities, shootInfo, throwableEntries } from '../input/targeting';
import { runKeyAction, togglePossession } from '../input/useKeymap';
import { Button } from '../kit';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import styles from './PossessedStrip.module.css';
import { NARROW_QUERY, useMediaQuery } from './useMediaQuery';

/**
 * Slim possessed action bar shown on narrow/tablet layouts (`< 1000px`), where party cards are
 * collapsed to 1-line summaries and hide Abilities and Pack (ETH-206).
 */
export function PossessedStrip() {
  const narrow = useMediaQuery(NARROW_QUERY);
  const snap = useSimStore((s) => s.snapshot);
  const targeting = useUiStore((s) => s.targeting);
  const palette = useUiStore((s) => s.palette);

  if (!narrow || snap === null || targeting !== null || palette !== null) return null;
  const member = snap.party.find((m) => m.possessed && m.alive);
  if (member === undefined) return null;

  const active = activeAbilities(member);
  const shoot = shootInfo(snap, member);
  const flasks = throwableEntries(snap, member.id);

  return (
    <div role="region" aria-label="Possessed actions" className={styles.strip}>
      <span className={styles.who}>{member.name}</span>
      {active.map((view, idx) => {
        const name = ABILITIES.has(view.id) ? ABILITIES.get(view.id).name : view.id;
        const blocker = abilityBlocker(snap, member, view);
        const cost = view.mp > 0 ? ` (${view.mp} MP)` : '';
        return (
          <Button
            key={view.id}
            variant="ghost"
            className={styles.action}
            disabledReason={blocker}
            onClick={() => triggerAbility(view.id, idx)}
          >
            {name}
            {cost}
          </Button>
        );
      })}
      {shoot.ok && (
        <Button variant="ghost" className={styles.action} onClick={() => triggerShoot()}>
          Shoot
        </Button>
      )}
      {flasks.length > 0 && (
        <Button variant="ghost" className={styles.action} onClick={() => triggerThrow()}>
          Throw
        </Button>
      )}
      <Button
        variant="ghost"
        className={styles.action}
        onClick={() => runKeyAction({ type: 'act', action: { id: 'wait' } })}
      >
        Wait
      </Button>
      <Button
        variant="ghost"
        className={styles.action}
        onClick={() => runKeyAction({ type: 'act', action: { id: 'pickup' } })}
      >
        Pick up
      </Button>
      <Button variant="ghost" className={styles.action} onClick={() => togglePossession()}>
        Release
      </Button>
    </div>
  );
}
