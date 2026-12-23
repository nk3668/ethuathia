/**
 * The better loot table's rule (ETH-052): what an elite or a stratum mini-boss carries, rolled from
 * the tier table in `src/content/eliteLoot.ts`. The gear is dropped where the monster dies
 * (`MonsterOverlay.carries`, `death.ts`), unidentified like all gear (ETH-142).
 *
 * Every roll draws from a stream of its own, named for the run seed, the floor and the monster
 * (`loot/<floor>/elite/...`), never from the layout, spawn or combat streams (ETH-243), so adding
 * or tuning loot moves no wall, spawn or fight, and a floor's loot is the same whatever order
 * floors are built in. A monster of tier 0 draws nothing at all.
 *
 * - `eliteLootHook` (`bestiary.elite_loot`): gives the monsters a floor's plan places their loot.
 * - `rollEliteCarries`: the one rule; the mini-boss placement, the return-trip surge and respawn
 *   waves call it too.
 */
import { Rng } from '../../core';
import {
  ARTIFACTS,
  baseEnchantmentFor,
  eliteLootTier,
  eliteTierOfTemplates,
  HOARDING_TEMPLATE_ID,
  ITEMS,
  MONSTERS,
  specialEnchantmentsFor,
} from '../../content';
import type { ArtifactDef, EliteLootTier, EnchantmentDef, ItemDef } from '../../content';
import type { FloorPlanHook } from '../domain';
import { floorNode, runDungeon } from '../floors/dungeon';
import { artifactsClaimedOffDepth, makeArtifact, rollArtifact } from '../items/artifact';
import { rollExclusive, miniBossFloors, siblingFloors } from '../items/exclusive';
import { rollAffixes } from '../items/affixes';
import type { FloorRisk } from '../gen/types';
import type { ItemInstance } from '../items/instance';
import { lootTable, pickLootDef, rollItemProperties } from '../items/loot';
import type { MonsterOverlay } from './overlay';

/** Items a find can be: anything the floors can hold, bar gold, junk, relics and reagents. */
function findable(def: ItemDef): boolean {
  return def.category !== 'gold' && def.category !== 'junk' && def.category !== 'relic' && def.category !== 'reagent';
}

/** The stream name of the `key`th monster of a floor (or wave) that carries loot. */
export function eliteLootStream(seed: number, key: string): Rng {
  return Rng.seeded(seed, `loot/${key}`);
}

/** One item for a loot `row` at `depth`: gear (weapon or armor) or any find, with the tier's quality applied to gear. */
function rollOne(row: EliteLootTier, rng: Rng, depth: number, gearOnly: boolean, risk?: FloorRisk): ItemInstance | undefined {
  const at = depth + row.extraDepth;
  const table = lootTable(at).filter((d) => findable(d) && (!gearOnly || d.category === 'weapon' || d.category === 'armor'));
  if (table.length === 0) return undefined;
  const def = pickLootDef(table, rng);
  const props: Partial<ItemInstance> = { ...rollItemProperties(def, at, rng, risk) };
  // Never cursed: a curse takes the enchantment with it.
  if (props.blessing === 'cursed') {
    delete props.blessing;
    delete props.enchant;
  }
  if (def.gear !== undefined) {
    const base = baseEnchantmentFor(def);
    if (base !== undefined && row.minEnchant > 0) {
      const enchant = Math.max(base.minLevel, Math.min(base.maxLevel, Math.max(props.enchant ?? 0, row.minEnchant)));
      if (enchant !== 0) props.enchant = enchant;
    }
    if (row.specialFromDepth !== undefined && at >= row.specialFromDepth && props.enchantments === undefined) {
      const pool = specialEnchantmentsFor(def, at);
      if (pool.length > 0) {
        const picked = pickEnchant(pool, rng);
        props.enchantments = [{ id: picked.id, level: picked.minLevel }];
      }
    }
    const count = row.secondFromDepth !== undefined && at >= row.secondFromDepth ? 2 : row.affixes;
    const affixes = rollAffixes(def, at, rng, count, props, row.rankBonus);
    if (affixes.length > 0) props.affixes = affixes;
  }
  return { def: def.id, qty: 1, ...props };
}

function pickEnchant(pool: readonly EnchantmentDef[], rng: Rng): EnchantmentDef {
  const total = pool.reduce((n, e) => n + e.weight, 0);
  let roll = rng.float() * total;
  for (const e of pool) {
    roll -= e.weight;
    if (roll < 0) return e;
  }
  return pool[pool.length - 1] as EnchantmentDef;
}

/** Where a roll is made: the run seed, the floor's depth, and the artifacts it must not drop. */
export interface EliteLootSite {
  readonly seed: number;
  readonly depth: number;
  /** Artifact ids already held on the floor by other monsters or items. */
  readonly claimed?: readonly string[];
  /** False for return-trip monsters: they never roll an artifact, so none can drop twice. */
  readonly artifacts?: boolean;
  /** Omen and upgrade modifiers for the gear roll (Prospector's Eye). Only the vault's chest passes it (ETH-304). */
  readonly risk?: FloorRisk;
  /**
   * The run's dungeon, its mini-boss floors and a name for the monster rolling (ETH-294): with all three the monster
   * may carry its dungeon's exclusive artifact (`rollExclusive`). Left out, no exclusive is rolled. Return-trip
   * monsters (`artifacts: false`) never roll one.
   */
  readonly exclusive?: { readonly dungeon: string; readonly bossFloors: readonly number[]; readonly key: string; readonly floorId?: string; readonly siblings?: readonly string[] };
}

/** The exclusive artifact a monster of loot `tier` carries at `site` (ETH-294), if it may roll one. */
function rollSiteExclusive(tier: number, site: EliteLootSite): ArtifactDef | undefined {
  if (site.artifacts === false || site.exclusive === undefined) return undefined;
  const claimed = [...(site.claimed ?? [])];
  return rollExclusive({ seed: site.seed, depth: site.depth, claimed, ...site.exclusive }, tier);
}

/**
 * The one piece of gear of loot `row`: a named artifact at the tier's chance, else a weapon or armor, and the
 * dungeon's `exclusive` in place of either when one came up. Draws from `rng` even when the exclusive replaces it.
 */
function rollGear(row: EliteLootTier, rng: Rng, site: EliteLootSite, exclusive: ArtifactDef | undefined): ItemInstance | undefined {
  let gear: ItemInstance | undefined;
  if (row.artifactChance > 0 && site.artifacts !== false && rng.chance(row.artifactChance)) {
    const claimed = [...artifactsClaimedOffDepth(site.seed, site.depth), ...(site.claimed ?? [])];
    const artifact = rollArtifact(site.seed, rng, site.depth, claimed);
    if (artifact !== undefined) gear = makeArtifact(artifact);
  }
  gear ??= rollOne(row, rng, site.depth, true, site.risk);
  return exclusive === undefined ? gear : makeArtifact(exclusive);
}

/** True for an artifact made on something other than a weapon or armor, such as a ring or an amulet. */
function isTrinket(artifact: ArtifactDef): boolean {
  const { category } = ITEMS.get(artifact.base);
  return category !== 'weapon' && category !== 'armor';
}

/**
 * One weapon or armor of loot `tier` with no carry chance and no extra finds: the Treasure Vault's chest (ETH-304).
 * The same roll as an elite's gear, except that no named ring or amulet can come up. `undefined` for tier 0 or an
 * empty loot table.
 */
export function rollTierGear(tier: number, rng: Rng, site: EliteLootSite): ItemInstance | undefined {
  const row = eliteLootTier(tier);
  if (row === undefined) return undefined;
  const claimed = [...(site.claimed ?? []), ...ARTIFACTS.all().filter(isTrinket).map((a) => a.id)];
  const only = { ...site, claimed };
  return rollGear(row, rng, only, rollSiteExclusive(tier, only));
}

/**
 * What a monster of loot `tier` carries, drawn from `rng` alone: nothing for tier 0 or a miss on
 * the tier's carry chance. `hoarding` adds one more find whatever the chance did.
 */
export function rollEliteCarries(tier: number, hoarding: boolean, rng: Rng, site: EliteLootSite): ItemInstance[] {
  const row = eliteLootTier(tier);
  if (row === undefined) return [];
  const out: ItemInstance[] = [];
  // The exclusive (ETH-294) is rolled from streams of its own, so it never moves a draw below. It replaces the gear this monster carries.
  const exclusive = rollSiteExclusive(tier, site);
  if (rng.chance(row.carryChance)) {
    const gear = rollGear(row, rng, site, exclusive);
    if (gear !== undefined) out.push(gear);
    for (let i = 0; i < row.extraFinds; i++) {
      const find = rollOne(row, rng, site.depth, false);
      if (find !== undefined) out.push(find);
    }
  } else if (exclusive !== undefined) {
    out.push(makeArtifact(exclusive));
  }
  if (hoarding) {
    const find = rollOne(row, rng, site.depth, false);
    if (find !== undefined) out.push(find);
  }
  return out;
}

/** `overlay` with the loot of a monster with `overlay`'s templates added to `carries`; `overlay` itself when it carries none. */
export function withEliteLoot(overlay: MonsterOverlay | undefined, rng: Rng, site: EliteLootSite, minTier = 0): MonsterOverlay | undefined {
  const tier = Math.max(eliteTierOfTemplates(overlay?.templates), minTier);
  if (tier === 0) return overlay;
  const carries = rollEliteCarries(tier, (overlay?.templates ?? []).includes(HOARDING_TEMPLATE_ID), rng, site);
  if (carries.length === 0) return overlay;
  return { ...overlay, carries: [...(overlay?.carries ?? []), ...carries] };
}

/** The artifact ids a set of overlays already carries. */
export function artifactsCarried(overlays: readonly (MonsterOverlay | undefined)[]): string[] {
  return overlays.flatMap((o) => (o?.carries ?? []).flatMap((i) => (i.artifact === undefined ? [] : [i.artifact])));
}

/** `bestiary.elite_loot`: gives each templated monster a floor's plan places its loot, in spawn order. */
export const ELITE_LOOT_HOOK: FloorPlanHook = {
  id: 'bestiary.elite_loot',
  apply(state, floorId, plan) {
    if (plan.spawns === undefined || state.config.monsters === false) return;
    const depth = floorNode(state, floorId).depth;
    const dungeon = runDungeon(state).id;
    const bossFloors = miniBossFloors(state);
    const siblings = siblingFloors(state, depth);
    const claimed = artifactsCarried(plan.spawns.map((s) => s.monster?.overlay));
    plan.spawns.forEach((spawn, i) => {
      const monster = spawn.monster;
      if (monster === undefined || !MONSTERS.has(spawn.def) || eliteTierOfTemplates(monster.overlay?.templates) === 0) return;
      const rng = eliteLootStream(state.seed, `${floorId}/elite/${i}`);
      const overlay = withEliteLoot(monster.overlay, rng, { seed: state.seed, depth, claimed, exclusive: { dungeon, bossFloors, key: `${floorId}/elite/${i}`, floorId, siblings } });
      if (overlay === monster.overlay) return;
      claimed.push(...artifactsCarried([overlay]));
      monster.overlay = overlay;
    });
  },
};
