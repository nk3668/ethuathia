/**
 * What the pack view shows about the party stash (ETH-245), for the selected adventurer: the room, each entry with its
 * name as that adventurer sees it, and why each button is off if it is. Present only when the run has the node.
 * Never an entry's hidden properties: names come from `itemName`, notes from `itemStateNote`, and an item of unknown
 * type is flagged so the UI shows no Codex card for it (docs/ARCHITECTURE.md §11.6).
 */
import { gearSlots, isThrown, isUsable } from '../../content';
import { queuedStashText } from '../ai/stashOrder';
import type { Entity, RunState } from '../state';
import { itemStateNote } from './enchant';
import { weaponPickNote } from './gearUpgrade';
import { gearCompareSummary } from './gearCompare';
import type { GearCompareKind } from './gearCompare';
import { stashWithdrawalCap } from './handover';
import { isInstanceTypeKnown, isItemIdentified } from './identify';
import { itemDef, itemWeight } from './instance';
import { itemName } from './name';
import { itemQuality } from './quality';
import type { ItemQuality } from './quality';
import { stashItems, stashLimit, stashShare, stashWeight, withdrawReason } from './stash';
import { equipStashReason, quaffStashReason } from './stashActions';
import { trainingText } from './training';
import { itemValue } from './value';
import type { ActorEntity } from '../state';

/** One stash entry, for the UI. */
export interface StashEntryView {
  def: string;
  /** `itemName` as the member sees it. */
  name: string;
  qty: number;
  /** Weight of the whole stack. */
  weight: number;
  /** `itemValue` of the whole stack. */
  value: number;
  /** Present when this item's hidden properties are not yet known. */
  unidentified?: true;
  /** Present when this item's base type is still unknown, so no Codex card is shown for it. */
  typeUnknown?: true;
  /** Derived visible quality tier for gear (ETH-384); absent for non-gear. */
  quality?: ItemQuality;
  /** Visible upgrade/downgrade verdict against currently worn gear in the target slot (ETH-384). */
  compare?: GearCompareKind;
  /** Plain-English stat-delta note against currently worn gear in the target slot (ETH-384). */
  compareNote?: string;
  stateNote?: string;
  /** How well this member is trained with it, for gear with a family. */
  training?: string;
  /** How this weapon sits with the member's Range pick; absent when it agrees. */
  pickNote?: string;
  /** Why this member can't take the entry into their pack now; absent when they can. */
  takeReason?: string;
  /** The entry is gear this member could wear from the stash; `equipReason` says why not now. */
  wearable?: true;
  equipReason?: string;
  /** The entry is a potion this member could drink from the stash; `quaffReason` says why not now. */
  drinkable?: true;
  quaffReason?: string;
}

/** The party stash as one member can use it. */
export interface StashView {
  /** Number of items each adventurer may receive per stairs, shared with gives. */
  cap: number;
  /** Weight held and the room (the share of the living party's pooled carry limit). */
  used: number;
  limit: number;
  items: StashEntryView[];
  /** This member's moves waiting for the next stairs, in words, in order. */
  queued: string[];
}

/** The `StashView` for `member`, or `null` without the node. */
export function stashView(state: RunState, member: Entity): StashView | null {
  if (stashShare(state) === null || member.actor === undefined) return null;
  const actor = member as ActorEntity;
  return {
    cap: stashWithdrawalCap(state),
    used: stashWeight(state),
    limit: stashLimit(state),
    items: stashItems(state).map((item, i) => {
      const def = itemDef(item);
      const note = itemStateNote(state, item, member);
      const quality = itemQuality(state, item);
      const cmp = gearCompareSummary(state, actor, item);
      const training = gearSlots(def).length > 0 ? trainingText(member, item) : null;
      const pick = weaponPickNote(member, item);
      const take = withdrawReason(state, member, i, item.qty);
      const wear = gearSlots(def).length > 0 ? equipStashReason(state, actor, i) : undefined;
      const drink = def.category === 'potion' && isUsable(def) && !isThrown(def) ? quaffStashReason(state, actor, i) : undefined;
      return {
        def: item.def,
        name: itemName(state, item, member),
        qty: item.qty,
        weight: itemWeight(item),
        value: itemValue(state, item),
        ...(isItemIdentified(state, item) ? {} : { unidentified: true as const }),
        ...(isInstanceTypeKnown(state, item) ? {} : { typeUnknown: true as const }),
        ...(quality === undefined ? {} : { quality }),
        ...(cmp === null ? {} : { compare: cmp.kind, compareNote: cmp.note }),
        ...(note === null ? {} : { stateNote: note }),
        ...(training === null ? {} : { training }),
        ...(pick === undefined ? {} : { pickNote: pick }),
        ...(take === null ? {} : { takeReason: take }),
        ...(wear === undefined ? {} : { wearable: true as const, ...(wear === null ? {} : { equipReason: wear }) }),
        ...(drink === undefined ? {} : { drinkable: true as const, ...(drink === null ? {} : { quaffReason: drink }) }),
      };
    }),
    queued: (member.ai?.stashOrders ?? []).map((o) => queuedStashText(state, member, o)),
  };
}
