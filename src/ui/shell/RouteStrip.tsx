import { ROUTE_TYPES } from '../../content';
import type { ForkRoute, ForkView } from '../../sim';
import { chooseRoute, withAskedRoutes } from '../input/routeOrder';
import { Button, Tooltip } from '../kit';
import { signLines } from '../map/scene';
import { useSimStore } from '../stores/simStore';
import styles from './RouteStrip.module.css';
import { contentName } from './text';

const ROUTES: readonly ForkRoute[] = ['usual', 'alternate'];

/**
 * One button for each staircase of the shown floor's fork (ETH-418), while an order can be given there:
 * the keyboard way to give one while the arrows move a possessed adventurer. The ordered one is pressed.
 */
export function RouteStrip() {
  // A string, so zustand's equality check skips the render while the strip's content is unchanged.
  const key = useSimStore((s) => JSON.stringify((s.snapshot && withAskedRoutes(s.snapshot, s.askedRoutes).floor.fork) ?? null));
  const fork = JSON.parse(key) as ForkView | null;
  if (fork === null) return null;

  return (
    <div role="region" aria-label="Route at the fork" className={styles.strip}>
      <span className={styles.title} aria-hidden="true">
        Route at the fork
      </span>
      {ROUTES.map((route, i) => {
        const sign = fork.branches[i as 0 | 1];
        const pressed = fork.order === route;
        const lines = signLines('Stairs down', { ...sign, other: fork.branches[i === 0 ? 1 : 0] });
        return (
          <Tooltip
            key={route}
            content={lines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          >
            <Button
              variant="ghost"
              className={styles.action}
              pressed={pressed}
              // As on the map, a double-click or a held key must not give the order and take it back.
              onClick={(e) => {
                if (e.detail <= 1) chooseRoute(route);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.repeat) e.preventDefault();
              }}
            >
              {pressed && <span aria-hidden="true">✓ </span>}
              {contentName(sign.stratum)} · {ROUTE_TYPES.get(sign.routeType).name}
              {sign.fails !== undefined && ' · fails your contract'}
            </Button>
          </Tooltip>
        );
      })}
    </div>
  );
}
