/**
 * The core domain's actions: wait, move, open door and swap places, plus the movement rules that goal maps
 * share (docs/ARCHITECTURE.md §2.3). Feature domains declare their actions in their own
 * `src/sim/<domain>/` files; `domains.ts` joins every record into `ACTIONS`.
 *
 * This is a leaf module: it never imports the composition files (`actions.ts` values,
 * `domains.ts`, `index.ts`), so any domain may import its helpers (`isStep`, `stepBlocker`).
 */
import { Grid } from '../core';
import { MONSTERS, STATUSES } from '../content';
import type { Pos } from '../core';
import { actionCost, performAction, validateAction } from './actions';
import type { ActionRecord, ActionRequest, ActorCtx } from './actions';
import { shownName } from './combat/overlay';
import { actorAt, blockerAt, entitiesAt, featureAt, getFloor, inFloorBounds, isSporeNative, isSwimmer, moveEntity } from './entities';
import { isSheltered } from './shelter';
import { insideGrove } from './floors/groveKeeperState';
import { isWalkable, SPORE_STEP_COST, Terrain, WADE_COST } from './state';
import type { Entity, FloorId, RunState } from './state';
import { scorchOnVent } from './vents';
import { drowseOnBed } from './sporeBeds';
import { springOnStep } from './traps/spring';
import { immobilizingStatus, inSight, monsterActorFields } from './stats/statuses';
import { leavesLeash } from './combat/leashBounds';

// ---------------------------------------------------------------------------------------------
// Requests

/** Spend the turn doing nothing. */
export interface WaitRequest {
  id: 'wait';
}

/** Step one tile. `dir` is a step such as `{ x: 1, y: -1 }` (north-east); see `isStep`. */
export interface MoveRequest {
  id: 'move';
  dir: Pos;
}

/** Open the closed door one step away in `dir`. */
export interface OpenDoorRequest {
  id: 'openDoor';
  dir: Pos;
}

/**
 * Trade places with the party member one step away in `dir`: the actor steps onto their tile and
 * they step onto the actor's. Only party members swap; monsters and neutral creatures never do.
 */
export interface SwapRequest {
  id: 'swap';
  dir: Pos;
}

/**
 * Step toward `dir` and do whatever that means (ETH-066): attack an enemy there, open a closed
 * door, swap places with a party member, or move. What a possessed adventurer's movement keys
 * send; `bumpTarget` says which it would be.
 */
export interface BumpRequest {
  id: 'bump';
  dir: Pos;
}

/** The core domain's action requests. */
export type CoreRequest = WaitRequest | MoveRequest | OpenDoorRequest | SwapRequest | BumpRequest;

// ---------------------------------------------------------------------------------------------
// Definitions

/**
 * Every core action, keyed by id. `ActionRecord` makes the set exhaustive: a request type
 * without a definition, or a definition without a request type, fails to compile.
 */
export const CORE_ACTIONS: ActionRecord<CoreRequest> = {
  wait: {
    id: 'wait',
    name: 'Wait',
    description: 'Do nothing for a turn.',
    tags: [],
    cost: 100,
    parse: () => ({ id: 'wait' }),
    validate: () => null,
    execute: ({ actor, emit }) => emit({ type: 'waited', actor: actor.id }),
  },

  move: {
    id: 'move',
    name: 'Move',
    description:
      'Step to a neighboring tile, diagonals included. Walls, closed doors and other creatures block the way ' +
      '(only small folk and swarms can crowd onto a tile together), and doorways can only be entered or left straight on.',
    tags: [],
    cost: 100,
    costOf: ({ state, actor }, { dir }) => stepCost(state, actor, dir),
    parse: (raw) => (isStep(raw.dir) ? { id: 'move', dir: { x: raw.dir.x, y: raw.dir.y } } : BAD_DIR),
    validate: ({ state, actor }, { dir }) => {
      const rooted = immobilizingStatus(actor);
      if (rooted !== null) return `${STATUSES.get(rooted).name}: cannot move`;
      const blocked = stepBlocker(state, actor.floor, actor.pos, dir);
      if (blocked !== null) return blocked;
      const other = blockerAt(state, actor, actor.floor, add(actor.pos, dir));
      return other === undefined ? null : `${describe(other)} is in the way`;
    },
    execute: ({ state, actor, emit }, { dir }) => {
      const from = actor.pos;
      const to = add(from, dir);
      const wades = entersWater(state, actor, from, to);
      moveEntity(state, actor.id, actor.floor, to);
      emit({ type: 'moved', actor: actor.id, from: { ...from }, to: { ...to } });
      if (wades) emit({ type: 'waded', actor: actor.id, floor: actor.floor, pos: { ...to } });
      scorchOnVent(state, actor, emit, from);
      drowseOnBed(state, actor, emit, from);
      springOnStep(state, actor, emit);
    },
  },

  openDoor: {
    id: 'openDoor',
    name: 'Open door',
    description: 'Open a closed door next to you.',
    tags: [],
    cost: 100,
    parse: (raw) => (isStep(raw.dir) ? { id: 'openDoor', dir: { x: raw.dir.x, y: raw.dir.y } } : BAD_DIR),
    validate: ({ state, actor }, { dir }) => {
      const pos = add(actor.pos, dir);
      const floor = getFloor(state, actor.floor);
      if (!inFloorBounds(floor, pos)) return 'There is no door there';
      const door = featureAt(state, actor.floor, pos)?.feature;
      if (door?.kind !== 'door') return 'There is no door there';
      return door.open ? 'The door is already open' : null;
    },
    execute: ({ state, actor, emit }, { dir }) => {
      const pos = add(actor.pos, dir);
      const door = featureAt(state, actor.floor, pos);
      if (door?.feature?.kind !== 'door') return;
      door.feature.open = true;
      if (state.party.includes(actor.id)) {
        emit({ type: 'doorOpened', actor: actor.id, door: door.id, pos });
      } else {
        const seen = inSight(state, actor);
        emit({
          type: 'doorOpened',
          actor: actor.id,
          door: door.id,
          pos,
          ...(seen ? monsterActorFields(state, actor) : { visible: false as const }),
        });
      }
    },
  },

  swap: {
    id: 'swap',
    name: 'Swap places',
    description:
      'Trade places with a friendly adventurer or Grove keeper on a neighboring tile to get past them ' +
      'in a narrow passage. The same walls, ' +
      'doors and doorway rules as a move apply to both of them. Only the one who asks spends the turn.',
    tags: [],
    cost: 100,
    costOf: ({ state, actor }, { dir }) => stepCost(state, actor, dir),
    parse: (raw) => (isStep(raw.dir) ? { id: 'swap', dir: { x: raw.dir.x, y: raw.dir.y } } : BAD_DIR),
    validate: ({ state, actor }, { dir }) => {
      const rooted = immobilizingStatus(actor);
      if (rooted !== null) return `${STATUSES.get(rooted).name}: cannot move`;
      const blocked = stepBlocker(state, actor.floor, actor.pos, dir);
      if (blocked !== null) return blocked;
      const to = add(actor.pos, dir);
      const other = actorAt(state, actor.floor, to);
      if (other === undefined) return 'There is nobody there to swap places with';
      if (actor.actor.faction !== 'party' || other.actor?.faction !== 'party') {
        return `${describe(other)} is not in the party`;
      }
      const otherRooted = immobilizingStatus(other);
      if (otherRooted !== null) return `${describe(other)} is ${STATUSES.get(otherRooted).name.toLowerCase()} and cannot swap places`;
      return stepBlocker(state, actor.floor, to, { x: -dir.x, y: -dir.y });
    },
    execute: ({ state, actor, emit }, { dir }) => {
      const from = actor.pos;
      const to = add(from, dir);
      const other = actorAt(state, actor.floor, to);
      if (other === undefined) return;
      const wades = entersWater(state, actor, from, to);
      moveEntity(state, other.id, actor.floor, from);
      moveEntity(state, actor.id, actor.floor, to);
      emit({ type: 'swapped', actor: actor.id, other: other.id, from: { ...from }, to: { ...to } });
      if (wades) emit({ type: 'waded', actor: actor.id, floor: actor.floor, pos: { ...to } });
      scorchOnVent(state, actor, emit, from);
      scorchOnVent(state, other, emit, to);
      drowseOnBed(state, actor, emit, from);
      drowseOnBed(state, other, emit, to);
      springOnStep(state, actor, emit);
      springOnStep(state, other, emit);
    },
  },

  bump: {
    id: 'bump',
    name: 'Step or strike',
    description:
      'Head one tile toward a direction and do what that takes: attack an enemy standing there, open a closed door or a gate, ' +
      'swap places with a party member, or step onto the tile. The movement keys of a possessed adventurer do this.',
    tags: [],
    cost: 100,
    // A bump is whatever it comes to (attack, door, swap or move): it costs what that costs.
    costOf: (ctx, { dir }) => {
      const target = bumpTarget(ctx, dir);
      return typeof target === 'string' ? 100 : actionCost(ctx.state, ctx.actor, target);
    },
    parse: (raw) => (isStep(raw.dir) ? { id: 'bump', dir: { x: raw.dir.x, y: raw.dir.y } } : BAD_DIR),
    validate: (ctx, { dir }) => {
      const target = bumpTarget(ctx, dir);
      return typeof target === 'string' ? target : null;
    },
    execute: ({ state, actor, emit }, { dir }) => {
      const target = bumpTarget({ state, actor }, dir);
      if (typeof target !== 'string') performAction(state, actor, target, emit);
    },
  },
};

/** What a bump toward `dir` tries, in order: the first the actor can do is taken. */
const BUMP_ORDER = ['attack', 'openDoor', 'openGate', 'swap', 'move'] as const;

/**
 * The action a bump toward `dir` comes to (attack, open the door, swap places or move), or why
 * none can be done: the reason a plain move would fail. Changes nothing.
 */
export function bumpTarget({ state, actor }: ActorCtx, dir: Pos): ActionRequest | string {
  let reason = 'Nothing can be done there';
  // A sealed gate says why it stays shut (ETH-303), rather than the move's "a wall is in the way".
  let gateReason: string | undefined;
  const ahead = featureAt(state, actor.floor, add(actor.pos, dir))?.feature;
  for (const id of BUMP_ORDER) {
    const request = { id, dir: { x: dir.x, y: dir.y } } as ActionRequest;
    const why = validateAction(state, actor, request);
    if (why === null) return request;
    if (id === 'move') reason = why;
    if (id === 'openGate' && ahead?.kind === 'gate' && !ahead.open) gateReason = why;
  }
  return gateReason ?? reason;
}

// ---------------------------------------------------------------------------------------------
// Movement rules

/**
 * Why a step from `from` in direction `dir` on a floor is blocked by the map, or `null` if the
 * map allows it. Creatures are not considered, so pathing (goal maps) can share these rules:
 *
 * - the target must be inside the floor and not a wall;
 * - a closed door blocks until it is opened;
 * - a doorway (a tile with a door, open or closed, or a curtain) can only be entered or left orthogonally;
 * - only the party may step onto a curtain or into the clearing behind it (ETH-305). The walker is
 *   whoever stands at `from`, so every mover and push is held to it without saying who moves.
 */
export function stepBlocker(state: RunState, floorId: FloorId, from: Pos, dir: Pos, shoved = false): string | null {
  const floor = getFloor(state, floorId);
  const to = add(from, dir);
  if (!inFloorBounds(floor, to)) return 'That is the edge of the map';
  if (!isWalkable(Grid.wrap(floor.terrain).get(to.x, to.y))) return 'A wall is in the way';
  const door = featureAt(state, floorId, to)?.feature;
  if (door?.kind === 'door' && !door.open) return 'The door is closed';
  if (dir.x !== 0 && dir.y !== 0 && (isDoorway(door) || isDoorway(featureAt(state, floorId, from)?.feature))) {
    return 'Doorways can’t be entered or left diagonally';
  }
  if (isSheltered(state, floorId, to) && entitiesAt(state, floorId, from).some((e) => e.actor !== undefined && e.actor.faction !== 'party')) {
    return 'It will not pass under the boughs';
  }
  // A leashed monster's own steps never leave its hall (ETH-312); a shove can.
  if (!shoved && leavesLeash(state, floorId, from, to)) return 'It will not leave its hall';
  if (floor.section?.grove !== undefined && !insideGrove(floor, to) && entitiesAt(state, floorId, from).some((e) => e.groveKeeper !== undefined)) {
    return 'The keeper stays in the Grove';
  }
  return null;
}

const isDoorway = (feature: Entity['feature']): boolean => feature?.kind === 'door' || feature?.kind === 'curtain';

/** True if `actor` stepping from `from` to `to` goes from dry ground into deep water (ETH-249). */
function entersWater(state: RunState, actor: Entity, from: Pos, to: Pos): boolean {
  if (actor.actor?.faction !== 'party' || isSwimmer(actor)) return false;
  const terrain = Grid.wrap(getFloor(state, actor.floor).terrain);
  return terrain.get(to.x, to.y) === Terrain.DeepWater && terrain.get(from.x, from.y) !== Terrain.DeepWater;
}

/**
 * The energy a step costs: 100, `WADE_COST` into deep water unless the stepper swims (ETH-249), or
 * `SPORE_STEP_COST` onto a spore bed unless it lives on them (ETH-325). Speed, haste and slow change how fast
 * energy builds, so a wade always takes twice as long.
 */
export function stepCost(state: RunState, actor: Entity, dir: Pos): number {
  const to = add(actor.pos, dir);
  const floor = getFloor(state, actor.floor);
  if (!inFloorBounds(floor, to)) return 100;
  const code = Grid.wrap(floor.terrain).get(to.x, to.y);
  if (code === Terrain.DeepWater) return isSwimmer(actor) ? 100 : WADE_COST;
  if (code === Terrain.SporeBed) return isSporeNative(actor) ? 100 : SPORE_STEP_COST;
  return 100;
}

/** True if `value` is a one-tile step: whole-number `x` and `y` in -1..1, not both 0. */
export function isStep(value: unknown): value is Pos {
  if (typeof value !== 'object' || value === null) return false;
  const { x, y } = value as Record<string, unknown>;
  return isUnit(x) && isUnit(y) && (x !== 0 || y !== 0);
}

const BAD_DIR = 'The direction must be one step: x and y each -1, 0 or 1, not both 0';

function isUnit(n: unknown): n is -1 | 0 | 1 {
  return n === -1 || n === 0 || n === 1;
}

function add(p: Pos, d: Pos): Pos {
  return { x: p.x + d.x, y: p.y + d.y };
}

/** A short name for an entity in a reason string. */
function describe(entity: Entity): string {
  if (entity.adventurer !== undefined) return entity.adventurer.name;
  if (!MONSTERS.has(entity.def)) return `Entity ${entity.id}`;
  const shown = shownName(entity);
  if (shown?.proper === true) return shown.name;
  const name = (shown?.name ?? MONSTERS.get(entity.def).name).toLowerCase();
  return `${/^[aeiou]/.test(name) ? 'An' : 'A'} ${name}`;
}
