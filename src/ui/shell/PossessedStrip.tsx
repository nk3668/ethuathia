import { ABILITIES } from '../../content';
import { triggerAbility, triggerShoot, triggerThrow } from '../input/actions';
import { abilityBlocker, activeAbilities, shootInfo, throwableEntries } from '../input/targeting';
import { runKeyAction, togglePossession } from '../input/useKeymap';
import { Button, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import { SlotBadge } from './SlotBadge';
import styles from './PossessedStrip.module.css';
import { NARROW_QUERY, useMediaQuery } from './useMediaQuery';

/** What the strip shows, boiled down so a snapshot that changes nothing here doesn't re-render it. */
interface StripSlice {
  /** 1-based party slot. */
  slot: number;
  name: string;
  abilities: { id: string; mp: number; blocker: string | null }[];
  canShoot: boolean;
  canThrow: boolean;
}

/**
 * Possessed action bar rendered over the bottom of the dungeon map on both desktop and narrow
 * layouts whenever a living adventurer is possessed (ETH-206, ETH-384).
 */
export function PossessedStrip() {
  const narrow = useMediaQuery(NARROW_QUERY);
  const targeting = useUiStore((s) => s.targeting);
  const palette = useUiStore((s) => s.palette);
  // A string, so zustand's equality check skips the render while the strip's content is unchanged.
  const key = useSimStore((s) => {
    const snap = s.snapshot;
    const member = snap?.party.find((m) => m.possessed && m.alive);
    if (snap === null || member === undefined) return '';
    const slice: StripSlice = {
      slot: snap.party.indexOf(member) + 1,
      name: member.name,
      abilities: activeAbilities(member).map((view) => ({ id: view.id, mp: view.mp, blocker: abilityBlocker(view) })),
      canShoot: shootInfo(snap, member).ok,
      canThrow: throwableEntries(snap, member.id).length > 0,
    };
    return JSON.stringify(slice);
  });

  if (targeting !== null || palette !== null || key === '') return null;
  const strip = JSON.parse(key) as StripSlice;

  return (
    <div role="region" aria-label="Possessed actions" data-layout={narrow ? 'narrow' : 'wide'} className={styles.strip}>
      <span className={styles.who}>
        <SlotBadge slot={strip.slot} /> {strip.name}
      </span>
      {strip.abilities.map((view, idx) => {
        const name = ABILITIES.has(view.id) ? ABILITIES.get(view.id).name : view.id;
        const cost = view.mp > 0 ? ` (${view.mp} MP)` : '';
        return (
          <Button
            key={view.id}
            variant="ghost"
            className={styles.action}
            disabledReason={view.blocker}
            onClick={() => triggerAbility(view.id, idx)}
          >
            {name}
            {cost}
          </Button>
        );
      })}
      {strip.canShoot && (
        <Tooltip content="Shoot ranged weapon (R)">
          <Button variant="ghost" className={styles.action} onClick={() => triggerShoot()}>
            Shoot
          </Button>
        </Tooltip>
      )}
      {strip.canThrow && (
        <Tooltip content="Throw an item (T)">
          <Button variant="ghost" className={styles.action} onClick={() => triggerThrow()}>
            Throw
          </Button>
        </Tooltip>
      )}
      <Tooltip content="Wait one turn (. or X)">
        <Button
          variant="ghost"
          className={styles.action}
          onClick={() => runKeyAction({ type: 'act', action: { id: 'wait' } })}
        >
          Wait
        </Button>
      </Tooltip>
      <Tooltip content="Pick up item underfoot (G)">
        <Button
          variant="ghost"
          className={styles.action}
          onClick={() => runKeyAction({ type: 'act', action: { id: 'pickup' } })}
        >
          Pick up
        </Button>
      </Tooltip>
      <Tooltip content="Release control back to the AI (P)">
        <Button variant="ghost" className={styles.action} onClick={() => togglePossession()}>
          Release
        </Button>
      </Tooltip>
    </div>
  );
}
