/**
 * The Supplies section on Prepare (ETH-173): how many town-bought reagents (such as Calling salt)
 * to pack into the next run, clamped to what the town pantry holds.
 */
import { z } from 'zod';
import { ABILITIES, CLASSES, TALENTS, TOWN_SUPPLIES, townSupplyDef } from '../../content';
import { idSchema } from '../../content/schema';
import type { StartStock } from '../../sim';
import { masteryOf } from '../mastery';
import type { Profile } from '../profile';
import { supplyStock } from '../supplies';
import { ownsTalentTrees, playableTalents } from '../talents';
import { availableClasses } from './available';
import { defineRunChoice } from './choice';
import { partySize } from './party';
import type { RecruitPick } from './party';

export interface SuppliesChoice {
  /** Desired pack count per supply item id; absent means auto-default (1 if party needs it, else 0). */
  readonly pack: Readonly<Record<string, number>>;
}

export interface PartyMemberLike {
  readonly classId?: string | null;
  readonly abilities?: readonly string[];
  readonly talents?: Readonly<Record<string, number>>;
}

/**
 * Planned party members visible on Prepare for slots `0 .. partySize(profile) - 1`: chosen
 * available slots carry `{ classId, talents }` (with playable talents up to budget); random or
 * unavailable slots remain `{ classId: null }`.
 */
export function plannedPartyMembers(profile: Profile, slots: readonly RecruitPick[]): PartyMemberLike[] {
  const openClasses = new Set(availableClasses(profile).map((d) => d.id));
  const size = partySize(profile);
  const owns = ownsTalentTrees(profile);
  return Array.from({ length: size }, (_, i) => {
    const pick = slots[i];
    if (pick === undefined || pick.classId === null || !openClasses.has(pick.classId)) {
      return { classId: null };
    }
    const budget = masteryOf(profile, pick.classId).points;
    const talents =
      owns && pick.talents !== undefined ? playableTalents(profile, pick.classId, pick.talents, { budget }) : {};
    return { classId: pick.classId, talents };
  });
}

/** True if any member of `party` knows (from class, abilities or talents) an ability requiring `itemId`. */
export function partyNeedsReagent(party: readonly PartyMemberLike[], itemId: string): boolean {
  return party.some((m) => {
    const ids: string[] = [];
    if (typeof m.classId === 'string' && CLASSES.has(m.classId)) {
      ids.push(...(CLASSES.get(m.classId).abilities ?? []));
    }
    if (m.abilities !== undefined) ids.push(...m.abilities);
    for (const [tId, rank] of Object.entries(m.talents ?? {})) {
      if (rank <= 0 || !TALENTS.has(tId)) continue;
      for (const g of TALENTS.get(tId).grants) {
        if (g.kind === 'ability') ids.push(g.ability);
      }
    }
    return ids.some((id) => ABILITIES.has(id) && ABILITIES.get(id).reagent === itemId);
  });
}

/**
 * How many copies of `itemId` will actually be packed for `party`: returns `0` when nobody in
 * `party` knows an ability needing `itemId`; otherwise clamps explicit picks to
 * `[0, min(stock, maxPack)]` and defaults to `min(limit, 1)` when absent.
 */
export function effectivePackCount(
  profile: Pick<Profile, 'supplies'>,
  choice: SuppliesChoice,
  party: readonly PartyMemberLike[],
  itemId: string,
): number {
  const def = townSupplyDef(itemId);
  if (def === undefined) return 0;
  const stock = supplyStock(profile, itemId);
  if (stock <= 0) return 0;
  if (!partyNeedsReagent(party, itemId)) return 0;
  const limit = Math.min(stock, def.maxPack);
  if (Object.hasOwn(choice.pack, itemId)) {
    const wanted = choice.pack[itemId] ?? 0;
    return Number.isFinite(wanted) ? Math.max(0, Math.min(limit, Math.floor(wanted))) : 0;
  }
  return Math.min(limit, 1);
}

/** Resolves all `TOWN_SUPPLIES` quantities to pack for `party`. */
export function resolveTownSupplies(
  profile: Pick<Profile, 'supplies'>,
  choice: SuppliesChoice,
  party: readonly PartyMemberLike[],
): StartStock[] {
  const packed: StartStock[] = [];
  for (const def of TOWN_SUPPLIES) {
    const qty = effectivePackCount(profile, choice, party, def.item);
    if (qty > 0) packed.push({ item: def.item, qty });
  }
  return packed;
}

/**
 * Remaining pantry room per `TOWN_SUPPLIES` item after packing `packed`. Returns `{}` when the
 * pantry holds zero of every supply so T0 configs omit `supplyRoom`.
 */
export function supplyRoomFor(
  profile: Pick<Profile, 'supplies'>,
  packed: readonly StartStock[],
): Record<string, number> {
  if (!TOWN_SUPPLIES.some((def) => supplyStock(profile, def.item) > 0)) return {};
  const room: Record<string, number> = {};
  for (const def of TOWN_SUPPLIES) {
    const stock = supplyStock(profile, def.item);
    const packedQty = packed.filter((p) => p.item === def.item).reduce((sum, p) => sum + p.qty, 0);
    room[def.item] = Math.max(0, def.maxStock - Math.max(0, stock - packedQty));
  }
  return room;
}

export const SUPPLIES_CHOICE = defineRunChoice<SuppliesChoice>({
  schema: z.object({ pack: z.record(idSchema('item'), z.number().int().min(0)) }),
  init: () => ({ pack: {} }),
  apply({ profile, config, plannedParty }, choice) {
    const party = plannedParty ?? config.party;
    const packed = resolveTownSupplies(profile, choice, party);
    if (packed.length > 0) config.townSupplies = [...(config.townSupplies ?? []), ...packed];
    const room = supplyRoomFor(profile, packed);
    if (Object.keys(room).length > 0) config.supplyRoom = room;
  },
});
