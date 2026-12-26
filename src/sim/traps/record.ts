/**
 * Where a floor's traps are kept (ETH-046). One nobody has found is a `Floor.traps` record and nothing else: no
 * entity, so no snapshot, event, memory or log line can tell of it. Finding or springing it takes the record out and
 * makes its feature entity. A leaf module.
 */
import { clonePlain } from '../../core';
import type { Pos } from '../../core';
import { addEntity, getFloor } from '../entities';
import type { Entity, Floor, FloorId, HiddenTrap, RunState, TrapWork } from '../state';

const same = (a: Pos, b: Pos): boolean => a.x === b.x && a.y === b.y;

/** Lays a hidden trap on a built floor. Placement and tests use it. */
export function addTrap(state: RunState, floorId: FloorId, trap: HiddenTrap): void {
  (getFloor(state, floorId).traps ??= []).push(clonePlain(trap));
}

export function hiddenTrapAt(state: RunState, floorId: FloorId, pos: Pos): HiddenTrap | undefined {
  return getFloor(state, floorId).traps?.find((t) => same(t.pos, pos));
}

/** The known or sprung trap on a tile, if it has one. */
export function trapEntityAt(state: RunState, floorId: FloorId, pos: Pos): Entity | undefined {
  for (const id of getFloor(state, floorId).entities) {
    const e = state.entities[id];
    if (e?.feature?.kind === 'trap' && same(e.pos, pos)) return e;
  }
  return undefined;
}

/** The id of the known, armed trap the party remembers at `pos`, or `null`. */
export function knownTrapAt(state: RunState, floorId: FloorId, pos: Pos): string | null {
  const memory = state.memory[floorId];
  const feature = memory?.features[pos.y * memory.terrain.width + pos.x]?.feature;
  return feature?.kind === 'trap' && !feature.spent ? feature.trap : null;
}

/** True if `to` is a trap the party knows of and `walker` is one of them: nobody steps onto one without reason. */
export function shunsTrap(state: RunState, walker: Entity, to: Pos): boolean {
  return state.party.includes(walker.id) && knownTrapAt(state, walker.floor, to) !== null;
}

/** Records the trap in the party's memory. The tile's terrain stays as remembered, so a mark is not explored ground. */
export function rememberTrap(state: RunState, floorId: FloorId, entity: Entity): void {
  const memory = state.memory[floorId];
  if (memory === undefined || entity.feature === undefined) return;
  memory.features[entity.pos.y * memory.terrain.width + entity.pos.x] = { def: entity.def, feature: clonePlain(entity.feature) };
}

/** Takes `trap` off the hidden list and makes its entity. */
export function revealTrap(state: RunState, floorId: FloorId, trap: HiddenTrap, spent: boolean): Entity {
  const floor = getFloor(state, floorId);
  const rest = (floor.traps ?? []).filter((t) => !same(t.pos, trap.pos));
  if (rest.length === 0) delete floor.traps;
  else floor.traps = rest;
  const feature = { kind: 'trap' as const, trap: trap.def, spent, ...(trap.percent === undefined ? {} : { percent: trap.percent }) };
  return addEntity(state, { def: trap.def, floor: floorId, pos: trap.pos, feature });
}

/** The floor's search and disarm list, made on first use. */
export function trapWorkOf(floor: Floor): TrapWork {
  return (floor.trapWork ??= { spots: [], jobs: [] });
}

/** Asks for a search at `pos`, unless one was ever asked for there. */
export function addSearchSpot(floor: Floor, pos: Pos): void {
  const work = trapWorkOf(floor);
  if (!work.spots.some((s) => same(s, pos))) work.spots.push({ x: pos.x, y: pos.y });
}

/** Ends any wait on the trap at `pos`. */
export function dropDisarmJob(floor: Floor, pos: Pos): void {
  if (floor.trapWork !== undefined) floor.trapWork.jobs = floor.trapWork.jobs.filter((j) => !same(j, pos));
}
