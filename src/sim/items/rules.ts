/**
 * The items domain's rule conditions and rule actions (docs/ARCHITECTURE.md §4, CLAUDE.md §5.3):
 * quaffing healing when hurt, dropping what is worth least for its weight when overloaded, and picking up
 * what is worth having when it is close. The baseline uses them through `ITEMS_BASELINE_URGENT`
 * and `ITEMS_BASELINE_LOOT` (spliced into `BASELINE_RULES` in `ai/engine.ts`), and the Library can
 * hand each one to the player's own rules.
 */
import type { Pos } from '../../core';
import { EQUIP_SLOT_INFO, gearSlots, hasEffectKind, ITEMS, STATUS_REGENERATING } from '../../content';
import { bestItemByTag } from '../ai/abilities';
import { identifyGearOnlyHabit } from '../ai/habitParams';
import { declinedTiles } from '../ai/declined';
import { stanceParamOf } from '../ai/stanceParams';
import { aiPathGrid, followMap } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams, parseMinCount } from '../ai/types';
import type { AiCtx, ConditionDef, ParamParser, ResolveResult, Resolved, Rule, RuleActionDef } from '../ai/types';
import { getFloor } from '../entities';
import { buildGoalMap, UNREACHABLE, turnsTo } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { statValue } from '../stats/getStat';
import type { Entity, RunState } from '../state';
import { isKnownCursed } from './enchant';
import { bargainUncurseDecision } from './bargainUncurse';
import { avoidThreats, visibleThreats } from '../combat/threat';
import { isRallying } from '../combat/rally';
import { visitBar } from '../floors/sectionBar';
import { knownStairs } from '../floors/rules';
import { wornItems } from './equipment';
import { bestUpgrade } from './gearUpgrade';
import { gearStatsText } from './gearVerdict';
import { isInstanceTypeKnown, runIdentified } from './identify';
import { identifyCandidates, identifyReasonText, isKnownIdentifyScroll } from './identifyTargets';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { itemName, theName } from './name';
import { actorHasRaceTrait } from './restrictions';
import { carryLimit, carryWeight, inventoryOf, isOverloaded, itemsAt, knownAsItem, knownItems, nextSurplus, wantsItem } from './inventory';
import { mealRefreshTurns, mealStillFresh } from './foodState';
import { canSalvage } from './salvage';
import { itemValue } from './value';

/** How far (in steps) the baseline goes out of its way for an item it wants. */
export const PICKUP_DETOUR = 8;

/** The baseline quaffs healing below this share of max HP, in percent. */
export const HEAL_BELOW_PERCENT = 35;

const turns = (n: number) => `${n} ${n === 1 ? 'turn' : 'turns'}`;

/** Reads `{ [key]: whole number from min to max }`, with a default when left out. */
function numberParam<K extends string>(key: K, fallback: number, min: number, max: number): ParamParser<Record<K, number>> {
  return (raw) => {
    if (raw === undefined || raw === null) return { [key]: fallback } as Record<K, number>;
    if (typeof raw !== 'object' || Array.isArray(raw)) return 'Params must be an object';
    const { [key]: value, ...rest } = raw as Record<string, unknown>;
    if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
    if (value === undefined) return { [key]: fallback } as Record<K, number>;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      return `"${key}" must be a whole number from ${min} to ${max}`;
    }
    return { [key]: value } as Record<K, number>;
  };
}

// ---------------------------------------------------------------------------------------------
// Conditions

/** True while the actor's HP is below `percent` of its maximum. */
export const COND_WOUNDED = defineCondition({
  id: 'cond.wounded',
  name: 'Wounded',
  description: 'True while the adventurer’s HP is below a share of its maximum.',
  parse: numberParam('percent', HEAL_BELOW_PERCENT, 1, 99),
  evaluate({ state, actor }, { percent }) {
    const max = statValue(state, actor, 'hp');
    const hp = actor.actor.hp;
    return hp > 0 && hp * 100 < max * percent ? { ok: true, detail: `HP ${hp}/${max}, below ${percent}%` } : { ok: false, detail: '' };
  },
  describe: ({ percent }) => `HP below ${percent}%`,
});

/** The baseline eats a ration when HP is below this share of the maximum and nothing threatening is in sight, in percent (ETH-187). */
export const RATION_EAT_BELOW_PERCENT = 70;
/** A ration is not eaten while this many turns of Regenerating remain, so a refresh is not wasted. */
export const RATION_REFRESH_TURNS = 5;

/** True while HP is below `percent` of the maximum and no threat is in sight: a calm moment to recover. */
export const COND_HURT_CALM = defineCondition({
  id: 'cond.hurt_calm',
  name: 'Hurt, with nothing in sight',
  description: 'True while HP is below a share of the maximum (70% unless set) and no threat is in sight: a calm moment to eat a ration and recover.',
  parse: numberParam('percent', RATION_EAT_BELOW_PERCENT, 1, 99),
  evaluate({ state, actor }, { percent }) {
    const max = statValue(state, actor, 'hp');
    const hp = actor.actor.hp;
    if (hp <= 0 || hp * 100 >= max * percent) return { ok: false, detail: '' };
    if (visibleThreats(state, actor).length > 0) return { ok: false, detail: '' };
    return { ok: true, detail: `HP ${hp}/${max}, below ${percent}%, no threat in sight` };
  },
  describe: ({ percent }) => `HP below ${percent}% with no threat in sight`,
});

/** True while the actor carries more than its `carry` stat allows. */
export const COND_OVERLOADED = defineCondition({
  id: 'cond.overloaded',
  name: 'Overloaded',
  description: 'True while the adventurer carries more weight than it can manage (its Carry stat).',
  parse: noParams,
  evaluate({ state, actor }) {
    if (!isOverloaded(state, actor)) return { ok: false, detail: '' };
    return { ok: true, detail: `carrying ${carryWeight(state, actor)} of ${carryLimit(state, actor)}` };
  },
  describe: () => 'overloaded',
});

/** The pack index of the first scroll whose type is still unknown, or `null`. */
function unknownScrollIndex(state: RunState, actor: Entity): number | null {
  const index = inventoryOf(actor).findIndex((item) => itemDef(item).category === 'scroll' && !isInstanceTypeKnown(state, item));
  return index < 0 ? null : index;
}

/**
 * A calm moment to try something unknown (ETH-142, ETH-194): no threat in sight, HP at or above
 * `minPercent` of the maximum and a remembered staircase the actor can reach. The goal maps are
 * built only once the cheaper checks pass.
 */
export function calmWithExit(ctx: AiCtx, minPercent: number): { ok: boolean; detail: string } {
  const { state, actor } = ctx;
  if (visibleThreats(state, actor).length > 0 || isRallying(actor)) return { ok: false, detail: '' };
  const max = statValue(state, actor, 'hp');
  if (actor.actor.hp * 100 < max * minPercent) return { ok: false, detail: '' };
  const paths = aiPathGrid(ctx);
  for (const dir of ['down', 'up'] as const) {
    const stairs = knownStairs(state, actor.floor, dir);
    if (stairs === null) continue;
    if (buildGoalMap(paths, [stairs]).get(actor.pos.x, actor.pos.y) !== UNREACHABLE) {
      return { ok: true, detail: `no enemy in sight, healthy, stairs ${dir} in reach` };
    }
  }
  return { ok: false, detail: '' };
}

/**
 * True while the actor carries a scroll it can't identify yet and can test it without risk: no
 * enemy in sight, healthy, a known way out. The engine checks a rule's condition before its action
 * resolves, so the cheap test (is there anything to test?) comes first and the goal maps behind
 * "a known way out" are built only for an adventurer that holds an unknown scroll.
 */
export const COND_SAFE_TO_TEST = defineCondition({
  id: 'cond.safe_to_test',
  name: 'Safe to test a scroll',
  description:
    'True while the adventurer carries a scroll of unknown type, no threat is in sight, HP is above the healing threshold and stairs it remembers can be reached: a calm moment to try something unknown.',
  parse: noParams,
  evaluate(ctx) {
    if (unknownScrollIndex(ctx.state, ctx.actor) === null) return { ok: false, detail: '' };
    return calmWithExit(ctx, HEAL_BELOW_PERCENT);
  },
  describe: () => 'safe to test an unknown scroll',
});

/** True while the actor is wearing at least one cursed item (ETH-044). */
export const COND_WEARING_CURSED = defineCondition({
  id: 'cond.wearing_cursed',
  name: 'Wearing cursed gear',
  description: 'True while the adventurer is wearing a cursed piece of gear that cannot be removed until uncursed.',
  parse: noParams,
  evaluate({ state, actor }) {
    const cursed = wornItems(actor).find(({ item }) => isKnownCursed(state, item));
    return cursed === undefined ? { ok: false, detail: '' } : { ok: true, detail: `cursed gear in ${EQUIP_SLOT_INFO[cursed.slot].label.toLowerCase()}` };
  },
  describe: () => 'wearing cursed gear',
});

/** True once the party has identified at least `min` items in this run (ETH-184). */
export const COND_RUN_IDENTIFIED = defineCondition({
  id: 'cond.run_identified',
  name: 'Items identified this run',
  scope: 'run',
  description: 'True once the party has identified at least the given number of items in this run.',
  parse: parseMinCount,
  evaluate({ state }, { min }) {
    const count = runIdentified(state);
    return count >= min
      ? { ok: true, detail: `${count} ${count === 1 ? 'item' : 'items'} identified this run` }
      : { ok: false, detail: '' };
  },
  describe: ({ min }) => (min === 1 ? 'identified an item' : `identified ${min} items`),
});

// ---------------------------------------------------------------------------------------------
// Rule actions

/**
 * The healing potion to quaff: the weakest known healing potion that still covers the missing HP,
 * else the strongest known healing potion; if none is known, an unidentified potion so the
 * adventurer tries one in an emergency (ETH-044). `null` if the pack has none.
 */
export function bestHealing(ctx: AiCtx): { index: number; heal: number } | null {
  const { state, actor } = ctx;
  if (actorHasRaceTrait(actor, 'no_healing_potions')) return null;
  // Known healing potions come from the ability-tag resolver (ETH-192); the rest is the emergency gamble.
  const known = bestItemByTag(ctx, 'heal', undefined, (_item, def) => def.category === 'potion');
  if (known !== null && known.power > 0) return { index: known.index, heal: known.power };
  const unknown = inventoryOf(actor).findIndex((item) => itemDef(item).category === 'potion' && !isInstanceTypeKnown(state, item));
  return unknown < 0 ? null : { index: unknown, heal: 0 };
}

/** Quaff the healing potion that best fits the missing HP. */
export const ACT_QUAFF_HEALING = defineRuleAction({
  id: 'act.quaff_healing',
  name: 'Quaff healing',
  description:
    'Drink a healing potion from the pack: the weakest one that still heals all the missing HP, or the strongest if none does. ' +
    'Can’t be done without one.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const best = bestHealing(ctx);
    if (best === null) return null;
    // Gambling on an unknown potion is an emergency: it stays at the baseline's own line whatever
    // threshold a habit (Quick to quaff) sets for known healing (ETH-194).
    if (best.heal === 0 && ctx.actor.actor.hp * 100 >= statValue(ctx.state, ctx.actor, 'hp') * HEAL_BELOW_PERCENT) return null;
    const name = itemName(ctx.state, inventoryOf(ctx.actor)[best.index] as ItemInstance, ctx.actor);
    return { request: { id: 'use', index: best.index }, detail: `quaffing a ${name}` };
  },
  describe: () => 'quaff the best healing potion',
});

/** True if eating the item starts Regenerating: a ration (ETH-187). Only such food is eaten by the baseline for now. */
function isRation(item: ItemInstance): boolean {
  const def = itemDef(item);
  return def.category === 'food' && (def.bundle?.effects ?? []).some((e) => e.kind === 'applyStatus' && e.status === STATUS_REGENERATING.id);
}

/** Eat a ration: food that starts Regenerating, unless the adventurer is already regenerating for a while yet. */
export const ACT_EAT_RATION = defineRuleAction({
  id: 'act.eat_ration',
  name: 'Eat a ration',
  description:
    'Eat a field ration from the pack: it starts Regenerating, healing 1 HP a turn for 10 turns. Skipped while 5 or more turns of ' +
    'Regenerating remain, and can’t be done without one. The Ravenous Omen shortens the healing and that margin, and no ration is eaten while half as long as it would give is still to run.',
  parse: noParams,
  resolve({ state, actor }): Resolved | null {
    const index = inventoryOf(actor).findIndex(isRation);
    if (index < 0) return null;
    const running = actor.stats?.statuses.find((s) => s.status === STATUS_REGENERATING.id);
    const def = itemDef(inventoryOf(actor)[index] as ItemInstance);
    if (running !== undefined && (running.remaining >= mealRefreshTurns(state, def, RATION_REFRESH_TURNS) || mealStillFresh(state, def, STATUS_REGENERATING.id, running.remaining))) return null;
    const name = itemName(state, inventoryOf(actor)[index] as ItemInstance, actor);
    return { request: { id: 'use', index }, detail: `eating a ${name}` };
  },
  describe: () => 'eat a ration',
});

/** Drop the droppable thing worth least for its weight: as many of that stack as the planner says (`nextSurplus`). */
export const ACT_DROP_LOWEST = defineRuleAction({
  id: 'act.drop_lowest',
  name: 'Drop what is worth least for its weight',
  description:
    'Put down what is worth least for its weight in the pack (never a relic, nor something that weighs nothing), as many of a stack as it takes to get within the carry limit. Something that would still fit after the rest has gone is not dropped.',
  parse: noParams,
  resolve({ state, actor }): Resolved | null {
    const next = nextSurplus(state, actor);
    if (next === null) return null;
    const { index, qty } = next;
    const entry = inventoryOf(actor)[index] as ItemInstance;
    const name = itemName(state, entry, actor);
    const what = qty === 1 ? `a ${name}` : `${qty} × ${name}`;
    return { request: { id: 'drop', index, qty }, detail: `dropping ${what}, worth least for its weight` };
  },
  describe: () => 'drop what is worth least for its weight',
});

/**
 * Field Salvage Kit (ETH-188): if the thing next to go (worth least for its weight) is plain, identified gear, break it
 * down into scrap instead of dropping it. Anything else (or the kit off) means the rule is not valid and
 * `act.drop_lowest` follows. It looks only at what the party knows, so it never reveals an unidentified piece.
 */
export const ACT_SALVAGE_LOWEST = defineRuleAction({
  id: 'act.salvage_lowest',
  name: 'Salvage what is worth least for its weight',
  description:
    'With the Smithy’s Field Salvage Kit switched on: break what is worth least for its weight in the pack down into weightless scrap worth Trophies, if it is plain, identified gear (never enchanted, cursed, unidentified or kit items, nor an upgrade). Otherwise this rule does nothing.',
  parse: noParams,
  resolve({ state, actor }): Resolved | null {
    const index = nextSurplus(state, actor)?.index;
    if (index === undefined) return null;
    const entry = inventoryOf(actor)[index] as ItemInstance;
    if (!canSalvage(state, actor, entry)) return null;
    return { request: { id: 'salvage', index }, detail: `breaking down ${theName(itemName(state, entry, actor))} for scrap, worth least for its weight` };
  },
  describe: () => 'salvage what is worth least for its weight',
});

/** The tile index of `pos` on the actor's floor. */
function tileIndex(ctx: AiCtx, pos: Pos): number {
  return pos.y * getFloor(ctx.state, ctx.actor.floor).terrain.width + pos.x;
}

/**
 * `act.pick_up`'s params: an explicit `maxDetour` is kept as given; left out, the party stance's
 * pickup detour (or `PICKUP_DETOUR`) applies (ETH-071).
 */
const parseDetour: ParamParser<{ maxDetour?: number }> = (raw) => {
  const parsed = numberParam('maxDetour', PICKUP_DETOUR, 0, 200)(raw);
  if (typeof parsed === 'string') return parsed;
  const given = typeof raw === 'object' && raw !== null && (raw as Record<string, unknown>).maxDetour !== undefined;
  return given ? parsed : {};
};

/** A remembered item worth walking to, with the way there as it was judged. */
interface PickUpGoal {
  pos: Pos;
  name: string;
  paths: PathGrid;
  avoiding: ReturnType<typeof avoidThreats>;
}

/**
 * What `act.pick_up` would go for now, within `maxDetour` steps: an item underfoot, else the nearest
 * remembered one, else `null`. `only` narrows it to some tiles.
 */
export function pickUpTarget(ctx: AiCtx, maxDetour: number, only?: (x: number, y: number) => boolean): { item: number; name: string } | PickUpGoal | null {
  const { state, actor } = ctx;
  let best: { id: number; value: number; name: string } | null = null;
  // Nothing in an opened bonus section is an errand but on a visit (ETH-376).
  const barred = visitBar(state, actor, 'errand');
  const skip = (x: number, y: number) => barred?.(x, y) === true || only?.(x, y) === false;
  for (const e of skip(actor.pos.x, actor.pos.y) ? [] : itemsAt(state, actor.floor, actor.pos)) {
    if (!wantsItem(state, actor, e.item)) continue;
    const value = itemValue(state, e.item);
    if (best === null || value > best.value) best = { id: e.id, value, name: itemName(state, e.item, actor) };
  }
  if (best !== null) return { item: best.id, name: best.name };

  const width = getFloor(state, actor.floor).terrain.width;
  const here = tileIndex(ctx, actor.pos);
  const goals: { pos: Pos; name: string }[] = [];
  // A tile it already stood on and declined is not walked to again (ETH-407). Underfoot is judged above, on the spot.
  const declined = declinedTiles(actor);
  for (const [key, list] of Object.entries(knownItems(state, actor.floor))) {
    const i = Number(key);
    if (i === here || skip(i % width, Math.floor(i / width))) continue;
    if (declined.some((p) => p.x === i % width && p.y === Math.floor(i / width))) continue;
    const wanted = list.find(
      (k) =>
        ITEMS.has(k.def) &&
        wantsItem(state, actor, knownAsItem(k)),
    );
    if (wanted !== undefined) {
      const label = itemName(state, knownAsItem(wanted), actor);
      goals.push({ pos: { x: i % width, y: Math.floor(i / width) }, name: label });
    }
  }
  if (goals.length === 0) return null;
  const paths = aiPathGrid(ctx);
  // Wounded with no healing: steer clear of where the last threat was seen (ETH-148).
  const avoiding = avoidThreats(ctx, paths);
  // The nearest goal, measured from the actor; then the route to just that one.
  const fromActor = buildGoalMap(paths, [actor.pos]);
  let target: { pos: Pos; name: string; cost: number } | null = null;
  for (const g of goals) {
    const cost = fromActor.get(g.pos.x, g.pos.y);
    if (cost !== UNREACHABLE && cost <= maxDetour && (target === null || cost < target.cost)) target = { ...g, cost };
  }
  return target === null ? null : { pos: target.pos, name: target.name, paths, avoiding };
}

/** `act.pick_up` limited to some tiles, however far: how a visit collects what its reward left (ETH-305). */
export function resolvePickUpOn(ctx: AiCtx, on: (x: number, y: number) => boolean): Resolved | null {
  const found = pickUpTarget(ctx, Infinity, on);
  if (found === null) return null;
  if ('item' in found) return { request: { id: 'pickup', item: found.item }, detail: `picking up ${theName(found.name)}` };
  return walkToPickUp(ctx, found);
}

/** A step toward the item `pickUpTarget` chose. */
function walkToPickUp(ctx: AiCtx, { pos, name, paths, avoiding }: PickUpGoal): Resolved | null {
  const map = buildGoalMap(paths, [pos]);
  const cost = map.get(ctx.actor.pos.x, ctx.actor.pos.y);
  if (cost === UNREACHABLE) return null;
  const step = followMap(ctx, paths, map, `going for a ${name}, ${turns(turnsTo(paths, map, ctx.actor.pos, cost))} away`);
  return step === null || avoiding === null ? step : { ...step, skipped: avoiding };
}

/**
 * Pick up items worth having: one on the actor's tile now (the most valuable it wants), or else
 * walk to the nearest remembered one it wants, if it is at most `maxDetour` steps away. Junk and
 * corpses are never picked up (`wantsItem`).
 */
export const ACT_PICK_UP = defineRuleAction({
  id: 'act.pick_up',
  name: 'Pick up items',
  description:
    'Pick up items worth having that the party has seen nearby, walking over to them if they are close. Junk is left ' +
    'where it lies, and nothing is taken that would only have to be dropped again. A spot the adventurer has stood on and ' +
    'found less than the party remembered there is not walked to again on that floor.',
  parse: parseDetour,
  resolve(ctx, { maxDetour: given }): Resolved | null {
    const maxDetour = given ?? stanceParamOf(ctx.actor, 'pickupDetour', PICKUP_DETOUR);
    const found = pickUpTarget(ctx, maxDetour);
    if (found === null) return null;
    if ('item' in found) return { request: { id: 'pickup', item: found.item }, detail: `picking up ${theName(found.name)}` };
    return walkToPickUp(ctx, found);
  },
  describe: ({ maxDetour }) => `pick up items within ${maxDetour ?? PICKUP_DETOUR} steps`,
});

/** `{ swaps?: boolean }` for `act.equip_upgrade`: `false` leaves out a change of weapon kind for the Range pick. */
const equipUpgradeParams: ParamParser<{ swaps: boolean }> = (raw) => {
  if (raw === undefined || raw === null) return { swaps: true };
  if (typeof raw !== 'object' || Array.isArray(raw)) return 'Params must be an object';
  const { swaps, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
  if (swaps === undefined) return { swaps: true };
  return typeof swaps === 'boolean' ? { swaps } : '"swaps" must be true or false';
};

/**
 * Put on an upgrade from the pack (ETH-043, `bestUpgrade`): gear at least as good as what is
 * worn in its slot in every stat and better in one, or one with a tradeoff that nets above zero when its
 * stats are weighed by the adventurer's Role (ETH-211; the trace shows the weighing). The
 * overloaded baseline rule passes `swaps: false`: trading one kind of weapon for the other can add
 * weight, and the Range pick's own rule handles it (ETH-208).
 */
export const ACT_EQUIP_UPGRADE = defineRuleAction({
  id: 'act.equip_upgrade',
  name: 'Equip upgrades',
  description:
    'Put on a weapon or piece of armor from the pack that is better than what is worn in its slot: at least as good in every stat and ' +
    'better in one, or a tradeoff (more armor but less evasion, say) whose stats weigh out ahead. Armor, evasion, accuracy, damage, HP and MP are ' +
    'weighed (the adventurer’s Role changes the weights, see its tooltip); gear that changes any other stat, or has special effects, is left for the player to decide. ' +
    'A legendary’s effect is the exception: once the item is identified, it is counted as a set number of points. ' +
    'Unidentified gear the adventurer is not trained with goes only into an empty slot.',
  parse: equipUpgradeParams,
  resolve({ state, actor }, { swaps }): Resolved | null {
    const up = bestUpgrade(state, actor, { swaps });
    if (up === null) return null;
    const name = itemName(state, up.item, actor);
    const stats = gearStatsText(state, actor, up.item, true);
    const what = stats === null ? theName(name) : `${theName(name)} (${stats})`;
    const risk = `${up.weighing === undefined ? '' : `; ${up.weighing}`}${up.training === undefined ? '' : `; ${up.training}`}${up.gate === undefined ? '' : `; ${up.gate}`}`;
    const instead = up.replaces === null ? `, nothing worn there yet` : ` in place of ${theName(itemName(state, up.replaces, actor))}`;
    if (up.swap !== undefined) return { request: { id: 'equip', index: up.index, slot: up.slot }, detail: `taking up ${theName(name)}${instead} (${up.swap})${risk}` };
    const where = gearSlotsCount(up.item) > 1 ? ` (${EQUIP_SLOT_INFO[up.slot].label.toLowerCase()})` : '';
    return { request: { id: 'equip', index: up.index, slot: up.slot }, detail: `equipping ${what}${where}${instead}${risk}` };
  },
  describe: ({ swaps }) => (swaps ? 'equip gear that weighs better' : 'equip gear that weighs better (not a change of weapon kind)'),
});

/** Read a known Scroll of Uncursing to break curses on worn gear (ETH-044). */
const uncurseParams: ParamParser<{ weighBargains?: true }> = (raw) => {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) return 'Params must be an object';
  const { weighBargains, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0 || (weighBargains !== undefined && weighBargains !== true)) return 'Expected weighBargains to be true or omitted';
  return weighBargains === true ? { weighBargains } : {};
};

export const ACT_USE_UNCURSE = defineRuleAction({
  id: 'act.use_uncurse',
  name: 'Uncurse gear',
  description: 'Read a known Scroll of Uncursing to free cursed worn gear. Bargains marked Keep for the run stay locked. The baseline also keeps safe bargains that suit the wearer better than cleansing or swapping.',
  parse: uncurseParams,
  resolve({ state, actor }, { weighBargains }): ResolveResult {
    if (!wornItems(actor).some(({ item }) => isKnownCursed(state, item))) return null;
    const index = inventoryOf(actor).findIndex((item) => isInstanceTypeKnown(state, item) && hasEffectKind(itemDef(item), 'uncurse'));
    if (index < 0) return null;
    const decision = bargainUncurseDecision(state, actor, weighBargains === true);
    if (!decision.use) return decision.detail === undefined ? null : { skipped: decision.detail };
    const entry = inventoryOf(actor)[index] as ItemInstance;
    return { request: { id: 'use', index }, detail: `reading a ${itemName(state, entry, actor)}${decision.detail === undefined ? '' : `: ${decision.detail}`}` };
  },
  describe: () => 'read a scroll of uncursing',
});

/**
 * Read a known Scroll of Identify on the best unidentified target (ETH-044, ETH-155, ETH-275): gear worn or
 * wearable first (by `hiddenGearMargin`), then consumables of unknown type, then of known type, then unwearable
 * pack gear, then (with Quartermaster's Cache) unidentified gear in the party stash, and never on another Identify
 * stack. Gear first (a habit) limits it to gear (own, then stash; trained before untrained gear that would be worn once named, ETH-280) and keeps the scrolls otherwise.
 */
export const ACT_USE_IDENTIFY = defineRuleAction({
  id: 'act.use_identify',
  name: 'Identify items',
  description:
    'Read a known Scroll of Identify on the best unidentified item: gear worn or wearable first, then potions and scrolls of unknown type, then of known type, then (with Quartermaster’s Cache) unidentified gear in the party stash. Never on another Scroll of Identify. With the Gear first habit it reads on gear only: what it wears or is trained with, then untrained gear it would wear once named.',
  parse: noParams,
  resolve({ state, actor }): ResolveResult {
    const pack = inventoryOf(actor);
    const scrollIdx = pack.findIndex((item) => isKnownIdentifyScroll(state, item));
    if (scrollIdx < 0) return null;
    const habit = identifyGearOnlyHabit(actor);
    const target = identifyCandidates(state, actor, { gearOnly: habit !== undefined })[0];
    if (target === undefined) {
      // Say so only when the habit is what held the scroll back.
      return habit !== undefined && identifyCandidates(state, actor).length > 0 ? { skipped: `${habit.name}: nothing unidentified to wear, keeping the scrolls` } : null;
    }
    const entry = pack[scrollIdx] as ItemInstance;
    const on = `reading a ${itemName(state, entry, actor)} on ${theName(itemName(state, target.item, actor))}: ${identifyReasonText(target.reason)}`;
    if (habit === undefined) return { request: { id: 'use', index: scrollIdx }, detail: on };
    // Credit the habit only when it changed the pick.
    const plain = identifyCandidates(state, actor)[0];
    return { request: { id: 'use', index: scrollIdx }, detail: `${on} (${habit.name})`, ...(plain?.item !== target.item ? { option: habit.id } : {}) };
  },
  describe: () => 'read a scroll of identify on the best unidentified item',
});

/**
 * Read a scroll whose type is still unknown, at a safe moment (ETH-142). Every scroll is harmless
 * to read today, so this is how Identify and Uncursing get learned; the effect is as seeded and
 * logged as any other reading. Nothing here weighs risk: `test/sim/identifySecrecy.test.ts`
 * ("every scroll is harmless to read") fails when a harmful scroll is added, and this action must
 * then learn to weigh it.
 */
export const ACT_READ_UNKNOWN_SCROLL = defineRuleAction({
  id: 'act.read_unknown_scroll',
  name: 'Test an unknown scroll',
  description:
    'Read a scroll whose type is still unknown while it is safe (no enemy in sight, healthy, stairs within reach), so Identify and Uncursing scrolls are learned instead of carried unread.',
  parse: noParams,
  resolve({ state, actor }): Resolved | null {
    const pack = inventoryOf(actor);
    const index = unknownScrollIndex(state, actor);
    if (index === null) return null;
    return { request: { id: 'use', index }, detail: `reading the unknown ${itemName(state, pack[index] as ItemInstance, actor)} to learn what it does` };
  },
  describe: () => 'read an unknown scroll when safe',
});

function gearSlotsCount(item: ItemInstance): number {
  return gearSlots(itemDef(item)).length;
}

/** The items domain's conditions, in registration order. */
export const ITEMS_CONDITIONS: readonly ConditionDef[] = [COND_WOUNDED, COND_HURT_CALM, COND_OVERLOADED, COND_WEARING_CURSED, COND_SAFE_TO_TEST, COND_RUN_IDENTIFIED];

/** The items domain's rule actions, in registration order. */
export const ITEMS_RULE_ACTIONS: readonly RuleActionDef[] = [
  ACT_QUAFF_HEALING,
  ACT_EAT_RATION,
  ACT_DROP_LOWEST,
  ACT_SALVAGE_LOWEST,
  ACT_PICK_UP,
  ACT_EQUIP_UPGRADE,
  ACT_USE_UNCURSE,
  ACT_USE_IDENTIFY,
  ACT_READ_UNKNOWN_SCROLL,
];

/**
 * The baseline's urgent item rules, checked first: quaff healing below `HEAL_BELOW_PERCENT` HP;
 * spend a Scroll of Uncursing unless keeping a safe bargain. While overloaded, first put on a
 * clear upgrade from the pack (worn gear doesn't count against Carry, so that may be enough), then
 * drop what is worth least for its weight.
 */
export const ITEMS_BASELINE_URGENT: readonly Rule[] = [
  { condition: { id: 'cond.needs_healing' }, action: { id: 'act.quaff_healing' }, enabled: true },
  // Quartermaster's Cache (ETH-245): healing from the stash once the pack has none to give; null without the node.
  { condition: { id: 'cond.needs_healing' }, action: { id: 'act.quaff_stashed' }, enabled: true },
  { condition: { id: 'cond.wearing_cursed' }, action: { id: 'act.use_uncurse', params: { weighBargains: true } }, enabled: true },
  { condition: { id: 'cond.overloaded' }, action: { id: 'act.equip_upgrade', params: { swaps: false } }, enabled: true },
  // Quartermaster's Cache (ETH-245): put the surplus in the stash while calm; null without the node.
  { condition: { id: 'cond.overloaded' }, action: { id: 'act.stash_deposit_surplus' }, enabled: true },
  // Bucket Brigade (ETH-216): hand the surplus to an adjacent ally with room; null without the node.
  { condition: { id: 'cond.overloaded' }, action: { id: 'act.hand_over_surplus' }, enabled: true },
  { condition: { id: 'cond.overloaded' }, action: { id: 'act.salvage_lowest' }, enabled: true },
  { condition: { id: 'cond.overloaded' }, action: { id: 'act.drop_lowest' }, enabled: true },
];

/**
 * The baseline's recovery rule (ETH-187), checked once fleeing and fighting have had their say: a
 * hurt adventurer with nothing in sight eats a ration. It never fires in combat or while a threat
 * is in view, so it can't slow a flight.
 */
export const ITEMS_BASELINE_RECOVER: readonly Rule[] = [
  { condition: { id: 'cond.hurt_calm', params: { percent: RATION_EAT_BELOW_PERCENT } }, action: { id: 'act.eat_ration' }, enabled: true },
];

/**
 * The baseline's gear and looting rules, checked just before exploring (so never next to an
 * enemy): identify carried items with a known Scroll of Identify, put on clear upgrades (ETH-043),
 * then pick up wanted items within `PICKUP_DETOUR` steps.
 */
export const ITEMS_BASELINE_LOOT: readonly Rule[] = [
  { condition: { id: 'cond.always' }, action: { id: 'act.use_identify' }, enabled: true },
  { condition: { id: 'cond.safe_to_test' }, action: { id: 'act.read_unknown_scroll' }, enabled: true },
  { condition: { id: 'cond.always' }, action: { id: 'act.equip_upgrade' }, enabled: true },
  // Quartermaster's Cache (ETH-245): a clear upgrade lying in the stash; null without the node.
  { condition: { id: 'cond.always' }, action: { id: 'act.stash_equip_upgrade' }, enabled: true },
  // Bucket Brigade (ETH-216): spare gear to an adjacent ally who gets a clear upgrade from it; null without the node.
  { condition: { id: 'cond.always' }, action: { id: 'act.hand_over_gear' }, enabled: true },
  { condition: { id: 'cond.always' }, action: { id: 'act.pick_up' }, enabled: true },
];
