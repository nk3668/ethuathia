/**
 * Loot generation (ETH-061, ETH-044): the `gen.loot` step scatters items over a floor's rooms by
 * depth and rolls enchantment, beatitude (blessed / cursed), special enchantments and initial
 * identification state from the loot RNG stream alone.
 *
 * It draws only from the draft's loot RNG (`FloorDraft.loot`, from `lootRngState(seed, floor)`),
 * never from the layout RNG, so changing loot never moves a wall and the order floors are reached
 * in never changes what lies on them.
 */
import { Rng } from '../../core';
import type { Pos } from '../../core';
import { baseEnchantmentFor, ITEM_MENDING_DRAUGHT, ITEMS, specialEnchantmentsFor } from '../../content';
import type { EnchantmentDef, ItemBlessing, ItemDef } from '../../content';
import { readParams } from '../gen/params';
import { roomTiles } from '../gen/roomGeometry';
import { defineGenStep } from '../gen/types';
import type { FloorDraft, FloorRisk } from '../gen/types';
import { Terrain } from '../state';
import { AFFIX_FLOOR_CHANCE, rollFloorAffixes } from './affixes';
import { applyFloorBargain } from './bargainLoot';
import type { ItemEnchantment, ItemInstance } from './instance';

/**
 * Tunable loot property roll chances (ETH-044; reviewed in ETH-080). ETH-142 hands these to
 * ETH-080 as tunables: `LOOT_CURSE_CHANCE`, `CURSED_MILD_CHANCE` (the cursed enchantment range,
 * -1 or -2) and `CURSE_LOCK_PREMIUM` (`hiddenValue.ts`). The baseline's gear gate (`hiddenGearMargin`) reads all of them.
 */
export const LOOT_BLESS_CHANCE = 0.1;
export const LOOT_CURSE_CHANCE = 0.1;
/** Chance a cursed piece of gear rolls -1 (otherwise -2). */
export const CURSED_MILD_CHANCE = 0.75;
/** Chance a blessed piece of gear also rolls a +N enchantment. */
export const BLESSED_ENCHANT_CHANCE = 0.5;
/** Chance an enchantment, when rolled with a cap above 1, is +1 (otherwise uniform 2..cap). */
export const ENCHANT_MILD_CHANCE = 0.65;
export const LOOT_CONSUMABLE_CURSE_CHANCE = 0.08;
export const LOOT_ENCHANT_CHANCE = 0.25;
export const LOOT_SPECIAL_BASE_CHANCE = 0.12;
export const LOOT_SPECIAL_PER_DEPTH = 0.02;
export const LOOT_SPECIAL_MAX_CHANCE = 0.25;

/** The item defs loot may place at `depth`, in registration order. */
export function lootTable(depth: number): ItemDef[] {
  return ITEMS.all().filter((d) => d.loot !== undefined && depth >= (d.loot.minDepth ?? 1) && depth <= (d.loot.maxDepth ?? Infinity));
}

/** One def from `table`, by `loot.weight`. Exactly one draw. */
export function pickLootDef(table: readonly ItemDef[], rng: Rng): ItemDef {
  const total = table.reduce((n, d) => n + (d.loot?.weight ?? 0), 0);
  let roll = rng.float() * total;
  for (const def of table) {
    roll -= def.loot?.weight ?? 0;
    if (roll < 0) return def;
  }
  return table[table.length - 1] as ItemDef;
}

function pickLootDefEnchant(pool: readonly EnchantmentDef[], rng: Rng): EnchantmentDef {
  const total = pool.reduce((n, e) => n + e.weight, 0);
  let roll = rng.float() * total;
  for (const e of pool) {
    roll -= e.weight;
    if (roll < 0) return e;
  }
  return pool[pool.length - 1] as EnchantmentDef;
}

/**
 * Rolls enchantment (`+N`/`-N`), beatitude (`blessed`/`cursed`), special enchantments and initial
 * `identified: false` for one loot item at `depth`, drawing exclusively from `rng` (the loot stream).
 * `risk` (Cursed Hoards, ETH-186; Prospector's Eye, ETH-190) moves the curse, enchantment and
 * special thresholds. It adds no draws, but a
 * different outcome changes what is drawn next, so later loot may differ and lie on other tiles, which later
 * placement steps work round (never the walls). Nothing it changes shows on the item,
 * so the unidentified flag still says nothing.
 */
export function rollItemProperties(def: ItemDef, depth: number, rng: Rng, risk?: FloorRisk): Partial<ItemInstance> {
  if (def.category === 'gold' || def.category === 'junk' || def.category === 'relic') return {};

  const out: Partial<ItemInstance> = {};

  if (def.gear !== undefined) {
    const bRoll = rng.float();
    let blessing: ItemBlessing | undefined;
    if (bRoll < LOOT_BLESS_CHANCE) blessing = 'blessed';
    else if (bRoll < LOOT_BLESS_CHANCE + LOOT_CURSE_CHANCE + (risk?.curseBonus ?? 0)) blessing = 'cursed';
    if (blessing !== undefined) out.blessing = blessing;

    const base = baseEnchantmentFor(def);
    if (base !== undefined) {
      let enchant = 0;
      if (blessing === 'cursed') {
        enchant = rng.chance(CURSED_MILD_CHANCE) ? -1 : -2;
      } else if ((blessing === 'blessed' && rng.chance(BLESSED_ENCHANT_CHANCE)) || rng.chance(LOOT_ENCHANT_CHANCE + (risk?.enchantBonus ?? 0))) {
        const cap = Math.min(base.maxLevel, (depth >= 19 ? 5 : depth >= 14 ? 4 : depth >= 6 ? 3 : depth >= 3 ? 2 : 1) + (risk?.enchantCapBonus ?? 0));
        enchant = cap <= 1 ? 1 : rng.chance(ENCHANT_MILD_CHANCE) ? 1 : rng.int(2, cap);
      }
      if (enchant !== 0) out.enchant = Math.max(base.minLevel, Math.min(base.maxLevel, enchant));
    }

    const specials = specialEnchantmentsFor(def, depth);
    if (specials.length > 0) {
      const chance = Math.min(LOOT_SPECIAL_MAX_CHANCE, LOOT_SPECIAL_BASE_CHANCE + Math.max(0, depth - 2) * LOOT_SPECIAL_PER_DEPTH) + (risk?.specialBonus ?? 0);
      if (rng.chance(chance)) {
        const picked = pickLootDefEnchant(specials, rng);
        const level = picked.maxLevel >= 2 && depth >= 5 && rng.chance(0.25) ? 2 : picked.minLevel;
        const entry: ItemEnchantment = { id: picked.id, level };
        out.enchantments = [entry];
      }
    }

    // Every piece of gear starts unidentified, whatever it rolled, so the flag says nothing (ETH-142).
    out.identified = false;
    return out;
  }

  if (def.category === 'potion' || def.category === 'scroll') {
    const bRoll = rng.float();
    if (bRoll < LOOT_BLESS_CHANCE) out.blessing = 'blessed';
    else if (bRoll < LOOT_BLESS_CHANCE + LOOT_CONSUMABLE_CURSE_CHANCE + (risk?.consumableCurseBonus ?? 0)) out.blessing = 'cursed';
    out.identified = false;
  }
  return out;
}

/** Room tiles (every floor tile if there are no rooms) with no feature, start or item on them, in order. */
function freeTiles(draft: FloorDraft): Pos[] {
  const { terrain } = draft;
  const taken = new Set<number>();
  for (const f of draft.features) taken.add(f.pos.y * terrain.width + f.pos.x);
  for (const s of draft.starts) taken.add(s.y * terrain.width + s.x);
  for (const it of draft.items) taken.add(it.pos.y * terrain.width + it.pos.x);
  const tiles: Pos[] = [];
  if (draft.rooms.length > 0) {
    for (const room of draft.rooms) tiles.push(...roomTiles(room));
  } else {
    for (let y = 0; y < terrain.height; y++) for (let x = 0; x < terrain.width; x++) tiles.push({ x, y });
  }
  return tiles.filter((t) => terrain.get(t.x, t.y) === Terrain.Floor && !taken.has(t.y * terrain.width + t.x));
}

/** Rolls one `def` item from the floor's loot stream and puts it on `pos` (quantity, properties and affixes; ETH-250 shares it with `gen.niches`). */
export function placeLootItem(draft: FloorDraft, def: ItemDef, pos: Pos, affixChance: number): ItemInstance {
  const rng = draft.loot;
  const range = def.loot?.qty;
  let qty = range === undefined ? 1 : rng.int(range.min, range.max);
  if (def.category === 'gold') qty = Math.min(qty * draft.depth, def.stack ?? 1);
  const props = rollItemProperties(def, draft.depth, rng, draft.risk);
  // Affixes draw from a stream of their own, so with them off nothing else on the floor moves (ETH-045).
  if (draft.seed !== undefined) {
    // A floor with affixes off stays off whatever the town bought (ETH-190).
    const chance = affixChance > 0 ? Math.min(1, affixChance + (draft.risk?.affixBonus ?? 0)) : 0;
    const affixes = rollFloorAffixes(def, props, draft.depth, draft.seed, draft.floorId ?? '', draft.items.length, chance);
    if (affixes !== undefined) props.affixes = affixes;
  }
  const item = { def: def.id, qty, ...props };
  draft.items.push({ pos, item });
  return item;
}

/** A stream of this floor's own for what a route type adds, so no other draw moves (ETH-413). */
function routeStream(draft: FloorDraft, label: string): Rng {
  return Rng.seeded(draft.seed ?? 0, `route/${label}/${draft.floorId ?? ''}`);
}

/** `count` scattered items times the route type's multiplier. One draw settles a fraction. */
function routeItemCount(draft: FloorDraft, count: number): number {
  const mul = draft.risk?.lootMul;
  if (mul === undefined) return count;
  const exact = count * mul;
  const whole = Math.floor(exact);
  return exact > whole && routeStream(draft, 'loot').chance(exact - whole) ? whole + 1 : whole;
}

/** A route type's extra Mending draughts (ETH-413), on tiles still free: never cursed, and unidentified like any found potion. */
function placeExtraPotions(draft: FloorDraft, tiles: Pos[]): void {
  const extra = draft.risk?.extraPotions ?? 0;
  if (extra <= 0) return;
  const rng = routeStream(draft, 'potion');
  for (let n = 0; n < extra && tiles.length > 0; n++) {
    const [pos] = tiles.splice(rng.int(0, tiles.length - 1), 1) as [Pos];
    draft.items.push({ pos, item: { def: ITEM_MENDING_DRAUGHT.id, qty: 1, identified: false } });
  }
}

export const GEN_LOOT = defineGenStep({
  id: 'gen.loot',
  name: 'Scatter loot',
  description:
    'Places a few items on free room tiles, chosen by depth from the items that can be found there, rolling enchantments, blessings, curses and identification. Gold piles grow with depth.',
  parse(raw) {
    const p = readParams(raw, {
      minItems: { default: 3, min: 0, max: 200, integer: true },
      maxItems: { default: 6, min: 0, max: 200, integer: true },
      affixChance: { default: AFFIX_FLOOR_CHANCE, min: 0, max: 1 },
    });
    if (p.minItems > p.maxItems) throw new RangeError(`minItems (${p.minItems}) is above maxItems (${p.maxItems})`);
    return p;
  },
  run(draft, p) {
    const rng = draft.loot;
    const table = lootTable(draft.depth).filter((d) => d.category !== 'reagent');
    const tiles = freeTiles(draft);
    const rolled = Math.max(0, rng.int(p.minItems, p.maxItems) - (draft.risk?.lootCut ?? 0));
    const count = routeItemCount(draft, rolled);
    for (let n = 0; n < count && table.length > 0 && tiles.length > 0; n++) {
      const def = pickLootDef(table, rng);
      const [pos] = tiles.splice(rng.int(0, tiles.length - 1), 1) as [Pos];
      const index = draft.items.length;
      const item = placeLootItem(draft, def, pos, p.affixChance);
      if (draft.seed !== undefined) applyFloorBargain(item, def, draft.depth, draft.seed, draft.floorId ?? '', index);
    }
    placeExtraPotions(draft, tiles);
  },
});
