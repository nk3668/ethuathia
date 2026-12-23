/**
 * Prospector's Eye (ETH-190): what each rank of the `lootMagic` capacity adds to the chances of floor
 * gear being magical. `floorRisk` hands these to floor loot, and every text about the bonus reads
 * them from here. Monster drops and the AI's estimate of unidentified gear don't count it.
 */

/** Added per rank to each chance, as a fraction (0.05 is five points). */
export const LOOT_MAGIC_PER_RANK = {
  /** To `LOOT_ENCHANT_CHANCE`. */
  enchant: 0.05,
  /** To the floor's affix chance (`gen.loot` param `affixChance`); an affix chance of 0 stays 0. */
  affix: 0.05,
  /** To the special enchantment chance, after `LOOT_SPECIAL_MAX_CHANCE`. */
  special: 0.03,
} as const;

/** The most ranks `RunConfig.lootMagic` may ask for. The town sells 3. */
export const MAX_LOOT_MAGIC = 5;

/** The ranks a config asks for (0 when left out). Throws on anything but a whole number from 0 to `MAX_LOOT_MAGIC`. */
export function configLootMagic(ranks: number | undefined): number {
  if (ranks === undefined) return 0;
  if (!Number.isInteger(ranks) || ranks < 0 || ranks > MAX_LOOT_MAGIC) {
    throw new RangeError(`lootMagic must be a whole number from 0 to ${MAX_LOOT_MAGIC}, got ${String(ranks)}`);
  }
  return ranks;
}

/** What `ranks` ranks add to each chance. */
export function lootMagicBonus(ranks: number): { enchant: number; affix: number; special: number } {
  return {
    enchant: ranks * LOOT_MAGIC_PER_RANK.enchant,
    affix: ranks * LOOT_MAGIC_PER_RANK.affix,
    special: ranks * LOOT_MAGIC_PER_RANK.special,
  };
}

/** The bonus of `ranks` ranks in words, for tooltips, the Codex and the log. */
export function lootMagicText(ranks: number): string {
  const bonus = lootMagicBonus(ranks);
  const points = (n: number) => Math.round(n * 100);
  return (
    `+${points(bonus.enchant)} points to the chance floor gear is enchanted, +${points(bonus.affix)} to an affix ` +
    `and +${points(bonus.special)} to a special enchantment`
  );
}
