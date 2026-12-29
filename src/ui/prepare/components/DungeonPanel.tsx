/**
 * The dungeon panel (CLAUDE.md §2, step 6): the dungeon variants as a radio list. Variants an
 * upgrade has yet to unlock are shown disabled, marked with a padlock. Each row carries a difficulty
 * label and summary (ETH-295), drawn from the dungeon's content definition alone.
 */
import { DUNGEONS, forkPairs } from '../../../content';
import { chosenDungeon, dungeonDifficulty, isAvailable, isMilestoneOpen } from '../../../meta';
import { Explain } from '../../codex/Explain';
import { dungeonFloorLayout } from '../../dungeonLayout';
import { Tooltip } from '../../kit';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';
import { RoutePicker } from './RoutePicker';

export function DungeonPanel(props: PreparePanelProps) {
  const { profile, choices, update } = props;
  const chosen = chosenDungeon(profile, choices.dungeon);
  // A dungeon behind a milestone stays out of sight until it opens, so the picker never spoils it (ETH-230).
  const shown = DUNGEONS.all().filter((d) => d.unlock === undefined || isMilestoneOpen(profile, d.id));
  // One faint line, no name and no numbers, so a one-entry list says why and what to aim for.
  const hasHidden = shown.length < DUNGEONS.all().length;
  // A fork is named only once the party has been down both of its ways (ETH-298).
  const entered = (stratum: string) => profile.codex.entries[stratum] !== undefined;
  return (
    <>
      <fieldset className={styles.choices}>
        <legend className={styles.label}>Dungeon</legend>
        {shown.map((d) => {
          const open = isAvailable(profile, d.id);
          const difficulty = dungeonDifficulty(d);
          const layout = dungeonFloorLayout(d);
          return (
            <label key={d.id} className={styles.choice} data-disabled={open ? undefined : 'true'}>
              <input
                type="radio"
                name="prepare-dungeon"
                value={d.id}
                checked={d.id === chosen.id}
                disabled={!open}
                onChange={() => update('dungeon', { dungeonId: d.id })}
              />
              <span className={styles.choiceText}>
                <span className={styles.choiceName}>
                  {!open && <span aria-hidden="true">🔒 </span>}
                  <Explain id={d.id} />
                </span>
                <span className={styles.note}>
                  {d.depth.min === d.depth.max ? `${d.depth.min} ${d.depth.min === 1 ? 'floor' : 'floors'}` : `${d.depth.min}–${d.depth.max} floors`} ·{' '}
                  {layout.floorTypeId === null ? (
                    <Tooltip content={layout.hint}>{layout.label}</Tooltip>
                  ) : (
                    <Explain id={layout.floorTypeId}>{layout.label}</Explain>
                  )}{' '}
                  · Danger {d.danger.start}
                  {d.danger.perFloor > 0 && `, +${d.danger.perFloor} per floor`}
                  {!open && ' · locked: unlocked by an upgrade'}
                </span>
                <span className={styles.note}>
                  <Tooltip content={difficulty.detail}>{difficulty.label}</Tooltip>{' '}
                  <span aria-hidden="true" className={styles.pips}>
                    {'●'.repeat(difficulty.tier)}
                    {'○'.repeat(difficulty.tierCount - difficulty.tier)}
                  </span>
                </span>
                <span className={styles.note}>{difficulty.summary}</span>
                {forkPairs([d])
                  .filter((pair) => pair.every(entered))
                  .map(([usual, alternate]) => (
                    <span key={usual} className={styles.note}>
                      At a fork: <Explain id={usual} /> or <Explain id={alternate} />
                    </span>
                  ))}
              </span>
            </label>
          );
        })}
        {hasHidden && <p className={styles.faint}>A deeper descent is still locked.</p>}
      </fieldset>
      <RoutePicker {...props} dungeon={chosen} />
    </>
  );
}

