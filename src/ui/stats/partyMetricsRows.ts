/**
 * The pure row and number helpers behind `PartyMetricsCompare` (ETH-384): no React here.
 */
import { ABILITIES } from '../../content';
import { contentName } from '../shell/text';
import { EMPTY_ACTOR_METRICS } from '../stores/runMetrics';
import type { ActorMetrics, RunMetrics } from '../stores/runMetrics';

export interface CompareMember {
  readonly id: number;
  readonly name: string;
  readonly className?: string;
  readonly fallenDepth?: number;
}

export type CompactMetric = 'dmg' | 'heal' | 'taken' | 'ward' | 'kills' | 'ctrl';

export interface HeroRow {
  readonly id: number;
  readonly name: string;
  readonly className?: string;
  readonly fallenDepth?: number;
  readonly slot: number;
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

function abilityLabel(id: string): string {
  return ABILITIES.has(id) ? ABILITIES.get(id).name : contentName(id);
}

export function buildRows(party: readonly CompareMember[], metrics: RunMetrics): HeroRow[] {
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
      slot: slot + 1,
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

export function hasAnyActivity(rows: readonly HeroRow[]): boolean {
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

export function barPct(value: number, max: number): string {
  if (max <= 0 || value <= 0) return '0%';
  return `${Math.max(2, Math.round((value / max) * 100))}%`;
}

export function sharePct(value: number, total: number): number {
  if (total <= 0 || value <= 0) return 0;
  return Math.round((value / total) * 100);
}

export function leaderFor(rows: readonly HeroRow[], pick: (r: HeroRow) => number): { row: HeroRow; value: number } | null {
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

export function metricValue(r: HeroRow, metric: CompactMetric): number {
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
