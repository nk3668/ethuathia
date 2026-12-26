/**
 * The ability-tag resolver (ETH-192, CLAUDE.md §5.2): "the best `heal` this adventurer can use on
 * this target right now". Tactics and rule actions ask for a tag, never for a class, a spell or an
 * item, so a new class only has to tag its abilities to work with every option.
 *
 * Sources are the usable items in the actor's pack (drunk, read or eaten on the user, or thrown at
 * an enemy, ETH-195) and the class abilities it can use right now (ETH-037: off cooldown, paid for,
 * in reach, use-when holding), which may reach allies. Abilities rank before items, since they renew.
 * Callers build the request with `requestOf`, so none names an item or an ability.
 *
 * Secrecy (docs/ARCHITECTURE.md §11.6): an item whose type is still unidentified is never a
 * source, because its tags would give away what it is. The resolver reads only what the party
 * knows, so it answers the same whatever an unidentified item really is.
 */
import type { Pos } from '../../core';
import { abilityTagsText, isThrown, THROW_RANGE } from '../../content';
import type { AbilityDef, AbilityTag, ItemDef } from '../../content';
import { isInstanceTypeKnown } from '../items/identify';
import { itemDef } from '../items/instance';
import type { ItemInstance } from '../items/instance';
import { inventoryOf } from '../items/inventory';
import { itemName } from '../items/name';
import { foodAddsNothing, mealHeal } from '../items/foodState';
import { knownUseBlockedReason } from '../items/restrictions';
import { candidateText, candidatesOf, pickTarget } from '../abilities/candidates';
import type { Candidate } from '../abilities/candidates';
import type { ResolvedAbility } from '../abilities/state';
import type { ActionRequest } from '../actions';
import type { Entity } from '../state';
import { statValue } from '../stats/getStat';
import type { AiCtx } from './types';

/** One usable class ability (ETH-037): which, whom it is aimed at, and why. */
export interface AbilitySource {
  kind: 'ability';
  def: AbilityDef;
  /** The ally or foe a single-target ability is aimed at. */
  target?: Entity;
  /** The target tile of a `tile` ability (`ETH-209`). */
  pos?: Pos;
  /** What the tag is worth: HP restored for `heal`, damage for `damage`, else the members affected. */
  power: number;
  reason: string;
  /** The ability's numbers for this caster (`resolveAbility`), which the ranking reads. */
  res: ResolvedAbility;
}

/** One usable source of a tag: a pack item or a class ability. */
export type TaggedSource = ItemSource | AbilitySource;

/** One usable pack item the actor can use. */
export interface ItemSource {
  kind: 'item';
  /** Index into the actor's pack, as the `use` action takes it. */
  index: number;
  item: ItemInstance;
  def: ItemDef;
  /**
   * How strong the source is for the tag. For `heal`, the HP it restores at once (0 for healing
   * over time, so 0 means "over time" for `heal`); 0 for tags with no measure yet.
   */
  power: number;
  /** Why this one: readable, for the AI trace. Uses the name the actor knows the item by. */
  reason: string;
}

/** Optional narrowing of the pack to look at (a rule action that only quaffs, say). */
export type SourceFilter = (item: ItemInstance, def: ItemDef) => boolean;

/**
 * The sources of `tag` the actor can use on `target` right now: its abilities, best first, then its
 * pack items in pack order. `target` is the actor itself (the default), an ally (abilities only) or a
 * foe. A `filter` narrows items only: an ability's own use-when already says whether it fits.
 */
export function sourcesByTag(ctx: AiCtx, tag: AbilityTag, target?: Entity, filter?: SourceFilter): TaggedSource[] {
  return [...abilitySources(ctx, tag, target), ...itemSources(ctx, tag, target, filter)];
}

/** The class abilities with `tag` that would affect `target` (default: the actor), best first. */
function abilitySources(ctx: AiCtx, tag: AbilityTag, target?: Entity): AbilitySource[] {
  if (ctx.actor.adventurer?.abilities === undefined) return [];
  const scope = target ?? ctx.actor;
  const perAbility = new Map<string, Candidate[]>();
  for (const c of candidatesOf(ctx, tag, scope)) {
    const list = perAbility.get(c.def.id);
    if (list === undefined) perAbility.set(c.def.id, [c]);
    else list.push(c);
  }
  const sources: AbilitySource[] = [];
  for (const list of perAbility.values()) {
    const c = pickTarget(ctx, (list[0] as Candidate).def, list);
    sources.push({
      kind: 'ability',
      def: c.def,
      ...(c.primary === undefined ? {} : { target: c.primary }),
      ...(c.pos === undefined ? {} : { pos: c.pos }),
      power: c.power,
      reason: candidateText(c, tag),
      res: c.res,
    });
  }
  // Cheaper and quicker as this caster has them (talents change both), like `chooseBest`.
  return sources.sort(
    (a, b) =>
      b.power - a.power ||
      a.res.mp - b.res.mp ||
      a.res.cooldown - b.res.cooldown ||
      (a.def.id < b.def.id ? -1 : a.def.id > b.def.id ? 1 : 0),
  );
}

/** The request that uses `source`: a cast, or for an item a `use` on the actor (no `target`) or a `throw` at `target`. */
export function requestOf(source: TaggedSource, target?: Entity): ActionRequest {
  if (source.kind === 'ability') {
    return {
      id: 'cast',
      ability: source.def.id,
      ...(source.target === undefined ? {} : { target: source.target.id }),
      ...(source.pos === undefined ? {} : { pos: { x: source.pos.x, y: source.pos.y } }),
    };
  }
  return target === undefined ? { id: 'use', index: source.index } : { id: 'throw', index: source.index, target: target.id };
}

function itemSources(ctx: AiCtx, tag: AbilityTag, target?: Entity, filter?: SourceFilter): ItemSource[] {
  const { state, actor } = ctx;
  // Items act on their user (the actor, or no target) or, thrown (ETH-195), on an enemy within `THROW_RANGE`.
  // Nothing reaches an ally yet: that arrives with class abilities (M4). The caller checks the enemy is in sight.
  const onSelf = target === undefined || target.id === actor.id;
  if (!onSelf && (target.actor === undefined || target.actor.hp <= 0 || target.actor.faction === actor.actor.faction || target.floor !== actor.floor)) return [];
  if (!onSelf && Math.max(Math.abs(target.pos.x - actor.pos.x), Math.abs(target.pos.y - actor.pos.y)) > THROW_RANGE) return [];
  const found: ItemSource[] = [];
  for (const [index, item] of inventoryOf(actor).entries()) {
    if (!isInstanceTypeKnown(state, item)) continue;
    if (knownUseBlockedReason(state, actor, item) !== null) continue;
    const def = itemDef(item);
    if (!(def.abilityTags ?? []).includes(tag)) continue;
    // A thrown item is for an enemy, never for the user (`act.use_ability` must not quaff a Thunderpod).
    if (isThrown(def) === onSelf) continue;
    if (filter !== undefined && !filter(item, def)) continue;
    // A meal whose buffs are all running already adds nothing (ETH-054).
    if (tag === 'buff' && foodAddsNothing(state, actor, def)) continue;
    const power = tag === 'heal' ? mealHeal(state, def) : 0;
    found.push({ kind: 'item', index, item, def, power, reason: `${itemName(state, item, actor)} (${abilityTagsText(def.abilityTags).toLowerCase()})` });
  }
  return found;
}

/**
 * The best usable source of `tag` for `target` (default: the actor itself), or `null` if there is
 * none. For `heal`: the weakest source that still covers the missing HP, else the strongest;
 * sources that only heal over time rank after any that heal at once. For other tags: the first
 * in the pack. Changes nothing.
 */
export function bestByTag(ctx: AiCtx, tag: AbilityTag, target?: Entity, filter?: SourceFilter): TaggedSource | null {
  // Abilities renew and potions don't: an ability that fits is always used first (sorted best first).
  return abilitySources(ctx, tag, target)[0] ?? bestItemByTag(ctx, tag, target, filter);
}

/** `bestByTag` over the pack's items only: what the baseline's potion rules want. */
export function bestItemByTag(ctx: AiCtx, tag: AbilityTag, target?: Entity, filter?: SourceFilter): ItemSource | null {
  const sources = itemSources(ctx, tag, target, filter);
  if (sources.length === 0) return null;
  if (tag !== 'heal') return sources[0] ?? null;
  const subject = target ?? ctx.actor;
  const missing = subject.actor === undefined ? 0 : statValue(ctx.state, subject, 'hp') - subject.actor.hp;
  let cover: ItemSource | null = null;
  let strongest: ItemSource | null = null;
  let over: ItemSource | null = null;
  for (const s of sources) {
    if (s.power <= 0) {
      over ??= s;
      continue;
    }
    if (s.power >= missing && (cover === null || s.power < cover.power)) cover = s;
    if (strongest === null || s.power > strongest.power) strongest = s;
  }
  const best = cover ?? strongest ?? over;
  if (best === null) return null;
  const how =
    best.power <= 0 ? 'heals over time' : cover !== null ? `heals ${best.power}, enough for the ${missing} missing` : `heals ${best.power}, the most it has`;
  return { ...best, reason: `${best.reason}: ${how}` };
}
