/**
 * Meta's side of the `RunResult` (defined by the sim's run domain, `src/sim/run/result.ts`):
 * checking one before it is banked, and turning its flat reward amounts into `Currencies`.
 */
import { favorDeity, FRAGMENTS, RENOWN, RUN_OUTCOMES, TROPHIES } from '../sim';
import type { RewardAmounts, RunResult, StashSaleRecord } from '../sim';
import { addCurrencies, subtractCurrencies } from './currencies';
import type { Currencies } from './currencies';

/** `amounts` (keyed `renown`, `trophies`, `fragments`, `favor:<deity id>`) as `Currencies`. Unknown keys are ignored. */
export function currenciesFromRewards(amounts: Readonly<RewardAmounts>): Currencies {
  const favor: Record<string, number> = {};
  for (const [key, n] of Object.entries(amounts)) {
    const deity = favorDeity(key);
    if (deity !== null && n > 0) favor[deity] = (favor[deity] ?? 0) + n;
  }
  return { renown: amounts[RENOWN] ?? 0, trophies: amounts[TROPHIES] ?? 0, fragments: amounts[FRAGMENTS] ?? 0, favor };
}

/** Net currencies banked from a `RunResult`: `(atRisk - lost) + (converted ?? {})` (ETH-083). */
export function bankedFromRunResult(result: RunResult): Currencies {
  const fromAtRisk = subtractCurrencies(currenciesFromRewards(result.atRisk), currenciesFromRewards(result.lost));
  return result.converted === undefined ? fromAtRisk : addCurrencies(fromAtRisk, currenciesFromRewards(result.converted));
}

const DEITY_ID = /^deity\.[a-z][a-z0-9_]*$/;

function checkRewardMap(field: string, amounts: Readonly<RewardAmounts>, problems: string[]): boolean {
  if (typeof amounts !== 'object' || amounts === null || Array.isArray(amounts)) {
    problems.push(`${field} is not a record`);
    return false;
  }
  for (const [key, n] of Object.entries(amounts)) {
    const deity = favorDeity(key);
    if (key !== RENOWN && key !== TROPHIES && key !== FRAGMENTS && (deity === null || !DEITY_ID.test(deity))) {
      problems.push(`${field}.${key} is not a currency id (renown, trophies, fragments or favor:deity.<id>)`);
    }
    if (!Number.isFinite(n) || n < 0) problems.push(`${field}.${key} is ${n}, not a finite amount of 0 or more`);
  }
  return true;
}

/** Returns `trophies` if `raw` is a structurally valid `StashSaleRecord`, otherwise `null`. */
function stashSaleTrophies(raw: unknown): number | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const { items, value, trophies, rate } = raw as Partial<StashSaleRecord>;
  if (typeof items !== 'number' || !Number.isInteger(items) || items <= 0) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  if (typeof trophies !== 'number' || !Number.isInteger(trophies) || trophies < 0) return null;
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null;
  return trophies;
}

/** Problems with a `RunResult`, one line each, or an empty list if it is sound. */
export function checkRunResult(result: RunResult): string[] {
  const problems: string[] = [];
  if (!RUN_OUTCOMES.includes(result.outcome)) problems.push(`outcome "${String(result.outcome)}" is not a run outcome`);
  for (const field of ['turns', 'deepestDepth'] as const) {
    const n = result[field];
    if (!Number.isInteger(n) || n < 0) problems.push(`${field} is ${n}, not a whole number of 0 or more`);
  }
  for (const field of ['atRisk', 'lost'] as const) checkRewardMap(field, result[field], problems);
  const validExtras = typeof result.extras === 'object' && result.extras !== null && !Array.isArray(result.extras);
  const rawStash = validExtras ? result.extras['run.stash'] : undefined;
  const stashTrophies = stashSaleTrophies(rawStash);
  if (result.converted !== undefined && checkRewardMap('converted', result.converted, problems) && result.outcome === 'wipe') {
    for (const [key, n] of Object.entries(result.converted)) {
      if (n <= 0) continue;
      if (key !== TROPHIES) {
        problems.push(`converted.${key} (${n}) cannot be positive on a wipe`);
      } else if (stashTrophies === null) {
        problems.push(`converted.${key} (${n}) cannot be positive on a wipe without a valid extras['run.stash'] sale`);
      } else if (n > stashTrophies) {
        problems.push(`converted.${key} (${n}) exceeds extras['run.stash'].trophies (${stashTrophies}) on a wipe`);
      }
    }
  }
  for (const [key, n] of Object.entries(result.lost)) {
    if (n > (result.atRisk[key] ?? 0)) problems.push(`lost.${key} (${n}) is more than was at risk`);
  }
  if (!validExtras) {
    problems.push('extras is not a record');
  } else if (result.outcome === 'wipe' && rawStash !== undefined && stashTrophies === null && !((result.converted?.[TROPHIES] ?? 0) > 0)) {
    problems.push("extras['run.stash'] is not a valid stash sale record");
  }
  return problems;
}
