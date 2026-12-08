/**
 * Affixes on items (ETH-045): `prop.affixes`, the rolls that give gear its "magic" and the
 * `AFFIXES` content (`src/content/affixes.ts`) they come from.
 *
 * An item carries up to two `{ id, roll }` entries, at most one prefix and one suffix. Each is its
 * affix's one-point bundle at `potency = roll`, credited to the affix (like a special enchantment's
 * rank). They are hidden until the item is identified, like every other hidden property: gear
 * already starts `identified: false` whatever it rolled (ETH-142), so nothing here shows early.
 *
 * Rolling never touches the loot RNG stream: floor loot draws from a stream of its own per item
 * (`affixStream`), so with affixes off nothing else about a floor changes.
 */
import { z } from 'zod';
import {
  affixesFor,
  affixFits,
  affixTierAt,
  AFFIXES,
  baseEnchantmentFor,
  bundleKeys,
  ENCHANTMENTS,
  ITEMS,
  MAX_AFFIX_ROLL,
} from '../../content';
import type { AffixDef, ItemDef } from '../../content';
import { Rng } from '../../core';
import { isItemIdentified } from './identify';
import type { ItemAffix, ItemInstance } from './instance';
import type { ItemPropertyKind } from './properties';

/** Chance a piece of floor gear rolls an affix (the `gen.loot` param `affixChance` defaults to it). Provisional (ETH-166). */
export const AFFIX_FLOOR_CHANCE = 0.15;
/** From this depth, floor gear that rolls an affix may roll a second one. */
export const AFFIX_SECOND_DEPTH = 5;
/** Chance of that second affix. */
export const AFFIX_SECOND_CHANCE = 0.2;

/**
 * What a better loot source asks for (elites and mini-bosses, ETH-052 and ETH-041): how many affixes,
 * how much higher inside the tier range the rolls land, and the chance of an artifact. Floor loot
 * asks for none of it.
 */
export interface LootQuality {
  readonly count: 1 | 2;
  /** Added to each roll, never above the tier's own maximum. */
  readonly rankBonus?: number;
  /** Chance the item is an artifact (used by `rollArtifact` callers, ETH-052). */
  readonly artifactChance?: number;
}

const affixEntrySchema = z.strictObject({
  id: z.string().regex(/^affix\.[a-z][a-z0-9_]*$/),
  roll: z.number().int().min(1).max(MAX_AFFIX_ROLL),
});

function rollMark(roll: number): string {
  return roll <= 1 ? '' : roll === 2 ? ' II' : roll === 3 ? ' III' : ` ${roll}`;
}

/** Affixes (`prop.affixes`): up to a prefix and a suffix, each a bundle scaled by its roll. */
export const PROP_AFFIXES: ItemPropertyKind<ItemAffix[]> = {
  id: 'prop.affixes',
  field: 'affixes',
  schema: z.array(affixEntrySchema).min(1).max(2),
  bundleParts({ item }, list) {
    const def = ITEMS.get(item.def);
    return list
      .filter((entry) => AFFIXES.has(entry.id))
      .map((entry) => {
        const affix = AFFIXES.get(entry.id);
        return { bundle: affix.bundle, source: affix.id, label: `${affix.name}${rollMark(entry.roll)} (${def.name})`, potency: entry.roll };
      });
  },
  value({ state, item }, list, base) {
    if (!isItemIdentified(state, item)) return base;
    let total = base;
    for (const entry of list) if (AFFIXES.has(entry.id)) total += entry.roll * AFFIXES.get(entry.id).valuePerPoint;
    return total;
  },
  name(list) {
    const prefixes: string[] = [];
    const suffixes: string[] = [];
    for (const entry of list) {
      if (!AFFIXES.has(entry.id)) continue;
      const affix = AFFIXES.get(entry.id);
      (affix.slot === 'prefix' ? prefixes : suffixes).push(`${affix.word}${rollMark(entry.roll)}`);
    }
    return {
      ...(prefixes.length > 0 ? { prefix: prefixes.join(' ') } : {}),
      ...(suffixes.length > 0 ? { suffix: suffixes.join(' ') } : {}),
    };
  },
  hidden: (_list, known) => !known,
  stacks: 'equal',
};

/** Content ids of the affixes on `item`. */
export function affixIdsOf(item: ItemInstance): string[] {
  return (item.affixes ?? []).map((a) => a.id);
}

/** The bundle keys already taken on `item` by its base enchantment and special enchantments. */
function takenKeys(def: ItemDef, props: Pick<ItemInstance, 'blessing' | 'enchant' | 'enchantments'>): Set<string> {
  const taken = new Set<string>();
  // A blessing shifts the base enchantment's stat too, even with no +N of its own.
  if (props.enchant !== undefined || props.blessing === 'blessed') {
    const base = baseEnchantmentFor(def);
    if (base !== undefined) for (const k of bundleKeys(base.bundle)) taken.add(k);
  }
  for (const e of props.enchantments ?? []) {
    if (ENCHANTMENTS.has(e.id)) for (const k of bundleKeys(ENCHANTMENTS.get(e.id).bundle)) taken.add(k);
  }
  return taken;
}

function pickWeighted(pool: readonly AffixDef[], rng: Rng): AffixDef {
  const total = pool.reduce((n, a) => n + a.weight, 0);
  let roll = rng.float() * total;
  for (const a of pool) {
    roll -= a.weight;
    if (roll < 0) return a;
  }
  return pool[pool.length - 1] as AffixDef;
}

/**
 * Rolls up to `count` affixes for gear `def` found at `depth`, drawing only from `rng`. The
 * second is of the opposite slot to the first. An affix that overlaps (`bundleKeys`) one already
 * chosen, or the base or special enchantment in `props`, is never picked; with nothing left the
 * item simply gets fewer. `rankBonus` lifts each roll within its tier range.
 */
export function rollAffixes(
  def: ItemDef,
  depth: number,
  rng: Rng,
  count: 1 | 2,
  props: Pick<ItemInstance, 'blessing' | 'enchant' | 'enchantments'> = {},
  rankBonus = 0,
): ItemAffix[] {
  const out: ItemAffix[] = [];
  const taken = takenKeys(def, props);
  const eligible = affixesFor(def, depth);
  let slot: AffixDef['slot'] | undefined;
  for (let n = 0; n < count; n++) {
    const pool = eligible.filter((a) => (slot === undefined || a.slot !== slot) && ![...bundleKeys(a.bundle)].some((k) => taken.has(k)));
    if (pool.length === 0) break;
    const affix = pickWeighted(pool, rng);
    const tier = affixTierAt(affix, depth) as NonNullable<ReturnType<typeof affixTierAt>>;
    const roll = Math.min(tier.max, rng.int(tier.min, tier.max) + rankBonus);
    out.push({ id: affix.id, roll });
    for (const k of bundleKeys(affix.bundle)) taken.add(k);
    slot = affix.slot;
  }
  return out;
}

/** The RNG stream floor loot rolls `n`th item's affixes from: separate from the loot stream, so affixes never move other loot. */
export function affixStream(seed: number, floorId: string, n: number): Rng {
  return Rng.seeded(seed, `items/affix/${floorId}/${n}`);
}

/**
 * The affixes floor loot gives the `n`th item of a floor (none for non-gear, cursed gear or a roll
 * that misses). `chance` 0 draws nothing at all.
 */
export function rollFloorAffixes(
  def: ItemDef,
  props: Pick<ItemInstance, 'blessing' | 'enchant' | 'enchantments'>,
  depth: number,
  seed: number,
  floorId: string,
  n: number,
  chance: number,
): ItemAffix[] | undefined {
  if (chance <= 0 || def.gear === undefined || props.blessing === 'cursed') return undefined;
  const rng = affixStream(seed, floorId, n);
  if (!rng.chance(chance)) return undefined;
  const count = depth >= AFFIX_SECOND_DEPTH && rng.chance(AFFIX_SECOND_CHANCE) ? 2 : 1;
  const rolled = rollAffixes(def, depth, rng, count, props);
  return rolled.length === 0 ? undefined : rolled;
}

/**
 * The expected hidden affix value of unidentified `def` gear at `depth`, in points of the def's
 * base enchantment (`valuePerLevel`): what `hiddenGearMargin` adds, computed from the same pool
 * and chances `rollFloorAffixes` uses.
 */
export function expectedAffixPoints(def: ItemDef, depth: number, valuePerLevel: number, chance = AFFIX_FLOOR_CHANCE): number {
  if (chance <= 0 || valuePerLevel <= 0) return 0;
  const pool = affixesFor(def, depth);
  const total = pool.reduce((n, a) => n + a.weight, 0);
  if (total <= 0) return 0;
  let worth = 0;
  for (const a of pool) {
    const tier = affixTierAt(a, depth) as NonNullable<ReturnType<typeof affixTierAt>>;
    worth += (a.weight / total) * ((tier.min + tier.max) / 2) * a.valuePerPoint;
  }
  const count = 1 + (depth >= AFFIX_SECOND_DEPTH ? AFFIX_SECOND_CHANCE : 0);
  return (chance * count * worth) / valuePerLevel;
}

/** Why `item`'s affixes are wrong, as problem lines: unknown ids, a poor fit, a roll beyond the top tier, two of a slot. */
export function affixProblems(item: ItemInstance): string[] {
  const problems: string[] = [];
  if (item.affixes === undefined || !ITEMS.has(item.def)) return problems;
  const def = ITEMS.get(item.def);
  const seen = new Set<string>();
  const slots = new Set<string>();
  for (const entry of item.affixes) {
    if (seen.has(entry.id)) problems.push(`"${item.def}" lists affix "${entry.id}" twice`);
    seen.add(entry.id);
    if (!AFFIXES.has(entry.id)) {
      problems.push(`"${item.def}" has unknown affix "${entry.id}"`);
      continue;
    }
    const affix = AFFIXES.get(entry.id);
    if (!affixFits(affix, def)) problems.push(`affix "${entry.id}" does not fit "${item.def}"`);
    const top = affix.tiers.at(-1)?.max ?? 0;
    if (entry.roll > top) problems.push(`"${item.def}" affix "${entry.id}" roll ${entry.roll} is above its maximum ${top}`);
    if (slots.has(affix.slot)) problems.push(`"${item.def}" has two ${affix.slot} affixes`);
    slots.add(affix.slot);
  }
  return problems;
}

/** Tooltip lines for `item`'s affixes ("Brutal 2: +2 Damage"), for `itemStateNote`. */
export function affixNoteParts(item: ItemInstance): string[] {
  return (item.affixes ?? [])
    .filter((e) => AFFIXES.has(e.id))
    .map((e) => `${AFFIXES.get(e.id).name}${rollMark(e.roll)}: ${AFFIXES.get(e.id).description}`);
}
