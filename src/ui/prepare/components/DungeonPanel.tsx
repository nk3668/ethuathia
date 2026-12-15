/**
 * The dungeon panel (CLAUDE.md §2, step 6): the dungeon variants as a radio list. Variants an
 * upgrade has yet to unlock are shown disabled, marked with a padlock. Each row carries a difficulty
 * label and summary (ETH-295), drawn from the dungeon's content definition alone.
 */
import { DUNGEONS, findDef } from '../../../content';
import { chosenDungeon, dungeonDifficulty, isAvailable, isMilestoneOpen } from '../../../meta';
import { Explain } from '../../codex/Explain';
import { Tooltip } from '../../kit';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';

export function DungeonPanel({ profile, choices, update }: PreparePanelProps) {
  const chosen = chosenDungeon(profile, choices.dungeon);
  // A dungeon behind a milestone stays out of sight until it opens, so the picker never spoils it (ETH-230).
  const shown = DUNGEONS.all().filter((d) => d.unlock === undefined || isMilestoneOpen(profile, d.id));
  // One faint line, no name and no numbers, so a one-entry list says why and what to aim for.
  const hasHidden = shown.length < DUNGEONS.all().length;
  return (
    <fieldset className={styles.choices}>
      <legend className={styles.label}>Dungeon</legend>
      {shown.map((d) => {
        const open = isAvailable(profile, d.id);
        const difficulty = dungeonDifficulty(d);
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
                <Explain id={d.floorType}>{findDef(d.floorType)?.name ?? d.floorType}</Explain> · Danger {d.danger.start}
                {d.danger.perFloor > 0 && `, +${d.danger.perFloor} per floor`}
                {!open && ' · locked: unlocked by an upgrade'}
              </span>
              <span className={styles.note}>
                <Tooltip content={difficulty.detail}>{difficulty.label}</Tooltip>{' '}
                <span role="img" aria-label={`Difficulty: ${difficulty.label}, ${difficulty.tier} of ${difficulty.tierCount}`} className={styles.pips}>
                  {'●'.repeat(difficulty.tier)}
                  {'○'.repeat(difficulty.tierCount - difficulty.tier)}
                </span>
              </span>
              <span className={styles.note}>{difficulty.summary}</span>
            </span>
          </label>
        );
      })}
      {hasHidden && <p className={styles.faint}>A deeper descent opens after your first victory.</p>}
    </fieldset>
  );
}

