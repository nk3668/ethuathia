import { describe, expect, it } from 'vitest';
import { FLOOR_TYPES } from '../../src/content';
import type { FloorTypeDef } from '../../src/content';
import { DIRS_4, Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { generateFloor, GEN_STEPS, Terrain } from '../../src/sim';
import type { FloorPlan } from '../../src/sim';
import type { FloorDraft } from '../../src/sim/gen/types';

const FORTRESS = FLOOR_TYPES.get('floor.fortress');
const VAST = FLOOR_TYPES.get('floor.fortress_vast');
const WIDE = FLOOR_TYPES.get('floor.halls_wide');
const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);

const gen = (type: FloorTypeDef, seed: number, depth = 8): FloorPlan =>
  generateFloor(type, Rng.seeded(seed, 'dungeon'), { depth });

const stairsAt = (plan: FloorPlan, dir: 'up' | 'down'): Pos =>
  plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === dir)?.pos as Pos;

/** Orthogonal flood from `start` over floor tiles (doors included). */
function flood(terrain: Grid, start: Pos): Grid {
  const seen = new Grid(terrain.width, terrain.height, 'u8');
  seen.set(start.x, start.y, 1);
  const queue = [start];
  for (const p of queue) {
    terrain.forEachNeighbor(
      p.x,
      p.y,
      (x, y) => {
        if (seen.get(x, y) === 1 || terrain.get(x, y) !== Terrain.Floor) return;
        seen.set(x, y, 1);
        queue.push({ x, y });
      },
      DIRS_4,
    );
  }
  return seen;
}

/** Runs the layout steps of `type` up to and including `gen.doors` on a bare draft, so the rooms can be read. */
function layout(type: FloorTypeDef, seed: number): FloorDraft {
  const rng = Rng.seeded(seed, 'dungeon');
  const draft: FloorDraft = {
    terrain: new Grid(type.size.w, type.size.h, 'u8', Terrain.Wall),
    rooms: [],
    features: [],
    starts: [],
    depth: 8,
    danger: 8,
    partySize: 1,
    loot: Rng.seeded(seed, 'loot'),
    items: [],
    spawns: [],
  };
  for (const { step, params } of type.steps) {
    GEN_STEPS.get(step).bind(params)(draft, rng);
    if (step === 'gen.doors') break;
  }
  return draft;
}

/** Room mouths the way `gen.doors` finds them: one-tile gaps in the wall ring of a room. Returns [mouths, doors, closed doors]. */
function doorShare(draft: FloorDraft): { mouths: number; doors: number; closed: number } {
  const { terrain } = draft;
  const doors = new Map(draft.features.filter((f) => f.feature.kind === 'door').map((f) => [`${f.pos.x},${f.pos.y}`, f.feature]));
  const seen = new Set<string>();
  let mouths = 0;
  let door = 0;
  let closed = 0;
  const floor = (x: number, y: number) => terrain.inBounds(x, y) && terrain.get(x, y) === Terrain.Floor;
  for (const r of draft.rooms) {
    const ring: { x: number; y: number; ix: number; iy: number }[] = [];
    for (let x = r.x; x < r.x + r.w; x++) ring.push({ x, y: r.y - 1, ix: 0, iy: 1 }, { x, y: r.y + r.h, ix: 0, iy: -1 });
    for (let y = r.y; y < r.y + r.h; y++) ring.push({ x: r.x - 1, y, ix: 1, iy: 0 }, { x: r.x + r.w, y, ix: -1, iy: 0 });
    for (const { x, y, ix, iy } of ring) {
      const key = `${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!floor(x, y)) continue;
      const isMouth = floor(x + ix, y + iy) && floor(x - ix, y - iy) && !floor(x + iy, y + ix) && !floor(x - iy, y - ix);
      if (!isMouth) continue;
      mouths++;
      const d = doors.get(key);
      if (d?.kind === 'door') {
        door++;
        if (!d.open) closed++;
      }
    }
  }
  return { mouths, doors: door, closed };
}

const keepOf = (type: FloorTypeDef) => {
  const p = type.steps.find((s) => s.step === 'gen.keep')?.params as { width: number; height: number };
  const x = Math.floor((type.size.w - p.width) / 2);
  const y = Math.floor((type.size.h - p.height) / 2);
  return { x, y, w: p.width, h: p.height };
};
const inside = (pos: Pos, r: { x: number; y: number; w: number; h: number }) =>
  pos.x >= r.x && pos.x < r.x + r.w && pos.y >= r.y && pos.y < r.y + r.h;
const floorNeighbors = (t: Grid, p: Pos) => DIRS_4.filter((d) => t.get(p.x + d.x, p.y + d.y) === Terrain.Floor).length;

describe('fortress floor types (ETH-250)', () => {
  for (const [type, cells] of [[FORTRESS, 26], [VAST, 40]] as const) {
    describe(type.id, () => {
      it('has the size of its design and a registered, bindable step list', () => {
        expect(type.size).toEqual(type === FORTRESS ? { w: 88, h: 44 } : { w: 112, h: 56 });
        expect(() => layout(type, 1)).not.toThrow();
      });

      it('packs the cells small and tight around a central keep', () => {
        for (const seed of SEEDS) {
          const d = layout(type, seed);
          expect(d.rooms).toHaveLength(cells + 1);
          expect(d.rooms[0]).toEqual(keepOf(type));
          for (const r of d.rooms.slice(1)) {
            expect(r.w).toBeGreaterThanOrEqual(3);
            expect(r.w).toBeLessThanOrEqual(6);
            expect(r.h).toBeGreaterThanOrEqual(3);
            expect(r.h).toBeLessThanOrEqual(5);
          }
        }
      });

      it('is one connected floor with the stairs down in the keep and the stairs up outside it', () => {
        const keep = keepOf(type);
        for (const seed of SEEDS) {
          const plan = gen(type, seed);
          const up = stairsAt(plan, 'up');
          const down = stairsAt(plan, 'down');
          expect(inside(down, keep)).toBe(true);
          expect(inside(up, keep)).toBe(false);
          const seen = flood(plan.terrain, up);
          expect(seen.get(down.x, down.y)).toBe(1);
          let floor = 0;
          let reached = 0;
          plan.terrain.cells.forEach((v, i) => {
            if (v !== Terrain.Floor) return;
            floor++;
            reached += seen.cells[i] ?? 0;
          });
          expect(reached).toBe(floor);
        }
      });

      it('puts a door on nearly every mouth and leaves most of them shut', () => {
        let mouths = 0;
        let doors = 0;
        let closed = 0;
        for (const seed of SEEDS) {
          const s = doorShare(layout(type, seed));
          mouths += s.mouths;
          doors += s.doors;
          closed += s.closed;
        }
        // Two doors can't touch, so the share of mouths sits a little under the 0.9 chance.
        expect(doors / mouths).toBeGreaterThan(0.8);
        expect(closed / doors).toBeGreaterThan(0.85);
      });

      it('keeps every monster on a floor tile of its own, inside its home room', () => {
        for (const seed of SEEDS.slice(0, 10)) {
          const plan = gen(type, seed, 10);
          expect(plan.spawns?.length ?? 0).toBeGreaterThan(0);
          const taken = new Set<string>();
          for (const sp of plan.spawns ?? []) {
            expect(plan.terrain.get(sp.pos.x, sp.pos.y)).toBe(Terrain.Floor);
            const home = sp.monster?.homeRoom;
            if (home !== undefined) expect(inside(sp.pos, home)).toBe(true);
            const key = `${sp.pos.x},${sp.pos.y}`;
            expect(taken.has(key)).toBe(false);
            taken.add(key);
          }
        }
      });

      it('generates the same floor from the same seed', () => {
        expect(gen(type, 7)).toEqual(gen(type, 7));
      });
    });
  }
});

describe('wide halls floor type (ETH-250)', () => {
  it('lays out 22 rooms on a 96x48 floor with no keep', () => {
    expect(WIDE.size).toEqual({ w: 96, h: 48 });
    for (const seed of SEEDS) expect(layout(WIDE, seed).rooms).toHaveLength(22);
  });

  it('is one connected floor with its stairs far apart', () => {
    for (const seed of SEEDS) {
      const plan = gen(WIDE, seed);
      const up = stairsAt(plan, 'up');
      const down = stairsAt(plan, 'down');
      const seen = flood(plan.terrain, up);
      expect(seen.get(down.x, down.y)).toBe(1);
      let floor = 0;
      let reached = 0;
      plan.terrain.cells.forEach((v, i) => {
        if (v !== Terrain.Floor) return;
        floor++;
        reached += seen.cells[i] ?? 0;
      });
      expect(reached).toBe(floor);
    }
  });

  it('cuts six burial niches: dead ends off the passages, each holding an item and no monster', () => {
    for (const seed of SEEDS) {
      const plan = gen(WIDE, seed, 8);
      const d = layout(WIDE, seed);
      const inAnyRoom = (p: Pos) => d.rooms.some((r) => inside(p, r));
      const niches = (plan.items ?? []).filter(
        (it) => !inAnyRoom(it.pos) && floorNeighbors(plan.terrain, it.pos) === 1,
      );
      expect(niches).toHaveLength(6);
      for (const n of niches) {
        expect(plan.features.some((f) => f.pos.x === n.pos.x && f.pos.y === n.pos.y)).toBe(false);
        expect((plan.spawns ?? []).some((sp) => sp.pos.x === n.pos.x && sp.pos.y === n.pos.y)).toBe(false);
      }
    }
  });

  it('leaves the Hewn Halls without niches', () => {
    const halls = FLOOR_TYPES.get('floor.halls');
    for (const seed of SEEDS.slice(0, 5)) {
      const plan = gen(halls, seed);
      const d = layout(halls, seed);
      const off = (plan.items ?? []).filter((it) => !d.rooms.some((r) => inside(it.pos, r)));
      expect(off).toHaveLength(0);
    }
  });
});

describe('gen.keep and the keep option of gen.stairs', () => {
  it('rejects a keep that does not fit, or one placed after other rooms', () => {
    const tiny: FloorTypeDef = { ...FORTRESS, size: { w: 10, h: 10 }, steps: [{ step: 'gen.keep', params: { width: 12, height: 4 } }] };
    expect(() => generateFloor(tiny, Rng.seeded(1, 'dungeon'))).toThrow(/doesn't fit/);
    const late: FloorTypeDef = {
      ...FORTRESS,
      steps: [{ step: 'gen.rooms', params: { maxRooms: 2 } }, { step: 'gen.keep' }],
    };
    expect(() => generateFloor(late, Rng.seeded(1, 'dungeon'))).toThrow(/first room/);
  });

  it('refuses keep stairs with no other room', () => {
    const lone: FloorTypeDef = { ...FORTRESS, steps: [{ step: 'gen.keep' }, { step: 'gen.stairs', params: { keep: 1 } }] };
    expect(() => generateFloor(lone, Rng.seeded(1, 'dungeon'))).toThrow(/at least one other room/);
  });
});
