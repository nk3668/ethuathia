/**
 * The bounty board (CLAUDE.md §2, step 8; ETH-029): the side quests on offer for the chosen dungeon,
 * as checkboxes. Taking none is fine. With one slot, picking another swaps it in.
 */
import { activeOmens, bountyBoard, bountyRefusal, bountySlots, chosenBounties, chosenDungeon } from '../../../meta';
import { Explain } from '../../codex/Explain';
import { rewardText } from '../../shell/logText/quests';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';

export function BountiesPanel({ profile, choices, update }: PreparePanelProps) {
  const slots = bountySlots(profile);
  const dungeonId = chosenDungeon(profile, choices.dungeon).id;
  const omens = activeOmens(profile, choices.omens);
  const chosen = chosenBounties(profile, choices.bounties, dungeonId, choices.omens).map((d) => d.id);
  const full = chosen.length >= slots;
  const toggle = (id: string, on: boolean) => {
    if (on) update('bounties', { bountyIds: slots === 1 ? [id] : [...chosen, id] });
    else update('bounties', { bountyIds: chosen.filter((c) => c !== id) });
  };
  return (
    <fieldset className={styles.choices}>
      <legend className={styles.label}>
        Bounties · {chosen.length} of {slots} taken
      </legend>
      {bountyBoard(profile, dungeonId).map((def) => {
        const refusal = bountyRefusal(def, omens);
        const on = chosen.includes(def.id);
        return (
          <label key={def.id} className={styles.choice} data-disabled={refusal === null ? undefined : 'true'}>
            <input
              type="checkbox"
              name="prepare-bounties"
              value={def.id}
              checked={on}
              disabled={refusal !== null || (!on && full && slots > 1)}
              onChange={(e) => toggle(def.id, e.currentTarget.checked)}
            />
            <span className={styles.choiceText}>
              <span className={styles.choiceName}>
                {refusal !== null && <span aria-hidden="true">🔒 </span>}
                <Explain id={def.id} />
              </span>
              <span className={styles.note}>
                {def.description} Pays {rewardText(def.reward)}; Omens multiply it.{refusal !== null && ` ${refusal}`}
              </span>
            </span>
          </label>
        );
      })}
      <span className={styles.note}>
        Side quests you may leave. The party makes short detours for a fountain or a sleeping target nearby. A finished one pays into the run’s at-risk total; none counts for victory or ends the run. The board
        is drawn again after each run.
      </span>
    </fieldset>
  );
}
