/** The Silent Bellfoundry's layout (ETH-306), built on hand-made drafts of every size, side and entrance. */
import { describe, expect, it } from 'vitest';
import { BONUS_SECTIONS, DUNGEON_UNDERFOLD, DUNGEONS, MONSTER_BELL_SENTINEL } from '../../src/content';
import { Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { floorIdAt, SECTION_BUILDERS, Terrain } from '../../src/sim';
import type { SectionDraft, SectionSide } from '../../src/sim';
import { scaledToDanger } from '../../src/sim/combat/dangerScaling';
import { REACH_DENSITY } from '../../src/sim/floors/sectionDensity';

const SECTION = 'section.silent_bellfoundry';
const SIZES = [
  { w: 44, h: 16 },
  { w: 52, h: 19 },
  { w: 60, h: 22 },
] as const;
const SIDES: readonly SectionSide[] = ['right', 'below'];

function build(size: { w: number; h: number }, side: SectionSide, offset: number): SectionDraft {
  const area = side === 'right' ? { x: 64, y: 3, ...size } : { x: 2, y: 32, ...size };
  const entrance: Pos = side === 'right' ? { x: area.x + 1, y: area.y + offset } : { x: area.x + offset, y: area.y + 1 };
  const draft: SectionDraft = {
    depth: 8,
    danger: 9,
    dungeon: DUNGEONS.get(DUNGEON_UNDERFOLD.id),
    partySize: 4,
    terrain: new Grid(area.x + area.w, area.y + area.h, 'u8', Terrain.Wall),
    area,
    side,
    entrance,
    seed: 1,
    floorId: floorIdAt(8),
    bossFloors: [6, 12, 18],
    claimed: [],
    scale: (size.w * size.h) / (SIZES[0].w * SIZES[0].h),
    nextGroupId: 9,
    rng: Rng.seeded(1, 'test/build'),
    loot: Rng.seeded(1, 'test/loot'),
    features: [],
    items: [],
    spawns: [],
  };
  SECTION_BUILDERS.get('builder.silent_bellfoundry').build(draft);
  return draft;
}

const key = (p: Pos) => `${p.x},${p.y}`;

function reached(draft: SectionDraft): Set<string> {
  const seen = new Set([key(draft.entrance)]);
  const todo = [draft.entrance];
  while (todo.length > 0) {
    const p = todo.pop() as Pos;
    for (const n of [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }]) {
      if (seen.has(key(n)) || !draft.terrain.inBounds(n.x, n.y) || draft.terrain.get(n.x, n.y) !== Terrain.Floor) continue;
      seen.add(key(n));
      todo.push(n);
    }
  }
  return seen;
}

function problems(size: { w: number; h: number }, side: SectionSide, offset: number): string[] {
  const draft = build(size, side, offset);
  const { area, entrance, terrain } = draft;
  const out: string[] = [];
  const open = reached(draft);
  if (terrain.get(entrance.x, entrance.y) !== Terrain.Floor) out.push('entrance is rock');
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      if (terrain.get(x, y) !== Terrain.Floor) continue;
      if (!open.has(`${x},${y}`)) out.push(`cut off ${x},${y}`);
      if (x <= area.x || y <= area.y || x >= area.x + area.w - 1 || y >= area.y + area.h - 1) out.push(`carved the border ${x},${y}`);
    }
  }
  const bell = draft.features.find((f) => f.feature.kind === 'encounter')?.pos ?? { x: -1, y: -1 };
  const left = area.x + 1;
  const right = area.x + area.w - 2;
  if (bell.x !== left && bell.x !== right) out.push('bell is not against a far wall');
  // The dividing wall is the column that is rock on the top row: entrance and bell lie on either side of it.
  const wall: number[] = Array.from({ length: area.w - 2 }, (_, i) => left + i).filter((x) => terrain.get(x, area.y + 1) === Terrain.Wall);
  if (wall.length !== 2) out.push(`wall columns ${wall.length}`);
  const first = wall[0] ?? 0;
  if (Math.sign(entrance.x - first) === Math.sign(bell.x - first)) out.push('entrance shares the bell’s hall');
  const gap = Array.from({ length: area.h - 2 }, (_, i) => area.y + 1 + i).filter((y) => terrain.get(first, y) === Terrain.Floor);
  if (gap.length < 6) out.push(`gap only ${gap.length} wide`);

  const count = Math.round(8 * draft.scale * 1.25);
  if (draft.spawns.length !== count) out.push(`sentinels ${draft.spawns.length} of ${count}`);
  const groups = new Map<number, Pos[]>();
  const taken = new Set<string>();
  for (const s of draft.spawns) {
    if (s.def !== MONSTER_BELL_SENTINEL.id || s.monster?.asleep !== true || s.monster.dormant !== true) out.push('not a dormant sentinel');
    if (taken.has(key(s.pos))) out.push(`two on ${key(s.pos)}`);
    taken.add(key(s.pos));
    if (terrain.get(s.pos.x, s.pos.y) !== Terrain.Floor) out.push(`sentinel in rock ${key(s.pos)}`);
    if (s.pos.y !== area.y + 1 && s.pos.y !== area.y + area.h - 2) out.push('sentinel away from the sides');
    if (s.pos.x < Math.min(entrance.x, bell.x) || s.pos.x > Math.max(entrance.x, bell.x)) out.push(`sentinel not between ${key(s.pos)}`);
    if (Math.max(Math.abs(s.pos.x - entrance.x), Math.abs(s.pos.y - entrance.y)) < 3) out.push('sentinel on the doorstep');
    const group = s.monster?.groupId ?? -1;
    groups.set(group, [...(groups.get(group) ?? []), s.pos]);
  }
  if (groups.size !== Math.floor(count / 2) || [...groups.values()].some((g) => g.length < 2 || g.length > 3)) out.push('not in pairs');
  for (const f of draft.features) {
    if (f.feature.kind !== 'scenery') continue;
    if (terrain.get(f.pos.x, f.pos.y) !== Terrain.Floor || taken.has(key(f.pos)) || key(f.pos) === key(bell) || key(f.pos) === key(entrance)) out.push(`mould at ${key(f.pos)}`);
  }
  if (!draft.features.some((f) => f.feature.kind === 'scenery')) out.push('no moulds');
  return out;
}

describe('the Silent Bellfoundry’s layout', () => {
  it('is registered at its approved sizes', () => {
    expect(BONUS_SECTIONS.get(SECTION).size).toEqual({ small: SIZES[0], large: SIZES[2] });
  });

  it.each(SIZES.flatMap((size) => SIDES.map((side) => ({ size, side }))))('holds for every entrance, $side at $size.w x $size.h', ({ size, side }) => {
    const span = (side === 'right' ? size.h : size.w) - 2;
    for (let offset = 1; offset <= span; offset++) expect(problems(size, side, offset), `offset ${offset}`).toEqual([]);
  });

  it('scales the sentinels to the floor’s Danger', () => {
    const draft = build(SIZES[0], 'right', 7);
    expect(draft.spawns[0]?.monster?.overlay).toEqual(scaledToDanger(MONSTER_BELL_SENTINEL, 9));
  });

  it('uses only clear wall tiles when more sentinels are requested than a short hall can hold', () => {
    const density: { guards: number } = REACH_DENSITY;
    const original = density.guards;
    try {
      density.guards = 4;
      const draft = build(SIZES[2], 'below', 30);
      expect(draft.spawns.length).toBeGreaterThan(19);
      expect(draft.spawns.length).toBeLessThan(60);
      expect(new Set(draft.spawns.map((s) => key(s.pos))).size).toBe(draft.spawns.length);
      for (const { pos } of draft.spawns) {
        expect(draft.terrain.get(pos.x, pos.y)).toBe(Terrain.Floor);
        expect(Math.abs(pos.x - draft.entrance.x)).toBeGreaterThanOrEqual(3);
      }
    } finally {
      density.guards = original;
    }
  });
});
