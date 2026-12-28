/** The run summary's shorter lists: contracts, moments, Lost Charts and Codex discoveries. */
import type { BountyRecord, ContractRecord, RewardAmounts, RunOutcome } from '../../sim';
import type { ChronicleEntry } from '../../sim';
import { LogParts } from './LogParts';
import { contractRewardText, rewardText } from './logText/quests';
import styles from './RunSummary.module.css';
import { TURN_FORMAT } from './runSummaryText';
import { contentName, momentLine } from './text';

export function Contracts({ contracts, bonus }: { readonly contracts: readonly ContractRecord[]; readonly bonus: RewardAmounts | undefined }) {
  if (contracts.length === 0) return null;
  return (
    <section aria-label="Contracts">
      <h3 className={styles.heading}>Contracts</h3>
      <ul className={styles.contractGrid}>
        {contracts.map((c) => (
          <li key={c.contract} className={styles.contractCard} data-complete={c.complete}>
            <span className={styles.name}>{contentName(c.contract)}</span>{' '}
            {c.complete ? (
              <span>✔ complete · paid {rewardText(c.reward)}</span>
            ) : (
              <span className={styles.fell}>
                ✘ not complete ·{' '}
                {c.depthBonus === undefined ? `${rewardText(c.reward)} unpaid` : `unpaid: ${contractRewardText(c.reward, c.depthBonus)}`}
              </span>
            )}
          </li>
        ))}
      </ul>
      {bonus && Object.keys(bonus).length > 0 && <p>Multi-contract bonus · {rewardText(bonus)} before Omens</p>}
    </section>
  );
}

export function Bounties({ bounties }: { readonly bounties: readonly BountyRecord[] }) {
  if (bounties.length === 0) return null;
  return (
    <section aria-label="Bounties">
      <h3 className={styles.heading}>Bounties</h3>
      <ul className={styles.contractGrid}>
        {bounties.map((b) => (
          <li key={b.bounty} className={styles.contractCard} data-complete={b.complete}>
            <span className={styles.name}>{contentName(b.bounty)}</span>{' '}
            {b.complete ? <span>✔ done · {rewardText(b.reward)} before Omens</span> : <span className={styles.fell}>✘ failed · {rewardText(b.reward)} before Omens, unpaid</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Moments({
  moments,
  party,
}: {
  readonly moments: readonly ChronicleEntry[];
  readonly party: readonly { readonly id: number; readonly name: string }[] | undefined;
}) {
  if (moments.length === 0) return null;
  const nameOf = (id: number) => party?.find((m) => m.id === id)?.name ?? 'Someone';
  return (
    <section aria-label="Moments">
      <h3 className={styles.heading}>Moments</h3>
      <ul className={styles.timeline}>
        {moments.map((m, i) => (
          <li key={i} className={styles.timelineItem}>
            <span className={styles.momentTurn}>Turn {TURN_FORMAT.format(m.turn)}</span> <LogParts parts={momentLine(m, i, nameOf, party).parts} plain />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LostCharts({ charts, outcome }: { readonly charts: readonly string[]; readonly outcome: RunOutcome }) {
  if (charts.length === 0) return null;
  return (
    <section aria-label="Lost Charts">
      <h3 className={styles.heading}>Lost Charts</h3>
      <ul className={styles.list}>
        {charts.map((id) => (
          <li key={id}>
            <span className={styles.name}>{contentName(id)}</span>{' '}
            {outcome === 'wipe' ? <span className={styles.fell}>✘ lost in the wipe</span> : <span>✔ banked</span>}
          </li>
        ))}
      </ul>
      <p className={styles.note}>{outcome === 'wipe' ? 'They can be found again.' : 'The Cartographer will want them.'}</p>
    </section>
  );
}

export function Discoveries({ found }: { readonly found: readonly string[] }) {
  if (found.length === 0) return null;
  return (
    <section aria-label="Codex discoveries">
      <details className={styles.discoveriesDetails} open={found.length <= 6}>
        <summary className={styles.discoveriesSummary}>Met this run ({found.length})</summary>
        <ul className={styles.discoveryChips}>
          {found.map((id) => (
            <li key={id} className={styles.discoveryChip}>{contentName(id)}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
