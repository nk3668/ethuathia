/** The Treasure Vault's layout and guards (ETH-304). */
import { describe, expect, it } from 'vitest';
import { BONUS_SECTIONS, MONSTERS } from '../../src/content';
import { DIRS_4, DIRS_8 } from '../../src/core';
import type { Pos } from '../../src/core';
import { floorIdAt, checkInvariants, createRun, floorDanger, floorEcology, joinSection, monstersForDanger, planFloor, Terrain } from '../../src/sim';
import type { SectionDraft } from '../../src/sim';
import {
  ALONG,
  buildDraft,
  chestFeature,
  config,
  D1,
  doorFeature,
  galleryOf,
  onlyVault,
  patrol,
  sectionOf,
  sentries,
  SIDES,
  SIZES,
  VAULT,
  vaultRun,
} from './treasureVaultSetup';

onlyVault();

const SEEDS = [1, 2, 3, 4, 5, 6];
const key = (p: Pos) => `${p.x},${p.y}`;
const inside = (r: { x: number; y: number; w: number; h: number }, p: Pos) => p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;

/** Every open tile reachable from the entrance in eight directions, not stepping on a tile `blocked` refuses. */
function reach(draft: SectionDraft, blocked: (p: Pos) => boolean = () => false): Set<string> {
  const { terrain, entrance } = draft;
  const seen = new Set([key(entrance)]);
  const queue = [entrance];
  for (const p of queue) {
    for (const d of DIRS_8) {
      const to = { x: p.x + d.x, y: p.y + d.y };
      if (!terrain.inBounds(to.x, to.y) || terrain.get(to.x, to.y) === Terrain.Wall || seen.has(key(to)) || blocked(to)) continue;
      seen.add(key(to));
      queue.push(to);
    }
  }
  return seen;
}

const openTiles = (draft: SectionDraft): Pos[] => {
  const { width, height } = draft.terrain;
  const all = Array.from({ length: width * height }, (_, i) => ({ x: i % width, y: Math.floor(i / width) }));
  return all.filter((p) => draft.terrain.get(p.x, p.y) !== Terrain.Wall);
};

const each = (check: (draft: SectionDraft, label: string) => void) => {
  for (const size of SIZES) {
    for (const side of SIDES) {
      for (const along of ALONG) {
        for (const seed of SEEDS) check(buildDraft({ size, side, along, seed }), `${size.w}x${size.h} ${side} ${along} ${seed}`);
      }
    }
  }
};

describe('the vault’s layout', () => {
  it('keeps to the inside of its area with every open tile reachable from the entrance', () => {
    each((draft, label) => {
      const { area } = draft;
      const tiles = openTiles(draft);
      for (const p of tiles) expect(inside({ x: area.x + 1, y: area.y + 1, w: area.w - 2, h: area.h - 2 }, p), label).toBe(true);
      expect(reach(draft).size, label).toBe(tiles.length);
    });
  });

  it('rings the whole of its inside with a passage', () => {
    each((draft, label) => {
      const { area, terrain } = draft;
      for (let x = area.x + 1; x <= area.x + area.w - 2; x++) {
        for (const y of [area.y + 1, area.y + area.h - 2]) expect(terrain.get(x, y), label).toBe(Terrain.Floor);
      }
      for (let y = area.y + 1; y <= area.y + area.h - 2; y++) {
        for (const x of [area.x + 1, area.x + area.w - 2]) expect(terrain.get(x, y), label).toBe(Terrain.Floor);
      }
    });
  });

  it('opens the gallery onto the passage at both ends', () => {
    each((draft, label) => {
      const gallery = galleryOf(draft);
      const { area, terrain } = draft;
      const left = { x: gallery.x - 1, y: gallery.y + Math.floor(gallery.h / 2) };
      const right = { x: gallery.x + gallery.w, y: left.y };
      for (const gap of [left, right]) expect(terrain.get(gap.x, gap.y), label).toBe(Terrain.Floor);
      expect(left.x - 1, label).toBe(area.x + 1);
      expect(right.x + 1, label).toBe(area.x + area.w - 2);
    });
  });

  it('has no way to the chest but through the gallery and the one door', () => {
    each((draft, label) => {
      const gallery = galleryOf(draft);
      const chest = chestFeature(draft).pos;
      const door = doorFeature(draft).pos;
      expect(reach(draft).has(key(chest)), label).toBe(true);
      expect(reach(draft, (p) => inside(gallery, p)).has(key(chest)), label).toBe(false);
      expect(reach(draft, (p) => key(p) === key(door)).has(key(chest)), label).toBe(false);
      // The door is in the wall between gallery and strongroom.
      expect(DIRS_4.some((d) => inside(gallery, { x: door.x + d.x, y: door.y + d.y })), label).toBe(true);
    });
  });

  it('keeps the chest out of reach of anyone outside the strongroom', () => {
    each((draft, label) => {
      const chest = chestFeature(draft).pos;
      const door = doorFeature(draft).pos;
      const gallery = galleryOf(draft);
      // Those next to the chest are all behind the door.
      const behind = reach(draft, (p) => key(p) === key(door));
      for (const d of DIRS_8) {
        const p = { x: chest.x + d.x, y: chest.y + d.y };
        if (draft.terrain.get(p.x, p.y) === Terrain.Wall) continue;
        expect(behind.has(key(p)), label).toBe(false);
        expect(inside(gallery, p), label).toBe(false);
      }
    });
  });

  it('puts the strongroom at the end of the gallery farther from the entrance', () => {
    each((draft, label) => {
      const { area, entrance } = draft;
      const chest = chestFeature(draft).pos;
      const middle = area.x + (area.w - 1) / 2;
      const toLeft = entrance.x - (area.x + 1);
      const toRight = area.x + area.w - 2 - entrance.x;
      if (toLeft < toRight) expect(chest.x, label).toBeGreaterThan(middle);
      else if (toRight < toLeft) expect(chest.x, label).toBeLessThan(middle);
    });
  });

  it('is the same every time for the same draft', () => {
    for (const seed of SEEDS) {
      const [a, b] = [buildDraft({ seed }), buildDraft({ seed })];
      expect(a.terrain.toBuffer()).toEqual(b.terrain.toBuffer());
      expect(a.features).toEqual(b.features);
      expect(a.spawns).toEqual(b.spawns);
    }
  });
});

describe('the vault’s guards', () => {
  it('posts six sentries in pairs and a patrol of two in the smallest, twice that in the largest', () => {
    for (const [size, post, walk] of [[SIZES[0], 6, 2], [SIZES[2], 12, 4]] as const) {
      for (const seed of SEEDS) {
        const draft = buildDraft({ size, seed });
        expect([sentries(draft).length, patrol(draft).length, draft.spawns.length]).toEqual([post, walk, post + walk]);
        const groups = new Map<number, number>();
        for (const s of sentries(draft)) groups.set(s.monster?.groupId as number, (groups.get(s.monster?.groupId as number) ?? 0) + 1);
        for (const n of groups.values()) expect([2, 3]).toContain(n);
        expect(Math.min(...groups.keys())).toBe(draft.nextGroupId);
        const walkers = new Set(patrol(draft).map((s) => s.monster?.groupId));
        expect(walkers.size).toBe(1);
        expect(groups.has([...walkers][0] as number)).toBe(false);
      }
    }
    expect(sentries(buildDraft({ size: SIZES[1] })).length).toBe(Math.round((6 * 47 * 22) / (40 * 18)));
  });

  it('stands the sentries in the gallery, each on its own tile, clear of the openings', () => {
    each((draft, label) => {
      const gallery = galleryOf(draft);
      const taken = new Set<string>();
      for (const s of sentries(draft)) {
        expect(s.monster?.homeRoom, label).toEqual(gallery);
        expect(inside({ x: gallery.x + 1, y: gallery.y, w: gallery.w - 2, h: gallery.h }, s.pos), label).toBe(true);
        taken.add(key(s.pos));
      }
      expect(taken.size, label).toBe(sentries(draft).length);
    });
  });

  it('walks the patrol round the passage, from the corner farthest from the entrance', () => {
    each((draft, label) => {
      const { area, entrance } = draft;
      const corners = [
        { x: area.x + 1, y: area.y + 1 },
        { x: area.x + area.w - 2, y: area.y + 1 },
        { x: area.x + area.w - 2, y: area.y + area.h - 2 },
        { x: area.x + 1, y: area.y + area.h - 2 },
      ];
      const walkers = patrol(draft);
      for (const s of walkers) {
        expect(s.monster?.patrol?.waypoints, label).toEqual(corners);
        expect(s.pos.x === corners[0]?.x || s.pos.x === corners[1]?.x || s.pos.y === corners[0]?.y || s.pos.y === corners[2]?.y, label).toBe(true);
      }
      const away = (p: Pos) => Math.abs(p.x - entrance.x) + Math.abs(p.y - entrance.y);
      const leader = walkers[0] as SectionDraft['spawns'][number];
      expect(away(leader.pos), label).toBe(Math.max(...corners.map(away)));
    });
  });
});

describe('a generated vault', () => {
  it('is placed once in a run, on either side, and joins cleanly', () => {
    for (const side of SIDES) {
      const state = vaultRun(config(), side);
      const section = sectionOf(state);
      // The Old Delve's floors are the smallest.
      expect([section.area.w, section.area.h]).toEqual([40, 18]);
      expect(Object.values(state.floors).filter((f) => f.section !== undefined)).toHaveLength(1);
      expect(joinSection(state, D1)).toBe(true);
      expect(checkInvariants(state)).toEqual([]);
    }
  });

  it('draws its guards from the floor’s own pool, at the floor’s size', () => {
    const cfg = config({ extra: { monsters: true, dungeonId: 'dungeon.underfold', depth: 23 } });
    let checked = 0;
    for (let seed = 1; seed <= 40 && checked < 4; seed++) {
      const state = createRun(cfg, seed);
      for (let depth = 2; depth <= 23; depth++) {
        const id = `d${depth}`;
        const section = planFloor(state, id).section;
        if (section?.type !== VAULT) continue;
        const stored = section.stored?.spawns ?? [];
        const def = BONUS_SECTIONS.get(VAULT);
        const scale = (section.area.w * section.area.h) / (def.size.small.w * def.size.small.h);
        expect(stored.length).toBe(Math.round(6 * scale) + Math.round(2 * scale));
        const pool = new Set(monstersForDanger(floorDanger(state, depth), floorEcology(state, floorIdAt(depth))).map((m) => m.id));
        for (const s of stored) {
          expect(MONSTERS.has(s.def)).toBe(true);
          expect(pool.has(s.def), `${s.def} on ${id}`).toBe(true);
        }
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
