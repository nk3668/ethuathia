/**
 * The Elder Grove's layout (ETH-305): a tree-lined ring round a walled clearing whose one opening is
 * on the side away from the entrance, hung with a curtain (`sim/shelter.ts`). The stored encounter
 * supplies the offer when keepers join the floor. Predators from the floor's own pool patrol the ring.
 *
 * Trees are rock: a terrain of their own would need its look, pathing and sight rules for no change
 * in play.
 */
import type { Pos } from '../../core';
import { FEATURE_GROVE_KEEPERS, FEATURE_WILLOW_CURTAIN, ENCOUNTER_GROVE_KEEPERS } from '../../content';
import { newMonster, monstersForDanger, pickWeightedForDanger } from '../combat/monsters';
import { getFloor } from '../entities';
import { registerInvariant } from '../invariants';
import { curtainsOn, inClearing, onCurtain } from '../shelter';
import { canStandOn, Terrain } from '../state';
import { encounterPart } from './encounters';
import { reachPopulation } from './sectionDensity';
import type { SectionBuilderDef, SectionDraft } from './sectionTypes';

/** No predator starts closer than this to the entrance, so nobody walks into a fight. */
const ENTRANCE_CLEARANCE = 9;
/** Trees of the ring stand this far apart, so two free tiles always run between them. */
const TREE_SPACING = 4;

interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

const near = (a: Pos, b: Pos, by: number): boolean => Math.abs(a.x - b.x) <= by && Math.abs(a.y - b.y) <= by;

/** True if `(x, y)` is within `by` tiles of `box`. */
const nearBox = (box: Box, x: number, y: number, by: number): boolean => x >= box.x0 - by && x <= box.x1 + by && y >= box.y0 - by && y <= box.y1 + by;

/** The clearing's wall, centered in the section. */
function clearingWall({ area }: SectionDraft): Box {
  // Both grow with the section: 10 x 8 inside at 38 x 24, 14 x 11 at 52 x 32.
  const w = Math.round(area.w * 0.26);
  const h = Math.round(area.h * 0.34);
  const x0 = area.x + Math.floor((area.w - w - 2) / 2);
  const y0 = area.y + Math.floor((area.h - h - 2) / 2);
  return { x0, y0, x1: x0 + w + 1, y1: y0 + h + 1 };
}

/** Opens the whole inside of the section, then puts back the trees and the clearing's wall. */
function carve(draft: SectionDraft, wall: Box, keepClear: readonly Pos[]): void {
  const { area, terrain, rng } = draft;
  const right = area.x + area.w - 1;
  const bottom = area.y + area.h - 1;
  for (let y = area.y + 1; y < bottom; y++) {
    for (let x = area.x + 1; x < right; x++) terrain.set(x, y, Terrain.Floor);
  }
  const tree = (x: number, y: number): void => {
    if (!keepClear.some((p) => near(p, { x, y }, 2))) terrain.set(x, y, Terrain.Wall);
  };
  // The tree line along the edge: single trunks, never two side by side.
  for (let x = area.x + 2; x < right - 1; x += rng.int(2, 3)) {
    tree(x, area.y + 1);
    tree(x, bottom - 1);
  }
  for (let y = area.y + 3; y < bottom - 2; y += rng.int(2, 3)) {
    tree(area.x + 1, y);
    tree(right - 1, y);
  }
  // Clumps through the ring, one to a cell, clear of the edge lanes and the clearing's wall.
  for (let cy = area.y + 3; cy < bottom - 3; cy += TREE_SPACING) {
    for (let cx = area.x + 3; cx < right - 3; cx += TREE_SPACING) {
      const x = cx + rng.int(0, 1);
      const y = cy + rng.int(0, 1);
      const w = rng.int(1, 2);
      const h = rng.int(1, 2);
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          if (x + dx < right - 2 && y + dy < bottom - 2 && !nearBox(wall, x + dx, y + dy, 1)) tree(x + dx, y + dy);
        }
      }
    }
  }
  for (let y = wall.y0; y <= wall.y1; y++) {
    for (let x = wall.x0; x <= wall.x1; x++) {
      if (x === wall.x0 || x === wall.x1 || y === wall.y0 || y === wall.y1) terrain.set(x, y, Terrain.Wall);
    }
  }
}

/** The floor tiles of a loop halfway between the edge and the clearing's wall, in walking order. */
function ringLoop(draft: SectionDraft, wall: Box): { loop: Pos[]; corners: Pos[] } {
  const { area, terrain } = draft;
  const x0 = Math.floor((area.x + wall.x0) / 2);
  const x1 = Math.ceil((area.x + area.w - 1 + wall.x1) / 2);
  const y0 = Math.floor((area.y + wall.y0) / 2);
  const y1 = Math.ceil((area.y + area.h - 1 + wall.y1) / 2);
  const path: Pos[] = [];
  for (let x = x0; x < x1; x++) path.push({ x, y: y0 });
  for (let y = y0; y < y1; y++) path.push({ x: x1, y });
  for (let x = x1; x > x0; x--) path.push({ x, y: y1 });
  for (let y = y1; y > y0; y--) path.push({ x: x0, y });
  const loop = path.filter((p) => terrain.get(p.x, p.y) === Terrain.Floor);
  const corners = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }].map((corner) =>
    loop.reduce((best, p) => (Math.abs(p.x - corner.x) + Math.abs(p.y - corner.y) < Math.abs(best.x - corner.x) + Math.abs(best.y - corner.y) ? p : best)),
  );
  return { loop, corners };
}

/** Predators spread round the ring and patrolling it, with more in a larger grove. */
function addPredators(draft: SectionDraft, wall: Box): void {
  const { rng, entrance, danger } = draft;
  const { ecology } = draft.dungeon;
  const pool = monstersForDanger(danger, ecology).filter((m) => canStandOn(m, Terrain.Floor));
  if (pool.length === 0) return;
  const wanted = reachPopulation(rng.int(3, 4), draft.scale, 'patrols');
  const { loop, corners } = ringLoop(draft, wall);
  const starts = loop.filter((p) => !near(p, entrance, ENTRANCE_CLEARANCE));
  const count = Math.min(wanted, starts.length);
  const offset = rng.float();
  for (let i = 0; i < count; i++) {
    const pos = starts[Math.floor(((i + offset) * starts.length) / count) % starts.length] as Pos;
    const def = pickWeightedForDanger(pool, danger, rng, ecology);
    // Every other one walks the ring the other way, so they cross instead of marching in file.
    const round = i % 2 === 0 ? corners : [...corners].reverse();
    let next = 0;
    for (let c = 1; c < round.length; c++) {
      const d = (p: Pos) => Math.abs(p.x - pos.x) + Math.abs(p.y - pos.y);
      if (d(round[c] as Pos) < d(round[next] as Pos)) next = c;
    }
    draft.spawns.push(
      newMonster(def, pos, undefined, { groupId: draft.nextGroupId + i, patrol: { waypoints: round.map((p) => ({ x: p.x, y: p.y })), next } }),
    );
  }
}

function build(draft: SectionDraft): void {
  const { entrance, side, rng, terrain } = draft;
  const wall = clearingWall(draft);
  // The opening faces away from the entrance: east for a way in from the left, south for one from above.
  const curtain =
    side === 'right'
      ? { x: wall.x1, y: rng.int(wall.y0 + 2, wall.y1 - 2) }
      : { x: rng.int(wall.x0 + 2, wall.x1 - 2), y: wall.y1 };
  const out = side === 'right' ? { x: 1, y: 0 } : { x: 0, y: 1 };
  const outside = { x: curtain.x + out.x, y: curtain.y + out.y };
  carve(draft, wall, [entrance, outside]);
  terrain.set(curtain.x, curtain.y, Terrain.Floor);
  const inside = { x: wall.x0 + 1, y: wall.y0 + 1, w: wall.x1 - wall.x0 - 1, h: wall.y1 - wall.y0 - 1 };
  draft.features.push(
    { def: FEATURE_WILLOW_CURTAIN.id, pos: curtain, feature: { kind: 'curtain', inside } },
    {
      def: FEATURE_GROVE_KEEPERS.id,
      pos: { x: inside.x + Math.floor(inside.w / 2), y: inside.y + Math.floor(inside.h / 2) },
      feature: encounterPart(ENCOUNTER_GROVE_KEEPERS.id, 1),
    },
  );
  addPredators(draft, wall);
}

export const ELDER_GROVE_BUILDER: SectionBuilderDef = {
  id: 'builder.elder_grove',
  name: 'Elder Grove',
  description: 'A tree-lined ring round a walled clearing with one curtained opening.',
  tags: ['builder'],
  build,
};

registerInvariant('floors.shelter', (state) => {
  const problems: string[] = [];
  for (const floorId of Object.keys(state.floors)) {
    const curtains = curtainsOn(state, floorId);
    if (curtains.length === 0) continue;
    for (const id of getFloor(state, floorId).entities) {
      const e = state.entities[id];
      if (e?.actor === undefined || e.actor.faction === 'party') continue;
      const { x, y } = e.pos;
      if (onCurtain(curtains, x, y) || inClearing(curtains, x, y)) problems.push(`monster ${e.id} on floor "${floorId}" is sheltered at (${x}, ${y})`);
    }
  }
  return problems;
});
