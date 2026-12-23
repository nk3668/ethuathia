/**
 * Graphical charts and visual tracks for the Run Summary modal (ETH-384).
 * Purely presentational; uses tokens from `src/ui/tokens.css` exclusively.
 */
import type { CSSProperties } from 'react';
import { GOLD_PER_TROPHY } from '../../content';
import { formatNumber } from '../../core';
import { goldConversionText, itemSaleText, TROPHIES_KILLS_TEXT, TROPHIES_OMEN_TEXT } from '../../meta';
import { FRAGMENTS, RENOWN, TROPHIES } from '../../sim';
import type { FallenRecord, GoldConversionRecord, ItemSaleRecord, RunOutcome } from '../../sim';
import { PARTY_HUES } from '../map/glyphs';
import { EMPTY_ACTOR_METRICS } from '../stores/runMetrics';
import type { ActorMetrics, RunMetrics } from '../stores/runMetrics';
import { currencyName, OUTCOME_LOOK, RENOWN_FORMULA_EXAMPLES, RENOWN_FORMULA_TEXT } from './runSummaryText';
import type { CurrencyRow, RenownBreakdown, SalvageSummary } from './runSummaryText';
import styles from './RunSummaryVisuals.module.css';

const MAX_FULL_TRACK_FLOORS = 12;

function trackDepths(depth: number, fallen: readonly FallenRecord[]): number[] {
  const safe = Math.max(1, depth);
  if (safe <= MAX_FULL_TRACK_FLOORS) {
    return Array.from({ length: safe }, (_, i) => i + 1);
  }
  const picks = new Set<number>([1, safe]);
  for (const f of fallen) {
    if (f.depth >= 1 && f.depth <= safe) picks.add(f.depth);
  }
  const step = (safe - 1) / 7;
  for (let i = 1; i < 7; i++) {
    picks.add(Math.round(1 + i * step));
  }
  return [...picks].sort((a, b) => a - b);
}

/**
 * Horizontal floor-progression track showing where heroes fell and how the run ended.
 */
export function DescentTrack({
  depth,
  outcome,
  fallen,
}: {
  readonly depth: number;
  readonly outcome: RunOutcome;
  readonly fallen: readonly FallenRecord[];
}) {
  const depths = trackDepths(depth, fallen);
  const safeDepth = Math.max(1, depth);
  const look = OUTCOME_LOOK[outcome];

  return (
    <section aria-label="Descent progress" className={styles.section}>
      <h3 className={styles.heading}>Descent progress</h3>
      <ol className={styles.descentTrack} data-outcome={outcome}>
        {depths.map((d, idx) => {
          const isLast = d === safeDepth;
          const prev = idx > 0 ? depths[idx - 1] : undefined;
          const hasGap = prev !== undefined && d - prev > 1;
          const floorFallen = fallen.filter((f) => f.depth === d);
          return (
            <li
              key={d}
              className={styles.descentStep}
              data-final={isLast || undefined}
              data-fallen={floorFallen.length > 0 || undefined}
            >
              {idx > 0 && (
                <span className={styles.descentRail} data-dashed={hasGap || undefined} aria-hidden="true" />
              )}
              <div className={styles.descentNodeWrap}>
                <span className={styles.descentNode} aria-hidden="true">
                  {isLast ? look.icon : floorFallen.length > 0 ? '✝' : ''}
                </span>
                <span className={styles.descentLabel}>F{d}</span>
                {floorFallen.length > 0 && (
                  <span className={styles.descentFallen}>
                    <span aria-hidden="true">✝ </span>
                    {floorFallen.map((f) => f.name).join(', ')}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

interface DamageBuckets {
  attack: number;
  ability: number;
  statusZone: number;
  gearItem: number;
}

function damageBuckets(m: ActorMetrics): DamageBuckets {
  const ds = m.damageSources;
  const attack = ds.attack?.damage ?? 0;
  const ability = ds.ability?.damage ?? 0;
  const statusZone = (ds.status?.damage ?? 0) + (ds.zone?.damage ?? 0);
  const gearItem = (ds.equipment?.damage ?? 0) + (ds.consumable?.damage ?? 0) + (ds.unknown?.damage ?? 0);
  return { attack, ability, statusZone, gearItem };
}

function pct(value: number, total: number): string {
  if (total <= 0 || value <= 0) return '0%';
  return `${Math.max(2, Math.round((value / total) * 100))}%`;
}

/**
 * Comparative horizontal stacked bars for damage dealt and survivability across the party.
 */
export function CombatOverview({
  party,
  metrics,
}: {
  readonly party: readonly { readonly id: number; readonly name: string }[];
  readonly metrics: RunMetrics;
}) {
  const rows = party.map((m, slot) => {
    const data = metrics.byActor[m.id] ?? EMPTY_ACTOR_METRICS;
    return {
      id: m.id,
      name: m.name,
      hue: PARTY_HUES[slot % PARTY_HUES.length] as string,
      data,
      buckets: damageBuckets(data),
    };
  });

  const maxDamage = Math.max(0, ...rows.map((r) => r.data.damageDealt));
  const maxSurv = Math.max(
    0,
    ...rows.map((r) => Math.max(r.data.healingDone, r.data.wardMitigated, r.data.damageTaken)),
  );
  if (maxDamage === 0 && maxSurv === 0) return null;

  return (
    <section aria-label="Combat overview" className={styles.section}>
      <h3 className={styles.heading}>Combat overview</h3>
      <div className={styles.combatGrid}>
        {maxDamage > 0 && (
          <div className={styles.chartCard}>
            <div className={styles.chartHead}>
              <span className={styles.chartTitle}>Damage dealt</span>
              <span className={styles.legend} aria-hidden="true">
                <span className={styles.legendItem}>
                  <span className={styles.swatch} data-kind="attack" />
                  Atk
                </span>
                <span className={styles.legendItem}>
                  <span className={styles.swatch} data-kind="ability" />
                  Skill
                </span>
                <span className={styles.legendItem}>
                  <span className={styles.swatch} data-kind="status" />
                  DoT/Zone
                </span>
                <span className={styles.legendItem}>
                  <span className={styles.swatch} data-kind="gear" />
                  Gear/Item
                </span>
              </span>
            </div>
            <ul className={styles.barList} aria-label="Damage dealt by adventurer">
              {rows.map((r) => {
                const b = r.buckets;
                return (
                  <li key={r.id} className={styles.barRow}>
                    <span className={styles.heroTag}>
                      <span className={styles.heroDot} style={{ '--swatch': r.hue } as CSSProperties} aria-hidden="true" />
                      <span className={styles.heroName}>{r.name}</span>
                    </span>
                    <span className={styles.barTrack} aria-hidden="true">
                      {b.attack > 0 && (
                        <span className={styles.seg} data-kind="attack" style={{ width: pct(b.attack, maxDamage) }} />
                      )}
                      {b.ability > 0 && (
                        <span className={styles.seg} data-kind="ability" style={{ width: pct(b.ability, maxDamage) }} />
                      )}
                      {b.statusZone > 0 && (
                        <span className={styles.seg} data-kind="status" style={{ width: pct(b.statusZone, maxDamage) }} />
                      )}
                      {b.gearItem > 0 && (
                        <span className={styles.seg} data-kind="gear" style={{ width: pct(b.gearItem, maxDamage) }} />
                      )}
                    </span>
                    <span className={styles.barValue}>
                      {formatNumber(r.data.damageDealt)}
                      {r.data.kills > 0 && ` · ${formatNumber(r.data.kills)}k`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {maxSurv > 0 && (
          <div className={styles.chartCard}>
            <div className={styles.chartHead}>
              <span className={styles.chartTitle}>Survivability</span>
              <span className={styles.legend} aria-hidden="true">
                <span className={styles.legendItem}>
                  <span className={styles.swatch} data-kind="heal" />
                  Heal
                </span>
                <span className={styles.legendItem}>
                  <span className={styles.swatch} data-kind="ward" />
                  Ward
                </span>
                <span className={styles.legendItem}>
                  <span className={styles.swatch} data-kind="taken" />
                  Taken
                </span>
              </span>
            </div>
            <ul className={styles.barList} aria-label="Survivability by adventurer">
              {rows.map((r) => (
                <li key={r.id} className={styles.survRow}>
                  <div className={styles.survHead}>
                    <span className={styles.heroTag}>
                      <span className={styles.heroDot} style={{ '--swatch': r.hue } as CSSProperties} aria-hidden="true" />
                      <span className={styles.heroName}>{r.name}</span>
                    </span>
                    <span className={styles.survMeta}>
                      {r.data.healingDone > 0 && `${formatNumber(r.data.healingDone)} heal`}
                      {r.data.wardMitigated > 0 && `${r.data.healingDone > 0 ? ' · ' : ''}${formatNumber(r.data.wardMitigated)} ward`}
                      {r.data.damageTaken > 0 && `${r.data.healingDone > 0 || r.data.wardMitigated > 0 ? ' · ' : ''}${formatNumber(r.data.damageTaken)} taken`}
                      {r.data.controlLanded > 0 && ` · ${formatNumber(r.data.controlLanded)} CC`}
                    </span>
                  </div>
                  <div className={styles.miniBars} aria-hidden="true">
                    {r.data.healingDone > 0 && (
                      <span className={styles.miniTrack}>
                        <span className={styles.seg} data-kind="heal" style={{ width: pct(r.data.healingDone, maxSurv) }} />
                      </span>
                    )}
                    {r.data.wardMitigated > 0 && (
                      <span className={styles.miniTrack}>
                        <span className={styles.seg} data-kind="ward" style={{ width: pct(r.data.wardMitigated, maxSurv) }} />
                      </span>
                    )}
                    {r.data.damageTaken > 0 && (
                      <span className={styles.miniTrack}>
                        <span className={styles.seg} data-kind="taken" style={{ width: pct(r.data.damageTaken, maxSurv) }} />
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

function currencyKind(key: string): string {
  if (key === RENOWN) return 'renown';
  if (key === TROPHIES) return 'trophies';
  if (key === FRAGMENTS) return 'fragments';
  return 'favor';
}

/**
 * Proportional banked vs. lost bars for every currency earned this run.
 * Labels combine currency name and amounts so exact text queries for table headers (`Renown`, `Trophies`) stay unique.
 */
export function CurrencyRetainedBars({ rows }: { readonly rows: readonly CurrencyRow[] }) {
  const earned = rows.filter((r) => r.atRisk > 0);
  if (earned.length === 0) return null;

  return (
    <div className={styles.retainedList} aria-label="Currency banked versus lost">
      {earned.map((row) => {
        const bankedPct = Math.round((row.banked / row.atRisk) * 100);
        const lostPct = Math.max(0, 100 - bankedPct);
        const summary =
          row.lost > 0
            ? `${currencyName(row.key)} · ${formatNumber(row.banked)} banked (−${formatNumber(row.lost)} lost)`
            : `${currencyName(row.key)} · ${formatNumber(row.banked)} banked`;
        return (
          <div key={row.key} className={styles.retainedRow}>
            <span className={styles.retainedLabel}>{summary}</span>
            <span className={styles.barTrack} aria-hidden="true">
              {row.banked > 0 && (
                <span className={styles.seg} data-currency={currencyKind(row.key)} style={{ width: `${bankedPct}%` }} />
              )}
              {row.lost > 0 && (
                <span className={styles.segLost} style={{ width: `${lostPct}%` }} />
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Stacked horizontal bar splitting Renown earnings into Depth, Turns, Contracts, and Other.
 */
export function RenownSourceBar({ renown }: { readonly renown: RenownBreakdown }) {
  const parts = [
    { key: 'depth', label: 'Depth', value: renown.depth },
    { key: 'turns', label: 'Turns', value: renown.turns },
    { key: 'contracts', label: 'Contracts', value: renown.contracts },
    { key: 'other', label: 'Other', value: renown.other },
  ].filter((p) => p.value > 0);

  if (parts.length < 2) return null;
  const total = parts.reduce((sum, p) => sum + p.value, 0);

  return (
    <div className={styles.sourceWrap} aria-hidden="true">
      <div className={styles.barTrack}>
        {parts.map((p) => (
          <span
            key={p.key}
            className={styles.seg}
            data-source={p.key}
            style={{ width: `${Math.max(2, (p.value / total) * 100)}%` }}
          />
        ))}
      </div>
      <div className={styles.legend}>
        {parts.map((p) => (
          <span key={p.key} className={styles.legendItem}>
            <span className={styles.swatch} data-source={p.key} />
            {p.label} {Math.round((p.value / total) * 100)}%
          </span>
        ))}
      </div>
    </div>
  );
}

/** Tooltip body explaining the depth-weighted Renown formula (ETH-085). */
export function RenownFormulaContent() {
  return (
    <>
      <strong>Renown formula</strong>
      <br />
      {RENOWN_FORMULA_TEXT}
      <br />
      {RENOWN_FORMULA_EXAMPLES}
    </>
  );
}

/** Tooltip body explaining Trophies from kills and leftover gold conversion (ETH-083). */
export function TrophiesFormulaContent({
  gold,
  items,
  salvage,
  outcome,
}: {
  gold: GoldConversionRecord | null;
  items: ItemSaleRecord | null;
  salvage: SalvageSummary | null;
  outcome: RunOutcome;
}) {
  const rate = gold?.rate ?? GOLD_PER_TROPHY;
  return (
    <>
      <strong>Trophies formula</strong>
      <br />
      {TROPHIES_KILLS_TEXT} {goldConversionText(rate)}
      {gold !== null && outcome !== 'wipe' && gold.trophies > 0 && (
        <>
          <br />
          Leftover gold: {formatNumber(gold.gold)} gold{gold.bonus !== undefined ? ` (+${gold.bonus}% Smithy)` : ''} → +{formatNumber(gold.trophies)}{' '}
          {gold.trophies === 1 ? 'Trophy' : 'Trophies'}.
        </>
      )}
      {gold !== null && outcome === 'wipe' && gold.gold > 0 && (
        <>
          <br />
          On a wipe all {formatNumber(gold.gold)} leftover gold is lost.
        </>
      )}
      <br />
      {itemSaleText(items?.rate)} {TROPHIES_OMEN_TEXT}
      {items !== null && outcome !== 'wipe' && (
        <>
          <br />
          Items: {formatNumber(items.items)} sold (value {formatNumber(items.value)}
          {items.bonus !== undefined ? `, +${items.bonus}% Smithy` : ''}) → +{formatNumber(items.trophies)}{' '}
          {items.trophies === 1 ? 'Trophy' : 'Trophies'}.
        </>
      )}
      {items !== null && outcome === 'wipe' && (
        <>
          <br />
          On a wipe all {formatNumber(items.items)} carried items are lost.
        </>
      )}
      {salvage !== null && (
        <>
          <br />
          Salvage: {formatNumber(salvage.items)} {salvage.items === 1 ? 'item' : 'items'} (value {formatNumber(salvage.value)}) → +{formatNumber(salvage.trophies)}{' '}
          {salvage.trophies === 1 ? 'Trophy' : 'Trophies'} (at risk, unmultiplied).
        </>
      )}
    </>
  );
}
