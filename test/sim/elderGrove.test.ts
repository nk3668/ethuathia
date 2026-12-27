/** The Elder Grove's content and layout (ETH-305). Movement rules are in `elderGroveShelter.test.ts`, play in `elderGrovePlay.test.ts`. */
import { describe, expect, it } from 'vitest';
import { DIRS_8 } from '../../src/core';
import type { Pos } from '../../src/core';
import {
  BONUS_SECTIONS,
  chartNeeded,
  ENCOUNTERS,
  FEATURES,
  SECTION_ELDER_GROVE,
  UPGRADES,
} from '../../src/content';
import { canStandOn, checkGame, monstersForDanger, sectionSize, Terrain } from '../../src/sim';
import type { SectionDraft, SectionSide } from '../../src/sim';
import { newProfile, openSectionsOf } from '../../src/meta';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { MONSTERS } from '../../src/content';
import { built, LARGE, SMALL } from './elderGroveSetup';
import type { Entry } from './elderGroveSetup';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const SIZES = [SMALL, LARGE];
const SIDES: SectionSide[] = ['right', 'below'];
const ENTRIES: Entry[] = ['first', 'middle', 'last'];

const curtainOf = (draft: SectionDraft) => draft.features.filter((f) => f.feature.kind === 'curtain');

function insideOf(draft: SectionDraft): { x: number; y: number; w: number; h: number } {
  const part = curtainOf(draft)[0]?.feature;
  if (part?.kind !== 'curtain') throw new Error('no curtain');
  return part.inside;
}

const within = (p: Pos, r: { x: number; y: number; w: number; h: number }) => p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;

/** Every open tile reachable from the entrance, the curtain walked straight through only; `closed` shuts it. */
function reach(draft: SectionDraft, closed: boolean): Set<string> {
  const { terrain, entrance } = draft;
  const curtain = (curtainOf(draft)[0] as { pos: Pos }).pos;
  const isCurtain = (p: Pos) => p.x === curtain.x && p.y === curtain.y;
  const seen = new Set([`${entrance.x},${entrance.y}`]);
  const queue: Pos[] = [entrance];
  for (const from of queue) {
    for (const d of DIRS_8) {
      const to = { x: from.x + d.x, y: from.y + d.y };
      if (!terrain.inBounds(to.x, to.y) || terrain.get(to.x, to.y) === Terrain.Wall || seen.has(`${to.x},${to.y}`)) continue;
      if (d.x !== 0 && d.y !== 0 && (isCurtain(to) || isCurtain(from))) continue;
      if (closed && isCurtain(to)) continue;
      seen.add(`${to.x},${to.y}`);
      queue.push(to);
    }
  }
  return seen;
}

function everyDraft(check: (draft: SectionDraft, label: string) => void): void {
  for (const size of SIZES) {
    for (const side of SIDES) {
      for (const entry of ENTRIES) {
        for (const seed of SEEDS) check(built(size, side, entry, seed), `${size.w}x${size.h} ${side} ${entry} seed ${seed}`);
      }
    }
  }
}

describe('the Elder Grove type', () => {
  it('is a live, healing section that the Rootpaths chart opens, with its own gate', () => {
    expect(BONUS_SECTIONS.get('section.elder_grove')).toMatchObject({
      heals: true,
      size: { small: { w: 38, h: 24 }, large: { w: 52, h: 32 } },
      reward: 'encounter.grove_keepers',
      gate: 'feature.elder_grove_gate',
    });
    expect(() => checkGame()).not.toThrow();
    const gate = FEATURES.get(SECTION_ELDER_GROVE.gate);
    expect(gate.states?.sealed?.ch).not.toBe(gate.states?.open?.ch);
    expect(UPGRADES.get('upgrade.rootpaths').grants).toEqual([{ kind: 'unlock', id: SECTION_ELDER_GROVE.id }]);
    expect(chartNeeded(SECTION_ELDER_GROVE.id)).toContain('Rootpaths, sold by the Cartographer');
    expect(ENCOUNTERS.get(SECTION_ELDER_GROVE.reward).uses).toBe(1);
  });

  it('is shut to a new profile and opened by the chart', () => {
    expect(openSectionsOf(newProfile())).toEqual([]);
    expect(buildHeadlessConfig({}).openSections).toBeUndefined();
    expect(buildHeadlessConfig({ upgrades: ['upgrade.rootpaths'] }).openSections).toEqual([SECTION_ELDER_GROVE.id]);
  });

  it('is sized beside the smallest and largest floors', () => {
    expect(sectionSize(SECTION_ELDER_GROVE, 64, 32)).toEqual({ w: 38, h: 24 });
    expect(sectionSize(SECTION_ELDER_GROVE, 112, 56)).toEqual({ w: 52, h: 32 });
  });
});

describe('the Elder Grove layout', () => {
  it('walls the clearing but for one curtained tile on the side away from the entrance', () => {
    everyDraft((draft, label) => {
      expect(curtainOf(draft), label).toHaveLength(1);
      const curtain = (curtainOf(draft)[0] as { pos: Pos }).pos;
      const inside = insideOf(draft);
      // East of the clearing for a way in from the left, south of it for one from above.
      if (draft.side === 'right') expect(curtain.x, label).toBe(inside.x + inside.w);
      else expect(curtain.y, label).toBe(inside.y + inside.h);
      const openings: string[] = [];
      for (let y = inside.y - 1; y <= inside.y + inside.h; y++) {
        for (let x = inside.x - 1; x <= inside.x + inside.w; x++) {
          const edge = !within({ x, y }, inside);
          if (edge && draft.terrain.get(x, y) !== Terrain.Wall) openings.push(`${x},${y}`);
          if (!edge) expect(draft.terrain.get(x, y), label).toBe(Terrain.Floor);
        }
      }
      expect(openings, label).toEqual([`${curtain.x},${curtain.y}`]);
    });
  });

  it('can be walked everywhere from the entrance, and the clearing only through the curtain', () => {
    everyDraft((draft, label) => {
      const { area, terrain } = draft;
      const inside = insideOf(draft);
      let open = 0;
      for (let y = area.y; y < area.y + area.h; y++) {
        for (let x = area.x; x < area.x + area.w; x++) if (terrain.get(x, y) !== Terrain.Wall) open++;
      }
      expect(reach(draft, false).size, label).toBe(open);
      for (const key of reach(draft, true)) {
        const [x, y] = key.split(',').map(Number) as [number, number];
        expect(within({ x, y }, inside), label).toBe(false);
      }
    });
  });

  it('stores an offer anchor in the clearing and three or four predators, scaled by size, round the ring', () => {
    everyDraft((draft, label) => {
      const inside = insideOf(draft);
      const keepers = draft.features.filter((f) => f.feature.kind === 'encounter');
      expect(keepers, label).toHaveLength(1);
      expect(within((keepers[0] as { pos: Pos }).pos, inside), label).toBe(true);
      expect(draft.spawns.length, label).toBeGreaterThanOrEqual(Math.round(3 * draft.scale));
      expect(draft.spawns.length, label).toBeLessThanOrEqual(Math.round(4 * draft.scale));
      const pool = new Set(monstersForDanger(draft.danger, draft.dungeon.ecology).map((m) => m.id));
      const tiles = new Set<string>();
      for (const spawn of draft.spawns) {
        expect(pool.has(spawn.def), label).toBe(true);
        expect(canStandOn(MONSTERS.get(spawn.def), draft.terrain.get(spawn.pos.x, spawn.pos.y)), label).toBe(true);
        expect(within(spawn.pos, inside), label).toBe(false);
        expect(Math.max(Math.abs(spawn.pos.x - draft.entrance.x), Math.abs(spawn.pos.y - draft.entrance.y)), label).toBeGreaterThan(8);
        for (const p of spawn.monster?.patrol?.waypoints ?? []) {
          expect(draft.terrain.get(p.x, p.y), label).toBe(Terrain.Floor);
          expect(within(p, inside), label).toBe(false);
        }
        tiles.add(`${spawn.pos.x},${spawn.pos.y}`);
      }
      expect(tiles.size, label).toBe(draft.spawns.length);
    });
  });

  it('is deterministic for a seed', () => {
    const a = built(SMALL, 'right', 'middle', 4);
    const b = built(SMALL, 'right', 'middle', 4);
    expect(Array.from(a.terrain.cells)).toEqual(Array.from(b.terrain.cells));
    expect(a.spawns).toEqual(b.spawns);
    expect(a.features).toEqual(b.features);
  });
});
