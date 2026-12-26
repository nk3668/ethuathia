import { MASTERY_TALENT_CAP } from '../content';

/** ETH-427. Talent points get progressively more expensive. After the cap only HP remains. */
export const MASTERY_CURVE = { base: 400, growth: 0.05 } as const;
const LINEAR_STEP = 15.6;
const overflowStart = Math.round(MASTERY_CURVE.base * (1 + MASTERY_CURVE.growth) ** MASTERY_TALENT_CAP);

export function masteryStepCost(level: number): number {
  if (level >= MASTERY_TALENT_CAP) return Math.round(overflowStart + LINEAR_STEP * (level - MASTERY_TALENT_CAP));
  return Math.round(MASTERY_CURVE.base * (1 + MASTERY_CURVE.growth) ** level);
}

// Round each of the 40 purchases individually before summing, just as the progress bar does.
const thresholds = [0];
let talentTotal = 0;
for (let level = 0; level < MASTERY_TALENT_CAP; level++) {
  talentTotal += masteryStepCost(level);
  thresholds.push(talentTotal);
}

// With a 15.6 increment the step rounding errors repeat every five terms (+0, +.4, -.2, +.2, -.4).
// Their running sum stays within half a point, so rounding the arithmetic sum once is exact.
function linearTotal(first: number, count: number): number {
  return first * count + Math.round(LINEAR_STEP * count * (count - 1) / 2);
}

export function masteryXpForLevel(level: number): number {
  const n = Math.max(0, Math.floor(level));
  return thresholds[n] ?? talentTotal + linearTotal(overflowStart, n - MASTERY_TALENT_CAP);
}

/** Invert either cumulative curve without iterating once per overflow level on a large save. */
function levelAt(xp: number, threshold: (level: number) => number): number {
  if (!Number.isFinite(xp) || xp <= 0) return 0;
  let low = 0;
  let high = MASTERY_TALENT_CAP;
  while (threshold(high) <= xp) high *= 2;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (threshold(mid) <= xp) low = mid;
    else high = mid;
  }
  return low;
}

export function masteryLevel(xp: number): number {
  return levelAt(xp, masteryXpForLevel);
}

/** Translate the original 156 + 15.6 × L prices once. Keep the earned level and nearest XP within it. */
export function migrateMasteryXpV1(xp: number): number {
  const oldTotal = (level: number) => linearTotal(156, level);
  const level = levelAt(xp, oldTotal);
  const start = oldTotal(level);
  const fraction = (xp - start) / (oldTotal(level + 1) - start);
  const step = masteryStepCost(level);
  return masteryXpForLevel(level) + Math.min(step - 1, Math.round(step * fraction));
}
