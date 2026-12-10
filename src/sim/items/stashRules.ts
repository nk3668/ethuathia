/**
 * The baseline's stash rules (ETH-245). Every one resolves to nothing unless the run has the Quartermaster's Cache
 * (`RunConfig.stash`), so a run without it plays exactly as before. They read only what the party knows
 * (`docs/ARCHITECTURE.md` §11.6): `lowestValueIndex` and `bestUpgrade` are the same known-information measures the drop and
 * equip rules use, and names come from `itemName` as the carrier sees them.
 *
 * - `act.stash_deposit_surplus` (overloaded): put what the drop rule would drop in the stash instead, while calm. It comes
 *   before the hand-over to an ally, the salvage and the drop.
 * - `act.stash_equip_upgrade` (calm): wear a clear upgrade straight from the stash, after `act.equip_upgrade` has looked at the pack.
 * - `act.quaff_stashed` (hurt): drink healing from the stash once the pack has none to give. Allowed in a fight.
 */
import { EQUIP_SLOT_INFO } from '../../content';
import { defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, Resolved, RuleActionDef } from '../ai/types';
import { statValue } from '../stats/getStat';
import { bestUpgrade, gearStatsText } from './equipment';
import { isHandable } from './handover';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { carryLimit, carryWeight, inventoryOf, lowestValueIndex } from './inventory';
import { itemName } from './name';
import { HEAL_BELOW_PERCENT, bestHealing } from './rules';
import { depositReason, isCalm, stashItems, stashShare, withPack } from './stash';
import { equipStashReason, quaffStashReason } from './stashActions';

/** What the stash rules need to hold: the node, a party adventurer. */
const owned = (ctx: AiCtx): boolean => stashShare(ctx.state) !== null && ctx.actor.actor.faction === 'party';

/** Overloaded, calm: put the least valuable thing carried in the stash instead of dropping it. */
export const ACT_STASH_DEPOSIT_SURPLUS = defineRuleAction({
  id: 'act.stash_deposit_surplus',
  name: 'Stash the surplus',
  description:
    'With the Smithy’s Quartermaster’s Cache, while overloaded and no enemy is in sight: put the least valuable thing carried (if it is gear or a potion) in the party stash while it has room, before handing it to an ally, salvaging or dropping it. It takes a turn. Never gear the player chose to keep.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    if (!owned(ctx)) return null;
    const { state, actor } = ctx;
    if (!isCalm(state, actor)) return null;
    const index = lowestValueIndex(state, actor);
    if (index === null) return null;
    const entry = inventoryOf(actor)[index] as ItemInstance;
    if (!isHandable(entry) || entry.chosen === 'keep') return null;
    const def = itemDef(entry);
    const excess = carryWeight(state, actor) - carryLimit(state, actor);
    const qty = Math.max(1, Math.min(entry.qty, Math.ceil(excess / Math.max(1, def.weight))));
    // A mixed stack of unidentified potions is never split by the AI (which copy goes would be a free look at what it hides).
    if (entry.mix !== undefined && qty < entry.qty) return null;
    if (depositReason(state, actor, index, qty) !== null) return null;
    const why = `instead of dropping ${qty === 1 ? 'it' : 'them'} (carrying ${carryWeight(state, actor)} of ${carryLimit(state, actor)})`;
    const name = itemName(state, entry, actor);
    const what = qty === 1 ? `the ${name}` : `${qty} × ${name}`;
    return { request: { id: 'stash', index, qty, why }, detail: `stashing ${what} ${why}` };
  },
  describe: () => 'put the surplus in the party stash',
});

/** Calm: put on a clear upgrade that lies in the stash, as one turn. */
export const ACT_STASH_EQUIP_UPGRADE = defineRuleAction({
  id: 'act.stash_equip_upgrade',
  name: 'Wear an upgrade from the stash',
  description:
    'With the Smithy’s Quartermaster’s Cache, while no enemy is in sight: take a weapon or piece of armor from the party stash and put it on if it is a clear upgrade for this adventurer (the same measure as equipping from the pack: trained with it, better stats, a good fit for their Range pick). It takes a turn. What it replaces goes into the pack, or into the stash if the pack is full.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    if (!owned(ctx)) return null;
    const { state, actor } = ctx;
    if (stashItems(state).length === 0 || !isCalm(state, actor)) return null;
    const up = bestUpgrade(state, withPack(actor, [...stashItems(state)]), { swaps: true });
    if (up === null || equipStashReason(state, actor, up.index, up.slot) !== null) return null;
    const name = itemName(state, up.item, actor);
    const stats = gearStatsText(state, actor, up.item, true);
    const what = stats === null ? `the ${name}` : `the ${name} (${stats})`;
    const risk = `${up.weighing === undefined ? '' : `; ${up.weighing}`}${up.training === undefined ? '' : `; ${up.training}`}${up.gate === undefined ? '' : `; ${up.gate}`}`;
    const instead = up.replaces === null ? ', nothing worn there yet' : ` in place of the ${itemName(state, up.replaces, actor)}`;
    const where = ` (${EQUIP_SLOT_INFO[up.slot].label.toLowerCase()})`;
    const why = up.training === undefined ? 'a clear upgrade' : `clear upgrade: ${up.training}`;
    return { request: { id: 'equipStash', stashIndex: up.index, slot: up.slot, why }, detail: `taking ${what} from the stash and wearing it${where}${instead}${risk}` };
  },
  describe: () => 'wear a clear upgrade from the party stash',
});

/** Hurt: drink the healing potion from the stash that best fits the missing HP, once the own pack has none to use. */
export const ACT_QUAFF_STASHED = defineRuleAction({
  id: 'act.quaff_stashed',
  name: 'Quaff from the stash',
  description:
    'With the Smithy’s Quartermaster’s Cache: drink a healing potion from the party stash when the pack has none to drink: the weakest that still heals all the missing HP, or the strongest if none does. It takes a turn and works in a fight. Can’t be done without one.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    if (!owned(ctx)) return null;
    const { state, actor } = ctx;
    if (stashItems(state).length === 0) return null;
    const best = bestHealing({ ...ctx, actor: withPack(actor, [...stashItems(state)]) as AiCtx['actor'] });
    if (best === null) return null;
    // Gambling on an unknown potion stays an emergency, as for the pack (ETH-194).
    if (best.heal === 0 && actor.actor.hp * 100 >= statValue(state, actor, 'hp') * HEAL_BELOW_PERCENT) return null;
    if (quaffStashReason(state, actor, best.index) !== null) return null;
    const entry = stashItems(state)[best.index] as ItemInstance;
    return { request: { id: 'quaffStash', stashIndex: best.index }, detail: `quaffing a ${itemName(state, entry, actor)} from the stash` };
  },
  describe: () => 'quaff the best healing potion from the party stash',
});

/** The stash's rule actions, registered with the items domain's. */
export const STASH_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_STASH_DEPOSIT_SURPLUS, ACT_STASH_EQUIP_UPGRADE, ACT_QUAFF_STASHED];
