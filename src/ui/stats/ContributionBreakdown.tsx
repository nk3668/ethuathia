import { Fragment } from 'react';
import { STATUSES } from '../../content';
import { formatNumber } from '../../core';
import { Tooltip } from '../kit';
import type { Contribution, DamageSource, DamageTally, HealingSource } from '../stores/runMetrics';
import styles from './ContributionBreakdown.module.css';

const AMOUNT = new Intl.NumberFormat('en-US');
const SHARE = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });

const DAMAGE_LABELS: Record<DamageSource, string> = {
  attack: 'Basic attacks',
  ability: 'Abilities',
  consumable: 'Consumables',
  equipment: 'Equipment effects',
  status: 'Damage over time',
  zone: 'Ground zones',
  unknown: 'Unknown source',
};

const HEALING_LABELS: Record<HealingSource, string> = {
  direct: 'Direct healing',
  status: 'Healing over time',
  zone: 'Healing zones',
  consumable: 'Consumables',
  passive: 'Passive recovery',
  unknown: 'Unknown source',
};

function statusName(id: string): string {
  return STATUSES.has(id) ? STATUSES.get(id).name : 'Unknown status';
}

function damageText(tally: DamageTally, total: number): string {
  const share = total > 0 ? ` (${SHARE.format(tally.damage / total)})` : '';
  const kills = tally.kills > 0 ? ` · ${AMOUNT.format(tally.kills)} ${tally.kills === 1 ? 'kill' : 'kills'}` : '';
  return `${AMOUNT.format(tally.damage)}${share}${kills}`;
}

export function ContributionBreakdown({ value }: { value: Contribution }) {
  const damage = Object.entries(DAMAGE_LABELS).flatMap(([key, label]) => {
    const tally = value.damageSources[key as DamageSource];
    if (tally === undefined || (tally.damage === 0 && tally.kills === 0)) return [];
    return [{ key, label, text: damageText(tally, value.damageDealt) }];
  });
  const healing = Object.entries(HEALING_LABELS).flatMap(([key, label]) => {
    const amount = value.healingSources[key as HealingSource] ?? 0;
    return amount > 0 ? [{ key, label, text: AMOUNT.format(amount) }] : [];
  });

  if (damage.length === 0 && healing.length === 0) return <div>No damage, healing or kills yet.</div>;
  const damageStatuses = Object.entries(value.damageStatuses).sort(([a, x], [b, y]) => y.damage - x.damage || a.localeCompare(b));
  const healingStatuses = Object.entries(value.healingStatuses).sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
  return (
    <div className={styles.breakdown}>
      {damage.length > 0 && (
        <div>
          <strong>Damage {AMOUNT.format(value.damageDealt)}</strong>
          <dl className={styles.rows}>
            {damage.map(({ key, label, text }) => (
              <Fragment key={key}>
                <div className={styles.row}>
                  <dt>{label}</dt>
                  <dd>{text}</dd>
                </div>
                {key === 'status' && damageStatuses.map(([id, tally]) => (
                  <div className={styles.statusRow} key={id}>
                    <dt>{statusName(id)}</dt>
                    <dd>{damageText(tally, value.damageDealt)}</dd>
                  </div>
                ))}
              </Fragment>
            ))}
          </dl>
        </div>
      )}
      {healing.length > 0 && (
        <div>
          <strong>Healing {AMOUNT.format(value.healingDone)}</strong>
          <dl className={styles.rows}>
            {healing.map(({ key, label, text }) => (
              <Fragment key={key}>
                <div className={styles.row}>
                  <dt>{label}</dt>
                  <dd>{text}</dd>
                </div>
                {key === 'status' && healingStatuses.map(([id, amount]) => (
                  <div className={styles.statusRow} key={id}>
                    <dt>{statusName(id)}</dt>
                    <dd>{AMOUNT.format(amount)}</dd>
                  </div>
                ))}
              </Fragment>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

export function UnattributedContribution({ value }: { value: Contribution }) {
  if (value.damageDealt === 0 && value.healingDone === 0 && value.kills === 0) return null;
  return (
    <Tooltip content={<ContributionBreakdown value={value} />}>
      <p className={styles.unattributed} tabIndex={0}>
        Unattributed · {[
          value.damageDealt > 0 && `${formatNumber(value.damageDealt)} dmg`,
          value.healingDone > 0 && `${formatNumber(value.healingDone)} heal`,
          value.kills > 0 && `${formatNumber(value.kills)} ${value.kills === 1 ? 'kill' : 'kills'}`,
        ].filter(Boolean).join(' · ')}
      </p>
    </Tooltip>
  );
}
