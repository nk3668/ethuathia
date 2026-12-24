/**
 * The pieces of the goal line (ETH-227) that the top bar and the run summary share: the goal's
 * name, its "240/500" count, the bar and the tooltip. Banked currency is the count and the solid
 * part of the bar; what a run has at risk is always shown apart, with words and a hatch.
 */
import { formatNumber } from '../../core';
import { bankedShare, describeGrant } from '../../meta';
import type { Currencies, Goal, GoalPart } from '../../meta';
import { FRAGMENTS_ICON } from './fragments';
import { amountOf, blockReason, goalName, partName, percentBanked } from './goalText';
import styles from './Goal.module.css';

const EXACT = new Intl.NumberFormat('en-US');

const ICON: Readonly<Record<GoalPart['currency'], string>> = { renown: '♛', trophies: '☠', fragments: FRAGMENTS_ICON, favor: '♨' };

export function GoalIcon({ part }: { readonly part: GoalPart }) {
  return (
    <>
      <span aria-hidden="true" className={styles[part.currency]}>
        {ICON[part.currency]}
      </span>
      <span className="sr-only">banked {partName(part)}</span>
    </>
  );
}

/** "240/500 ♛". */
export function GoalCount({ part }: { readonly part: GoalPart }) {
  return (
    <span className={styles.count}>
      {formatNumber(part.have)}/{formatNumber(part.price)} <GoalIcon part={part} />
    </span>
  );
}

/** Banked solid, then what is at risk hatched. Decorative: the numbers beside it say the same. */
export function GoalBar({ part, atRisk = 0 }: { readonly part: GoalPart; readonly atRisk?: number }) {
  const banked = bankedShare(part) * 100;
  const risk = part.price <= 0 ? 0 : Math.min(100 - banked, (atRisk / part.price) * 100);
  return (
    <span className={styles.bar} aria-hidden="true" data-currency={part.currency}>
      <span className={styles.banked} style={{ width: `${banked}%` }} />
      {risk > 0 && <span className={styles.risk} style={{ width: `${risk}%` }} />}
    </span>
  );
}

/** The tooltip: exact numbers for every currency of the price, the effect and how it was chosen. */
export function GoalDetails({ goal, atRisk }: { readonly goal: Goal; readonly atRisk?: Currencies }) {
  const reason = blockReason(goal);
  const anyRisk = atRisk !== undefined && goal.parts.some((part) => amountOf(atRisk, part) > 0);
  const wouldCover =
    anyRisk && !goal.check.ok && goal.check.status === 'expensive' && goal.parts.every((part) => part.have + amountOf(atRisk, part) >= part.price);
  return (
    <div className={styles.details}>
      <p>
        <strong>{goalName(goal)}</strong>
      </p>
      {goal.parts.length === 0 ? (
        <p>Free.</p>
      ) : (
        <ul>
          {goal.parts.map((part) => {
            const risk = atRisk === undefined ? 0 : amountOf(atRisk, part);
            return (
              <li key={part.deity ?? part.currency}>
                {partName(part)}: {EXACT.format(part.have)} of {EXACT.format(part.price)} banked ({percentBanked(part)}%)
                {risk > 0 && `, +${EXACT.format(risk)} at risk`}
              </li>
            );
          })}
        </ul>
      )}
      <p>{goal.node.grants.map((grant) => describeGrant(grant, goal.rank)).join('; ')}</p>
      <p>{goal.node.description}</p>
      {reason !== null && (
        <p>
          <span aria-hidden="true">🔒 </span>
          {reason}
        </p>
      )}
      {anyRisk && <p>At-risk currency can&rsquo;t be spent until it is banked.</p>}
      {wouldCover && <p>Banked and at risk together would cover the price, if the run banks enough of it.</p>}
      <p className={styles.help}>
        {goal.pinned
          ? 'Pinned by you. Unpin it in the Town.'
          : 'Picked automatically: the closest upgrade. Pin another from its details in the Town.'}
      </p>
    </div>
  );
}
