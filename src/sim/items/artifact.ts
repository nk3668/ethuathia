/**
 * Named artifacts on items (ETH-045): `prop.artifact` and where an artifact lies.
 *
 * An artifact is an ordinary base item (`ArtifactDef.base`) carrying `artifact: 'artifact.x'`,
 * built by `makeArtifact`. Its fixed `enchant`, affixes and special enchantments are stored on the
 * instance like any other item's, so every existing path (stats, value, names, Codex ids) already
 * handles them; the property adds only the artifact's own bundle, its worth and its name. It is
 * hidden until identified (gear starts `identified: false`, ETH-142), so a cache's item looks like
 * any other unidentified weapon or armor.
 *
 * Where each artifact lies is a pure function of the run seed (`artifactFloor`): floors are built
 * lazily and in any order, so uniqueness can't depend on what was built before.
 */
import { z } from 'zod';
import { ARTIFACTS, ITEMS } from '../../content';
import type { ArtifactDef } from '../../content';
import { Rng } from '../../core';
import { isItemIdentified } from './identify';
import type { ItemInstance } from './instance';
import type { ItemPropertyKind } from './properties';

/** Chance a run holds an artifact in a cache at all (about one run in two). Provisional (ETH-166). */
export const ARTIFACT_RUN_CHANCE = 0.5;
/** How many floors past `minDepth` an artifact with no `maxDepth` can lie on. */
const OPEN_DEPTH_SPAN = 4;

/** Artifact (`prop.artifact`): the artifact's own bundle, worth and name; hidden until identified; never stacks. */
export const PROP_ARTIFACT: ItemPropertyKind<string> = {
  id: 'prop.artifact',
  field: 'artifact',
  schema: z.string().regex(/^artifact\.[a-z][a-z0-9_]*$/),
  bundleParts(ctx, id) {
    if (!ARTIFACTS.has(id)) return [];
    const artifact = ARTIFACTS.get(id);
    const credit = { source: artifact.id, label: artifact.name };
    const extra = ctx.state.config.legendaries === true ? artifact.legendary?.bundle : undefined;
    const bundle = ctx.item.blessing === 'cursed' ? artifact.bundle : (artifact.curseBargain?.cleansed ?? artifact.bundle);
    return [{ bundle, ...credit }, ...(extra === undefined ? [] : [{ bundle: extra, ...credit, legendary: true as const }])];
  },
  value({ state, item }, id, base) {
    return isItemIdentified(state, item) && ARTIFACTS.has(id) ? base + ARTIFACTS.get(id).value : base;
  },
  name: (id) => (ARTIFACTS.has(id) ? { replace: ARTIFACTS.get(id).name } : {}),
  hidden: (_id, known) => !known,
  stacks: 'never',
};

/** A fresh instance of artifact `def`: its base item with every fixed part, unidentified. */
export function makeArtifact(def: ArtifactDef): ItemInstance {
  const item: ItemInstance = { def: def.base, qty: 1 };
  if (def.enchant !== undefined) item.enchant = def.enchant;
  if (def.affixes !== undefined && def.affixes.length > 0) item.affixes = def.affixes.map((a) => ({ id: a.id, roll: a.roll }));
  if (def.enchantments !== undefined && def.enchantments.length > 0) item.enchantments = def.enchantments.map((e) => ({ id: e.id, level: e.level }));
  item.artifact = def.id;
  if (def.curseBargain !== undefined) item.blessing = 'cursed';
  item.identified = false;
  return item;
}

/**
 * The artifact this run holds in a cache, and the depth of the floor it lies on, or `null` for a run
 * with none. One roll per run (`ARTIFACT_RUN_CHANCE`), then one artifact by weight, then a depth
 * within its range, all from a single stream named for the run seed, so the answer is the same on
 * every call, in any order.
 */
export function runArtifact(seed: number): { def: ArtifactDef; depth: number } | null {
  const pool = ARTIFACTS.all().filter((d) => d.weight > 0);
  if (pool.length === 0) return null;
  const rng = Rng.seeded(seed, 'items/artifact/run');
  if (!rng.chance(ARTIFACT_RUN_CHANCE)) return null;
  const total = pool.reduce((n, d) => n + d.weight, 0);
  let roll = rng.float() * total;
  let def = pool[pool.length - 1] as ArtifactDef;
  for (const d of pool) {
    roll -= d.weight;
    if (roll < 0) {
      def = d;
      break;
    }
  }
  const last = def.maxDepth ?? def.minDepth + OPEN_DEPTH_SPAN;
  return { def, depth: rng.int(def.minDepth, last) };
}

/** The floor depth artifact `def` lies on in the run with `seed`, or `null` if it is not this run's artifact. */
export function artifactFloor(seed: number, def: ArtifactDef): number | null {
  const held = runArtifact(seed);
  return held !== null && held.def.id === def.id ? held.depth : null;
}

/** The artifact whose cache is on floor depth `depth` in the run with `seed`, if any. */
export function cacheArtifactFor(seed: number, depth: number): ArtifactDef | undefined {
  const held = runArtifact(seed);
  return held !== null && held.depth === depth ? held.def : undefined;
}

/**
 * An artifact for a drop (ETH-052, ETH-041): one that exists at some depth, is not reserved for a
 * cache by this seed and is not in `claimed`, picked by weight from those eligible at `depth`.
 * Draws once from `rng`. `undefined` when none is left.
 */
export function rollArtifact(seed: number, rng: Rng, depth: number, claimed: readonly string[]): ArtifactDef | undefined {
  const pool = ARTIFACTS.all().filter(
    (a) => a.weight > 0 && depth >= a.minDepth && depth <= (a.maxDepth ?? Infinity) && !claimed.includes(a.id) && artifactFloor(seed, a) === null,
  );
  if (pool.length === 0) return undefined;
  const total = pool.reduce((n, a) => n + a.weight, 0);
  let roll = rng.float() * total;
  for (const a of pool) {
    roll -= a.weight;
    if (roll < 0) return a;
  }
  return pool[pool.length - 1];
}

/** Why `item`'s artifact is wrong, as problem lines: an unknown id, or a base item that isn't the artifact's. */
export function artifactProblems(item: ItemInstance): string[] {
  if (item.artifact === undefined) return [];
  if (!ARTIFACTS.has(item.artifact)) return [`"${item.def}" has unknown artifact "${item.artifact}"`];
  const artifact = ARTIFACTS.get(item.artifact);
  const problems: string[] = [];
  if (item.def !== artifact.base) problems.push(`artifact "${artifact.id}" is made on "${artifact.base}", not "${item.def}"`);
  if (!ITEMS.has(item.def) || ITEMS.get(item.def).gear === undefined) problems.push(`artifact "${artifact.id}" is on something that is not gear`);
  if (item.blessing === 'cursed' && artifact.curseBargain === undefined) problems.push(`artifact "${artifact.id}" is cursed`);
  return problems;
}

/**
 * The floor depth artifact `def` may drop from an elite or mini-boss in the run with `seed`: one
 * depth in its range, a pure function of the seed (like `artifactFloor`), so at most one copy
 * drops per run whatever order floors are built in (ETH-052).
 */
export function artifactDropDepth(seed: number, def: ArtifactDef): number {
  const last = def.maxDepth ?? def.minDepth + OPEN_DEPTH_SPAN;
  return Rng.seeded(seed, `items/artifact/drop/${def.id}`).int(def.minDepth, last);
}

/** The artifacts a drop on floor depth `depth` must skip: every one whose drop depth is another floor. */
export function artifactsClaimedOffDepth(seed: number, depth: number): string[] {
  return ARTIFACTS.all()
    .filter((a) => artifactDropDepth(seed, a) !== depth)
    .map((a) => a.id);
}
