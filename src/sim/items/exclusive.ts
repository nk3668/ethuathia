/**
 * Dungeon-exclusive artifacts (ETH-294): which exclusive, if any, a monster carries.
 *
 * Each exclusive def (`ArtifactDef.dungeon`) has one **drop floor** per run, a pure function of the run
 * seed and the def (`exclusiveDropFloor`): half the time one of the dungeon's mini-boss floors inside the
 * def's window, otherwise any floor in the window. Only monsters standing on that floor roll for it, at
 * the chance of their loot tier (`exclusiveCarryChance`), each from a stream of its own named for the
 * def and the monster. So at most one copy exists per run in any floor build order (plus a `claimed`
 * check for two monsters on the drop floor), and neither the main loot stream nor any placement draw
 * moves.
 *
 * The depth gate is the floor's own depth (`depth`, never Danger and never the item table's
 * `depth + extraDepth`): a def below its `minDepth` can never be carried, and the drop floor is always
 * inside the window, which starts at `minDepth`. The ETH-304 Treasure Vault calls `rollExclusive` too.
 */
import { Rng } from '../../core';
import { ARTIFACTS, EXCLUSIVE_BOSS_FLOOR_SHARE, exclusiveCarryChance, STRATA } from '../../content';
import type { ArtifactDef } from '../../content';
import type { RunState } from '../state';

/** The exclusive artifacts of `dungeon`, in registration order. */
export function exclusivesOf(dungeon: string): ArtifactDef[] {
  return ARTIFACTS.all().filter((a) => a.dungeon === dungeon);
}

/** The floors that hold a stratum mini-boss in this run (the last floor of each stratum with one). */
export function miniBossFloors(state: RunState): number[] {
  return state.dungeon.strata.filter((s) => STRATA.has(s.stratum) && STRATA.get(s.stratum).miniBoss !== undefined).map((s) => s.to);
}

/**
 * The floor depth exclusive `def` may drop on in the run with `seed`, from its window (`minDepth` to
 * `maxDepth`). `bossFloors` are the dungeon's mini-boss floors. Always makes the same draws, so the
 * answer depends only on the seed, the def and the boss floors.
 */
export function exclusiveDropFloor(seed: number, def: ArtifactDef, bossFloors: readonly number[]): number {
  const rng = Rng.seeded(seed, `items/exclusive/${def.id}`);
  const last = def.maxDepth ?? def.minDepth;
  const onBoss = rng.chance(EXCLUSIVE_BOSS_FLOOR_SHARE);
  const any = rng.int(def.minDepth, last);
  const pick = rng.float();
  const bosses = bossFloors.filter((f) => f >= def.minDepth && f <= last);
  return onBoss && bosses.length > 0 ? (bosses[Math.min(bosses.length - 1, Math.floor(pick * bosses.length))] as number) : any;
}

/** Where a roll is made. */
export interface ExclusiveSite {
  readonly seed: number;
  /** The run's dungeon id. */
  readonly dungeon: string;
  /** The floor's own depth. */
  readonly depth: number;
  /** The run's mini-boss floors (`miniBossFloors`). */
  readonly bossFloors: readonly number[];
  /** Artifact ids already carried or lying on the floor. */
  readonly claimed: readonly string[];
  /** A name for the monster rolling (its stream is named for it), e.g. `d9/boss`. */
  readonly key: string;
  /**
   * The floor rolling and every floor at `depth` (a route fork can put two floors at one depth, ETH-293). With more than one,
   * exactly one sibling, picked from the seed, may carry a def, so a fork never gives it twice. Left out: one floor.
   */
  readonly floorId?: string;
  readonly siblings?: readonly string[];
}

/** The ids of the floors at `depth` in this run (one, until route forks exist). */
export function siblingFloors(state: RunState, depth: number): string[] {
  return Object.keys(state.dungeon.nodes).filter((id) => state.dungeon.nodes[id]?.depth === depth);
}

/**
 * The exclusive a monster of loot tier `tier` carries at `site`, or `undefined`. Draws only from streams of its
 * own: one per def that lists `site.depth` as its drop floor.
 */
export function rollExclusive(site: ExclusiveSite, tier: number): ArtifactDef | undefined {
  const chance = exclusiveCarryChance(tier);
  if (chance <= 0) return undefined;
  for (const def of exclusivesOf(site.dungeon)) {
    if (site.claimed.includes(def.id) || site.depth < def.minDepth || (def.maxDepth !== undefined && site.depth > def.maxDepth)) continue;
    if (exclusiveDropFloor(site.seed, def, site.bossFloors) !== site.depth) continue;
    // With a route fork, one of the floors at this depth, picked from the seed, holds the def (like a cache, items/caches.ts).
    const siblings = [...(site.siblings ?? [])].sort();
    if (siblings.length > 1 && site.floorId !== undefined && siblings[Rng.seeded(site.seed, `items/exclusive/${def.id}/floor`).int(0, siblings.length - 1)] !== site.floorId) continue;
    if (Rng.seeded(site.seed, `items/exclusive/${def.id}/${site.key}`).chance(chance)) return def;
  }
  return undefined;
}
