/**
 * Where items are (ETH-061): lying on floors, in packs, and in the party's memory of each floor.
 *
 * - Floor items are entities with an `item` part (their `def` is the item's id). `itemsAt`,
 *   `floorItems` and `placeItem` read and add them; `placeItem` merges onto a matching stack.
 * - Packs are `inventory` parts on actors: `inventoryOf`, `carryWeight`, `carryLimit`.
 * - The party remembers the items it has seen per floor (`ItemsState.known`), like features in
 *   `RunState.memory`: `noticeItems` records what a member sees, `rememberTile` refreshes one tile.
 *   The AI plans on that memory, never on items it hasn't seen.
 */
import { clonePlain, Grid, Rng } from '../../core';
import type { Pos } from '../../core';
import { gearSlots, isJunk } from '../../content';
import { hasClosedCacheAt } from './caches';
import { partyHasReagentAbility } from './reagentDrop';
import { addEntity, getEntity, getFloor } from '../entities';
import type { Emit } from '../events';
import { fieldOfView } from '../perception';
import type { ActorEntity, Entity, FloorId, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { isKnownCursed } from './enchant';
import { knownCursedBargain } from './bargain';
import { appearanceName, isItemIdentified, isTypeIdentified } from './identify';
import { addToStacks, canStack, itemDef, itemWeight, stackSize, takePart } from './instance';
import { drawHidden, hiddenCounts, isSecretConsumable, mergeHidden, setHiddenCounts } from './mix';
import type { InventoryPart, ItemAffix, ItemEnchantment, ItemInstance } from './instance';
import { weaponKindOf } from './equipment';
import { equipSlotOf, evaluateUpgrade } from './gearUpgrade';
import { unitValue } from './value';

/** An item as the party last saw it on a tile. A copy, so it goes stale when the real one changes. */
export interface KnownItem {
  def: string;
  qty: number;
  /** True when the item was unidentified when seen (ETH-044). Omitted for plain/known items. */
  unidentified?: true;
  /** True when the item was known to be cursed when seen/dropped, so the AI won't walk back for it (ETH-044). */
  cursed?: true;
  /** Known numeric enhancement when seen/dropped, so remembered value matches pack value (ETH-044). */
  enchant?: number;
  /**
   * What the item shows once identified (ETH-319), copied only then, as `enchant` is: the AI weighs a remembered item by
   * the same properties as the real one, so walking to it and picking it up agree. Never set on an unidentified item.
   */
  blessed?: true;
  enchantments?: ItemEnchantment[];
  affixes?: ItemAffix[];
  artifact?: string;
}

/** The party's memory of items, per floor, keyed by tile index (`y * width + x`). */
export type KnownItems = Record<FloorId, Record<number, KnownItem[]>>;

/** An entity known to be a floor item. */
export type ItemEntity = Entity & { item: ItemInstance };

// ---------------------------------------------------------------------------------------------
// Floor items

/** The items on `floorId`, in the order they arrived there. */
export function floorItems(state: RunState, floorId: FloorId): ItemEntity[] {
  const out: ItemEntity[] = [];
  for (const id of getFloor(state, floorId).entities) {
    const e = getEntity(state, id);
    if (e.item !== undefined) out.push(e as ItemEntity);
  }
  return out;
}

/** The items lying at `pos` on `floorId`, bottom first (the last one is on top). */
export function itemsAt(state: RunState, floorId: FloorId, pos: Pos): ItemEntity[] {
  return floorItems(state, floorId).filter((e) => e.pos.x === pos.x && e.pos.y === pos.y);
}

/**
 * Puts `item` on the floor at `pos`, topping up a matching stack lying there first (`canStack`)
 * and adding new item entities for the rest. Doesn't update the party's memory (`rememberTile`).
 * Returns the entities that now hold it.
 */
export function placeItem(state: RunState, floorId: FloorId, pos: Pos, item: ItemInstance): ItemEntity[] {
  const size = stackSize(itemDef(item));
  const touched: ItemEntity[] = [];
  const rest = clonePlain(item);
  for (const e of itemsAt(state, floorId, pos)) {
    if (rest.qty === 0) break;
    if (!canStack(e.item, rest) || e.item.qty >= size) continue;
    const moved = Math.min(rest.qty, size - e.item.qty);
    if (isSecretConsumable(e.item) && isSecretConsumable(rest)) mergeHidden(e.item, rest, moved);
    e.item.qty += moved;
    takePart(rest, moved);
    touched.push(e);
  }
  while (rest.qty > 0) {
    const piece = takePart(rest, Math.min(rest.qty, size));
    touched.push(addEntity(state, { def: item.def, floor: floorId, pos: { x: pos.x, y: pos.y }, item: piece }) as ItemEntity);
  }
  return touched;
}

// ---------------------------------------------------------------------------------------------
// Packs

/** `entity`'s inventory, giving it an empty one first if it has none. */
export function ensureInventory(entity: Entity): InventoryPart {
  entity.inventory ??= { items: [] };
  return entity.inventory;
}

/** What `entity` carries (an empty list if it has no inventory). Don't change the result. */
export function inventoryOf(entity: Entity): readonly ItemInstance[] {
  return entity.inventory?.items ?? [];
}

/**
 * Total weight in `entity`'s pack. Worn gear (ETH-043) doesn't count: the Carry limit is for the
 * pack, so wearing armor never crowds out potions (a balance choice, see ETH-043's Log).
 */
export function carryWeight(_state: RunState, entity: Entity): number {
  let total = 0;
  for (const item of inventoryOf(entity)) total += itemWeight(item);
  return total;
}

/** How much `entity` can carry before it is overloaded: its `carry` stat. */
export function carryLimit(state: RunState, entity: Entity): number {
  return statValue(state, entity, 'carry');
}

/** True if `entity` carries more than its `carry` stat allows. */
export function isOverloaded(state: RunState, entity: Entity): boolean {
  return carryWeight(state, entity) > carryLimit(state, entity);
}

/** Adds `item` to `entity`'s pack, merging into matching stacks. */
export function addToInventory(entity: Entity, item: ItemInstance): void {
  addToStacks(ensureInventory(entity).items, item);
}

/**
 * Takes `qty` of the pack entry at `index` out of `entity`'s pack and returns them as a new
 * instance. Throws if there is no such entry or not that many.
 */
export function takeFromInventory(entity: Entity, index: number, qty: number, state?: RunState): ItemInstance {
  return takeFromList(entity.inventory?.items, index, qty, state, `Entity ${entity.id} has no pack entry ${index}`);
}

/**
 * `takeFromInventory` for any list of item stacks (a pack, the party stash, ETH-245): takes `qty` of the entry at `index`
 * and returns them as a new instance. `missing` is the error for a bad index.
 */
export function takeFromList(items: ItemInstance[] | undefined, index: number, qty: number, state: RunState | undefined, missing: string): ItemInstance {
  const entry = items?.[index];
  if (items === undefined || entry === undefined) throw new Error(missing);
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > entry.qty) throw new RangeError(`Can't take ${qty} of ${entry.qty} "${entry.def}"`);
  const taken = clonePlain(entry);
  taken.qty = qty;
  // A mixed stack of unidentified potions or scrolls: which copies come off is drawn from the loot
  // stream, so it is seeded and nobody can pick a blessed one (ETH-147).
  if (entry.mix !== undefined && qty < entry.qty) {
    if (state === undefined) throw new Error('Taking part of a mixed stack needs the run state for its seeded draw');
    const have = hiddenCounts(entry);
    const drawn = drawHidden(have, qty, new Rng(state.rng.loot));
    setHiddenCounts(taken, drawn);
    setHiddenCounts(entry, { plain: have.plain - drawn.plain, blessed: have.blessed - drawn.blessed, cursed: have.cursed - drawn.cursed });
  }
  entry.qty -= qty;
  if (entry.qty === 0) items.splice(index, 1);
  return taken;
}

/**
 * A kit main-hand weapon carried as the spare of the other kind (ETH-208): the sling beside a worn
 * staff, the staff beside a worn sling. Never dropped, so a Range pick change can always swap to it.
 * A kit weapon replaced by one of its own kind is plain baggage again.
 */
function isSpareKitGear(entity: Entity, item: ItemInstance): boolean {
  if (item.kit !== true || !gearSlots(itemDef(item)).includes('mainHand')) return false;
  const worn = entity.inventory?.equipped?.mainHand;
  return worn !== undefined && weaponKindOf(worn) !== weaponKindOf(item);
}

/** True if `item`, carried by `entity`, can be dropped to lighten the load: anything with weight but a relic, a reagent or a spare kit weapon. */
function isDroppable(entity: Entity, item: ItemInstance): boolean {
  const def = itemDef(item);
  return def.weight > 0 && def.category !== 'relic' && def.category !== 'reagent' && !isSpareKitGear(entity, item);
}

/** The pack entries that can be dropped (`isDroppable`), as indices into the pack. */
export function droppableIndices(entity: Entity): number[] {
  const out: number[] = [];
  inventoryOf(entity).forEach((item, i) => {
    if (isDroppable(entity, item)) out.push(i);
  });
  return out;
}

/** One pack entry as the drop planner sees it. */
interface DropCandidate {
  value: number;
  /** Weight of one; 0 for an entry that is never dropped. */
  weight: number;
  qty: number;
  /** The player's gear order marks it `keep` (ETH-215): it goes only when shedding everything else would not be enough, and lighter things may then stay. */
  kept?: true;
  /** A known bargain this wearer wouldn't put on goes before eligible gear and supplies. */
  unsuitableBargain?: true;
}

/** Units of one entry (by index into the candidates) that have to go. */
interface Surplus {
  index: number;
  qty: number;
}

/**
 * The one drop planner (ETH-362): what has to go for `weight` to come within `limit`, in the order it goes.
 *
 * 1. Take droppable units by value per weight, lowest first, the latest entry on a tie and `keep` entries after all
 *    others, until the load fits (or nothing is left).
 * 2. Go back through them in exactly the reverse order and give back every unit that still fits.
 *
 * The result is minimal (giving any one unit back would not fit), and dropping its first stack then planning again
 * gives the rest of it. `fits` is false if even dropping everything droppable is not enough.
 */
function planSurplus(entries: readonly DropCandidate[], weight: number, limit: number): { drops: Surplus[]; fits: boolean } {
  let excess = weight - limit;
  if (excess <= 0) return { drops: [], fits: true };
  const order: number[] = [];
  entries.forEach((e, i) => {
    if (e.weight > 0 && e.qty > 0) order.push(i);
  });
  // Ratios are compared by cross-multiplying, so equal ones tie exactly.
  order.sort((i, j) => {
    const a = entries[i] as DropCandidate;
    const b = entries[j] as DropCandidate;
    return Number(a.kept === true) - Number(b.kept === true) || Number(b.unsuitableBargain === true) - Number(a.unsuitableBargain === true) || a.value * b.weight - b.value * a.weight || j - i;
  });
  const taken: Surplus[] = [];
  for (const index of order) {
    if (excess <= 0) break;
    const e = entries[index] as DropCandidate;
    const qty = Math.min(e.qty, Math.ceil(excess / e.weight));
    excess -= qty * e.weight;
    taken.push({ index, qty });
  }
  if (excess > 0) return { drops: taken, fits: false };
  let slack = -excess;
  for (let k = taken.length - 1; k >= 0; k--) {
    const t = taken[k] as Surplus;
    const each = (entries[t.index] as DropCandidate).weight;
    const back = Math.min(t.qty, Math.floor(slack / each));
    t.qty -= back;
    slack -= back * each;
  }
  return { drops: taken.filter((t) => t.qty > 0), fits: true };
}

function candidate(state: RunState, entity: Entity, item: ItemInstance): DropCandidate {
  return {
    value: unitValue(state, item),
    weight: isDroppable(entity, item) ? itemDef(item).weight : 0,
    qty: item.qty,
    ...(item.chosen === 'keep' ? { kept: true as const } : {}),
    ...(knownCursedBargain(state, item) !== undefined && evaluateUpgrade(state, entity, item).slot === null ? { unsuitableBargain: true as const } : {}),
  };
}

/**
 * What an overloaded `entity` sheds next (`planSurplus`): the pack entry and how many of it. The drop, salvage,
 * stash and hand-over rules all use it. `null` when the pack is within Carry, or nothing in it can be dropped.
 */
export function nextSurplus(state: RunState, entity: Entity): { index: number; qty: number } | null {
  const weight = carryWeight(state, entity);
  const limit = carryLimit(state, entity);
  if (weight <= limit) return null;
  return planSurplus(inventoryOf(entity).map((item) => candidate(state, entity, item)), weight, limit).drops[0] ?? null;
}

/**
 * Whether `actor` wants `item` in its pack (CLAUDE.md §5.3): never junk or corpses; always gold
 * (it goes to the purse) and relics; anything else only if all of it would stay once the actor had
 * shed its surplus (`planSurplus`, with `item` as the latest entry) and the rest would fit. So an
 * adventurer never picks up what it would drop straight away, nor takes back what it just dropped.
 * A clear upgrade the overloaded equip rule would put on (`equipSlotOf` with no swaps) is always
 * wanted: it goes on at once and worn gear doesn't count against Carry. A change of weapon kind for
 * the Range pick is not put on while overloaded, so it is judged by the planner like anything else.
 * When it is taken up later, the weapon it replaces changes the load, so something shed for it may then fit again.
 */
export function wantsItem(state: RunState, actor: Entity, item: ItemInstance): boolean {
  const def = itemDef(item);
  if (isJunk(def)) return false;
  const curse = isKnownCursed(state, item);
  const upgrade = curse && knownCursedBargain(state, item) !== undefined ? evaluateUpgrade(state, actor, item) : undefined;
  if (curse && (upgrade === undefined || upgrade.slot === null)) return false;
  if (def.category === 'gold' || def.category === 'relic') return true;
  if (def.category === 'reagent' && !partyHasReagentAbility(state)) return false;
  const limit = carryLimit(state, actor);
  const weight = carryWeight(state, actor) + itemWeight(item);
  if (weight <= limit) return true;
  if (equipSlotOf(upgrade ?? evaluateUpgrade(state, actor, item), false) !== null) return true;
  const entries = [...inventoryOf(actor), item].map((i) => candidate(state, actor, i));
  const { drops, fits } = planSurplus(entries, weight, limit);
  return fits && !drops.some((d) => d.index === entries.length - 1);
}

// ---------------------------------------------------------------------------------------------
// The party's memory of items

/** A per-tile record re-keyed for a floor that grew from `oldWidth` to `width` (ETH-302). */
export function rekeyTiles<T>(record: Readonly<Record<number, T>>, oldWidth: number, width: number): Record<number, T> {
  const out: Record<number, T> = {};
  for (const [key, value] of Object.entries(record)) {
    const i = Number(key);
    out[Math.floor(i / oldWidth) * width + (i % oldWidth)] = value as T;
  }
  return out;
}

/** Moves the party's remembered items on `floorId` to their tiles' new indices (ETH-302). */
export function rekeyKnownItems(state: RunState, floorId: FloorId, oldWidth: number, width: number): void {
  const known = state.domains.items.known;
  if (known[floorId] !== undefined) known[floorId] = rekeyTiles(known[floorId], oldWidth, width);
}

/** The items the party remembers on `floorId`, by tile index. Don't change the result. */
export function knownItems(state: RunState, floorId: FloorId): Readonly<Record<number, readonly KnownItem[]>> {
  return state.domains.items.known[floorId] ?? {};
}

export function knownList(state: RunState, e: ItemEntity): KnownItem {
  const item = e.item;
  const known = isItemIdentified(state, item);
  return {
    def: item.def,
    qty: item.qty,
    ...(item.identified === false ? { unidentified: true as const } : {}),
    ...(known && item.blessing === 'cursed' ? { cursed: true as const } : {}),
    ...(known && item.blessing === 'blessed' ? { blessed: true as const } : {}),
    ...(known && item.enchant !== undefined ? { enchant: item.enchant } : {}),
    ...(known && item.enchantments !== undefined ? { enchantments: clonePlain(item.enchantments) } : {}),
    ...(known && item.affixes !== undefined ? { affixes: clonePlain(item.affixes) } : {}),
    ...(known && item.artifact !== undefined ? { artifact: item.artifact } : {}),
  };
}

/** The item the AI weighs for a remembered one (`wantsItem`): the same fields the real item would show, as copies. */
export function knownAsItem(k: KnownItem): ItemInstance {
  return {
    def: k.def,
    qty: k.qty,
    ...(k.unidentified ? { identified: false as const } : {}),
    ...(k.cursed ? { blessing: 'cursed' as const } : k.blessed ? { blessing: 'blessed' as const } : {}),
    ...(k.enchant !== undefined ? { enchant: k.enchant } : {}),
    ...(k.enchantments !== undefined ? { enchantments: clonePlain(k.enchantments) } : {}),
    ...(k.affixes !== undefined ? { affixes: clonePlain(k.affixes) } : {}),
    ...(k.artifact !== undefined ? { artifact: k.artifact } : {}),
  };
}

/**
 * Sets the party's memory of tile `pos` on `floorId` to what lies there now. For actions that
 * change a tile the actor stands on (pickup, drop): the actor sees its own tile.
 */
export function rememberTile(state: RunState, floorId: FloorId, pos: Pos): void {
  const i = pos.y * getFloor(state, floorId).terrain.width + pos.x;
  const here = itemsAt(state, floorId, pos).map((e) => knownList(state, e));
  const known = state.domains.items.known;
  if (here.length > 0) {
    known[floorId] ??= {};
    known[floorId][i] = here;
  } else if (known[floorId] !== undefined) {
    Reflect.deleteProperty(known[floorId], i);
  }
}

/**
 * Records the items `actor` (a party member) can see now in the party's memory of its floor, and
 * forgets remembered items on tiles in view that are gone. Emits `itemSighted` for each item
 * newly seen on a tile. Cheap when the floor has no items and none are remembered.
 */
export function noticeItems(state: RunState, actor: ActorEntity, emit: Emit): void {
  const floorId = actor.floor;
  const items = floorItems(state, floorId);
  const known = state.domains.items.known;
  const remembered = known[floorId];
  if (items.length === 0 && (remembered === undefined || Object.keys(remembered).length === 0)) return;

  const { width, height } = getFloor(state, floorId).terrain;
  const inView = new Grid(width, height, 'u8');
  for (const p of fieldOfView(state, actor)) inView.cells[p.y * width + p.x] = 1;

  const now = new Map<number, KnownItem[]>();
  for (const e of items) {
    const i = e.pos.y * width + e.pos.x;
    if (inView.cells[i] !== 1) continue;
    const list = now.get(i);
    if (list === undefined) now.set(i, [knownList(state, e)]);
    else list.push(knownList(state, e));
  }
  if (remembered !== undefined) {
    for (const key of Object.keys(remembered)) {
      const i = Number(key);
      if (inView.cells[i] === 1 && !now.has(i)) Reflect.deleteProperty(remembered, i);
    }
  }
  if (now.size === 0) return;
  const memory = (known[floorId] ??= {});
  for (const [i, list] of [...now].sort((a, b) => a[0] - b[0])) {
    const before = new Set((memory[i] ?? []).map((k) => k.def));
    const pos = { x: i % width, y: Math.floor(i / width) };
    // The party's first sight of the items on a cache tile is its sight of the cache (ETH-045).
    if (memory[i] === undefined && hasClosedCacheAt(state, floorId, pos)) emit({ type: 'cacheSighted', actor: actor.id, floor: floorId, pos });
    for (const k of list) {
      if (before.has(k.def)) continue;
      before.add(k.def);
      const typeUnknown = k.unidentified === true && !isTypeIdentified(state, k.def);
      emit({
        type: 'itemSighted',
        actor: actor.id,
        item: k.def,
        ...(typeUnknown ? { name: appearanceName(state.seed, k.def), identified: false as const } : {}),
        qty: k.qty,
        floor: floorId,
        pos: { x: i % width, y: Math.floor(i / width) },
      });
    }
    memory[i] = list;
  }
}

/**
 * A structural fingerprint of `item` (ETH-215): every property but the player's own `chosen` mark, with keys in a fixed
 * order, so a gear order can find the exact instance the player picked even after the pack shifted. It lives only in the
 * run state (`AiPart.order`) and is never put in an event or a snapshot, since it spells out hidden properties.
 * `withQty: false` leaves the stack size out, so a Use order (ETH-244) still finds its stack when one is used or another merges in.
 */
export function instanceFingerprint(item: ItemInstance, withQty = true): string {
  const sorted = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(sorted) : typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v;
  const rest: Partial<ItemInstance> = { ...item };
  delete rest.chosen;
  if (!withQty) delete rest.qty;
  return JSON.stringify(sorted(rest));
}
