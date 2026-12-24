/**
 * Scaling a monster up by a gap in Danger, through the ordinary `MonsterOverlay`, so tooltips, the
 * log, HP and threat stay transparent. The return surge's Roused locals (ETH-166,
 * `buildScaledLocalSurgeOverlay`) and a bonus section's own monsters (ETH-387) gain the same
 * numbers per point of Danger.
 */
import type { MonsterDef } from '../../content';
import type { MonsterOverlay } from './overlay';

/**
 * What a monster gains per point of the Danger gap (ETH-166). The Codex words these (ETH-355),
 * so change the numbers here only.
 */
export const ROUSED_HP_PER_DANGER = 4;
export const ROUSED_DAMAGE_PER_DANGER = 0.85;
export const ROUSED_ACCURACY_PER_DANGER = 0.35;
export const ROUSED_DANGER_PER_ARMOR = 3;

/**
 * `base` with the gains for the gap `toDanger - fromDanger` (rounded) added to its stats and
 * threat. It adds no name or title. With a gap of 0 or less it returns `base` itself.
 */
export function dangerGapOverlay(fromDanger: number, toDanger: number, base?: MonsterOverlay): MonsterOverlay | undefined {
  const gap = Math.max(0, Math.round(toDanger - fromDanger));
  if (gap <= 0) return base;
  const hpAdd = Math.round(gap * ROUSED_HP_PER_DANGER);
  const dmgAdd = Math.round(gap * ROUSED_DAMAGE_PER_DANGER);
  const accAdd = Math.round(gap * ROUSED_ACCURACY_PER_DANGER);
  const armAdd = Math.floor(gap / ROUSED_DANGER_PER_ARMOR);
  const prevAdd = base?.stats?.add ?? {};
  const add = {
    ...prevAdd,
    ...(hpAdd > 0 ? { hp: (prevAdd.hp ?? 0) + hpAdd } : {}),
    ...(dmgAdd > 0 ? { damage: (prevAdd.damage ?? 0) + dmgAdd } : {}),
    ...(accAdd > 0 ? { accuracy: (prevAdd.accuracy ?? 0) + accAdd } : {}),
    ...(armAdd > 0 ? { armor: (prevAdd.armor ?? 0) + armAdd } : {}),
  };
  const threatMul = Math.max(1, Number((1 + gap * 0.05).toFixed(2)));
  return {
    ...base,
    stats: { ...base?.stats, add },
    threatMul: (base?.threatMul ?? 1) * threatMul,
  };
}

/**
 * The Danger a def's own numbers are written for: its band's `peak`, else the middle of the band,
 * the point where spawn pools weigh it most (`monsterWeightAt`). This is not the surge's "local
 * Danger", which is the Danger of the floor a pool drew the monster on: a hand-placed def has no
 * such floor, so its band stands in for it.
 */
export function ownDanger(def: MonsterDef): number {
  return def.danger.peak ?? (def.danger.min + def.danger.max) / 2;
}

/**
 * The overlay that makes a monster of `def` as strong as Danger `danger` (usually the floor's,
 * `floorDanger`), on top of `base` if given. Returns `base` itself at or below `ownDanger(def)`:
 * a monster is never scaled down.
 */
export function scaledToDanger(def: MonsterDef, danger: number, base?: MonsterOverlay): MonsterOverlay | undefined {
  return dangerGapOverlay(ownDanger(def), danger, base);
}

/**
 * Scales a local monster up by the Danger gap (`bottomDanger - localDanger`) when a dungeon opts
 * into hybrid return surges (`surge.localShare`, ETH-166 Underfold): the shared Danger gains
 * (`dangerScaling.ts`), and "the Roused" for a monster with no name or title of its own.
 */
export function buildScaledLocalSurgeOverlay(
  localDanger: number,
  bottomDanger: number,
  base: MonsterOverlay | undefined,
): MonsterOverlay | undefined {
  const titled = base?.name === undefined && base?.title === undefined ? { ...base, title: 'the Roused' } : base;
  const scaled = dangerGapOverlay(localDanger, bottomDanger, titled);
  return scaled === titled ? base : scaled;
}
