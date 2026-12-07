import { ABILITIES, CLASSES, GOLD_PER_TROPHY, TACTICS, VALUE_PER_TROPHY } from '../../content';
import { formatNumber } from '../../core';
import { RENOWN, TROPHIES } from '../../sim';
import type { EntityId } from '../../sim';
import { Tooltip } from '../kit';
import { EMPTY_ACTOR_METRICS } from '../stores/runMetrics';
import { useRunStore } from '../stores/runStore';
import { useSimStore } from '../stores/simStore';
import { OptionTooltip } from '../tactics/OptionTooltip';
import { firesRows } from '../tactics/optionInfo';
import { contentName } from '../shell/text';
import styles from './ThisRunStats.module.css';

const TURN_FORMAT = new Intl.NumberFormat('en-US');

function abilityDisplayName(id: string): string {
  return ABILITIES.has(id) ? ABILITIES.get(id).name : contentName(id);
}

function tacticDisplayName(id: string): string {
  return TACTICS.has(id) ? TACTICS.get(id).name : contentName(id);
}

/**
 * Live "This Run" telemetry and Tactics Effectiveness Audit inside the Stats tab (ETH-222).
 * Reads the incremental `simStore.runMetrics` accumulator so early-run stats survive log rollover.
 */
export function ThisRunStats() {
  const screen = useRunStore((s) => s.screen);
  const snap = useSimStore((s) => s.snapshot);
  const metrics = useSimStore((s) => s.runMetrics);
  const hits = useSimStore((s) => s.optionHits);

  if (screen !== 'run' || snap === null) return null;

  const atRiskRenown = snap.domains.run.atRisk[RENOWN] ?? 0;
  const atRiskTrophies = snap.domains.run.atRisk[TROPHIES] ?? 0;
  const paceScale = snap.turn > 0 ? 100 / snap.turn : 0;
  const renownPer100 = Math.round(atRiskRenown * paceScale);
  const trophiesPer100 = Math.round(atRiskTrophies * paceScale);

  const gold = snap.domains.items.gold;
  const goldTrophies = Math.floor(gold / GOLD_PER_TROPHY);
  let carriedValue = 0;
  for (const m of snap.party) {
    if (!m.alive) continue;
    const inv = snap.domains.items.members[m.id];
    if (inv === undefined) continue;
    for (const item of inv.items) carriedValue += item.value;
  }
  const itemTrophies = Math.floor(carriedValue / VALUE_PER_TROPHY);
  const projectedExitTrophies = goldTrophies + itemTrophies;

  let maxMemberDamage = 0;
  for (const m of snap.party) {
    const dmg = metrics.byActor[m.id]?.damageDealt ?? 0;
    if (dmg > maxMemberDamage) maxMemberDamage = dmg;
  }

  const topDrivers = Object.entries(hits)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6);

  const equippedRuleIds = new Set<string>();
  const leadTactics = snap.party.find((m) => m.tactics !== null)?.tactics;
  if (leadTactics !== null && leadTactics !== undefined) {
    if (TACTICS.has(leadTactics.stance) && firesRows(TACTICS.get(leadTactics.stance))) {
      equippedRuleIds.add(leadTactics.stance);
    }
  }
  for (const m of snap.party) {
    if (!m.alive || m.tactics === null) continue;
    for (const id of [m.tactics.role, ...m.tactics.habits]) {
      if (TACTICS.has(id) && firesRows(TACTICS.get(id))) {
        equippedRuleIds.add(id);
      }
    }
  }
  const idlePicks = [...equippedRuleIds].filter((id) => (hits[id] ?? 0) === 0);

  return (
    <section aria-labelledby="stats-this-run" className={styles.section}>
      <h3 id="stats-this-run" className={styles.heading}>
        This Run
      </h3>

      <dl className={styles.tempoGrid}>
        <div className={styles.tempoCard}>
          <dt>Turns</dt>
          <dd>{TURN_FORMAT.format(snap.turn)}</dd>
        </div>
        <div className={styles.tempoCard}>
          <dt>Kills</dt>
          <dd>{TURN_FORMAT.format(metrics.totalKills)}</dd>
        </div>
        <div className={styles.tempoCard}>
          <dt>Pace / 100t</dt>
          <dd>
            <Tooltip
              content={`At-risk earnings rate: ${renownPer100} Renown and ${trophiesPer100} Trophies per 100 turns so far.`}
            >
              <span tabIndex={0} className={styles.paceValue}>
                <span className={styles.renown}>♛{formatNumber(renownPer100)}</span>{' '}
                <span className={styles.trophies}>☠{formatNumber(trophiesPer100)}</span>
              </span>
            </Tooltip>
          </dd>
        </div>
        <div className={styles.tempoCard}>
          <dt>Exit Bonus</dt>
          <dd>
            <Tooltip
              content={
                <>
                  <strong>Estimated exit Trophies: +{formatNumber(projectedExitTrophies)}</strong>
                  <br />
                  From {formatNumber(gold)}g ({goldTrophies} at {GOLD_PER_TROPHY}g = 1) plus carried pack items (~{itemTrophies} at{' '}
                  {VALUE_PER_TROPHY} value = 1). Lost on a wipe.
                </>
              }
            >
              <span tabIndex={0} className={styles.trophies}>
                ~+{formatNumber(projectedExitTrophies)} ☠
              </span>
            </Tooltip>
          </dd>
        </div>
      </dl>

      <div className={styles.members}>
        {snap.party.map((m) => (
          <MemberBreakdown
            key={m.id}
            id={m.id}
            name={m.name}
            classId={m.classId}
            alive={m.alive}
            level={snap.domains.stats.members[m.id]?.level.level ?? 1}
            maxPartyDamage={maxMemberDamage}
          />
        ))}
      </div>

      {(metrics.unattributedDamage > 0 || metrics.unattributedHealing > 0) && (
        <Tooltip content="Damage-over-time statuses, ground zone ticks, and passive regeneration not tied to a single direct cast turn.">
          <p className={styles.unattributed} tabIndex={0}>
            Zones &amp; DoTs:{' '}
            {metrics.unattributedDamage > 0 && <span>{formatNumber(metrics.unattributedDamage)} dmg</span>}
            {metrics.unattributedDamage > 0 && metrics.unattributedHealing > 0 && ' · '}
            {metrics.unattributedHealing > 0 && <span>{formatNumber(metrics.unattributedHealing)} heal</span>}
          </p>
        </Tooltip>
      )}

      {(topDrivers.length > 0 || idlePicks.length > 0) && (
        <div className={styles.audit} aria-label="Tactics audit">
          <h4 className={styles.subHeading}>Tactics Audit</h4>
          {topDrivers.length > 0 && (
            <ul className={styles.driverList} aria-label="Top tactic drivers">
              {topDrivers.map(([id, count]) => {
                const label = `${tacticDisplayName(id)} ×${formatNumber(count)}`;
                const def = TACTICS.has(id) ? TACTICS.get(id) : undefined;
                return (
                  <li key={id}>
                    {def === undefined ? (
                      <span className={styles.driverChip}>{label}</span>
                    ) : (
                      <Tooltip content={<OptionTooltip def={def} hits={hits} />}>
                        <span className={styles.driverChip} tabIndex={0}>
                          {label}
                        </span>
                      </Tooltip>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {idlePicks.length > 0 && (
            <Tooltip content="Equipped rule-based tactics (stance, role, or habits) whose condition has not triggered yet this run.">
              <p className={styles.idlePicks} tabIndex={0}>
                0 triggers so far: {idlePicks.map(tacticDisplayName).join(', ')}
              </p>
            </Tooltip>
          )}
        </div>
      )}
    </section>
  );
}

interface MemberBreakdownProps {
  id: EntityId;
  name: string;
  classId: string;
  alive: boolean;
  level: number;
  maxPartyDamage: number;
}

function MemberBreakdown({ id, name, classId, alive, level, maxPartyDamage }: MemberBreakdownProps) {
  const m = useSimStore((s) => s.runMetrics.byActor[id] ?? EMPTY_ACTOR_METRICS);
  const className = CLASSES.has(classId) ? CLASSES.get(classId).name : contentName(classId);
  const damagePct = maxPartyDamage > 0 ? Math.round((m.damageDealt / maxPartyDamage) * 100) : 0;

  const casts = Object.entries(m.abilityCasts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const topCast = casts[0];

  return (
    <article className={styles.memberCard} data-dead={!alive || undefined} aria-label={`${name} run stats`}>
      <div className={styles.memberHead}>
        <span className={styles.memberName}>
          {name}
          {!alive && <span className={styles.deadMark}> ✝</span>}
        </span>
        <span className={styles.memberMeta}>
          {className} · Lv {level}
        </span>
      </div>

      <Tooltip
        content={`Damage dealt: ${TURN_FORMAT.format(m.damageDealt)} total (Weapon/Attack: ${TURN_FORMAT.format(m.weaponDamage)} · Abilities/Items: ${TURN_FORMAT.format(m.abilityDamage)}).`}
      >
        <div className={styles.damageRow} tabIndex={0}>
          <span className={styles.damageLabel}>Dmg</span>
          <span className={styles.damageTrack} aria-hidden="true">
            <span className={styles.damageFill} style={{ width: `${damagePct}%` }} />
          </span>
          <span className={styles.damageNum}>{formatNumber(m.damageDealt)}</span>
        </div>
      </Tooltip>

      <dl className={styles.statsRow}>
        <Tooltip content="HP restored to allies or self via abilities, consumables, and corpse consumption.">
          <div className={styles.statCell} tabIndex={0}>
            <dt>Heal</dt>
            <dd>{formatNumber(m.healingDone)}</dd>
          </div>
        </Tooltip>
        <Tooltip
          content={`Ward absorbed ${TURN_FORMAT.format(m.wardMitigated)} damage; stepped in to guard allies ${TURN_FORMAT.format(m.hitsGuarded)} ${m.hitsGuarded === 1 ? 'time' : 'times'}.`}
        >
          <div className={styles.statCell} tabIndex={0}>
            <dt>Ward/Grd</dt>
            <dd>
              {formatNumber(m.wardMitigated)}
              {m.hitsGuarded > 0 && `/${m.hitsGuarded}`}
            </dd>
          </div>
        </Tooltip>
        <Tooltip
          content={`Control effects landed (stun, root, silence, taunt, fear): ${m.controlLanded}. Total harmful debuffs landed: ${m.debuffsLanded}.`}
        >
          <div className={styles.statCell} tabIndex={0}>
            <dt>Ctrl/Deb</dt>
            <dd>
              {m.controlLanded}/{m.debuffsLanded}
            </dd>
          </div>
        </Tooltip>
        <Tooltip content={`Monsters slain: ${m.kills}. Damage taken: ${TURN_FORMAT.format(m.damageTaken)}.`}>
          <div className={styles.statCell} tabIndex={0}>
            <dt>Kill/Tkn</dt>
            <dd>
              {m.kills}/{formatNumber(m.damageTaken)}
            </dd>
          </div>
        </Tooltip>
      </dl>

      {topCast !== undefined && (
        <Tooltip
          content={
            <ul className={styles.castList}>
              {casts.map(([abilityId, count]) => (
                <li key={abilityId}>
                  {abilityDisplayName(abilityId)}: ×{TURN_FORMAT.format(count)}
                </li>
              ))}
            </ul>
          }
        >
          <p className={styles.topAbility} tabIndex={0}>
            Top ability: <strong>{abilityDisplayName(topCast[0])}</strong> ×{TURN_FORMAT.format(topCast[1])}
          </p>
        </Tooltip>
      )}
    </article>
  );
}
