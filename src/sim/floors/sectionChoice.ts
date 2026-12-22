/**
 * Which floors get which bonus section (ETH-302): a pure function of the seed, the floors and the
 * registered types, on its own streams. What the guild can open (`RunConfig.openSections`) is never
 * read here, so a sealed section is there whether or not the party can get in.
 */
import { Rng, seedState } from '../../core';
import { BONUS_SECTIONS } from '../../content';
import type { BonusSectionDef } from '../../content';
import type { FloorId } from '../state';

/** `RunConfig.bonusSections`: every registered type (the default), none, or each on its own chance. */
export type SectionPlacement = 'all' | 'none' | { readonly chance: number };

/** A floor a section may go on. */
export interface SectionFloor {
  readonly id: FloorId;
  readonly depth: number;
  /** Its stratum's id, absent in a dungeon without strata. */
  readonly stratum?: string;
  /** Holds a stratum mini-boss. */
  readonly boss: boolean;
  /** Has no floor below. */
  readonly last: boolean;
}

/** Fisher-Yates on a copy. */
function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** The types this run places, before floors are chosen. In chance mode each rolls on a stream of its own. */
function placedTypes(seed: number, types: readonly BonusSectionDef[], mode: SectionPlacement): BonusSectionDef[] {
  if (mode === 'none') return [];
  // Sorted, so the answer never depends on registration order.
  const sorted = [...types].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return mode === 'all' ? sorted : sorted.filter((t) => new Rng(seedState(seed, `bonus/chance/${t.id}`)).chance(mode.chance));
}

/**
 * Section type by floor id: at most one per floor and one of each type. Strata without a section are
 * filled first; floor 1 and mini-boss floors only when nothing else is left; a `needsNextFloor` type
 * never goes on the last floor. With more types than floors, some are left out.
 */
export function chooseSectionFloors(
  seed: number,
  floors: readonly SectionFloor[],
  types: readonly BonusSectionDef[],
  mode: SectionPlacement,
): Map<FloorId, string> {
  const chosen = new Map<FloorId, string>();
  const placed = placedTypes(seed, types, mode);
  if (placed.length === 0) return chosen;
  const rng = new Rng(seedState(seed, 'bonus/floors'));
  const order = shuffle(placed, rng);
  // The restricted types choose first, so the others can't take the only floors they may use.
  order.sort((a, b) => Number(b.needsNextFloor === true) - Number(a.needsNextFloor === true));
  const used = new Set<string>();
  for (const type of order) {
    const free = floors.filter((f) => !chosen.has(f.id) && !(type.needsNextFloor === true && f.last));
    const good = free.filter((f) => f.depth !== 1 && !f.boss);
    const fresh = (list: readonly SectionFloor[]) => list.filter((f) => f.stratum === undefined || !used.has(f.stratum));
    const tier = [fresh(good), good, fresh(free), free].find((list) => list.length > 0);
    if (tier === undefined) continue;
    const floor = rng.pick(tier);
    chosen.set(floor.id, type.id);
    if (floor.stratum !== undefined) used.add(floor.stratum);
  }
  return chosen;
}

/** Problems with the two section fields of a run config, one line each. */
export function sectionConfigProblems(openSections: unknown, bonusSections: unknown): string[] {
  const problems: string[] = [];
  if (openSections !== undefined) {
    if (!Array.isArray(openSections)) problems.push('openSections must be a list of bonus section ids');
    else {
      for (const id of openSections) {
        if (typeof id !== 'string' || !BONUS_SECTIONS.has(id)) problems.push(`unknown openSections entry "${String(id)}"`);
      }
      if (new Set(openSections).size !== openSections.length) problems.push('openSections lists a section twice');
    }
  }
  if (bonusSections !== undefined && bonusSections !== 'all' && bonusSections !== 'none') {
    const chance = typeof bonusSections === 'object' && bonusSections !== null ? (bonusSections as { chance?: unknown }).chance : undefined;
    if (typeof chance !== 'number' || !(chance >= 0 && chance <= 1)) {
      problems.push(`bonusSections must be "all", "none" or { chance } from 0 to 1, got ${JSON.stringify(bonusSections)}`);
    }
  }
  return problems;
}
