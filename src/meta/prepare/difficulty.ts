/**
 * The difficulty preview on the Prepare screen's Dungeon panel (ETH-295): a four-tier label and
 * a short summary of how hard a descent can get.
 *
 * It reads only the dungeon's content definition (`depth`, `danger`, and whether it has a return
 * surge), never a run, a seed, a rolled depth, a stratum or the Codex, so the text is the same for
 * every profile and cannot leak what a run rolls or what lies in an unvisited band. It is a
 * description of the dungeon, not a forecast of how a run will go.
 */
import type { DungeonDef } from '../../content';

/** The tier names, easiest first. One more than `DIFFICULTY_BANDS`. */
const TIER_LABELS = ['Moderate', 'Hard', 'Severe', 'Brutal'] as const;

/**
 * Where each tier ends: a bottom Danger (of the shortest descent) up to and including each value
 * is that tier, and anything above the last is the top tier. ETH-166 rechecks these cut points
 * against measured depth and win rates (docs/DIFFICULTY_PHILOSOPHY.md §3.2).
 */
export const DIFFICULTY_BANDS: readonly [number, number, number] = [12, 16, 20];

export interface DungeonDifficulty {
  /** 1 (easiest) to `tierCount`. */
  readonly tier: number;
  readonly tierCount: number;
  /** The tier's name ("Hard"). */
  readonly label: string;
  /** The visible line under the label: Danger at the top and bottom, and the climb home. */
  readonly summary: string;
  /** The tooltip: the label, the summary and what the label does and does not mean. */
  readonly detail: string;
}

/** Danger at floor `floor` of the dungeon, rounded down for display. */
function dangerAt(def: DungeonDef, floor: number): number {
  return Math.floor(def.danger.start + (floor - 1) * def.danger.perFloor);
}

function span(min: number, max: number): string {
  return min === max ? String(min) : `${min} to ${max}`;
}

/** Takes only the definition, so it cannot see a rolled depth or an unvisited stratum. */
export function dungeonDifficulty(def: DungeonDef): DungeonDifficulty {
  const bottomMin = dangerAt(def, def.depth.min);
  const bottomMax = dangerAt(def, def.depth.max);
  const tierCount = DIFFICULTY_BANDS.length + 1;
  const index = DIFFICULTY_BANDS.findIndex((upTo) => bottomMin <= upTo);
  const tier = (index === -1 ? DIFFICULTY_BANDS.length : index) + 1;
  const label = TIER_LABELS[tier - 1] ?? 'Brutal';

  const steep = tier >= 3 && def.danger.perFloor > 0 && bottomMin > def.danger.start;
  const steepClause = def.danger.start > 2 ? ': danger climbs steeply toward the bottom' : ': the first floors are gentle, the last are far harder';
  const floors = `${span(def.depth.min, def.depth.max)} ${def.depth.max === 1 ? 'floor' : 'floors'}`;
  const danger = `Danger ${def.danger.start} at the top, ${span(bottomMin, bottomMax)} at the bottom`;
  const home = `The climb home is the same ${floors}${def.encounters?.surge === undefined ? '.' : ', and the way up is harder than the way down.'}`;
  const summary = `${danger}${steep ? steepClause : ''}. ${home}`;
  const detail =
    `${label} (${tier} of ${tierCount}). ${summary} ` +
    'This shows how hard a descent can get, from the Danger at the bottom of its shortest route. It does not predict how a run will go: ' +
    'your party, tactics and Omens change that. Floor counts are ranges; the exact depth and what lives in each band are found by going down.';
  return { tier, tierCount, label, summary, detail };
}
