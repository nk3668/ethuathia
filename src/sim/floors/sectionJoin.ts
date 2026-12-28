/**
 * Joining a stored bonus section to its floor (ETH-302), and the invariant for `Floor.section`.
 * The floor only ever grows to the right or down, so no position moves; what is stored by tile
 * index (`y * width + x`) is re-keyed when the width changes. In play only `openGate` calls
 * `joinSection` (ETH-303, `gates.ts`).
 */
import { Grid } from '../../core';
import type { Pos } from '../../core';
import { BONUS_SECTIONS } from '../../content';
import { getFloor, populateFloor } from '../entities';
import { registerInvariant } from '../invariants';
import { addGroveKeepers } from './groveKeepers';
import { rekeyKnownItems, rekeyTiles } from '../items/inventory';
import { Terrain } from '../state';
import type { BonusSection, FloorId, FloorMemory, RunState } from '../state';

/** A copy of `grid` at the top left of a `width` x `height` one filled with `fill`. */
function grown(grid: Grid, width: number, height: number, fill: number): Grid {
  const out = new Grid(width, height, 'u8', fill);
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) out.set(x, y, grid.get(x, y));
  }
  return out;
}

/**
 * A survey's map (ETH-307) grows with the floor. The gate and tunnel tiles are taken off it, as they are new
 * ground, to be seen: it normally holds only the gate, as rock.
 */
function growMapped(memory: FloorMemory, section: BonusSection, oldWidth: number, width: number, height: number): void {
  const mapped = memory.mapped;
  if (mapped === undefined) return;
  const terrain = grown(Grid.wrap(mapped.terrain), width, height, 0);
  if (width !== oldWidth) mapped.features = rekeyTiles(mapped.features, oldWidth, width);
  for (const p of [section.gate, ...section.tunnel]) {
    terrain.set(p.x, p.y, 0);
    Reflect.deleteProperty(mapped.features, p.y * width + p.x);
  }
  mapped.terrain = terrain.toBuffer();
}

/**
 * Makes floor `floorId`'s stored section part of the floor: enlarges its terrain and the party's
 * memory, carves the gate and tunnel, and creates the section's features, items and monsters.
 * Returns false, changing nothing, if the floor has no section still waiting. Don't keep a grid
 * wrapped from the floor's terrain across the call.
 */
export function joinSection(state: RunState, floorId: FloorId): boolean {
  const floor = getFloor(state, floorId);
  const section = floor.section;
  const stored = section?.stored;
  if (section === undefined || stored === undefined) return false;
  const old = Grid.wrap(floor.terrain);
  const { area } = section;
  const width = Math.max(old.width, area.x + area.w);
  const height = Math.max(old.height, area.y + area.h);

  const terrain = grown(old, width, height, Terrain.Wall);
  const own = Grid.wrap(stored.terrain);
  for (let y = 0; y < area.h; y++) {
    for (let x = 0; x < area.w; x++) terrain.set(area.x + x, area.y + y, own.get(x, y));
  }
  for (const p of [section.gate, ...section.tunnel]) terrain.set(p.x, p.y, Terrain.Floor);
  floor.terrain = terrain.toBuffer();

  const memory = state.memory[floorId];
  if (memory === undefined) throw new Error(`Floor "${floorId}" has no party memory`);
  memory.terrain = grown(Grid.wrap(memory.terrain), width, height, 0).toBuffer();
  if (width !== old.width) {
    memory.features = rekeyTiles(memory.features, old.width, width);
    rekeyKnownItems(state, floorId, old.width, width);
  }
  growMapped(memory, section, old.width, width, height);

  delete section.stored;
  // A gate already seen is open from now (ETH-303); one never seen is never made, as there is nothing sealed.
  for (const id of floor.entities) {
    const part = state.entities[id]?.feature;
    if (part?.kind === 'gate') part.open = true;
  }
  // The section's groups were numbered when the floor was planned; a surge or respawn since may have used those numbers.
  const taken = floor.entities.reduce((n, id) => Math.max(n, state.entities[id]?.monster?.groupId ?? 0), 0);
  const first = stored.spawns.reduce((n, s) => Math.min(n, s.monster?.groupId ?? n), Infinity);
  for (const { monster } of stored.spawns) {
    if (monster?.groupId !== undefined) monster.groupId = taken + 1 + monster.groupId - first;
  }
  populateFloor(state, floorId, stored);
  addGroveKeepers(state, floor);
  return true;
}

registerInvariant('floors.section', (state) => {
  const problems: string[] = [];
  for (const [floorId, floor] of Object.entries(state.floors)) {
    const section = floor.section;
    if (section === undefined) continue;
    const say = (why: string) => problems.push(`floor "${floorId}" section: ${why}`);
    if (!BONUS_SECTIONS.has(section.type)) say(`unknown type "${section.type}"`);
    const terrain = Grid.wrap(floor.terrain);
    const { area, stored, gate } = section;
    const inArea = (p: Pos) => p.x >= area.x && p.y >= area.y && p.x < area.x + area.w && p.y < area.y + area.h;
    if (!terrain.inBounds(gate.x, gate.y)) {
      say(`the gate (${gate.x}, ${gate.y}) is outside the floor`);
      continue;
    }
    if (stored === undefined) {
      if (area.x + area.w > terrain.width || area.y + area.h > terrain.height) say('was joined but reaches outside the floor');
      else if (terrain.get(gate.x, gate.y) === Terrain.Wall) say('was joined but its gate is still rock');
      continue;
    }
    if (section.side === 'right' ? area.x !== terrain.width : area.y !== terrain.height) say(`is not against the floor's ${section.side} edge`);
    for (const p of [gate, ...section.tunnel]) {
      if (terrain.inBounds(p.x, p.y) && terrain.get(p.x, p.y) !== Terrain.Wall) say(`(${p.x}, ${p.y}) on the way in is already open`);
    }
    if (stored.terrain.width !== area.w || stored.terrain.height !== area.h) {
      say(`stores ${stored.terrain.width}x${stored.terrain.height} terrain for a ${area.w}x${area.h} area`);
      continue;
    }
    const own = Grid.wrap(stored.terrain);
    for (const { pos } of [...stored.features, ...stored.items, ...stored.spawns]) {
      if (!inArea(pos) || own.get(pos.x - area.x, pos.y - area.y) === Terrain.Wall) say(`places something at (${pos.x}, ${pos.y}), not on its ground`);
    }
  }
  return problems;
});
