/** The run summary's party section: each adventurer's fate, talents and contribution. */
import type { FallenRecord, PartyMemberRecord } from '../../sim';
import { ContributionBreakdown, UnattributedContribution } from '../stats/ContributionBreakdown';
import { useProfileStore } from '../stores/profileStore';
import { EMPTY_CONTRIBUTION } from '../stores/runMetrics';
import type { RunMetrics } from '../stores/runMetrics';
import styles from './RunSummary.module.css';
import { talentBuildText } from './runSummaryText';
import { SlotBadge } from './SlotBadge';

export function RunSummaryParty({
  party,
  recorded,
  fallen,
  metrics,
}: {
  readonly party: readonly { readonly id: number; readonly name: string }[];
  readonly recorded: readonly PartyMemberRecord[];
  readonly fallen: readonly FallenRecord[];
  readonly metrics: RunMetrics | null;
}) {
  const records = useProfileStore((s) => s.profile.adventurers.records);
  return (
    <section aria-label="The party">
      <h3 className={styles.heading}>The party</h3>
      <ul className={styles.partyGrid}>
        {party.map((m, slot) => {
          const fell = fallen.find((f) => f.actor === m.id);
          const recordId = recorded.find((r) => r.actor === m.id)?.recordId;
          const talents = talentBuildText(recordId === undefined ? undefined : records[recordId]?.talents);
          return (
            <li key={m.id} className={styles.partyCard} data-fallen={fell !== undefined || undefined}>
              <SlotBadge slot={slot + 1} /> <span className={styles.name}>{m.name}</span>{' '}
              {fell === undefined ? <span>survived</span> : <span className={styles.fell}>✝ {fell.how} on floor {fell.depth}</span>}
              {talents !== '' && <span> · Talents: {talents}</span>}
              {metrics !== null && (
                <details className={styles.contribution}>
                  <summary>Damage, healing and kills</summary>
                  <ContributionBreakdown value={metrics.byActor[m.id] ?? EMPTY_CONTRIBUTION} />
                </details>
              )}
            </li>
          );
        })}
      </ul>
      {metrics !== null && <UnattributedContribution value={metrics.unattributed} />}
    </section>
  );
}
