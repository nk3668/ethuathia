/**
 * Shooting (ETH-208): the `shoot` action and the baseline's `act.shoot`. A ranged weapon (a sling, a
 * bow: a gear type with a `range`) in the main hand is shot at a foe in sight within its range, with
 * the same rolls as a blow (`strike`). Line of fire is sight plus range, as monster bolts use:
 * creatures in between don't block it and nobody is hit by accident. Up close (an adjacent foe) it
 * still works, at `POINT_BLANK_PENALTY` accuracy.
 *
 * Nothing here names a weapon: it reads "is the main-hand item's gear type ranged, and how far".
 * Which weapon is wielded is the wield-by-pick rule's business (`evaluateUpgrade`).
 */
import { ITEMS, weaponRange } from '../../content';
import { tacticsOf } from '../ai/tactics';
import { nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, Resolved } from '../ai/types';
import type { ActionDef } from '../actions';
import { equippedIn } from '../items/equipment';
import { bestWieldSwap } from '../items/gearUpgrade';
import { itemName, theName } from '../items/name';
import type { ItemInstance } from '../items/instance';
import type { ActorEntity, EntityId, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { chooseTarget } from './focus';
import { habitYields } from './habitRules';
import { canSee } from './roles';
import { adjacentEnemies, distance, fleeingNow, isHostile, visibleEnemies } from './rules';
import { POINT_BLANK_PENALTY, strike } from './strike';

/** Shoot the foe `target` with the ranged weapon in the main hand. */
export interface ShootRequest {
  id: 'shoot';
  target: EntityId;
}

/** The ranged weapon `actor` wields, or `null` if its main hand holds no ranged weapon. */
export function wieldedRanged(actor: ActorEntity): ItemInstance | null {
  const item = equippedIn(actor, 'mainHand');
  return item !== null && ITEMS.has(item.def) && weaponRange(ITEMS.get(item.def)) !== undefined ? item : null;
}

/** How far the wielded ranged weapon shoots (its own range plus the `range` stat, Long Draw), or 0 with none. */
export function shotRange(state: RunState, actor: ActorEntity): number {
  const item = wieldedRanged(actor);
  if (item === null) return 0;
  return (weaponRange(ITEMS.get(item.def)) ?? 0) + statValue(state, actor, 'range');
}

/** The enemies `actor` could shoot from where it stands, 2 or more tiles away (an adjacent foe is a melee matter), nearest first as `visibleEnemies` gives them. */
export function shotTargets(state: RunState, actor: ActorEntity): ActorEntity[] {
  const range = shotRange(state, actor);
  if (range < 2) return [];
  return visibleEnemies(state, actor).filter((e) => {
    const d = distance(e.pos, actor.pos);
    return d >= 2 && d <= range;
  });
}

/** True if `actor` has a ranged weapon and a foe in its line of fire at 2 or more tiles. */
export function canShootNow(ctx: AiCtx): boolean {
  return ctx.actor.actor.faction === 'party' && shotTargets(ctx.state, ctx.actor).length > 0;
}

export const SHOOT_ACTION: ActionDef<ShootRequest> = {
  id: 'shoot',
  name: 'Shoot',
  description:
    'Shoot the ranged weapon in your main hand (a sling, a bow) at an enemy you can see within its range. It never runs out of ammunition. Hits and damage are ' +
    `worked out as for a blow; creatures in between don’t block it. At an adjacent enemy it is at −${POINT_BLANK_PENALTY} accuracy.`,
  tags: [],
  cost: 100,
  parse: (raw) => (typeof raw.target === 'number' && Number.isSafeInteger(raw.target) && raw.target > 0 ? { id: 'shoot', target: raw.target } : 'The target must be an entity id'),
  validate: ({ state, actor }, { target }) => {
    const range = shotRange(state, actor);
    if (range === 0) return 'You have no ranged weapon in your hand';
    const t = state.entities[target];
    if (t?.actor === undefined || t.actor.hp <= 0 || !isHostile(actor, t)) return 'There is no enemy to shoot there';
    if (distance(t.pos, actor.pos) > range || !canSee(state, actor, t)) return 'That enemy is out of sight or range';
    return null;
  },
  execute: ({ state, actor, emit }, { target }) => {
    const t = state.entities[target];
    const weapon = wieldedRanged(actor);
    if (t?.actor === undefined || weapon === null) return;
    const close = distance(t.pos, actor.pos) <= 1;
    strike(state, actor, t as ActorEntity, emit, { ranged: true, weapon: weapon.def, ...(close ? { accuracyPenalty: POINT_BLANK_PENALTY } : {}) });
  },
};

/** Shoot the foe the focus picks among those in the line of fire. */
export const ACT_SHOOT = defineRuleAction({
  id: 'act.shoot',
  name: 'Shoot',
  description:
    'With a ranged weapon in hand, shoot an enemy in sight 2 or more tiles away and within its range, picking by your focus (the weakest, by default). ' +
    'Does nothing without a ranged weapon or a target in line; an enemy next to you is shot point-blank by the attack rule instead.',
  // Standing to shoot is the point: stuck detection must not drop it.
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    if (actor.actor.faction !== 'party') return null;
    const targets = shotTargets(state, actor);
    const chosen = chooseTarget(ctx, targets, 'strike');
    if (chosen === null) return null;
    const { target, note } = chosen;
    const tiles = distance(target.pos, actor.pos);
    const weapon = wieldedRanged(actor) as ItemInstance;
    return {
      request: { id: 'shoot', target: target.id },
      detail: `shooting ${nameOf(target)} with the ${ITEMS.get(weapon.def).name} (${tiles} tiles, ${tacticsOf(ctx).range.name})`,
      goal: { x: target.pos.x, y: target.pos.y },
      ...(note === undefined ? {} : { skipped: note }),
    };
  },
  describe: () => 'shoot an enemy in sight with a ranged weapon',
});

/**
 * Take up the weapon the Range pick wants (ETH-208): Back line and Keep away the ranged one, Front
 * line and Close support the melee one. A change of pick applies on the next decision, fight or no
 * fight; nothing else triggers it (a stat upgrade within a kind is the calm equip rule's).
 */
export const ACT_WIELD_BY_PICK = defineRuleAction({
  id: 'act.wield_by_pick',
  name: 'Wield by pick',
  description:
    'If your Range pick wants the other kind of weapon (a ranged one for Back line and Keep away, a melee one for Front line and Close support) and you carry one you can wield, ' +
    'put it on at once, even in a fight. Never over a worn shield for a two-handed bow. Does nothing otherwise.',
  parse: noParams,
  resolve({ state, actor }): Resolved | null {
    if (actor.actor.faction !== 'party') return null;
    const up = bestWieldSwap(state, actor);
    if (up === null) return null;
    const name = itemName(state, up.item, actor);
    const instead = up.replaces === null ? '' : ` in place of ${theName(itemName(state, up.replaces, actor))}`;
    const risk = `${up.training === undefined ? '' : `; ${up.training}`}${up.gate === undefined ? '' : `; ${up.gate}`}`;
    return { request: { id: 'equip', index: up.index, slot: up.slot }, detail: `taking up ${theName(name)}${instead} (${up.swap ?? ''})${risk}` };
  },
  describe: () => 'take up the weapon my Range pick wants',
});

export const SHOOT_RULE_ACTIONS = [ACT_SHOOT, ACT_WIELD_BY_PICK];

/** The checks both "clear" conditions share: none next to the adventurer, not running away and nothing more urgent (`habitYields`). */
function freeToFire(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  return !fleeingNow(state, actor) && adjacentEnemies(state, actor).length === 0 && !habitYields(ctx);
}

/**
 * True when a foe is in the line of fire of the wielded ranged weapon (2 or more tiles away), none is next
 * to the adventurer, it isn't running away, and nothing more urgent is needed (ETH-038). The Skirmisher's gate: shoot before stepping.
 */
export const COND_SHOT_CLEAR = defineCondition({
  id: 'cond.shot_clear',
  name: 'Clear shot',
  description:
    'True when an enemy is in sight within range of the ranged weapon in hand, none is next to this adventurer, ' +
    'it is not running away, and nothing more urgent is going on (healing it needs, being overloaded, standing in a harmful zone). False with no ranged weapon wielded.',
  parse: noParams,
  evaluate(ctx) {
    const { state, actor } = ctx;
    if (!canShootNow(ctx) || !freeToFire(ctx)) return { ok: false, detail: '' };
    const first = shotTargets(state, actor)[0] as ActorEntity;
    return { ok: true, detail: `${nameOf(first)} in the line of fire` };
  },
  describe: () => 'an enemy is in the line of fire and none is next to me',
});

/**
 * `cond.shot_clear` without the weapon (ETH-371): an enemy in sight, at any distance, since `act.cast_ability`
 * checks each spell's own range. The Pyrecaster's casting gate: its casts need no weapon.
 */
export const COND_CAST_CLEAR = defineCondition({
  id: 'cond.cast_clear',
  name: 'Clear to cast',
  description:
    'True when an enemy is in sight, none is next to this adventurer, it is not running away, and nothing more urgent is going on ' +
    '(healing it needs, being overloaded, standing in a harmful zone). It needs no weapon; each spell has its own range.',
  parse: noParams,
  evaluate(ctx) {
    const { state, actor } = ctx;
    if (actor.actor.faction !== 'party') return { ok: false, detail: '' };
    const first = visibleEnemies(state, actor)[0];
    if (first === undefined || !freeToFire(ctx)) return { ok: false, detail: '' };
    return { ok: true, detail: `${nameOf(first)} in sight` };
  },
  describe: () => 'an enemy is in sight and none is next to me',
});

export const SHOOT_CONDITIONS = [COND_SHOT_CLEAR, COND_CAST_CLEAR];
