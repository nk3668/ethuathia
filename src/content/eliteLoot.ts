/**
 * The better loot table (ETH-052): what an elite or a mini-boss carries and drops where it dies,
 * by loot tier. Tier 0 is the plain table (nothing); a monster's tier is the highest `lootTier` of
 * its templates (Omen-only ones do not count), and a stratum mini-boss is tier 3. All numbers are
 * provisional and tuned with ETH-166.
 *
 * The table is checked when this module loads: a bad edit fails at startup, not mid-run.
 */
import { z } from 'zod';
import { MAX_LOOT_TIER, MONSTER_TEMPLATES, OMEN_ONLY_TAG } from './monsterTemplates';

export interface EliteLootTier {
  /** Chance the monster carries gear at all. */
  readonly carryChance: number;
  /** Floors deeper than the monster's own the gear is rolled from. */
  readonly extraDepth: number;
  /** Affixes on the gear (1 or 2); `secondFromDepth` makes it 2 on floors at least that deep. */
  readonly affixes: 1 | 2;
  readonly secondFromDepth?: number;
  /** Added to each affix roll inside its tier range. */
  readonly rankBonus: number;
  /** The gear is at least this enchanted, as far as its kind allows (never cursed). */
  readonly minEnchant: number;
  /** From this depth the gear also gets one special enchantment, if one fits. */
  readonly specialFromDepth?: number;
  /** Chance the gear is a named artifact instead. */
  readonly artifactChance: number;
  /** Extra finds (any item) carried on top of the gear. */
  readonly extraFinds: number;
}

const tierSchema = z.strictObject({
  carryChance: z.number().min(0).max(1),
  extraDepth: z.number().int().min(0).max(5),
  affixes: z.union([z.literal(1), z.literal(2)]),
  secondFromDepth: z.number().int().min(1).optional(),
  rankBonus: z.number().int().min(0).max(5),
  minEnchant: z.number().int().min(0).max(5),
  specialFromDepth: z.number().int().min(1).optional(),
  artifactChance: z.number().min(0).max(1),
  extraFinds: z.number().int().min(0).max(3),
});

/** Loot tier 1 to `MAX_LOOT_TIER` (index 0 is tier 1). */
export const ELITE_LOOT_TIERS: readonly EliteLootTier[] = z.array(tierSchema).length(MAX_LOOT_TIER).parse([
  { carryChance: 0.5, extraDepth: 0, affixes: 1, rankBonus: 0, minEnchant: 0, artifactChance: 0, extraFinds: 0 },
  { carryChance: 0.8, extraDepth: 1, affixes: 1, secondFromDepth: 5, rankBonus: 1, minEnchant: 1, artifactChance: 0.05, extraFinds: 0 },
  { carryChance: 1, extraDepth: 1, affixes: 2, rankBonus: 2, minEnchant: 2, specialFromDepth: 5, artifactChance: 0.3, extraFinds: 1 },
]);

/** The loot tier of a stratum mini-boss. */
export const MINI_BOSS_LOOT_TIER = 3;

/** The row for loot tier `tier` (1 to `MAX_LOOT_TIER`), or `undefined` for tier 0. */
export function eliteLootTier(tier: number): EliteLootTier | undefined {
  return tier >= 1 ? ELITE_LOOT_TIERS[Math.min(tier, MAX_LOOT_TIER) - 1] : undefined;
}

/** The elite tier of monsters carrying these template ids: the highest `lootTier` among the non-Omen ones (0 for none). */
export function eliteTierOfTemplates(ids: readonly string[] | undefined): number {
  let best = 0;
  for (const id of ids ?? []) {
    if (!MONSTER_TEMPLATES.has(id)) continue;
    const t = MONSTER_TEMPLATES.get(id);
    if (!t.tags.includes(OMEN_ONLY_TAG) && t.lootTier > best) best = t.lootTier;
  }
  return best;
}

/** A line of Codex text on what loot tier `tier` carries. */
export function eliteLootText(tier: number): string {
  const row = eliteLootTier(tier);
  if (row === undefined) return 'Nothing beyond the plain table.';
  const pct = Math.round(row.carryChance * 100);
  const affixes = row.secondFromDepth === undefined ? `${row.affixes} affix${row.affixes === 1 ? '' : 'es'}` : `1 affix (2 from floor ${row.secondFromDepth})`;
  const parts = [`${pct === 100 ? 'Always carries' : `${pct}% to carry`} a weapon or armor with ${affixes}`];
  if (row.minEnchant > 0) parts.push(`enchanted at least +${row.minEnchant}`);
  if (row.specialFromDepth !== undefined) parts.push(`with a special enchantment from floor ${row.specialFromDepth}`);
  if (row.artifactChance > 0) parts.push(`${Math.round(row.artifactChance * 100)}% to be a named artifact`);
  if (row.extraFinds > 0) parts.push(`plus ${row.extraFinds} more find`);
  return `${parts.join(', ')}.`;
}

/** The most `RunConfig.eliteBonus` may add to the chance a monster rolls elite traits. */
export const MAX_ELITE_BONUS = 0.5;

/** The elite bonus a config asks for (0 when left out). Throws on anything but a number from 0 to `MAX_ELITE_BONUS`. */
export function configEliteBonus(bonus: number | undefined): number {
  if (bonus === undefined) return 0;
  if (!Number.isFinite(bonus) || bonus < 0 || bonus > MAX_ELITE_BONUS) {
    throw new RangeError(`eliteBonus must be a number from 0 to ${MAX_ELITE_BONUS}, got ${String(bonus)}`);
  }
  return bonus;
}
