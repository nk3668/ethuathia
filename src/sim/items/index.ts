/**
 * The items domain: items on the floor, inventory, the party's gold, and later equipment,
 * enchantment and identification. Built by ETH-061 (items and inventory), ETH-043 (equipment) and
 * ETH-044 (enchantment and identification).
 *
 * - `instance.ts`: `ItemInstance`, the plain-data item, and stacking.
 * - `properties.ts`: item properties (ETH-118), the per-instance fields and their kinds.
 * - `scaling.ts`: weapon scaling (ETH-082), the derived property that swaps a weapon's attribute into damage.
 * - `name.ts`: `itemName`, an item's display name with its properties' parts.
 * - `value.ts`: `itemValue` / `unitValue`, the one scoring function, extended by `ITEM_VALUE_HOOKS`.
 * - `inventory.ts`: floor items, packs, `carryWeight`, `wantsItem` and the party's item memory.
 * - `equipment.ts`: worn gear (ETH-043), slots and its bundle source.
 * - `gearVerdict.ts`: comparing and weighing gear, and its stat text.
 * - `gearUpgrade.ts`: what the AI would put on, and why it holds gear back.
 * - `actions.ts`: `pickup`, `drop`, `use`, `equip`, `unequip`.
 * - `loot.ts`: the `gen.loot` generation step.
 * - `rules.ts`: the conditions, rule actions and baseline rules.
 * - Here: events, state and snapshot slices, the carry provider, invariants and discoveries.
 *
 * Never import `domains.ts` or `index.ts` from this folder.
 */
import { Grid } from '../../core';
import type { Pos } from '../../core';
import { AFFIXES, ARTIFACTS, ENCHANTMENTS, FEATURE_CACHE, gearSlots, isEquipSlot, isThrown, isTwoHanded, isUsable, ITEMS } from '../../content';
import type { EquipSlot, StartEnchantPiece, StartKnownCategory } from '../../content';
import type { CommandRecord } from '../commands';
import type { RunTracker, SimDomain, SnapshotCtx, TurnCtx } from '../domain';
import type { Emit } from '../events';
import { getFloor } from '../entities';
import { registerInvariant } from '../invariants';
import { defineChronicleKind, momentAt } from '../run/chronicle';
import type { ChronicleRules } from '../run/chronicle';
import { partyVisible } from '../perception';
import type { ActorEntity, Entity, EntityId, RunConfig, RunState } from '../state';
import { ITEMS_ACTIONS } from './actions';
import type { CoreItemsRequest } from './actions';
import { STASH_ACTIONS } from './stashActions';
import type { StashActionRequest } from './stashActions';
import { STASH_RULE_ACTIONS } from './stashRules';
import { stashView } from './stashView';
import type { StashView } from './stashView';
import { CURSED_GEAR_TRACKER, lockedReason } from './cursedGear';
import { ITEMS_EFFECT_HANDLERS } from './effects';
import { isCursed, itemStateNote } from './enchant';
import { equippedIn, SOURCE_EQUIPPED, wornItems } from './equipment';
import { heldUpgradeNotes, weaponPickNote } from './gearUpgrade';
import { gearCompareSummary } from './gearCompare';
import type { GearCompareKind } from './gearCompare';
import {
  appearanceName,
  IDENTIFIED_TRACKER,
  IDENTIFIED_TRACKER_ID,
  isInstanceTypeKnown,
  isItemIdentified,
  isTypeIdentified,
} from './identify';
import type { IdentifiedTrackerState } from './identify';
import { instanceProblem, itemDef, itemWeight } from './instance';
import type { StartStock } from './kit';
import { itemName, theName } from './name';
import { SALVAGE_TRACKER, SALVAGE_TRACKER_ID } from './salvage';
import type { SalvageTrackerState } from './salvage';
import { propertyProblems } from './properties';
import { itemQuality } from './quality';
import type { ItemQuality } from './quality';
import { weaponScalingText } from './scaling';
import { trainingText } from './training';
import type { InventoryPart, ItemInstance } from './instance';
import { carryLimit, carryWeight, floorItems, instanceFingerprint, inventoryOf, noticeItems } from './inventory';
import { mealNotesField } from './mealNotes';
import type { KnownItems } from './inventory';
import { penalizeCacheRooms } from '../ai/cacheAvoid';
import { GEN_CACHES } from './caches';
import { GEN_NICHES } from './niches';
import { GEN_LOOT } from './loot';
import { REAGENT_PLAN_HOOK } from './reagentDrop';
import { ITEMS_CONDITIONS, ITEMS_RULE_ACTIONS } from './rules';
import { FOOD_CONDITIONS, FOOD_RULE_ACTIONS } from './foodRules';
import { queuedGiveText } from '../ai/giveOrder';
import { isStashOrder, stashOrderText } from '../ai/stashOrder';
import { throwOrderText } from '../ai/throwOrder';
import { handoverCap, HANDOVER_RULE_ACTIONS, isHandable, shareView } from './handover';
import { depositReason, stashShare } from './stash';
import type { ShareView } from './handover';
import { ITEMS_HABIT_CONDITIONS, ITEMS_HABIT_RULE_ACTIONS } from './habitRules';
import { knownUseBlockedReason } from './restrictions';
import { itemValue } from './value';

export * from './instance';
export * from './identify';
export * from './mix';
export * from './enchant';
export * from './properties';
export * from './reagentDrop';
export * from './crate';
export * from './kit';
export * from './sale';
export * from './salvage';
export * from './handover';
export * from './stash';
export * from './stashActions';
export * from './stashPass';
export * from './stashRules';
export * from './stashView';
export * from './scaling';
export * from './quality';
export * from './training';
export * from './name';
export * from './equipment';
// Named, so `legendaryEffects` (shared with `gearUpgrade.ts`) stays inside the domain.
export { bundleStatsText, compareGear, compareTotals, gearBeats, gearStatsText, gearVerdict, modifierText, statTotals, weighGear } from './gearVerdict';
export type { GearComparison } from './gearVerdict';
export * from './gearUpgrade';
export * from './gearCompare';
export * from './value';
export * from './inventory';
export * from './effects';
export * from './actions';
export * from './loot';
export * from './affixes';
export * from './artifact';
export * from './caches';
export * from './hiddenValue';
export * from './identifyTargets';
export * from './cursedGear';
export * from './restrictions';
export * from './rules';
export type { ItemsEvent } from './events';
import type { ItemsEvent } from './events';

/** A picked-up item worth at least this much is a highlight. */
export const NOTABLE_ITEM_VALUE = 50;

/** The commands this domain accepts. */
export type ItemsCommand = never;

/** This domain's slice of the run state, at `state.domains.items`. Plain data. */
export interface ItemsState {
  /** The party's gold this run, for merchants (ETH-049). */
  gold: number;
  /** The items the party remembers seeing, per floor and tile. */
  known: KnownItems;
  /** Item def ids whose true identity has been learned this run (potions, scrolls, jewelry; ETH-044). Sorted, unique. */
  identifiedTypes: string[];
  /** The reasons last announced (`gearHeld`) for each party member's held-back gear, joined, so they are said once (ETH-142). */
  heldNotes: Record<EntityId, string>;
  /** The party stash (ETH-245): present only when the run has the node. Gear and potions the party shares, outside every pack. */
  stash?: ItemInstance[];
}

/** Every item request this domain defines. */
export type ItemsRequest = CoreItemsRequest | StashActionRequest;

/** One carried item, for the UI. */
export interface ItemView {
  def: string;
  /** `itemName` as the member sees it: the def's name (or generic appearance) with visible properties' parts (ETH-118, ETH-044). */
  name: string;
  qty: number;
  /** Weight of the whole stack. */
  weight: number;
  /** `itemValue` of the whole stack. */
  value: number;
  usable: boolean;
  /** Present when the item is a flask meant to be thrown at an enemy (ETH-206). */
  throwable?: true;
  /** Present when the pack `Use` action is known to be barred for this adventurer (ETH-179). */
  unusableReason?: string;
  /** For a weapon, how its attribute changes this member's damage (`weaponScalingText`, ETH-082); absent when it changes nothing. */
  scaling?: string;
  /** For gear with a family, how well this member is trained with it (`trainingText`, ETH-035); absent for helms, boots and jewelry. */
  training?: string;
  /** Present when this item's hidden properties are not yet known (ETH-044). */
  unidentified?: true;
  /** Present when this item's base type is still unknown (potions/scrolls/jewelry; ETH-044). */
  typeUnknown?: true;
  /** Tooltip note explaining this item's enchantment, blessing/curse or unidentified state (ETH-044). */
  stateNote?: string;
  /** Derived visible quality tier for gear (ETH-384); absent for non-gear. */
  quality?: ItemQuality;
  /** Visible upgrade/downgrade verdict against currently worn gear in the target slot (ETH-384). */
  compare?: GearCompareKind;
  /** Plain-English stat-delta note against currently worn gear in the target slot (ETH-384). */
  compareNote?: string;
  /** The player's gear order for this pack item (ETH-215): kept out of the AI's hands (`keep`) or only until something strictly better turns up (`free`). */
  chosen?: 'keep' | 'free';
  /** How this weapon sits with the member's Range pick, for the Equip tooltip (ETH-208, ETH-215); absent when it agrees. */
  pickNote?: string;
  /** The item can be handed to an ally (ETH-216): gear or a potion, with the Bucket Brigade. */
  handable?: true;
  /** Why the Stash button is off for this item right now (ETH-245); absent when it can go in the stash. Present on every item when the run has the stash. */
  stashReason?: string;
}

/** One worn item, for the UI (ETH-043). */
export interface WornView {
  slot: EquipSlot;
  def: string;
  /** `itemName` as the wearer sees it (ETH-118). */
  name: string;
  weight: number;
  value: number;
  /** For a weapon, how its attribute changes the wearer's damage (`weaponScalingText`, ETH-082); absent when it changes nothing. */
  scaling?: string;
  /** How well the wearer is trained with it (`trainingText`, ETH-035); absent for gear with no family. */
  training?: string;
  /** Present when the worn item is cursed and cannot be unequipped until uncursed (ETH-044). */
  cursed?: true;
  /** Why the slot is locked, when it is (ETH-142). */
  locked?: string;
  /** Tooltip note explaining this item's enchantment or blessing/curse state (ETH-044). */
  stateNote?: string;
  /** Derived visible quality tier for gear (ETH-384). */
  quality?: ItemQuality;
  /** The player's gear order for this worn item (ETH-215): the AI doesn't replace it (`keep`) or only with something strictly better (`free`). */
  chosen?: 'keep' | 'free';
}

/** A party member's pack and worn gear, for the UI. */
export interface InventoryView {
  items: ItemView[];
  /** What it wears, in `EQUIP_SLOTS` order. */
  equipped: WornView[];
  /** Weight in the pack (worn gear doesn't count) and the `carry` stat. */
  weight: number;
  carry: number;
  /** The pending gear order in words, e.g. "put on the Riveted mail" (ETH-215); absent when there is none. */
  order?: string;
  /** Handing items over (ETH-216): who can take an item and what is queued. Absent without the Bucket Brigade. */
  share?: ShareView;
  /** The party stash (ETH-245), with what this member can do with each entry. Absent without the Quartermaster's Cache. */
  stash?: StashView;
}

/** An item on the shown floor as the party knows it. */
export interface FloorItemView {
  pos: Pos;
  def: string;
  qty: number;
  /** In view now; otherwise remembered and maybe gone. */
  visible: boolean;
  /** Display name when it differs from the def's (an unidentified appearance or identified enchanted item, ETH-044). */
  name?: string;
  /** Present when the item's base type is unknown, so map hover won't spoil the Codex card (ETH-044). */
  typeUnknown?: true;
}

/** This domain's slice of the snapshot, at `snapshot.domains.items`. Plain data. */
export interface ItemsSnapshot {
  gold: number;
  /** Each party member's pack, keyed by entity id. */
  members: Record<EntityId, InventoryView>;
  /** Items on the shown floor: in view now, or remembered; in tile order, bottom first on a tile. */
  floor: FloorItemView[];
  /** Under the Ravenous Omen (ETH-053), a line per food def saying what it gives in this run; absent otherwise. */
  mealNotes?: Record<string, string>;
}

/** Optional parts this domain adds to `Entity`. */
export interface ItemsParts {
  /** An item lying on the floor. The entity's `def` is the item's def id. */
  item?: ItemInstance;
  /** What an actor carries. */
  inventory?: InventoryPart;
}

/** Fields this domain adds to `RunConfig`. */
export interface ItemsConfig {
  /** Item kinds the party knows from the first turn (Smithy `know` perks, ETH-159). Leave out for none. */
  startKnown?: StartKnownCategory[];
  /**
   * Ranks of Prospector's Eye (ETH-190): floor gear is likelier to be magical (`lootMagic.ts`).
   * A whole number up to `MAX_LOOT_MAGIC`; left out changes nothing.
   */
  lootMagic?: number;
  /**
   * Legendary effects are in play (ETH-351): the unique effects of `ArtifactDef.legendary`, and the artifacts that exist
   * only for one. Prepare always sets it; a run saved before has none.
   */
  legendaries?: true;
  /** Kit pieces worn at +1 (Smithy `enchant` perks, ETH-159). Leave out for none. */
  kitEnchant?: StartEnchantPiece[];
  /** Kit pieces swapped for the class's own Tier-1 item (Smithy `tier` perks, ETH-188). Leave out for none. */
  kitTier?: StartEnchantPiece[];
  /** Every adventurer also wears their class's trinket as kit (Smithy `trinket` perk, ETH-188). Leave out for none. */
  trinket?: true;
  /** Forge Stamps are in play: each adventurer's `AdventurerConfig.stamp` is worked into their kit (Smithy `stamps` perk, ETH-188). Leave out for none. */
  stamps?: true;
  /** Field Salvage Kit is on: an overloaded adventurer breaks plain identified gear into scrap instead of dropping it (Smithy opt-in `salvage` perk, ETH-188). Leave out for off. */
  salvage?: true;
  /** Bucket Brigade (the Smithy `handover` perk, ETH-216): items move between packs. The number is how many items each adventurer may take per floor-change swap. Leave out for off. */
  handover?: number;
  /** The Quartermaster's Cache (the Smithy `stash` perk, ETH-245): a party stash holding this share of the living party's pooled carry limit (1 is a full shared pack). Leave out for off. */
  stash?: number;
  /** Extra starting items, never sold: carried by the first party member, or by every member when `each` (Smithy `stock` perks, ETH-159, and the Guild Hall's Medic's Satchel, ETH-132). Leave out for none. */
  startStock?: StartStock[];
  /** Town-bought supplies packed for this run (ETH-173): issued to a caster who needs them (else the first member), unused ones return to town on exit. */
  townSupplies?: StartStock[];
  /** Remaining pantry room per `TOWN_SUPPLIES` item id at run start (ETH-173): how many dungeon-found copies can still bank before overflowing into Trophies. */
  supplyRoom?: Record<string, number>;
  /** The first party member carries one unidentified item rolled from the crate table, never sold (the Mystery Crate, ETH-187). Leave out for none. */
  startCrate?: true;
  /** Percent added to the Trophies the party's gold and carried items convert to on exit (`tradeBonus`, ETH-159). Leave out for none. */
  tradeBonus?: number;
}

/** This domain's row in `DomainTypes` (`src/sim/domain.ts`). */
export interface ItemsTypes {
  event: ItemsEvent;
  request: ItemsRequest;
  command: ItemsCommand;
  state: ItemsState;
  snapshot: ItemsSnapshot;
}

export const ITEMS_COMMANDS: CommandRecord<ItemsCommand> = {};

/** The state slice for a new run: an empty purse, no items seen, and no types identified yet. */
export function initItems(config: RunConfig): ItemsState {
  return { gold: 0, known: {}, identifiedTypes: [], heldNotes: {}, ...(typeof config.stash === 'number' && config.stash > 0 ? { stash: [] } : {}) };
}

/** `{ scaling }` for a view, when the weapon's attribute changes `member`'s damage (ETH-082). */
function scalingField(member: Entity, item: ItemInstance): { scaling?: string } {
  const text = weaponScalingText(member, item);
  return text === null ? {} : { scaling: text };
}

/** `{ training }` for a view, when the gear has a family (ETH-035). */
function trainingField(member: Entity, item: ItemInstance): { training?: string } {
  const text = trainingText(member, item);
  return text === null ? {} : { training: text };
}

/** `{ pickNote }` for a pack weapon that goes against the member's Range pick (ETH-215). */
function pickNoteField(member: Entity, item: ItemInstance): { pickNote?: string } {
  const note = weaponPickNote(member, item);
  return note === undefined ? {} : { pickNote: note };
}

/** `{ order }`: the member's pending gear order in words (ETH-215). */
function orderField(state: RunState, member: Entity): { order?: string } {
  const order = member.ai?.order;
  if (order === undefined) return {};
  if (isStashOrder(order)) return { order: stashOrderText(state, member, order) };
  if (order.kind === 'throw') return { order: throwOrderText(state, member, order) };
  if (order.kind === 'unequip') {
    const worn = equippedIn(member, order.slot);
    return { order: worn === null ? 'take off' : `take off ${theName(itemName(state, worn, member))}` };
  }
  const entry = inventoryOf(member).find((i) => instanceFingerprint(i, order.kind !== 'use') === order.fingerprint);
  if (order.kind === 'use') return { order: entry === undefined ? 'use an item' : `use ${theName(itemName(state, entry, member))}` };
  return { order: entry === undefined ? 'put on gear' : `put on ${theName(itemName(state, entry, member))}` };
}

/** `{ stash }`: the party stash as `member` can use it (ETH-245). */
function stashField(state: RunState, member: Entity): { stash?: StashView } {
  const view = stashView(state, member);
  return view === null ? {} : { stash: view };
}

/** `{ stashReason }`: why `item` can't go in the stash now (ETH-245); only with the node, and absent when it can. */
function stashReasonField(state: RunState, member: Entity, item: ItemInstance, index: number): { stashReason?: string } {
  if (stashShare(state) === null) return {};
  const reason = depositReason(state, member, index, item.qty);
  return reason === null ? {} : { stashReason: reason };
}

/** `{ share }`: what the pack view shows about handing items over (ETH-216). */
function shareField(state: RunState, member: Entity): { share?: ShareView } {
  const share = shareView(state, member, (give) => queuedGiveText(state, member, give));
  return share === null ? {} : { share };
}

/** The snapshot slice. Shares nothing with the state. */
export function itemsSnapshot({ state, floor }: SnapshotCtx): ItemsSnapshot {
  const members: Record<EntityId, InventoryView> = {};
  for (const id of state.party) {
    const e = state.entities[id];
    if (e?.actor === undefined) continue;
    members[id] = {
      items: inventoryOf(e).map((item, i) => {
        const typeKnown = isInstanceTypeKnown(state, item);
        const identified = isItemIdentified(state, item);
        const note = itemStateNote(state, item, e);
        const quality = itemQuality(state, item);
        const cmp = gearCompareSummary(state, e, item);
        const unusableReason = knownUseBlockedReason(state, e, item);
        return {
          def: item.def,
          name: itemName(state, item, e),
          qty: item.qty,
          weight: itemWeight(item),
          value: itemValue(state, item),
          // A thrown item is not "used" (the `use` action refuses it), so a possessed player gets no Use button for it.
          usable: isUsable(itemDef(item)) && !isThrown(itemDef(item)),
          ...(isThrown(itemDef(item)) ? { throwable: true as const } : {}),
          ...(unusableReason === null ? {} : { unusableReason }),
          ...scalingField(e, item),
          ...trainingField(e, item),
          ...(identified ? {} : { unidentified: true as const }),
          ...(typeKnown ? {} : { typeUnknown: true as const }),
          ...(note === null ? {} : { stateNote: note }),
          ...(quality === undefined ? {} : { quality }),
          ...(cmp === null ? {} : { compare: cmp.kind, compareNote: cmp.note }),
          ...(item.chosen === undefined ? {} : { chosen: item.chosen }),
          ...pickNoteField(e, item),
          ...(handoverCap(state) !== null && isHandable(item) ? { handable: true as const } : {}),
          ...stashReasonField(state, e, item, i),
        };
      }),
      equipped: wornItems(e).map(({ slot, item }) => {
        const note = itemStateNote(state, item, e);
        const quality = itemQuality(state, item);
        return {
          slot,
          def: item.def,
          name: itemName(state, item, e),
          weight: itemWeight(item),
          value: itemValue(state, item),
          ...scalingField(e, item),
          ...trainingField(e, item),
          ...(isCursed(item) ? { cursed: true as const } : {}),
          ...(isCursed(item) ? { locked: lockedReason(state, e, slot) as string } : {}),
          ...(note === null ? {} : { stateNote: note }),
          ...(quality === undefined ? {} : { quality }),
          ...(item.chosen === undefined ? {} : { chosen: item.chosen }),
        };
      }),
      weight: carryWeight(state, e),
      carry: carryLimit(state, e),
      ...orderField(state, e),
      ...shareField(state, e),
      ...stashField(state, e),
    };
  }

  const { width } = getFloor(state, floor).terrain;
  const visible = partyVisible(state, floor);
  const viewer = state.party.map((id) => state.entities[id]).find((e) => e !== undefined);
  const views: { i: number; view: FloorItemView }[] = [];
  for (const [key, list] of Object.entries(state.domains.items.known[floor] ?? {})) {
    const i = Number(key);
    if (visible.cells[i] === 1) continue;
    for (const k of list) {
      const typeUnknown = k.unidentified === true && !isTypeIdentified(state, k.def);
      const name = typeUnknown ? appearanceName(state.seed, k.def) : undefined;
      views.push({
        i,
        view: {
          pos: { x: i % width, y: Math.floor(i / width) },
          def: k.def,
          qty: k.qty,
          visible: false,
          ...(name === undefined ? {} : { name }),
          ...(typeUnknown ? { typeUnknown: true as const } : {}),
        },
      });
    }
  }
  for (const e of floorItems(state, floor)) {
    const i = e.pos.y * width + e.pos.x;
    if (visible.cells[i] !== 1) continue;
    const typeUnknown = !isInstanceTypeKnown(state, e.item);
    const shown = viewer === undefined ? itemDef(e.item).name : itemName(state, e.item, viewer);
    const name = shown === itemDef(e.item).name ? undefined : shown;
    views.push({
      i,
      view: {
        pos: { x: e.pos.x, y: e.pos.y },
        def: e.item.def,
        qty: e.item.qty,
        visible: true,
        ...(name === undefined ? {} : { name }),
        ...(typeUnknown ? { typeUnknown: true as const } : {}),
      },
    });
  }
  // A stable sort keeps each tile's items bottom first.
  views.sort((a, b) => a.i - b.i);
  return { gold: state.domains.items.gold, members, floor: views.map((v) => v.view), ...mealNotesField(state) };
}

/** Turn start: a party member notes the items it can see, before it decides. */
function itemsTurnStart({ state, actor, emit }: TurnCtx): void {
  if (!state.party.includes(actor.id)) return;
  noticeItems(state, actor, emit);
  announceHeldGear(state, actor, emit);
}

/**
 * Says once why the baseline is holding back gear that looks like an upgrade, and again only when
 * the reasons change (ETH-142). It is its own event, not a note on whichever rule fires next, so
 * an unrelated decision's trace carries no gear text.
 */
function announceHeldGear(state: RunState, actor: ActorEntity, emit: Emit): void {
  const held = state.domains.items.heldNotes;
  const notes = inventoryOf(actor).length === 0 ? '' : heldUpgradeNotes(state, actor).join('; ');
  if (notes === (held[actor.id] ?? '')) return;
  if (notes === '') Reflect.deleteProperty(held, actor.id);
  else held[actor.id] = notes;
  if (notes !== '') emit({ type: 'gearHeld', actor: actor.id, note: notes, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
}

// ---------------------------------------------------------------------------------------------
// Invariants (docs/ARCHITECTURE.md §11.1)

/** Floor items and packs hold valid instances; floor items are nothing else; gold never sits in a pack. */
registerInvariant('items.parts', (state) => {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    if (e.item !== undefined) {
      const problem = instanceProblem(e.item);
      if (problem !== null) problems.push(`floor item ${e.id}: ${problem}`);
      if (e.def !== e.item.def) problems.push(`floor item ${e.id} has def "${e.def}" but holds "${e.item.def}"`);
      if (e.actor !== undefined || e.feature !== undefined || e.inventory !== undefined) problems.push(`floor item ${e.id} has other parts`);
      const floor = state.floors[e.floor];
      if (floor !== undefined && Grid.wrap(floor.terrain).get(e.pos.x, e.pos.y) === 0) problems.push(`floor item ${e.id} is inside a wall`);
    }
    if (e.inventory !== undefined) {
      if (e.actor === undefined) problems.push(`entity ${e.id} has a pack but is not an actor`);
      e.inventory.items.forEach((item, i) => {
        const problem = instanceProblem(item);
        if (problem !== null) problems.push(`entity ${e.id} pack entry ${i}: ${problem}`);
        else if (ITEMS.get(item.def).category === 'gold') problems.push(`entity ${e.id} carries gold in its pack`);
      });
      for (const [slot, item] of Object.entries(e.inventory.equipped ?? {})) {
        if (!isEquipSlot(slot)) problems.push(`entity ${e.id} wears something in unknown slot "${slot}"`);
        const problem = instanceProblem(item);
        if (problem !== null) problems.push(`entity ${e.id} worn in ${slot}: ${problem}`);
        else if (item.qty !== 1) problems.push(`entity ${e.id} wears ${item.qty} "${item.def}" in ${slot}`);
        else if (!(gearSlots(ITEMS.get(item.def)) as readonly string[]).includes(slot)) {
          problems.push(`entity ${e.id} wears "${item.def}" in ${slot}, not one of its slots`);
        }
      }
      const main = e.inventory.equipped?.mainHand;
      if (main !== undefined && ITEMS.has(main.def) && isTwoHanded(ITEMS.get(main.def)) && e.inventory.equipped?.offHand !== undefined) {
        problems.push(`entity ${e.id} wears "${main.def}", which takes both hands, and something in its off hand`);
      }
    }
  }
  (state.domains.items.stash ?? []).forEach((item, i) => {
    const problem = instanceProblem(item);
    if (problem !== null) problems.push(`stash entry ${i}: ${problem}`);
    else if (!isHandable(item)) problems.push(`stash entry ${i} holds ${item.def}, which can’t be stashed`);
  });
  return problems;
});

/** Every item instance (on a floor, in a pack, worn) has only known property fields, each valid for its kind (ETH-118). */
registerInvariant('items.properties', (state) => {
  const problems: string[] = [];
  const check = (where: string, item: ItemInstance) => {
    for (const p of propertyProblems(item)) problems.push(`${where}: ${p}`);
  };
  for (const e of Object.values(state.entities)) {
    if (e.item !== undefined) check(`floor item ${e.id}`, e.item);
    if (e.inventory === undefined) continue;
    e.inventory.items.forEach((item, i) => check(`entity ${e.id} pack entry ${i}`, item));
    for (const [slot, item] of Object.entries(e.inventory.equipped ?? {})) check(`entity ${e.id} worn in ${slot}`, item);
  }
  (state.domains.items.stash ?? []).forEach((item, i) => check(`stash entry ${i}`, item));
  return problems;
});

/** The purse is a whole number of 0 or more; remembered items and identified types are valid. */
registerInvariant('items.state', (state) => {
  const problems: string[] = [];
  const { gold, known, identifiedTypes } = state.domains.items;
  if (!Number.isSafeInteger(gold) || gold < 0) problems.push(`gold is ${gold}`);
  if (!Array.isArray(identifiedTypes)) {
    problems.push('identifiedTypes is not an array');
  } else {
    const seen = new Set<string>();
    for (const id of identifiedTypes) {
      if (typeof id !== 'string' || !ITEMS.has(id)) problems.push(`identifiedTypes has unknown item "${String(id)}"`);
      else if (seen.has(id)) problems.push(`identifiedTypes lists "${id}" twice`);
      seen.add(id);
    }
  }
  for (const [floorId, tiles] of Object.entries(known)) {
    const floor = state.floors[floorId];
    if (floor === undefined) {
      problems.push(`items remembered on unbuilt floor "${floorId}"`);
      continue;
    }
    const size = floor.terrain.width * floor.terrain.height;
    for (const [key, list] of Object.entries(tiles)) {
      const i = Number(key);
      if (!Number.isInteger(i) || i < 0 || i >= size) problems.push(`items remembered at tile ${key} outside "${floorId}"`);
      if (list.length === 0) problems.push(`an empty item memory at tile ${key} of "${floorId}"`);
      for (const k of list) {
        const problem = instanceProblem({ def: k.def, qty: k.qty });
        if (problem !== null) problems.push(`remembered item at tile ${key} of "${floorId}": ${problem}`);
      }
    }
  }
  return problems;
});

/** The identified-item count is a whole number of 0 or more (`track.identified`, ETH-184). */
registerInvariant('items.identified', (state) => {
  const s = state.domains.run.trackers[IDENTIFIED_TRACKER_ID] as Partial<IdentifiedTrackerState> | undefined;
  if (s === undefined) return [];
  return typeof s.count === 'number' && Number.isSafeInteger(s.count) && s.count >= 0
    ? []
    : [`the identified tracker count is ${String(s.count)}, not a whole number of 0 or more`];
});

/** Salvaged item and value totals are whole numbers of 0 or more (`track.salvage`, ETH-188). */
registerInvariant('items.salvage', (state) => {
  const s = state.domains.run.trackers[SALVAGE_TRACKER_ID] as Partial<SalvageTrackerState> | undefined;
  if (s === undefined) return [];
  const problems: string[] = [];
  if (typeof s.items !== 'number' || !Number.isSafeInteger(s.items) || s.items < 0) {
    problems.push(`salvage tracker items is ${String(s.items)}, not a whole number of 0 or more`);
  }
  if (typeof s.value !== 'number' || !Number.isSafeInteger(s.value) || s.value < 0) {
    problems.push(`salvage tracker value is ${String(s.value)}, not a whole number of 0 or more`);
  }
  if (s.items === 0 && typeof s.value === 'number' && s.value > 0) {
    problems.push(`salvage tracker has value ${s.value} with 0 items`);
  }
  return problems;
});

/** A run chronicle moment (ETH-120): a valuable find. `ids` is the item, `amount` its value. */
export const CHRONICLE_VALUABLE_FIND = defineChronicleKind({ id: 'valuableFind', priority: 40 });

/** Which of this domain's events are run chronicle moments: a known pickup worth `NOTABLE_ITEM_VALUE` or more. */
export const ITEMS_CHRONICLE: ChronicleRules = {
  pickedUp: (e) =>
    e.identified !== false && e.value >= NOTABLE_ITEM_VALUE ? momentAt(CHRONICLE_VALUABLE_FIND, e, [e.actor], [e.item], { amount: e.value }) : null,
};

/** What this domain registers with the shared code, in this order. */
export const ITEMS_DOMAIN: SimDomain<ItemsTypes> = {
  actions: { ...ITEMS_ACTIONS, ...STASH_ACTIONS },
  commands: ITEMS_COMMANDS,
  init: initItems,
  snapshot: itemsSnapshot,
  conditions: [...ITEMS_CONDITIONS, ...FOOD_CONDITIONS, ...ITEMS_HABIT_CONDITIONS],
  ruleActions: [...ITEMS_RULE_ACTIONS, ...FOOD_RULE_ACTIONS, ...ITEMS_HABIT_RULE_ACTIONS, ...HANDOVER_RULE_ACTIONS, ...STASH_RULE_ACTIONS],
  genSteps: [GEN_LOOT, GEN_CACHES, GEN_NICHES],
  pathPenalties: [penalizeCacheRooms],
  floorPlanHooks: [REAGENT_PLAN_HOOK],
  bundleSources: [SOURCE_EQUIPPED],
  effectHandlers: ITEMS_EFFECT_HANDLERS,
  trackers: [CURSED_GEAR_TRACKER as RunTracker<unknown>, IDENTIFIED_TRACKER as RunTracker<unknown>, SALVAGE_TRACKER as RunTracker<unknown>],
  turnStart: itemsTurnStart,
  discoveries: {
    itemSighted: (e) => (e.identified !== false && ITEMS.has(e.item) ? [{ id: e.item, mark: 'seen' }] : []),
    pickedUp: (e) => (e.identified !== false && ITEMS.has(e.item) ? [{ id: e.item, mark: 'seen' }] : []),
    goldPickedUp: (e) => (ITEMS.has(e.item) ? [{ id: e.item, mark: 'seen' }] : []),
    used: (e) => (ITEMS.has(e.item) ? [{ id: e.item, mark: 'used' }] : []),
    equipped: (e) => [
      ...(ITEMS.has(e.item) ? [{ id: e.item, mark: 'used' as const }] : []),
      ...(e.enchantments ?? []).filter((id) => ENCHANTMENTS.has(id)).map((id) => ({ id, mark: 'used' as const })),
      ...(e.affixes ?? []).filter((id) => AFFIXES.has(id)).map((id) => ({ id, mark: 'used' as const })),
      ...(e.artifact !== undefined && ARTIFACTS.has(e.artifact) ? [{ id: e.artifact, mark: 'used' as const }] : []),
    ],
    itemIdentified: (e) => [
      ...(ITEMS.has(e.item) ? [{ id: e.item, mark: 'seen' as const }] : []),
      ...(e.enchantments ?? []).filter((id) => ENCHANTMENTS.has(id)).map((id) => ({ id, mark: 'seen' as const })),
      ...(e.affixes ?? []).filter((id) => AFFIXES.has(id)).map((id) => ({ id, mark: 'seen' as const })),
      ...(e.artifact !== undefined && ARTIFACTS.has(e.artifact) ? [{ id: e.artifact, mark: 'seen' as const }] : []),
    ],
    cacheSighted: () => [{ id: FEATURE_CACHE.id, mark: 'seen' }],
    cacheOpened: () => [{ id: FEATURE_CACHE.id, mark: 'used' }],
  },
  chronicle: ITEMS_CHRONICLE,
  chronicleKinds: [CHRONICLE_VALUABLE_FIND],
};
