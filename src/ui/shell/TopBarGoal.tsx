/**
 * The goal line in the top bar (ETH-227, docs/VISUAL-DESIGN.md §3.1): the upgrade being worked
 * toward, beside the currencies, in camp and during a run.
 */
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { formatNumber } from '../../core';
import { currenciesFromRewards, currentGoal } from '../../meta';
import type { RewardAmounts } from '../../sim';
import { Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import { useSimStore } from '../stores/simStore';
import styles from './Goal.module.css';
import { GoalBar, GoalCount, GoalDetails } from './GoalParts';
import { amountOf, blockReason, goalName, percentBanked } from './goalText';

/** No at-risk amounts: before the first snapshot, or once the run has ended (the profile has banked it). */
const NO_RISK: Readonly<RewardAmounts> = {};

export function TopBarGoal() {
  const profile = useProfileStore((s) => s.profile);
  const goal = useMemo(() => currentGoal(profile), [profile]);
  const rewards = useSimStore(
    useShallow((s) => {
      const run = s.snapshot?.domains.run;
      return run === undefined || run.end !== null ? NO_RISK : run.atRisk;
    }),
  );
  if (goal === null) return null;
  const atRisk = currenciesFromRewards(rewards);
  const part = goal.main;
  const risk = part === null ? 0 : amountOf(atRisk, part);
  const ready = goal.check.ok;
  const reason = blockReason(goal);
  return (
    <div className={styles.slot} data-goal>
      <Tooltip placement="bottom-start" content={<GoalDetails goal={goal} atRisk={atRisk} />}>
        <span tabIndex={0} className={styles.line}>
          <span className={styles.row}>
            <span aria-hidden="true" className={styles.mark}>
              {goal.pinned ? '⚑' : '◎'}
            </span>
            <span className="sr-only">{goal.pinned ? 'Pinned goal: ' : 'Goal: '}</span>
            <span className={styles.name}>{goalName(goal)}</span>
            {ready ? (
              <span className={styles.ready}>
                <span aria-hidden="true">✓</span> <span className={styles.wide}>Ready to buy</span>
              </span>
            ) : (
              <>
                {part !== null && (
                  <span className={styles.wide}>
                    <GoalCount part={part} />
                  </span>
                )}
                {risk > 0 && <span className={styles.atRisk}>+{formatNumber(risk)} at risk</span>}
                {reason !== null && (
                  <span className={styles.locked}>
                    <span aria-hidden="true">🔒</span> <span className={styles.wide}>{reason}</span>
                  </span>
                )}
                {part !== null && <span className={styles.percent}>{percentBanked(part)}%</span>}
              </>
            )}
          </span>
          {part !== null && <GoalBar part={part} atRisk={risk} />}
        </span>
      </Tooltip>
    </div>
  );
}
