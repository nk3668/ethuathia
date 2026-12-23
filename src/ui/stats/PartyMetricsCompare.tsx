/**
 * Shared graphical party metric comparison component (ETH-384).
 * Purely presentational; uses design tokens from `src/ui/tokens.css` exclusively.
 */
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { ABILITIES } from '../../content';
import { formatNumber } from '../../core';
import { Tooltip } from '../kit';
import { PARTY_HUES } from '../map/glyphs';
import { contentName } from '../shell/text';
import { EMPTY_ACTOR_METRICS } from '../stores/runMetrics';
import type { ActorMetrics, RunMetrics } from '../stores/runMetrics';
import { ContributionBreakdown } from './ContributionBreakdown';
import styles from './PartyMetricsCompare.module.css';

export interface CompareMember {
  readonly id: number;
  readonly name: string;
  readonly className?: string;
  readonly fallenDepth?: number;
}

export interface PartyMetricsCompareProps {
  readonly party: readonly CompareMember[];
  readonly metrics: RunMetrics;
  readonly variant: 'summary' | 'compact';
}

type SummaryTab = 'overview' | 'damage' | 'support' | 'survival' | 'control';
type CompactMetric = 'dmg' | 'heal' | 'taken' | 'ward' | 'kills' | 'ctrl';

interface HeroRow {
  readonly id: number;
  readonly name: string;
  readonly className?: string;
  readonly fallenDepth?: number;
  readonly hue: string;
  readonly m: ActorMetrics;
  readonly dmg: {
    readonly attack: number;
    readonly ability: number;
    readonly statusZone: number;
    readonly gearItem: number;
  };
  readonly sup: {
    readonly direct: number;
    readonly hotZone: number;
    readonly itemPassive: number;
    readonly ward: number;
    readonly total: number;
  };
  readonly topAbilities: readonly { readonly id: string; readonly name: string; readonly count: number }[];
}

const SUMMARY_TABS: readonly { readonly id: SummaryTab; readonly label: string }[] = [
  { id: 'overview', label: 'Overview' }, { id: 'damage', label: 'Damage' },
  { id: 'support', label: 'Support' }, { id: 'survival', label: 'Survival' }, { id: 'control', label: 'Control & Skills' },
];

const COMPACT_METRICS: readonly { readonly id: CompactMetric; readonly label: string }[] = [
  { id: 'dmg', label: 'Dmg' }, { id: 'heal', label: 'Heal' }, { id: 'taken', label: 'Taken' },
  { id: 'ward', label: 'Ward' }, { id: 'kills', label: 'Kills' }, { id: 'ctrl', label: 'Ctrl' },
];

const DAMAGE_LEGEND: readonly (readonly [string, string])[] = [['attack', 'Atk'], ['ability', 'Skill'], ['status', 'DoT/Zone'], ['gear', 'Gear/Item']];
const SUPPORT_LEGEND: readonly (readonly [string, string])[] = [['heal', 'Direct'], ['hot', 'HoT/Zone'], ['passive', 'Item/Pass.'], ['ward', 'Ward']];
const SURVIVAL_LEGEND: readonly (readonly [string, string])[] = [['taken', 'Taken'], ['ward', 'Ward'], ['heal', 'Healing']];
const CONTROL_LEGEND: readonly (readonly [string, string])[] = [['kills', 'Kills'], ['ctrl', 'Control'], ['debuff', 'Debuffs']];

function abilityLabel(id: string): string {
  return ABILITIES.has(id) ? ABILITIES.get(id).name : contentName(id);
}

function buildRows(party: readonly CompareMember[], metrics: RunMetrics): HeroRow[] {
  return party.map((member, slot) => {
    const m = metrics.byActor[member.id] ?? EMPTY_ACTOR_METRICS;
    const ds = m.damageSources;
    const hs = m.healingSources;
    const direct = hs.direct ?? 0;
    const hotZone = (hs.status ?? 0) + (hs.zone ?? 0);
    const itemPassive = (hs.consumable ?? 0) + (hs.passive ?? 0) + (hs.unknown ?? 0);
    const topAbilities = Object.entries(m.abilityCasts)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 3)
      .map(([id, count]) => ({ id, name: abilityLabel(id), count }));
    return {
      id: member.id,
      name: member.name,
      className: member.className,
      fallenDepth: member.fallenDepth,
      hue: PARTY_HUES[slot % PARTY_HUES.length] as string,
      m,
      dmg: {
        attack: ds.attack?.damage ?? 0,
        ability: ds.ability?.damage ?? 0,
        statusZone: (ds.status?.damage ?? 0) + (ds.zone?.damage ?? 0),
        gearItem: (ds.equipment?.damage ?? 0) + (ds.consumable?.damage ?? 0) + (ds.unknown?.damage ?? 0),
      },
      sup: {
        direct,
        hotZone,
        itemPassive,
        ward: m.wardMitigated,
        total: direct + hotZone + itemPassive + m.wardMitigated,
      },
      topAbilities,
    };
  });
}

function hasAnyActivity(rows: readonly HeroRow[]): boolean {
  return rows.some(
    (r) =>
      r.m.damageDealt > 0 ||
      r.m.healingDone > 0 ||
      r.m.damageTaken > 0 ||
      r.m.wardMitigated > 0 ||
      r.m.hitsGuarded > 0 ||
      r.m.kills > 0 ||
      r.m.controlLanded > 0 ||
      r.m.debuffsLanded > 0 ||
      Object.keys(r.m.abilityCasts).length > 0,
  );
}

function barPct(value: number, max: number): string {
  if (max <= 0 || value <= 0) return '0%';
  return `${Math.max(2, Math.round((value / max) * 100))}%`;
}

function sharePct(value: number, total: number): number {
  if (total <= 0 || value <= 0) return 0;
  return Math.round((value / total) * 100);
}

function leaderFor(rows: readonly HeroRow[], pick: (r: HeroRow) => number): { row: HeroRow; value: number } | null {
  let best: HeroRow | null = null;
  let bestVal = 0;
  for (const r of rows) {
    const v = pick(r);
    if (v > bestVal) {
      best = r;
      bestVal = v;
    }
  }
  return best === null ? null : { row: best, value: bestVal };
}

function metricValue(r: HeroRow, metric: CompactMetric): number {
  switch (metric) {
    case 'dmg':
      return r.m.damageDealt;
    case 'heal':
      return r.m.healingDone;
    case 'taken':
      return r.m.damageTaken;
    case 'ward':
      return r.m.wardMitigated;
    case 'kills':
      return r.m.kills;
    case 'ctrl':
      return r.m.controlLanded + r.m.debuffsLanded;
  }
}

function HeroTag({ row, showFallen = true }: { readonly row: HeroRow; readonly showFallen?: boolean }) {
  return (
    <span className={styles.heroTag}>
      <span className={styles.heroDot} style={{ '--swatch': row.hue } as CSSProperties} aria-hidden="true" />
      <span className={styles.heroName}>{row.name}</span>
      {showFallen && row.fallenDepth !== undefined && (
        <span className={styles.fallenPill}>✝ F{row.fallenDepth}</span>
      )}
    </span>
  );
}

function ShareStrip({
  label,
  rows,
  pick,
}: {
  readonly label: string;
  readonly rows: readonly HeroRow[];
  readonly pick: (r: HeroRow) => number;
}) {
  const total = rows.reduce((sum, r) => sum + pick(r), 0);
  if (rows.length < 2 || total <= 0) return null;
  return (
    <div className={styles.shareBlock}>
      <div className={styles.shareHead}>
        <span className={styles.shareLabel}>{label}</span>
        <span className={styles.shareLegend}>
          {rows
            .filter((r) => pick(r) > 0)
            .map((r) => (
              <span key={r.id} className={styles.shareLegendItem}>
                <span className={styles.heroDot} style={{ '--swatch': r.hue } as CSSProperties} aria-hidden="true" />
                {r.name} {sharePct(pick(r), total)}%
              </span>
            ))}
        </span>
      </div>
      <div className={styles.shareTrack} aria-hidden="true">
        {rows
          .filter((r) => pick(r) > 0)
          .map((r) => (
            <span
              key={r.id}
              className={styles.shareSeg}
              style={{ '--swatch': r.hue, width: `${Math.max(2, (pick(r) / total) * 100)}%` } as CSSProperties}
            />
          ))}
      </div>
    </div>
  );
}

function DamageSegments({ dmg, maxDmg }: { readonly dmg: HeroRow['dmg']; readonly maxDmg: number }) {
  const parts: readonly [string, number][] = [
    ['attack', dmg.attack],
    ['ability', dmg.ability],
    ['status', dmg.statusZone],
    ['gear', dmg.gearItem],
  ];
  return (
    <>
      {parts.map(([kind, val]) =>
        val > 0 ? <span key={kind} className={styles.seg} data-kind={kind} style={{ width: barPct(val, maxDmg) }} /> : null,
      )}
    </>
  );
}

function LegendRow({ items }: { readonly items: readonly (readonly [string, string])[] }) {
  return (
    <span className={styles.legend} aria-hidden="true">
      {items.map(([kind, label]) => (
        <span key={kind} className={styles.legendItem}>
          <span className={styles.swatch} data-kind={kind} />
          {label}
        </span>
      ))}
    </span>
  );
}

function MiniBarRow({ label, kind, value, max }: { readonly label: string; readonly kind: string; readonly value: number; readonly max: number }) {
  return (
    <div className={styles.miniRow}>
      <span className={styles.miniLabel}>{label}</span>
      <span className={styles.barTrack} aria-hidden="true">
        <span className={styles.seg} data-kind={kind} style={{ width: barPct(value, max) }} />
      </span>
      <span className={styles.cellVal}>{formatNumber(value)}</span>
    </div>
  );
}

function MatrixCell({ kind, value, max, text }: { readonly kind: string; readonly value: number; readonly max: number; readonly text: string }) {
  return (
    <td>
      <div className={styles.cellBarWrap}>
        <span className={styles.barTrack} aria-hidden="true">
          <span className={styles.seg} data-kind={kind} style={{ width: barPct(value, max) }} />
        </span>
        <span className={styles.cellVal}>{text}</span>
      </div>
    </td>
  );
}

function HeroTooltipContent({ row }: { readonly row: HeroRow }) {
  return (
    <div className={styles.tooltipBody}>
      <strong>
        {row.name}
        {row.className !== undefined ? ` · ${row.className}` : ''}
      </strong>
      <ContributionBreakdown value={row.m} />
      <span className={styles.tooltipMeta}>
        Taken: {formatNumber(row.m.damageTaken)} · Ward: {formatNumber(row.m.wardMitigated)}
        {row.m.hitsGuarded > 0 ? ` · Guarded: ${formatNumber(row.m.hitsGuarded)}` : ''}
        {` · Ctrl/Deb: ${formatNumber(row.m.controlLanded)}/${formatNumber(row.m.debuffsLanded)}`}
      </span>
    </div>
  );
}

export function PartyMetricsCompare({ party, metrics, variant }: PartyMetricsCompareProps) {
  const [summaryTab, setSummaryTab] = useState<SummaryTab>('overview');
  const [compactMetric, setCompactMetric] = useState<CompactMetric>('dmg');

  const rows = buildRows(party, metrics);
  if (!hasAnyActivity(rows)) return null;

  if (variant === 'compact') {
    if (party.length < 2) return null;
    const total = rows.reduce((sum, r) => sum + metricValue(r, compactMetric), 0);
    const maxVal = Math.max(0, ...rows.map((r) => metricValue(r, compactMetric)));
    const activeLabel = COMPACT_METRICS.find((t) => t.id === compactMetric)?.label ?? 'Dmg';
    return (
      <div role="region" aria-label="Party comparison" className={styles.compactCard}>
        <div className={styles.compactHead}>
          <span className={styles.compactTitle}>Party comparison</span>
          <div role="tablist" aria-label="Compare party metric" className={styles.compactTabs}>
            {COMPACT_METRICS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={compactMetric === t.id}
                className={styles.compactTab}
                onClick={() => setCompactMetric(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        {total === 0 ? (
          <p className={styles.emptyMetric}>No {activeLabel.toLowerCase()} recorded yet.</p>
        ) : (
          <>
            <div className={styles.shareTrack} aria-hidden="true">
              {rows
                .filter((r) => metricValue(r, compactMetric) > 0)
                .map((r) => (
                  <span
                    key={r.id}
                    className={styles.shareSeg}
                    style={
                      {
                        '--swatch': r.hue,
                        width: `${Math.max(2, (metricValue(r, compactMetric) / total) * 100)}%`,
                      } as CSSProperties
                    }
                  />
                ))}
            </div>
            <ul className={styles.compactBars}>
              {rows.map((r) => {
                const val = metricValue(r, compactMetric);
                return (
                  <li key={r.id} className={styles.compactBarRow}>
                    <HeroTag row={r} showFallen={false} />
                    <span className={styles.barTrack} aria-hidden="true">
                      <span
                        className={styles.shareSeg}
                        style={{ '--swatch': r.hue, width: barPct(val, maxVal) } as CSSProperties}
                      />
                    </span>
                    <span className={styles.compactValue}>
                      {formatNumber(val)}
                      <span className={styles.compactShare}> ({sharePct(val, total)}%)</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    );
  }

  const maxDmg = Math.max(0, ...rows.map((r) => r.m.damageDealt));
  const maxHeal = Math.max(0, ...rows.map((r) => r.m.healingDone));
  const maxTaken = Math.max(0, ...rows.map((r) => r.m.damageTaken));
  const maxWard = Math.max(0, ...rows.map((r) => r.m.wardMitigated));
  const maxKills = Math.max(0, ...rows.map((r) => r.m.kills));
  const maxCtrlDeb = Math.max(0, ...rows.map((r) => r.m.controlLanded + r.m.debuffsLanded));
  const maxSupTotal = Math.max(0, ...rows.map((r) => r.sup.total));
  const maxSurv = Math.max(0, ...rows.map((r) => Math.max(r.m.damageTaken, r.m.wardMitigated, r.m.healingDone)));
  const maxCtrlGroup = Math.max(
    0,
    ...rows.map((r) => Math.max(r.m.kills, r.m.controlLanded, r.m.debuffsLanded)),
  );
  const totalDmg = rows.reduce((sum, r) => sum + r.m.damageDealt, 0);
  const totalSup = rows.reduce((sum, r) => sum + r.sup.total, 0);

  const leaders =
    party.length > 1
      ? [
          { key: 'dmg', icon: '⚔', label: 'Top Dmg', pick: leaderFor(rows, (r) => r.m.damageDealt) },
          { key: 'heal', icon: '✚', label: 'Top Heal', pick: leaderFor(rows, (r) => r.m.healingDone) },
          { key: 'ward', icon: '🛡', label: 'Top Ward', pick: leaderFor(rows, (r) => r.m.wardMitigated) },
          { key: 'kills', icon: '☠', label: 'Most Kills', pick: leaderFor(rows, (r) => r.m.kills) },
          { key: 'ctrl', icon: '✦', label: 'Top Ctrl', pick: leaderFor(rows, (r) => r.m.controlLanded) },
        ].filter((entry): entry is { key: string; icon: string; label: string; pick: { row: HeroRow; value: number } } => entry.pick !== null)
      : [];

  return (
    <div className={styles.summaryCard}>
      <div role="tablist" aria-label="Compare party metrics" className={styles.tabBar}>
        {SUMMARY_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={summaryTab === t.id}
            className={styles.tabBtn}
            onClick={() => setSummaryTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {summaryTab === 'overview' && (
        <div role="tabpanel" aria-label="Overview" className={styles.panel}>
          {leaders.length > 0 && (
            <div className={styles.leaderStrip} aria-label="Party leaders">
              {leaders.map((l) => (
                <span key={l.key} className={styles.leaderPill}>
                  <span aria-hidden="true">{l.icon} </span>
                  <span className={styles.leaderLabel}>{l.label}:</span>
                  <span
                    className={styles.heroDot}
                    style={{ '--swatch': l.pick.row.hue } as CSSProperties}
                    aria-hidden="true"
                  />
                  <strong className={styles.leaderName}>{l.pick.row.name}</strong>
                  <span className={styles.leaderVal}>{formatNumber(l.pick.value)}</span>
                </span>
              ))}
            </div>
          )}

          {party.length > 1 && (totalDmg > 0 || totalSup > 0) && (
            <div className={styles.shareGrid}>
              <ShareStrip label="Damage share" rows={rows} pick={(r) => r.m.damageDealt} />
              <ShareStrip label="Support share (Heal + Ward)" rows={rows} pick={(r) => r.sup.total} />
            </div>
          )}

          <div className={styles.matrixScroll}>
            <table className={styles.matrix} aria-label="Party metric comparison">
              <thead>
                <tr>
                  <th scope="col">Hero</th>
                  <th scope="col">Damage dealt</th>
                  <th scope="col">Healing</th>
                  <th scope="col">Taken</th>
                  <th scope="col">Ward</th>
                  <th scope="col">Kills</th>
                  <th scope="col">Ctrl/Deb</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <Tooltip content={<HeroTooltipContent row={r} />}>
                        <span tabIndex={0} className={styles.matrixHeroTrigger}>
                          <HeroTag row={r} />
                        </span>
                      </Tooltip>
                    </th>
                    <td>
                      <div className={styles.cellBarWrap}>
                        <span className={styles.barTrack} aria-hidden="true">
                          <DamageSegments dmg={r.dmg} maxDmg={maxDmg} />
                        </span>
                        <span className={styles.cellVal}>{formatNumber(r.m.damageDealt)}</span>
                      </div>
                    </td>
                    <MatrixCell kind="heal" value={r.m.healingDone} max={maxHeal} text={formatNumber(r.m.healingDone)} />
                    <MatrixCell kind="taken" value={r.m.damageTaken} max={maxTaken} text={formatNumber(r.m.damageTaken)} />
                    <MatrixCell
                      kind="ward"
                      value={r.m.wardMitigated}
                      max={maxWard}
                      text={`${formatNumber(r.m.wardMitigated)}${r.m.hitsGuarded > 0 ? `/${formatNumber(r.m.hitsGuarded)}g` : ''}`}
                    />
                    <MatrixCell kind="kills" value={r.m.kills} max={maxKills} text={formatNumber(r.m.kills)} />
                    <MatrixCell
                      kind="ctrl"
                      value={r.m.controlLanded + r.m.debuffsLanded}
                      max={maxCtrlDeb}
                      text={`${formatNumber(r.m.controlLanded)}/${formatNumber(r.m.debuffsLanded)}`}
                    />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {maxDmg > 0 && <LegendRow items={DAMAGE_LEGEND} />}
        </div>
      )}

      {summaryTab === 'damage' && (
        <div role="tabpanel" aria-label="Damage" className={styles.panel}>
          <ShareStrip label="Party damage share" rows={rows} pick={(r) => r.m.damageDealt} />
          <div className={styles.detailHead}>
            <span className={styles.detailTitle}>Damage by source</span>
            <LegendRow items={DAMAGE_LEGEND} />
          </div>
          <ul className={styles.detailList}>
            {rows.map((r) => (
              <li key={r.id} className={styles.detailRow}>
                <Tooltip content={<HeroTooltipContent row={r} />}>
                  <span tabIndex={0} className={styles.matrixHeroTrigger}>
                    <HeroTag row={r} />
                  </span>
                </Tooltip>
                <span className={styles.barTrackWide} aria-hidden="true">
                  <DamageSegments dmg={r.dmg} maxDmg={maxDmg} />
                </span>
                <span className={styles.detailMeta}>
                  {formatNumber(r.m.damageDealt)}
                  {totalDmg > 0 ? ` (${sharePct(r.m.damageDealt, totalDmg)}%)` : ''}
                  {r.m.kills > 0 ? ` · ${formatNumber(r.m.kills)}k` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {summaryTab === 'support' && (
        <div role="tabpanel" aria-label="Support" className={styles.panel}>
          <ShareStrip label="Party support share (Heal + Ward)" rows={rows} pick={(r) => r.sup.total} />
          <div className={styles.detailHead}>
            <span className={styles.detailTitle}>Healing &amp; ward mitigation</span>
            <LegendRow items={SUPPORT_LEGEND} />
          </div>
          <ul className={styles.detailList}>
            {rows.map((r) => (
              <li key={r.id} className={styles.detailRow}>
                <HeroTag row={r} />
                <span className={styles.barTrackWide} aria-hidden="true">
                  {([
                    ['heal', r.sup.direct],
                    ['hot', r.sup.hotZone],
                    ['passive', r.sup.itemPassive],
                    ['ward', r.sup.ward],
                  ] as const).map(([kind, val]) =>
                    val > 0 ? <span key={kind} className={styles.seg} data-kind={kind} style={{ width: barPct(val, maxSupTotal) }} /> : null,
                  )}
                </span>
                <span className={styles.detailMeta}>
                  {formatNumber(r.sup.total)}
                  {r.m.hitsGuarded > 0 ? ` · ${formatNumber(r.m.hitsGuarded)} guarded` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {summaryTab === 'survival' && (
        <div role="tabpanel" aria-label="Survival" className={styles.panel}>
          <ShareStrip label="Damage taken share" rows={rows} pick={(r) => r.m.damageTaken} />
          <div className={styles.detailHead}>
            <span className={styles.detailTitle}>Survivability</span>
            <LegendRow items={SURVIVAL_LEGEND} />
          </div>
          <ul className={styles.groupedList}>
            {rows.map((r) => (
              <li key={r.id} className={styles.groupedRow}>
                <div className={styles.groupedHead}>
                  <HeroTag row={r} showFallen={false} />
                  <span className={r.fallenDepth !== undefined ? styles.statusFallen : styles.statusOk}>
                    {r.fallenDepth !== undefined ? `✝ F${r.fallenDepth}` : 'Survived'}
                  </span>
                </div>
                <div className={styles.miniGroup}>
                  <MiniBarRow label="Taken" kind="taken" value={r.m.damageTaken} max={maxSurv} />
                  <MiniBarRow label="Ward" kind="ward" value={r.m.wardMitigated} max={maxSurv} />
                  <MiniBarRow label="Healing" kind="heal" value={r.m.healingDone} max={maxSurv} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {summaryTab === 'control' && (
        <div role="tabpanel" aria-label="Control & Skills" className={styles.panel}>
          <div className={styles.detailHead}>
            <span className={styles.detailTitle}>Kills, control &amp; debuffs</span>
            <LegendRow items={CONTROL_LEGEND} />
          </div>
          <ul className={styles.groupedList}>
            {rows.map((r) => (
              <li key={r.id} className={styles.groupedRow}>
                <div className={styles.groupedHead}>
                  <HeroTag row={r} />
                  {r.topAbilities.length > 0 && (
                    <span className={styles.chipRow}>
                      {r.topAbilities.map((ab) => (
                        <span key={ab.id} className={styles.abilityChip}>
                          {ab.name} ×{formatNumber(ab.count)}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
                <div className={styles.miniGroup}>
                  <MiniBarRow label="Kills" kind="kills" value={r.m.kills} max={maxCtrlGroup} />
                  <MiniBarRow label="Control" kind="ctrl" value={r.m.controlLanded} max={maxCtrlGroup} />
                  <MiniBarRow label="Debuffs" kind="debuff" value={r.m.debuffsLanded} max={maxCtrlGroup} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
