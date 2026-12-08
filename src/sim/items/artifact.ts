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

/** Chance an artifact exists in a run at all (scaled by its `weight`, up to 1). Provisional (ETH-166). */
export const ARTIFACT_RUN_CHANCE = 0.5;
/** Chance, for each floor from its `minDepth`, that an artifact that exists lies there. Provisional (ETH-166). */
export const ARTIFACT_FLOOR_CHANCE = 0.25;
/** How many floors past `minDepth` an artifact with no `maxDepth` can lie on. */
const OPEN_DEPTH_SPAN = 4;

/** Artifact (`prop.artifact`): the artifact's own bundle, worth and name; hidden until identified; never stacks. */
export const PROP_ARTIFACT: ItemPropertyKind<string> = {
  id: 'prop.artifact',
  field: 'artifact',
  schema: z.string().regex(/^artifact\.[a-z][a-z0-9_]*$/),
  bundleParts(_ctx, id) {
    if (!ARTIFACTS.has(id)) return [];
    const artifact = ARTIFACTS.get(id);
    return [{ bundle: artifact.bundle, source: artifact.id, label: artifact.name }];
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
  item.identified = false;
  return item;
}

/**
 * The floor depth artifact `def` lies on in the run with `seed`, or `null` if it does not exist
 * this run. Draws only from a stream named for the artifact, so the answer is the same on every
 * call, in any order.
 */
export function artifactFloor(seed: number, def: ArtifactDef): number | null {
  if (def.weight <= 0) return null;
  const rng = Rng.seeded(seed, `items/artifact/${def.id}`);
  if (!rng.chance(Math.min(1, ARTIFACT_RUN_CHANCE * def.weight))) return null;
  const last = def.maxDepth ?? def.minDepth + OPEN_DEPTH_SPAN;
  for (let depth = def.minDepth; depth <= last; depth++) {
    if (rng.chance(ARTIFACT_FLOOR_CHANCE)) return depth;
  }
  return null;
}

/** The artifact whose cache is on floor `depth` in the run with `seed` (the first in registry order if two share it), if any. */
export function cacheArtifactFor(seed: number, depth: number): ArtifactDef | undefined {
  return ARTIFACTS.all().find((a) => artifactFloor(seed, a) === depth);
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
  if (item.blessing === 'cursed') problems.push(`artifact "${artifact.id}" is cursed`);
  return problems;
}
