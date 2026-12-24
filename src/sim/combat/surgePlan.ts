/**
 * The wave plan of the return-trip deep surge (ETH-136): the Danger range and pool, the headcount,
 * the template chance and how all of them scale with the party (ETH-153). `surgeFloor`
 * (`encounterSurge.ts`) places the wave.
 */
import { clampRange } from '../../core';
import type { Rng } from '../../core';
import { MONSTERS } from '../../content';
import type { DungeonDef, DungeonEcology, MonsterDef, SurgeProfile } from '../../content';
import { surgeEffect } from '../stats/omenEffects';
import type { RunState } from '../state';
import { monstersForDanger, templateChanceFor } from './monsters';
import type { RespawnOptions } from './monsters';

/** Fallback return-trip surge profile when `dungeon.encounters.surge` is omitted (ETH-136). */
export const DEFAULT_SURGE_PROFILE: SurgeProfile = {
  dangerWindow: 2,
  templateBonus: 0.15,
  countMul: 1,
};

/**
 * How much the return-trip surge's headcount grows for each living adventurer after the first
 * (ETH-153): at 0.2 a party of 4 meets 1.6 times the solo surge. Headcount only, never stats.
 * A first guess: ETH-166 tunes it with the party sweeps.
 */
export const RETURN_SURGE_PARTY_COUNT_STEP = 0.2;

/**
 * How much the return-trip surge's template chance grows for each living adventurer after the
 * first (ETH-153): at 0.03 a party of 4 adds 9 points. Kept small because templated foes and
 * elites carry better loot (ETH-052). A first guess: ETH-166 tunes it.
 */
export const RETURN_SURGE_PARTY_TEMPLATE_STEP = 0.03;

/**
 * The party scaling of the return-trip surge for `living` adventurers: `countMul` multiplies the
 * surge's headcount (1 for a lone adventurer) and `templateBonus` is added to its template chance
 * (0 for a lone adventurer). The steps default to the shared constants.
 */
export function returnSurgeParty(
  living: number,
  countStep = RETURN_SURGE_PARTY_COUNT_STEP,
  templateStep = RETURN_SURGE_PARTY_TEMPLATE_STEP,
): { countMul: number; templateBonus: number } {
  const extra = Math.max(0, Math.floor(living) - 1);
  return { countMul: 1 + countStep * extra, templateBonus: templateStep * extra };
}

export function pickSurgeDangerAndPool(
  dangerMin: number,
  dangerMax: number,
  localDanger: number,
  bottomDanger: number,
  ecology: DungeonEcology | undefined,
  rng: Rng,
): { danger: number; pool: MonsterDef[] } | null {
  const span = Math.max(0, dangerMax - dangerMin);
  const steps = Math.max(0, Math.round(span));
  const at = (idx: number) => (steps === 0 ? dangerMax : dangerMin + (span * idx) / steps);
  const chosenIdx = steps === 0 ? 0 : rng.int(0, steps);

  const candidates: number[] = [at(chosenIdx)];
  for (let offset = 1; offset <= steps; offset++) {
    if (chosenIdx + offset <= steps) candidates.push(at(chosenIdx + offset));
    if (chosenIdx - offset >= 0) candidates.push(at(chosenIdx - offset));
  }
  candidates.push(localDanger);
  for (let d = Math.floor(bottomDanger); d >= 1; d--) candidates.push(d);

  for (const d of candidates) {
    const pool = monstersForDanger(d, ecology);
    if (pool.length > 0) return { danger: d, pool };
  }
  return null;
}

/** @internal Exported for tests. */
export function surgeTemplateChance(
  dungeon: DungeonDef,
  spawnDanger: number,
  templateBonus: number,
  overrideChance: number | undefined,
  hasDepthShiftOverride: boolean,
  eliteBonus = 0,
): number {
  if (hasDepthShiftOverride && overrideChance !== undefined) {
    return Math.max(0, Math.min(1, overrideChance));
  }
  const base = templateChanceFor(dungeon, spawnDanger, overrideChance ?? 0);
  const effectiveBase = overrideChance !== undefined ? Math.max(overrideChance, base) : base;
  const chance = Math.max(0, Math.min(1, effectiveBase + templateBonus));
  // The elite bonus (ETH-052) rides on a chance that is already open, never opening one (as in `computeTemplateChance`).
  return chance > 0 && eliteBonus > 0 ? Math.min(1, chance + eliteBonus) : chance;
}

interface SurgeWavePlan {
  dangerMin: number;
  dangerMax: number;
  targetCount: number;
  templateBonus: number;
  hasDepthShift: boolean;
}

/** Party members still alive: the count the return-trip surge scales with (ETH-153). */
export function livingPartyCount(state: RunState): number {
  return state.party.filter((id) => (state.entities[id]?.actor?.hp ?? 0) > 0).length;
}

export function resolveSurgeWavePlan(
  state: RunState,
  dungeon: DungeonDef,
  depth: number,
  localDanger: number,
  bottomDanger: number,
  options: RespawnOptions,
  rng: Rng,
): SurgeWavePlan | null {
  const allDefs = MONSTERS.all().filter((d) => d.handPlaced !== true);
  if (allDefs.length === 0) return null;

  const surge = dungeon.encounters?.surge ?? DEFAULT_SURGE_PROFILE;
  const boost = surgeEffect(state);
  const partyScale = returnSurgeParty(livingPartyCount(state));
  const hasDepthShift = options.depthShift !== undefined;

  let dangerMin: number;
  let dangerMax: number;
  let defaults: { min: number; max: number };

  if (hasDepthShift) {
    const maxDefDanger = allDefs.reduce((m, d) => Math.max(m, d.danger.max), Math.max(localDanger, bottomDanger));
    const shifted = Math.max(1, Math.min(maxDefDanger, localDanger + (options.depthShift as number)));
    dangerMin = shifted;
    dangerMax = shifted;
    const dMin = Math.max(1, Math.round((1 + 0.4 * depth) * 0.4));
    const dMax = Math.max(dMin, Math.round((1 + 0.4 * depth) * 0.7));
    defaults = { min: dMin, max: dMax };
  } else {
    dangerMin = Math.max(1, bottomDanger - surge.dangerWindow);
    dangerMax = Math.max(dangerMin, bottomDanger);
    const baseMin = bottomDanger <= 2 ? 1 : 2;
    const baseMax = bottomDanger <= 2 ? 2 : bottomDanger <= 6 ? 3 : 4;
    const mul = Math.max(0, surge.countMul) * (boost?.countMul ?? 1) * partyScale.countMul;
    defaults =
      mul === 0
        ? { min: 0, max: 0 }
        : {
            min: Math.max(1, Math.round(baseMin * mul)),
            max: Math.max(Math.max(1, Math.round(baseMin * mul)), Math.round(baseMax * mul)),
          };
  }

  const { min, max } = clampRange(options, defaults);
  if (max <= 0) return null;
  const targetCount = rng.int(min, max);
  if (targetCount <= 0) return null;

  return { dangerMin, dangerMax, targetCount, templateBonus: surge.templateBonus + (boost?.templateBonus ?? 0) + (hasDepthShift ? 0 : partyScale.templateBonus), hasDepthShift };
}
