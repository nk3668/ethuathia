/**
 * How a leashed monster fights (ETH-312): only foes it can strike without leaving its room. With none,
 * and a foe outside able to see it or its post, it takes cover, unless a foe is inside the room, seen
 * or not. It goes back once nobody outside has had either view for `LEASH_COVER_TURNS`: with the post
 * in the test, stepping into cover can't call it straight back out. It never heals for being left alone.
 *
 * `leashRules` adapts a monster's rule list; `updateLeash` (at the start of its turn) is the only
 * thing that changes state.
 */
import { DIRS_8, Grid } from '../../core';
import type { Pos } from '../../core';
import { followMap, nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, ConditionDef, Resolved, Rule, RuleActionDef } from '../ai/types';
import { getEntity, getFloor } from '../entities';
import type { Rect } from '../gen/types';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import { fieldOfView } from '../perception';
import { isWalkable } from '../state';
import type { ActorEntity, RunState } from '../state';
import { inRoom } from './leashBounds';
import { adjacentEnemies, distance, isHostile, pathGridFor, visibleEnemies } from './rules';

/** Turns a leashed monster stays under cover after the last foe outside lost sight of its post. */
export const LEASH_COVER_TURNS = 6;

/** Plain-data leash on a monster's `MonsterPart`, beside the `homeRoom` it never leaves. */
export interface MonsterLeash {
  /** Where it stands while nothing calls it away. */
  post: Pos;
  /** Set while it keeps out of the line of fire. */
  coverUntil?: number;
}

const same = (a: Pos, b: Pos): boolean => a.x === b.x && a.y === b.y;

function walkable(state: RunState, actor: ActorEntity, pos: Pos): boolean {
  const terrain = Grid.wrap(getFloor(state, actor.floor).terrain);
  return terrain.inBounds(pos.x, pos.y) && isWalkable(terrain.get(pos.x, pos.y));
}

/** The room's tiles a blow at `foe` can be struck from: the foe's own if inside, and those beside it. */
function strikeTiles(state: RunState, actor: ActorEntity, room: Rect, foe: Pos): Pos[] {
  const beside = DIRS_8.map((d) => ({ x: foe.x + d.x, y: foe.y + d.y })).filter((p) => inRoom(p, room) && walkable(state, actor, p));
  return inRoom(foe, room) ? [foe, ...beside] : beside;
}

/** The foes in sight it can get at from inside its room, nearest first. */
export function reachableFoes(state: RunState, actor: ActorEntity): ActorEntity[] {
  const room = actor.monster?.homeRoom;
  if (room === undefined) return [];
  return visibleEnemies(state, actor).filter((foe) => distance(foe.pos, actor.pos) <= 1 || strikeTiles(state, actor, room, foe.pos).length > 0);
}

/** Living foes of `actor` inside its room, or outside it, whether it sees them or not. */
function foesAbout(state: RunState, actor: ActorEntity, room: Rect, inside: boolean): ActorEntity[] {
  return getFloor(state, actor.floor)
    .entities.map((id) => getEntity(state, id))
    .filter((e): e is ActorEntity => e.actor !== undefined && e.actor.hp > 0 && inRoom(e.pos, room) === inside && isHostile(actor, e));
}

/** The tiles any foe outside the room can see, as `y * width + x`. */
function underFire(state: RunState, actor: ActorEntity, room: Rect): Set<number> {
  const { width } = getFloor(state, actor.floor).terrain;
  const seen = new Set<number>();
  for (const foe of foesAbout(state, actor, room, false)) for (const p of fieldOfView(state, foe)) seen.add(p.y * width + p.x);
  return seen;
}

/** Starts, keeps up or drops the cover of a leashed monster. */
export function updateLeash(state: RunState, actor: ActorEntity): void {
  const { leash, homeRoom } = actor.monster ?? {};
  if (leash === undefined || homeRoom === undefined) return;
  if (reachableFoes(state, actor).length > 0) {
    delete leash.coverUntil;
    return;
  }
  // With a foe in its hall it does not hide from one outside.
  if (foesAbout(state, actor, homeRoom, true).length === 0) {
    const { width } = getFloor(state, actor.floor).terrain;
    const fire = underFire(state, actor, homeRoom);
    if (fire.has(leash.post.y * width + leash.post.x) || fire.has(actor.pos.y * width + actor.pos.x)) {
      leash.coverUntil = state.turn + LEASH_COVER_TURNS;
      return;
    }
  }
  if (leash.coverUntil !== undefined && leash.coverUntil <= state.turn) delete leash.coverUntil;
}

const hold = (detail: string): Resolved => ({ request: { id: 'wait' }, detail, idle: true });

/** A step toward the nearest of `goals`, or `null` with no way there. */
function walk(ctx: AiCtx, goals: readonly Pos[], detail: string, avoid?: ReadonlySet<number>): Resolved | null {
  if (goals.length === 0) return null;
  const paths = pathGridFor(ctx);
  for (const i of avoid ?? []) paths.cost[i] = 0;
  const map = buildGoalMap(paths, goals);
  if (map.get(ctx.actor.pos.x, ctx.actor.pos.y) === UNREACHABLE) return null;
  return followMap(ctx, paths, map, detail);
}

function roomTiles(state: RunState, actor: ActorEntity, room: Rect): Pos[] {
  const tiles: Pos[] = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) if (walkable(state, actor, { x, y })) tiles.push({ x, y });
  }
  return tiles;
}

export const COND_LEASH_STRAYED = defineCondition({
  id: 'cond.leash_strayed',
  name: 'Forced out of its hall',
  description: 'True while a creature that keeps to its hall has been shoved out of it.',
  parse: noParams,
  evaluate({ actor }) {
    const { leash, homeRoom } = actor.monster ?? {};
    return { ok: leash !== undefined && homeRoom !== undefined && !inRoom(actor.pos, homeRoom), detail: '' };
  },
  describe: () => 'forced out of its hall',
});

export const COND_LEASH_COVER = defineCondition({
  id: 'cond.leash_cover',
  name: 'Under fire from outside',
  description: 'True while a foe outside its hall has lately had it in sight and no foe can be got at from inside.',
  parse: noParams,
  evaluate({ state, actor }) {
    const until = actor.monster?.leash?.coverUntil;
    return { ok: until !== undefined && until > state.turn && reachableFoes(state, actor).length === 0, detail: '' };
  },
  describe: () => 'under fire from outside its hall',
});

export const ACT_LEASH_RETURN = defineRuleAction({
  id: 'act.leash_return',
  name: 'Return to the hall',
  description: 'Walk straight back into the hall it keeps to, striking a foe that holds the way.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const room = actor.monster?.homeRoom;
    if (room === undefined) return null;
    const step = walk(ctx, roomTiles(state, actor, room), 'returning to its hall');
    if (step?.waitingFor === undefined) return step;
    // Whoever holds the next step home: a foe is struck, and behind an ally so is a foe beside it.
    const other = getEntity(state, step.waitingFor);
    if (!isHostile(actor, other)) return adjacentEnemies(state, actor).length > 0 ? null : step;
    const dir = { x: other.pos.x - actor.pos.x, y: other.pos.y - actor.pos.y };
    return { request: { id: 'attack', dir }, detail: `attacking ${nameOf(other)}, who is in its way home`, goal: { ...other.pos } };
  },
  describe: () => 'return to its hall',
});

export const ACT_LEASH_COVER = defineRuleAction({
  id: 'act.leash_cover',
  name: 'Take cover',
  description: 'Move to a part of its hall that no foe outside can see, and wait there.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const room = actor.monster?.homeRoom;
    if (room === undefined) return null;
    const { width } = getFloor(state, actor.floor).terrain;
    const fire = underFire(state, actor, room);
    const waiting = hold('keeping out of the line of fire');
    if (!fire.has(actor.pos.y * width + actor.pos.x)) return waiting;
    const hidden = roomTiles(state, actor, room).filter((p) => !fire.has(p.y * width + p.x));
    return walk(ctx, hidden, 'taking cover') ?? waiting;
  },
  describe: () => 'take cover',
});

export const ACT_LEASH_ENGAGE = defineRuleAction({
  id: 'act.leash_engage',
  name: 'Close in within its hall',
  description: 'Walk toward the nearest foe in sight that can be struck without leaving its hall.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const room = actor.monster?.homeRoom;
    const [foe] = reachableFoes(state, actor);
    if (room === undefined || foe === undefined) return null;
    return walk(ctx, strikeTiles(state, actor, room, foe.pos), `closing in on ${nameOf(foe)}`);
  },
  describe: () => 'close in within its hall',
});

export const ACT_LEASH_HOLD = defineRuleAction({
  id: 'act.leash_hold',
  name: 'Hold its post',
  description: 'Stand at its post, after looking where a foe was noticed inside its hall, or seeking one out while the post is under fire.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const { leash, homeRoom, alert } = actor.monster ?? {};
    if (leash === undefined || homeRoom === undefined) return null;
    const intruders = foesAbout(state, actor, homeRoom, true);
    const fire = underFire(state, actor, homeRoom);
    const { width } = getFloor(state, actor.floor).terrain;
    // Its post in a shooter's view and a foe in its hall that it can't see: it goes to find that one.
    if (intruders.length > 0 && fire.has(leash.post.y * width + leash.post.x)) {
      const step = walk(ctx, intruders.flatMap((foe) => strikeTiles(state, actor, homeRoom, foe.pos)), 'looking for a foe in its hall');
      if (step !== null) return step;
    }
    if (alert !== undefined && state.turn <= alert.untilTurn && inRoom(alert.pos, homeRoom) && !same(alert.pos, actor.pos)) {
      const step = walk(ctx, [alert.pos], 'looking for a foe in its hall');
      if (step !== null) return step;
    }
    if (same(leash.post, actor.pos)) return hold('holding its post');
    // With no foe in the hall, never back through a view from outside, which would only send it into cover again.
    return walk(ctx, [leash.post], 'returning to its post', intruders.length > 0 ? undefined : fire) ?? hold('holding its ground');
  },
  describe: () => 'hold its post',
});

export const LEASH_CONDITIONS: readonly ConditionDef[] = [COND_LEASH_STRAYED, COND_LEASH_COVER];
export const LEASH_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_LEASH_RETURN, ACT_LEASH_COVER, ACT_LEASH_ENGAGE, ACT_LEASH_HOLD];

/** What replaces each of a monster's own actions that could carry it out of its hall. */
const HELD: Readonly<Record<string, string>> = { 'act.approach_enemy': ACT_LEASH_ENGAGE.id, 'act.wander': ACT_LEASH_HOLD.id, 'act.tether_wander': ACT_LEASH_HOLD.id, 'act.patrol': ACT_LEASH_HOLD.id };

/** A monster's rules with the leash on: getting back and taking cover first, and no pursuit out of the hall. */
export function leashRules(rules: readonly Rule[]): Rule[] {
  return [
    { condition: { id: COND_LEASH_STRAYED.id }, action: { id: ACT_LEASH_RETURN.id }, enabled: true },
    { condition: { id: COND_LEASH_COVER.id }, action: { id: ACT_LEASH_COVER.id }, enabled: true },
    ...rules
      // A posted monster has a post to get back to, so it never hangs still where it was left (ETH-415).
      .filter((r) => r.action.id !== 'act.pursue_alert' && r.action.id !== 'act.hold_still')
      .map((r) => {
        const held = HELD[r.action.id];
        return held === undefined ? r : { ...r, action: { id: held } };
      }),
  ];
}
