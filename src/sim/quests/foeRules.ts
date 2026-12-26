/**
 * How the party goes after a slay contract's foe (ETH-026). Until the party has seen it, nothing here reads where
 * it is. Once seen, and while it lives on the floor, can be reached and time on the floor isn't up, the party
 * neither goes down nor splits up over it: before a fight, whoever is too hurt rests, the others stay with them,
 * and then they go after it together, to where it can be seen, else to its post. Once anyone is fighting it or its
 * guard, the fit ones go in.
 *
 * The baseline's rows (`FOE_BASELINE`) sit low: survival, fleeing, adjacent enemies, healing, the floor's turn cap
 * and net, errands and keeping together all come first, and the player's orders (a possessed lead, a rally, turning
 * back) lift them. The first two go just above exploring, the last just above going down.
 *
 * A party that doesn't find the foe at its post explores what is left of the floor, then waits
 * `FOE_POST_WAIT_TURNS` turns and gives it up for this floor. It also gives it up once time on the floor is up (the
 * turn cap, or Short Leash), or when nothing is left to explore and there is no way to it. Seeing a given-up foe again starts one more
 * try, never once time is up. `checkContractFoe` keeps that in `monster.hunt` and says so. Nothing here turns
 * the run back.
 */
import type { Pos } from '../../core';
import { MONSTERS } from '../../content';
import { hasReviveWork } from '../abilities/ai';
import { healBelowOf } from '../ai/habitParams';
import { aiPathGrid, followMap, nameOf } from '../ai/navigate';
import { partyCohesionOf } from '../ai/stanceParams';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiActor, AiCtx, Resolved, Rule } from '../ai/types';
import { isRallying } from '../combat/rally';
import { COND_CYCLE_BLOCKED } from '../combat/recover';
import { boltRange } from '../combat/monsterPowers';
import { adjacentEnemies, distance, hpPercent } from '../combat/rules';
import { shotTargets } from '../combat/shoot';
import type { Emit } from '../events';
import { carriesHealingPotion } from '../floors/fountains';
import { floorOverstay, headingOut, partyLead, partyOnFloor } from '../floors/rules';
import { floorSpan } from '../floors/stratum';
import { buildGoalMap, memoryPathGrid, OPEN_DOOR_COST, UNREACHABLE, turnsTo } from '../goalMap';
import { isOverloaded } from '../items/inventory';
import { HEAL_BELOW_PERCENT } from '../items/rules';
import { fieldOfView, partyVisible } from '../perception';
import { RULE_ACTIONS } from '../registries';
import type { ActorEntity, Entity, RunState } from '../state';
import { findFoe, wantedFoes } from './foe';

/** Below this share of its HP an adventurer rests rather than go after the foe, and the others wait for it. */
export const FOE_HUNT_MIN_HP_PERCENT = 50;

/** How long, in turns, the party waits at an empty post, with nothing left to explore, before giving the foe up. */
export const FOE_POST_WAIT_TURNS = 30;

/** How near its post, in tiles, the party stops and waits for the foe to show. */
const POST_REACH = 2;

/** Even a party exploring far apart regroups to protect an injured hunter. */
const HUNT_REGROUP_LIMIT = 3;

/** A wanted foe the party has seen, alive on the actor's floor and not given up. */
interface Quarry {
  contract: string;
  name: string;
  target: Entity;
  /** True while anyone in the party has it in view. */
  shown: boolean;
}

/** True once time on the floor is up, by its turn cap or the Short Leash: the party gives the foe up and moves on. */
const budgetSpent = (state: RunState, actor: AiActor): boolean => floorOverstay(state, actor) !== null;

/** True while anyone in the party sees the tile `pos` on `floorId`. */
const inView = (state: RunState, floorId: string, pos: Pos): boolean => partyVisible(state, floorId).get(pos.x, pos.y) === 1;

/** The seen foes on `actor`'s floor still being gone after. Reads nothing about a foe the party hasn't seen. */
function quarries(state: RunState, actor: AiActor): Quarry[] {
  return wantedFoes(state).flatMap(({ contract, foe }) => {
    const target = findFoe(state, foe);
    if (target?.monster?.sighted !== true || target.floor !== actor.floor || target.monster.hunt?.givenUp === true) return [];
    if (budgetSpent(state, actor)) return [];
    return [{ contract, name: MONSTERS.get(foe.monster).name, target, shown: inView(state, target.floor, target.pos) }];
  });
}

/** The first quarry `actor` has a way to, and where it would head: the foe while in view, else its post. */
function huntGoal(ctx: AiCtx): (Quarry & { goal: Pos }) | null {
  const { state, actor } = ctx;
  for (const quarry of quarries(state, actor)) {
    const goal = quarry.shown ? quarry.target.pos : quarry.target.monster?.post;
    if (goal === undefined) continue;
    const here = goal.x === actor.pos.x && goal.y === actor.pos.y;
    if (!here && buildGoalMap(aiPathGrid(ctx), [goal]).get(actor.pos.x, actor.pos.y) === UNREACHABLE) continue;
    return { ...quarry, goal };
  }
  return null;
}

/**
 * What the party rests for: the foe it has a way to, or, while a foe someone keeps fleeing shuts them out, the one it
 * has seen here. Resting is what lifts that, so a way not yet known is no reason to leave.
 */
function restFor(ctx: AiCtx): Quarry | null {
  const hunt = huntGoal(ctx);
  if (hunt !== null) return hunt;
  const { state, actor } = ctx;
  const shutOut = partyOnFloor(state, actor.floor).some((m) => m.ai?.memory.fleeCycle?.blocked !== undefined);
  return shutOut ? (quarries(state, actor)[0] ?? null) : null;
}

/** True when the player's own order comes before a contract: turning back, a member under control, or a rally. */
function ordered({ state, actor }: AiCtx): boolean {
  const lead = partyLead(state, actor.floor);
  return headingOut(state) || (lead !== null && lead.ai?.possessed === true) || isRallying(actor);
}

/** True for a member in no state to go after the foe: below the threshold, or unable to get past a foe it keeps fleeing. */
function tooHurt(ctx: AiCtx, member: ActorEntity): boolean {
  if (member.ai === undefined) return false;
  return hpPercent(ctx.state, member) < FOE_HUNT_MIN_HP_PERCENT || COND_CYCLE_BLOCKED.evaluate({ ...ctx, actor: member as AiActor } as AiCtx, {}).ok;
}

/**
 * True while anyone in the party on the floor is in a fight with `foe` or its guard: one of them is next to a
 * member, in a member's line of fire, or awake with a member it can bolt.
 */
function fighting(state: RunState, floorId: string, foe: Entity): boolean {
  const group = foe.monster?.groupId;
  const theirs = (e: Entity): boolean => e.id === foe.id || (group !== undefined && e.monster?.groupId === group);
  const side = (state.floors[floorId]?.entities ?? []).flatMap((id) => {
    const e = state.entities[id];
    return e?.actor !== undefined && e.actor.hp > 0 && theirs(e) ? [e] : [];
  });
  return partyOnFloor(state, floorId).some(
    (member) =>
      side.some((e) => {
        const gap = distance(e.pos, member.pos);
        return gap <= 1 || (e.monster?.alert !== undefined && gap <= (boltRange(e) ?? 0) && inView(state, floorId, e.pos));
      }) || shotTargets(state, member).some(theirs),
  );
}

/**
 * The member the hunt waits on: `actor` itself if it is too hurt, else, before any fight with `foe`, the first of
 * the party on the floor who is.
 */
function waitedOn(ctx: AiCtx, foe: Entity): ActorEntity | null {
  const { state, actor } = ctx;
  if (tooHurt(ctx, actor)) return actor;
  if (fighting(state, actor.floor, foe)) return null;
  return partyOnFloor(state, actor.floor).find((m) => tooHurt(ctx, m)) ?? null;
}

/** True when something comes first that a higher baseline row doesn't already cover for every adventurer. */
function yields(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  if (actor.ai.memory.fleeing !== null || adjacentEnemies(state, actor).length > 0) return true;
  if (hpPercent(state, actor) < healBelowOf(actor, HEAL_BELOW_PERCENT) && carriesHealingPotion(state, actor)) return true;
  return isOverloaded(state, actor) || hasReviveWork(ctx);
}

/** True while there is ground `actor` could explore on its floor. */
function groundLeft(ctx: AiCtx): boolean {
  const resolved = RULE_ACTIONS.get('act.explore').resolve(ctx, undefined);
  return resolved !== null && 'request' in resolved;
}

/** True while stuck detection has set exploring aside for `actor`. */
function exploringAside({ state, actor }: AiCtx): boolean {
  const { dropped } = actor.ai.memory;
  return dropped?.action === 'act.explore' && state.turn < dropped.until;
}

/** True once `actor` won't explore further: nothing is left, or stuck detection has set exploring aside. */
const exploredOut = (ctx: AiCtx): boolean => exploringAside(ctx) || !groundLeft(ctx);

/**
 * True when `done` holds for every party member on the floor, the deciding one asked first. It never holds while one
 * is kept from ground by a foe it keeps fleeing: that member may have ground left once it has rested.
 */
function wholeParty(ctx: AiCtx, done: (member: AiCtx) => boolean): boolean {
  const { state, actor } = ctx;
  const others = partyOnFloor(state, actor.floor).filter((m) => m.id !== actor.id && m.ai !== undefined);
  if ([actor, ...others].some((m) => m.ai?.memory.fleeCycle?.blocked !== undefined)) return false;
  return done(ctx) && others.every((m) => done({ state, actor: m as AiActor }));
}

/** True while someone in the party on the floor has a way to `goal` over the ground it knows, creatures aside. */
function anyWay(state: RunState, floorId: string, goal: Pos): boolean {
  const map = buildGoalMap(memoryPathGrid(state, floorId, { closedDoorCost: OPEN_DOOR_COST }), [goal]);
  return partyOnFloor(state, floorId).some((m) => (m.pos.x === goal.x && m.pos.y === goal.y) || map.get(m.pos.x, m.pos.y) !== UNREACHABLE);
}

/** True while `actor` stands near enough the post, and sees it, to tell that the foe isn't there. */
function atPost(state: RunState, actor: AiActor, post: Pos): boolean {
  if (Math.max(Math.abs(post.x - actor.pos.x), Math.abs(post.y - actor.pos.y)) > POST_REACH) return false;
  return fieldOfView(state, actor).some((p) => p.x === post.x && p.y === post.y);
}

/**
 * Keeps `monster.hunt` for a seen foe on the actor's floor, before it decides: whether its post was found empty, when
 * the party began waiting, and whether it has given the foe up (saying so) or is having its one more try. Run by the
 * engine.
 */
export function checkContractFoe(ctx: AiCtx, emit: Emit): void {
  const { state, actor } = ctx;
  if (headingOut(state)) return;
  for (const { contract, foe } of wantedFoes(state)) {
    const target = findFoe(state, foe);
    const part = target?.monster;
    if (target === undefined || part?.sighted !== true || target.floor !== actor.floor) continue;
    const shown = inView(state, target.floor, target.pos);
    if (part.hunt?.givenUp === true) {
      if (part.hunt.retried === true || !shown || budgetSpent(state, actor) || !anyWay(state, actor.floor, target.pos)) continue;
      part.hunt = { retried: true };
    }
    const giveUp = (reason: 'budget' | 'post' | 'unreachable'): void => {
      part.hunt = { ...part.hunt, givenUp: true };
      emit({ type: 'contractFoeGivenUp', contract, reason, floor: actor.floor });
    };
    if (budgetSpent(state, actor)) {
      giveUp('budget');
      continue;
    }
    if (shown) {
      if (part.hunt?.retried === true) part.hunt = { retried: true };
      else delete part.hunt;
    } else if (part.hunt?.waitFrom !== undefined && state.turn - part.hunt.waitFrom >= FOE_POST_WAIT_TURNS) {
      // Once begun, the wait runs out wherever the party has got to.
      giveUp('post');
      continue;
    } else if (part.post !== undefined && atPost(state, actor, part.post)) {
      part.hunt = { ...part.hunt, missed: true };
      if (wholeParty(ctx, exploredOut)) part.hunt = { ...part.hunt, waitFrom: part.hunt.waitFrom ?? state.turn };
    }
    // No way there and no ground left that could open one: a creature in the way or unseen ground isn't that.
    const goal = shown ? target.pos : part.post;
    if (goal !== undefined && !anyWay(state, actor.floor, goal) && wholeParty(ctx, (member) => !groundLeft(member))) giveUp('unreachable');
  }
}

/**
 * True while a slay contract keeps the party from heading down early (ETH-026, `cond.delve_ready`): until its foe
 * is seen, on the floors of its stratum above the last; once seen, on the foe's own floor until it is given up.
 */
export function foeHoldsFloor(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  const wanted = wantedFoes(state);
  if (wanted.length === 0 || budgetSpent(state, actor)) return false;
  const span = floorSpan(state, actor.floor);
  const depth = state.dungeon.nodes[actor.floor]?.depth ?? 0;
  return wanted.some(({ foe }) => {
    const target = findFoe(state, foe);
    if (target?.monster?.sighted === true) return target.floor === actor.floor && target.monster.hunt?.givenUp !== true;
    return span?.stratum === foe.stratum && depth < span.to;
  });
}

const no = { ok: false, detail: '' } as const;
const seen = (name: string) => `${name} has been seen on this floor`;

/** True while a seen foe is being gone after and someone in the party is too hurt for it. */
export const COND_FOE_WAITS = defineCondition({
  id: 'cond.contract_foe_waits',
  name: 'Contract foe can wait',
  description:
    'True while a slay contract’s foe has been seen on this floor and can be reached (or someone is shut out by a foe they keep ' +
    'fleeing), and someone in the party on this floor ' +
    `is below ${FOE_HUNT_MIN_HP_PERCENT}% HP or can’t get past a foe it keeps fleeing. Not while the party is heading out, ` +
    'rallying or led by a member under your control, nor once time on the floor is up.',
  parse: noParams,
  evaluate(ctx) {
    if (wantedFoes(ctx.state).length === 0 || ordered(ctx)) return no;
    const hunt = restFor(ctx);
    return hunt === null || waitedOn(ctx, hunt.target) === null ? no : { ok: true, detail: seen(hunt.name) };
  },
  describe: () => 'someone is too hurt to go after a contract foe',
});

/** Rest, or stay with whoever is resting, before going after the foe. */
export const ACT_WAIT_BEFORE_FOE = defineRuleAction({
  id: 'act.wait_before_foe',
  name: 'Recover before the hunt',
  description:
    'An injured member rests before the hunt. Allies wait within the formation’s close distance, ' +
    `at most ${HUNT_REGROUP_LIMIT} tiles away, then go after the foe together. Waiting here never counts as being stuck.`,
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const hunt = restFor(ctx);
    const hurt = hunt === null ? null : waitedOn(ctx, hunt.target);
    if (hunt === null || hurt === null) return null;
    const hp = `HP ${Math.round(hpPercent(state, hurt))}%`;
    if (hurt.id === actor.id) return { request: { id: 'wait' }, detail: `resting before going after ${hunt.name}, ${hp}` };
    const gap = Math.max(Math.abs(hurt.pos.x - actor.pos.x), Math.abs(hurt.pos.y - actor.pos.y));
    if (gap > Math.min(HUNT_REGROUP_LIMIT, partyCohesionOf(actor).close)) {
      const paths = aiPathGrid(ctx);
      const map = buildGoalMap(paths, [hurt.pos]);
      if (map.get(actor.pos.x, actor.pos.y) !== UNREACHABLE) {
        const walk = followMap(ctx, paths, map, `going back to ${nameOf(hurt)} before going after ${hunt.name}`);
        if (walk !== null) return walk;
      }
    }
    return { request: { id: 'wait' }, detail: `waiting for ${nameOf(hurt)} to recover before going after ${hunt.name} (${hp})`, waitingFor: hurt.id };
  },
  describe: () => 'rest before going after the contract foe',
});

/** True when a slay contract's foe has been seen on this floor and nothing more urgent stands in the way. */
export const COND_FOE_SIGHTED = defineCondition({
  id: 'cond.contract_foe_sighted',
  name: 'Contract foe seen',
  description:
    'True when a slay contract’s foe has been seen on this floor and can be reached, and the adventurer is not running away, ' +
    'in need of healing, overloaded, reviving or rallying, nor is the party heading out or led by a member under your control. ' +
    'False once the foe is given up: after waiting at its empty post, when there is no way to it, or once time on the floor ' +
    'is up. Seeing it again starts one more try.',
  parse: noParams,
  evaluate(ctx) {
    if (wantedFoes(ctx.state).length === 0 || ordered(ctx) || yields(ctx)) return no;
    const hunt = huntGoal(ctx);
    return hunt === null ? no : { ok: true, detail: seen(hunt.name) };
  },
  describe: () => 'a contract foe has been seen',
});

const turns = (n: number) => `${n} ${n === 1 ? 'turn' : 'turns'}`;

/** Walk to the foe where it can be seen, else to its post, and wait there. */
export const ACT_HUNT_FOE = defineRuleAction({
  id: 'act.hunt_contract_foe',
  name: 'Hunt the contract foe',
  description:
    'Go after a slay contract’s foe once it has been seen: walk to it while it is in sight, else to the post it keeps. If it ' +
    `isn’t there, explore the rest of the floor, then wait at the post ${FOE_POST_WAIT_TURNS} turns before giving it up.`,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const hunt = huntGoal(ctx);
    if (hunt === null) return null;
    const { goal, name } = hunt;
    // Its post was empty: look over the rest of the floor before going back to wait.
    if (!hunt.shown && hunt.target.monster?.hunt?.missed === true && !exploredOut(ctx)) return null;
    if (!hunt.shown && atPost(ctx.state, ctx.actor, goal)) {
      return { request: { id: 'wait' }, detail: `waiting at ${name}’s post for it to show`, goal, idle: true };
    }
    const paths = aiPathGrid(ctx);
    const map = buildGoalMap(paths, [goal]);
    const cost = map.get(ctx.actor.pos.x, ctx.actor.pos.y);
    return followMap(ctx, paths, map, `going for ${name}, ${turns(turnsTo(paths, map, ctx.actor.pos, cost))} away`);
  },
  describe: () => 'hunt the contract foe',
});

/** True while a seen foe is being gone after, so the party must not go down without it. */
export const COND_FOE_HELD = defineCondition({
  id: 'cond.contract_foe_held',
  name: 'Contract foe still here',
  description:
    'True while a slay contract’s foe has been seen on this floor, can be reached and hasn’t been given up. Not while the party ' +
    'is heading out, rallying or led by a member under your control.',
  parse: noParams,
  evaluate(ctx) {
    if (wantedFoes(ctx.state).length === 0 || ordered(ctx)) return no;
    const hunt = huntGoal(ctx);
    return hunt === null ? no : { ok: true, detail: seen(hunt.name) };
  },
  describe: () => 'a contract foe is still on this floor',
});

/** Stay on the floor: what an adventurer does when it can't hunt just now and would otherwise go down. */
export const ACT_HOLD_FOR_FOE = defineRuleAction({
  id: 'act.hold_for_contract_foe',
  name: 'Stay for the contract foe',
  description: 'Wait on the floor rather than go down while a slay contract’s foe is still being gone after here.',
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const hunt = huntGoal(ctx);
    return hunt === null ? null : { request: { id: 'wait' }, detail: `staying on this floor for ${hunt.name}` };
  },
  describe: () => 'stay on the floor for the contract foe',
});

/**
 * The baseline's rows: rest before the hunt and the hunt (`ai/engine.ts` checks both just above exploring), then the
 * hold (just above going down). Indexed past the rest of the baseline.
 */
export const FOE_BASELINE: readonly [Rule, Rule, Rule] = [
  { condition: { id: COND_FOE_WAITS.id }, action: { id: ACT_WAIT_BEFORE_FOE.id }, enabled: true },
  { condition: { id: COND_FOE_SIGHTED.id }, action: { id: ACT_HUNT_FOE.id }, enabled: true },
  { condition: { id: COND_FOE_HELD.id }, action: { id: ACT_HOLD_FOR_FOE.id }, enabled: true },
];
