/**
 * The Omens panel (ETH-185): one line per unlocked Omen (ETH-397) with its name, a rank selector (Off,
 * then each rank) and its reward, the Omens still to be earned by winning (ETH-067) with how, and the total reward multiplier
 * with a tooltip that itemizes it. Every Omen starts off;
 * nothing here is on until the player picks a rank.
 */
import { describeMilestone, omenRank, rankNumeral } from '../../../content';
import { activeOmens, availableOmens, lockedMilestoneOmens, multiplierText, OMEN_MULTIPLIER_TEXT, omenBreakdown, omenMultiplier } from '../../../meta';
import { Explain } from '../../codex/Explain';
import { Button, Tooltip } from '../../kit';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';

const percent = (reward: number) => Math.round(reward * 100);

export function OmensPanel({ profile, choices, update }: PreparePanelProps) {
  const omens = availableOmens(profile);
  const active = activeOmens(profile, choices.omens);
  const lines = omenBreakdown(active);
  const setRank = (id: string, rank: number) => {
    const ranks = Object.fromEntries(Object.entries(choices.omens.ranks).filter(([key]) => key !== id));
    update('omens', { ranks: rank > 0 ? { ...ranks, [id]: rank } : ranks });
  };
  return (
    <div className={styles.choices}>
      <div className={styles.omenHeader}>
        <p className={styles.multiplier} data-testid="omen-multiplier" data-active={active.length > 0 || undefined}>
          <Tooltip
            content={
              <>
                <strong>Reward multiplier</strong>
                <br />
                {lines.length === 0 ? 'No Omens on: ×1.00.' : `1.00 base${lines.map((l) => ` + ${l.bonus.toFixed(2)} ${l.name} ${rankNumeral(l.rank)}`).join('')} = ${multiplierText(omenMultiplier(active))}.`}
                <br />
                {OMEN_MULTIPLIER_TEXT}
              </>
            }
          >
            Reward multiplier
          </Tooltip>
          {': '}
          <span className={styles.multiplierValue}>{multiplierText(omenMultiplier(active))}</span>
        </p>
        {active.length > 0 && (
          <Button variant="ghost" onClick={() => update('omens', { ranks: {} })}>
            Clear all
          </Button>
        )}
      </div>
      {omens.map((def) => {
        const rank = active.find((o) => o.id === def.id)?.rank ?? 0;
        const chosen = omenRank(def, rank);
        const nameId = `prepare-omen-name-${def.id}`;
        return (
          <div key={def.id} role="group" aria-labelledby={nameId} className={styles.omen} data-on={rank > 0} data-testid={`omen-${def.id}`}>
            <span id={nameId} className={styles.omenName}>
              <Explain id={def.id} reveal />
            </span>
            <span className={styles.rankRow}>
              {[0, ...def.ranks.map((_, i) => i + 1)].map((r) => {
                const info = r === 0 ? undefined : omenRank(def, r);
                return (
                  <Tooltip key={r} content={info === undefined ? 'Off: this Omen changes nothing.' : `${info.text} Rewards +${percent(info.reward)}%.`}>
                    <label className={styles.rankOption}>
                      <input type="radio" name={`prepare-omen-${def.id}`} value={r} checked={rank === r} onChange={() => setRank(def.id, r)} />
                      {r === 0 ? 'Off' : rankNumeral(r)}
                    </label>
                  </Tooltip>
                );
              })}
            </span>
            <Tooltip content={chosen === undefined ? 'Off. Pick a rank to take the risk and the reward.' : chosen.text}>
              <span tabIndex={0} className={styles.omenReward} data-testid={`omen-reward-${def.id}`}>
                Reward +{percent(chosen?.reward ?? 0)}%
              </span>
            </Tooltip>
          </div>
        );
      })}
      {lockedMilestoneOmens(profile).map((def) => (
        <div key={def.id} className={styles.omen} data-testid={`omen-${def.id}`}>
          <span className={styles.omenName}>
            <Explain id={def.id} reveal />
          </span>
          <span className={styles.omenReward}>Locked: {describeMilestone(def.unlock)}.</span>
        </div>
      ))}
    </div>
  );
}
