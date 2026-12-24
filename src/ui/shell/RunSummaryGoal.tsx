/**
 * The goal line in the run summary (ETH-227, docs/VISUAL-DESIGN.md §6.2), for the run that just
 * ended. The goal is picked from what was banked before the run and shown with the total after it,
 * so an upgrade the run paid for reads as ready to buy.
 */
import { bankedFromRunResult, currentGoal, subtractCurrencies } from '../../meta';
import type { RunResult } from '../../sim';
import { Tooltip } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import styles from './Goal.module.css';
import { GoalBar, GoalCount, GoalDetails } from './GoalParts';
import { amountOf, blockReason, goalName } from './goalText';

export function RunSummaryGoal({ result }: { readonly result: RunResult }) {
  const profile = useProfileStore((s) => s.profile);
  // Each amount stops at 0, for a summary reopened after spending some of it.
  const before = subtractCurrencies(profile.currencies, bankedFromRunResult(result));
  const goal = currentGoal(profile, before);
  if (goal === null) return null;
  const part = goal.main;
  const ready = goal.check.ok;
  const paid = ready && goal.parts.some((p) => amountOf(before, p) < p.price);
  const reason = blockReason(goal);
  return (
    <div className={styles.summary} role="group" aria-label="Goal">
      <Tooltip placement="bottom" content={<GoalDetails goal={goal} />}>
        <span tabIndex={0} className={styles.line}>
          <span className={styles.row}>
            <span aria-hidden="true" className={styles.mark}>
              {goal.pinned ? '⚑' : '◎'}
            </span>
            <span>
              {goal.pinned ? 'Pinned goal' : 'Goal'}: <strong>{goalName(goal)}</strong>
            </span>
            {part !== null && <GoalCount part={part} />}
          </span>
          {part !== null && <GoalBar part={part} />}
        </span>
      </Tooltip>
      {ready && (
        <p className={styles.ready}>
          <span aria-hidden="true">✓ </span>
          {paid ? 'This run paid for it: ready to buy in Town.' : 'Ready to buy in Town.'}
        </p>
      )}
      {reason !== null && (
        <p className={styles.reason}>
          <span aria-hidden="true">🔒 </span>
          {reason}
        </p>
      )}
    </div>
  );
}
