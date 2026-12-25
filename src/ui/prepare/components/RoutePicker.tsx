/**
 * "Route at a fork" (ETH-298): what the party takes where the dungeon forks. Listed once the party has
 * read a sign, for a dungeon with a fork, and it favors only route types already found.
 */
import type { ReactNode } from 'react';
import { routeRewardText, routeRiskText } from '../../../content';
import type { DungeonDef, RoutePreference } from '../../../content';
import { routeSettingFor } from '../../../meta';
import { Explain } from '../../codex/Explain';
import { Tooltip } from '../../kit';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';

const SIDES: readonly { value: RoutePreference; name: string; note: string }[] = [
  { value: 'stance', name: 'Follow the stance', note: 'The party lead’s stance picks the way.' },
  { value: 'usual', name: 'The usual stratum', note: 'Always the usual way down.' },
  { value: 'alternate', name: 'The other stratum', note: 'Always the way that runs beside it.' },
];

export function RoutePicker({ profile, choices, update, dungeon }: PreparePanelProps & { dungeon: DungeonDef }) {
  const setting = routeSettingFor(profile, dungeon);
  if (setting === null) return null;
  const { preference } = choices.route;
  const option = (value: RoutePreference, name: ReactNode, note: ReactNode) => (
    <label key={value} className={styles.choice}>
      <input type="radio" name="prepare-route" value={value} checked={preference === value} onChange={() => update('route', { preference: value })} />
      <span className={styles.choiceText}>
        <span className={styles.choiceName}>{name}</span>
        <span className={styles.note}>{note}</span>
      </span>
    </label>
  );
  return (
    <fieldset className={styles.choices}>
      <legend className={styles.label}>
        <Tooltip content="Which way the party goes where the dungeon forks. It can’t be changed during a run, but once the party has found a fork’s stairs and read its signs you can order a staircase. Until a sign has been read, the party heads for the usual stairs.">
          Route at a fork
        </Tooltip>
      </legend>
      {SIDES.map((s) => option(s.value, s.name, s.note))}
      {setting.types.map((t) =>
        option(
          t.id as RoutePreference,
          // One span, so the flex row's gap doesn't widen the space before the name.
          <span>
            Favor the <Explain id={t.id}>{t.name}</Explain>
          </span>,
          `Risk: ${routeRiskText(t)}. Reward: ${routeRewardText(t)}. If it isn’t offered, the stance decides.`,
        ),
      )}
      {setting.missing && <p className={styles.faint}>Some kinds of route are still unknown.</p>}
    </fieldset>
  );
}
