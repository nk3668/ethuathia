/**
 * Getting around, for rule actions: the path grid an adventurer plans on, the exploration
 * frontier, and turning one step along a goal map into an action.
 */
import { DIRS_8 } from '../../core';
import type { Grid, Pos } from '../../core';
import { ITEMS, MONSTERS, weaponRange } from '../../content';
import { shownName } from '../combat/overlay';
import { allyHoldingVents, walkWouldKill } from '../combat/ventAi';
import { equippedIn } from '../items/equipment';
import { blockerAt, featureAt, getEntity, getFloor, isStanding, walksFire } from '../entities';
import { visitBar } from '../floors/sectionBar';
import { insideGrove } from '../floors/groveKeeperState';
import { immobilizingStatus } from '../stats/statuses';
import { buildGoalMap, memoryPathGrid, OPEN_DOOR_COST, pathAlong, stepToward, ventsClosed } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { computeFov } from '../fov';
import { canSee, getMemory, knownSightBlockers, sightRadius } from '../perception';
import { isVent } from '../vents';
import { skirtCaches } from './cacheAvoid';
import type { Skirted } from './cacheAvoid';
import { AI_PATH_PENALTIES, RULE_ACTIONS } from '../registries';
import { shunsTrap } from '../traps/record';
import type { ActorEntity, Entity, RunState } from '../state';
import type { AiActor, AiCtx, Resolved, ResolveResult, RuleRef } from './types';

/**
 * Extra cost to step onto a tile an adjacent non-party actor stands on, so a route around them
 * wins when there is one that isn't much longer. They usually move on, so the tile is not blocked
 * outright.
 */
export const OCCUPIED_COST = 8;

/**
 * Extra cost to step onto an adjacent ally's tile: enough to step around them in an open room
 * (a diagonal bypass adds 1) without distorting corridor path costs (ETH-145).
 */
export const ALLY_OCCUPIED_COST = 2;

/**
 * The grid the actor plans on: the party's memory of its floor, with closed doors costing the
 * turn it takes to open them, and tiles where an adjacent actor stands costing extra
 * (`ALLY_OCCUPIED_COST` for party members, `OCCUPIED_COST` for others), or blocked outright if
 * `occupied` is `'blocked'`. Distant party members are not penalized so allies in another corridor
 * don't flip route choices. A fallen body takes up no tile (`isStanding`), so it changes nothing (ETH-407).
 */
export function aiPathGrid(ctx: AiCtx, occupied: 'costly' | 'blocked' = 'costly'): PathGrid {
  const { state, actor } = ctx;
  const paths = memoryPathGrid(state, actor.floor, { closedDoorCost: OPEN_DOOR_COST });
  const { width } = paths;
  for (const id of getFloor(state, actor.floor).entities) {
    if (id === actor.id) continue;
    const other = getEntity(state, id);
    if (!isStanding(other)) continue;
    const near = Math.abs(other.pos.x - actor.pos.x) <= 1 && Math.abs(other.pos.y - actor.pos.y) <= 1;
    if (!near || (other.groveKeeper !== undefined && !canSee(state, actor, other.pos))) continue;
    const i = other.pos.y * width + other.pos.x;
    const cost = paths.cost[i] as number;
    const extra = state.party.includes(id) ? ALLY_OCCUPIED_COST : OCCUPIED_COST;
    if (cost !== 0) paths.cost[i] = occupied === 'blocked' ? 0 : Math.min(0xffff, cost + extra);
  }
  for (const penalty of AI_PATH_PENALTIES) penalty(ctx, paths);
  return ctx.cache?.dryOnly === true ? ventsClosed(paths) : paths;
}

/**
 * The exploration frontier of the actor's floor: tiles the actor could plan to enter (non-zero
 * cost in `paths`) with at least one neighbor nobody has seen. Standing on one shows all of its
 * neighbors, since an adjacent tile is always in view, so reaching a frontier tile always
 * removes it from the frontier. On a floor a survey has mapped, see `mappedFrontier`.
 */
export function frontier(ctx: AiCtx, paths: PathGrid): Pos[] {
  return frontierSkirting(ctx, paths).tiles;
}

/**
 * `frontier` for an actor whose stance steers around guarded caches (ETH-045): the tiles, with a cache
 * room's ground left out, and the trace phrase when that changed anything (`skirtCaches`).
 */
export function frontierSkirting(ctx: AiCtx, paths: PathGrid): Skirted {
  return skirtCaches(ctx, rawFrontier(ctx, paths), paths);
}

/**
 * `rawFrontier` on a mapped floor (ETH-307). The party knows where the ground is, so each unseen tile the map shows
 * that it can walk to is a goal itself, and unseen rock on the map draws nobody. A known tile next to ground that is
 * neither seen nor mapped (an opened section) is a goal as usual. Solid rock is unmapped too, but never borders
 * mapped ground.
 */
function mappedFrontier({ state, actor }: AiCtx, paths: PathGrid, mapped: ArrayLike<number>): Pos[] {
  const seen = getMemory(state, actor.floor).terrain.cells;
  const { width, height, cost } = paths;
  const barred = visitBar(state, actor, 'explore');
  const nextToUnknown = (x: number, y: number) =>
    DIRS_8.some((d) => {
      const nx = x + d.x;
      const ny = y + d.y;
      return nx >= 0 && ny >= 0 && nx < width && ny < height && seen[ny * width + nx] === 0 && mapped[ny * width + nx] === 0;
    });
  const tiles: Pos[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (cost[i] === 0) continue;
      const open = (seen[i] === 0 && mapped[i] !== 0) || nextToUnknown(x, y);
      if (open && barred?.(x, y) !== true) tiles.push({ x, y });
    }
  }
  return tiles;
}

function rawFrontier(ctx: AiCtx, paths: PathGrid): Pos[] {
  const { state, actor } = ctx;
  const memory = getMemory(state, actor.floor);
  if (memory.mapped !== undefined) return mappedFrontier(ctx, paths, memory.mapped.terrain.cells);
  const seen = memory.terrain.cells;
  const { width, height, cost } = paths;
  const tiles: Pos[] = [];
  // An opened bonus section is explored only on a visit (ETH-376). `null` without one, so it costs nothing.
  const barred = visitBar(state, actor, 'explore');
  // Hot: runs over the whole floor at every exploring decision, so plain loops, no closures.
  for (let y = 0; y < height; y++) {
    const y0 = y > 0 ? y - 1 : 0;
    const y1 = y < height - 1 ? y + 1 : y;
    for (let x = 0; x < width; x++) {
      if (cost[y * width + x] === 0) continue;
      const x0 = x > 0 ? x - 1 : 0;
      const x1 = x < width - 1 ? x + 1 : x;
      let open = false;
      for (let ny = y0; ny <= y1 && !open; ny++) {
        for (let nx = x0; nx <= x1; nx++) {
          if (seen[ny * width + nx] === 0 && (nx !== x || ny !== y)) {
            open = true;
            break;
          }
        }
      }
      if (open && barred?.(x, y) !== true) tiles.push({ x, y });
    }
  }
  return tiles;
}

/**
 * The action that takes the actor one step down `map`: a move, opening the closed door in the
 * way, swapping places with a willing party member on the next tile (`willingToSwap`), or
 * waiting for whoever stands there to move. `null` if there is no step (the actor is at a goal or
 * can't reach one).
 */
export function followMap(ctx: AiCtx, paths: PathGrid, map: Grid, detail: string): Resolved | null {
  const { state, actor } = ctx;
  const dir = stepToward(paths, map, actor.pos);
  if (dir === null) return null;
  const goal = pathAlong(paths, map, actor.pos).at(-1);
  const withGoal = goal === undefined ? {} : { goal };
  const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
  const other = blockerAt(state, actor, actor.floor, to);
  const trade = other !== undefined && willingToSwap(ctx, other) && walkSwapSafe(ctx, other, dir, to, goal);
  // Never step from dry ground onto a vent only to be held there behind an ally (ETH-470).
  const held = other === undefined || trade ? allyHoldingVents(ctx, paths, map, to) : undefined;
  if (held !== undefined) {
    return { request: { id: 'wait' }, detail: `${detail}; waiting short of the fire vent for ${nameOf(held)} to move on`, waitingFor: held.id, ...withGoal };
  }
  if (other !== undefined && (other.groveKeeper === undefined || canSee(state, actor, other.pos))) {
    // A sleeper in the way is struck rather than waited out (ETH-097): the blow always hits, for double damage.
    if (other.monster?.asleep === true && actor.actor.faction === 'party') {
      return { request: { id: 'attack', dir }, detail: `${detail}; ${nameOf(other)} sleeps in the way, striking it first`, ...withGoal };
    }
    if (trade) {
      return { request: { id: 'swap', dir }, detail: `${detail}; squeezing past ${nameOf(other)}`, ...withGoal };
    }
    // A fighting ally in the way is not going to move: hold behind it (an action, not a fall-through) and say who is fighting (ETH-214).
    const fighter = fightAhead(state, other);
    if (fighter !== null) {
      const fight = fighter.ai?.memory.intent?.goal;
      const target = fight === undefined ? undefined : blockerAt(state, actor, actor.floor, fight);
      const foe = target?.actor?.faction === 'party' ? undefined : target;
      return {
        request: { id: 'wait' },
        detail: `holding behind ${nameOf(other)}${fighter === other ? ', who is' : `, held up behind ${nameOf(fighter)}, who is`} fighting${foe === undefined ? '' : ` ${nameOf(foe)}`}`,
        waitingFor: other.id,
        ...withGoal,
      };
    }
    return {
      request: { id: 'wait' },
      detail: `${detail}; waiting for ${nameOf(other)} to get out of the way`,
      waitingFor: other.id,
      ...withGoal,
    };
  }
  const door = featureAt(state, actor.floor, to)?.feature;
  if (door?.kind === 'door' && !door.open) return { request: { id: 'openDoor', dir }, detail: `${detail}; opening a door`, ...withGoal };
  return { request: { id: 'move', dir }, detail, ...withGoal };
}

/** Rule actions that attack, cast or tend someone in a fight: an adventurer whose last decision was one is busy and holds its ground (ETH-214). */
const FIGHTING_ACTIONS: ReadonlySet<string> = new Set([
  'act.attack_adjacent',
  'act.shoot',
  'act.cast_ability',
  'act.use_ability',
  'act.tend_ally',
  'act.disable_foe',
  'act.soften_target',
  'act.finish_wounded',
]);

/** True if `entity` holds a ranged weapon (a sling, a bow) in its main hand: it fights from behind, not up close. */
function wieldsRanged(entity: Entity): boolean {
  const item = equippedIn(entity, 'mainHand');
  return item !== null && ITEMS.has(item.def) && weaponRange(ITEMS.get(item.def)) !== undefined;
}

/** True if `entity`'s last decision was to attack, shoot or cast (so it is in a fight and should not be moved or waited out). */
export function isFighting(entity: Entity): boolean {
  const intent = entity.ai?.memory.intent;
  return intent !== null && intent !== undefined && FIGHTING_ACTIONS.has(intent.action);
}

/**
 * The fighter an adventurer is held up behind: `entity` itself if it is fighting, else whoever it waits for if that one is (or waits
 * behind) a fighter, a few links down a corridor queue. `null` if it is not held behind a fight (ETH-214).
 */
export function fightAhead(state: RunState, entity: Entity, depth = 3): Entity | null {
  if (isFighting(entity)) return entity;
  const waitingFor = entity.ai?.memory.waitingFor ?? null;
  if (waitingFor === null || depth <= 0) return null;
  const next = state.entities[waitingFor];
  return next === undefined || next.actor === undefined || next.actor.hp <= 0 ? null : fightAhead(state, next, depth - 1);
}

/** Rule actions that are loot work wherever they happen: they never walk anywhere (ETH-337). */
const SORTING_ACTIONS: ReadonlySet<string> = new Set(['act.drop_lowest', 'act.equip_upgrade', 'act.salvage_lowest']);

/** True if `entity`'s last decision was loot work on the spot: a pickup with no tile to walk to, or a drop, equip or salvage (ETH-337). */
export function isLooting(entity: Entity): boolean {
  const intent = entity.ai?.memory.intent;
  if (intent === null || intent === undefined) return false;
  return SORTING_ACTIONS.has(intent.action) || (intent.action === 'act.pick_up' && intent.goal === undefined);
}

/** `fightAhead` for loot work: `entity` is a living party member sorting loot, or waiting (a few links down a corridor queue) for one who is (ETH-337). */
export function lootAhead(state: RunState, entity: Entity, depth = 3): boolean {
  if (entity.actor === undefined || entity.actor.hp <= 0 || entity.actor.faction !== 'party') return false;
  if (isLooting(entity)) return true;
  const waitingFor = entity.ai?.memory.waitingFor ?? null;
  if (waitingFor === null || depth <= 0) return false;
  const next = state.entities[waitingFor];
  return next !== undefined && lootAhead(state, next, depth - 1);
}

/**
 * Whether `other`, standing where the actor wants to step, will trade places with it. Both must
 * be in the party, and `other` must be AI-driven and either waiting on the actor (its last
 * decision was blocked by the actor, so each wants the other's tile) or with nowhere to be (no
 * decision yet, or an idle one such as waiting). A member heading somewhere else is left alone,
 * so the actor waits behind it instead of pushing it back the way it came. Deterministic: it
 * depends only on the run state.
 */
export function willingToSwap({ state, actor }: AiCtx, other: Entity): boolean {
  if (actor.actor.faction !== 'party' || other.actor?.faction !== 'party' || other.ai === undefined) return false;
  // The player moves a possessed adventurer; the AI never pushes it around (ETH-066).
  if (other.ai.possessed === true) return false;
  if (other.groveKeeper !== undefined) {
    return insideGrove(getFloor(state, other.floor), actor.pos) && immobilizingStatus(other) === null;
  }
  // Nor does it displace one that is shooting, casting or striking: the swap would only take it off its target, and two
  // ranged heroes would trade places forever (ETH-214). A melee fighter may still come through to the front past a
  // shooter or caster, who keeps firing from behind it.
  const otherAction = other.ai.memory.intent?.action;
  const casterOrRanged = wieldsRanged(other) || otherAction === 'act.cast_ability' || otherAction === 'act.shoot';
  if (isFighting(other) && !(casterOrRanged && !wieldsRanged(actor))) return false;
  const memory = other.ai.memory;
  if (memory.waitingFor === actor.id) return true;
  const intent = memory.intent;
  return intent === null || (RULE_ACTIONS.has(intent.action) && RULE_ACTIONS.get(intent.action).idle);
}

/**
 * Whether `actor` at `actor.pos` may trade places with `other` at `to` during a walk (`followMap`, ETH-470): the trade
 * puts neither member onto a fire vent or a known trap. Damaging ground zones don't stop it, so a member can still get
 * out of one past an ally. The one exception is two members meeting head-on across a fire vent: when `other` is
 * waiting to step onto `actor.pos` itself and neither crossing would kill (`walkWouldKill`), they trade places so
 * neither bounces on and off the vent.
 */
function walkSwapSafe(ctx: AiCtx, other: Entity, dir: Pos, to: Pos, goal: Pos | undefined): boolean {
  const { state, actor } = ctx;
  if (other.actor === undefined) return false;
  const ally = other as ActorEntity;
  // A rooted ally fails `validateAction` on `swap`, letting `firstRule` fall through to `trapOverride` (ETH-046).
  if (immobilizingStatus(ally) !== null) return true;
  if (shunsTrap(state, ally, actor.pos) || shunsTrap(state, actor, to)) return false;
  const scorched = (isVent(state, actor.floor, actor.pos) && !walksFire(ally)) || (isVent(state, actor.floor, to) && !walksFire(actor));
  if (!scorched) return true;
  if (ally.ai === undefined || ally.ai.possessed === true || ally.groveKeeper !== undefined) return false;
  const { memory } = ally.ai;
  const intent = memory.intent;
  if (memory.waitingFor !== actor.id || intent === null || intent.goal === undefined || intent.idle === true) return false;
  if (!RULE_ACTIONS.has(intent.action) || RULE_ACTIONS.get(intent.action).idle) return false;
  const allyCtx: AiCtx = { state, actor: ally as AiActor };
  const allyPaths = aiPathGrid(allyCtx);
  const allyDir = stepToward(allyPaths, buildGoalMap(allyPaths, [intent.goal]), ally.pos);
  if (allyDir === null || ally.pos.x + allyDir.x !== actor.pos.x || ally.pos.y + allyDir.y !== actor.pos.y) return false;
  return !walkWouldKill(allyCtx, { id: 'move', dir: allyDir }, intent.goal) && !walkWouldKill(ctx, { id: 'swap', dir }, goal);
}

/**
 * A short name for an entity in a reason: an adventurer's name, a monster's kind with its
 * title and templates ("the roused venomous gloam rat", ETH-355) or its own name ("Vell the
 * Unbowed", ETH-117; a unique's, ETH-288), else its id.
 */
export function nameOf(entity: Entity): string {
  if (entity.adventurer !== undefined) return entity.adventurer.name;
  if (entity.groveKeeper !== undefined) return 'the grove keeper';
  if (!MONSTERS.has(entity.def)) return `entity ${entity.id}`;
  const shown = shownName(entity);
  if (shown?.proper === true) return shown.name;
  return `the ${(shown?.name ?? MONSTERS.get(entity.def).name).toLowerCase()}`;
}

/** Heading-out actions that baseline `act.rush_caster` yields to when blocked by an ally walking out (ETH-472). */
const HEADING_OUT_ACTIONS: ReadonlySet<string> = new Set([
  'act.retreat_run',
  'act.floor_net',
  'act.escort_ally',
  'act.head_out_escorted',
  'act.go_back_for_ally',
]);

/** True if `entity` (or a party member it is queued behind) is actively walking out of the floor. */
function retreatingAhead(state: RunState, entity: Entity, depth = 3): boolean {
  if (entity.actor === undefined || entity.actor.hp <= 0 || entity.actor.faction !== 'party') return false;
  const action = entity.ai?.memory.intent?.action;
  if (action !== undefined && HEADING_OUT_ACTIONS.has(action)) return true;
  const waitingFor = entity.ai?.memory.waitingFor ?? null;
  if (waitingFor === null || depth <= 0) return false;
  const next = state.entities[waitingFor];
  return next !== undefined && retreatingAhead(state, next, depth - 1);
}

/** Why stepping to `to` gives up on the caster at `goal`: it leaves known sight (no unseen terrain leak) or is farther from it. `null` if neither. */
function stepLosesCaster(state: RunState, actor: AiActor, to: Pos, goal: Pos): string | null {
  const before = Math.max(Math.abs(actor.pos.x - goal.x), Math.abs(actor.pos.y - goal.y));
  const after = Math.max(Math.abs(to.x - goal.x), Math.abs(to.y - goal.y));
  const memory = getMemory(state, actor.floor);
  const { width, height } = memory.terrain;
  const blocksSight = knownSightBlockers(memory);
  const radius = sightRadius(state, actor);
  if (!computeFov({ width, height, origin: to, radius, blocksSight }).includes(goal.y * width + goal.x)) {
    return 'heading out: rushing around this corner would lose sight of the caster';
  }
  return after > before ? 'heading out: rushing that way would first go farther from the caster' : null;
}

/**
 * While the party is heading out and not fleeing, baseline `act.rush_caster` yields to the retreat when its
 * step would swap with or wait on an ally walking out (or queued behind one), or when stepping around a
 * corner/detour would drop known sight or increase distance to the caster (ETH-472). Returns a `skipped`
 * trace note when yielding, else `resolved` unchanged.
 */
export function rushYieldsToRetreat(ctx: AiCtx, ref: RuleRef, actionId: string, resolved: ResolveResult | null): ResolveResult | null {
  const { state, actor } = ctx;
  if (ref.set !== 'baseline' || actionId !== 'act.rush_caster' || state.domains.run.leaving === null || actor.ai.memory.fleeing !== null) {
    return resolved;
  }
  if (resolved === null || !('request' in resolved)) return resolved;
  const other =
    resolved.request.id === 'swap'
      ? blockerAt(state, actor, actor.floor, { x: actor.pos.x + resolved.request.dir.x, y: actor.pos.y + resolved.request.dir.y })
      : resolved.request.id === 'wait' && resolved.waitingFor !== undefined && resolved.waitingFor !== null
        ? state.entities[resolved.waitingFor]
        : undefined;
  if (other !== undefined && retreatingAhead(state, other)) {
    return { skipped: `giving way to ${nameOf(other)}, who is heading out` };
  }
  if (resolved.request.id === 'move' && resolved.goal !== undefined) {
    const to = { x: actor.pos.x + resolved.request.dir.x, y: actor.pos.y + resolved.request.dir.y };
    const why = stepLosesCaster(state, actor, to, resolved.goal);
    if (why !== null) return { skipped: why };
  }
  return resolved;
}
