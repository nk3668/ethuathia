/** Shared set-up for the Elder Grove tests (ETH-305): the builder run on a bare draft, at a chosen size, side and entrance. */
import { Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { DUNGEON_OLD_DELVE, SECTION_ELDER_GROVE } from '../../src/content';
import { SECTION_BUILDERS, Terrain } from '../../src/sim';
import type { SectionDraft, SectionSide } from '../../src/sim';

export const SMALL = SECTION_ELDER_GROVE.size.small;
export const LARGE = SECTION_ELDER_GROVE.size.large;

/** Where along its edge the way in is: at either corner, or in the middle. */
export type Entry = 'first' | 'middle' | 'last';

export function draftFor(size: { w: number; h: number }, side: SectionSide, entry: Entry, seed: number): SectionDraft {
  const area = { x: side === 'right' ? 64 : 0, y: side === 'right' ? 0 : 32, ...size };
  const along = (length: number) => (entry === 'first' ? 1 : entry === 'last' ? length - 2 : Math.floor(length / 2));
  const entrance = side === 'right' ? { x: area.x + 1, y: area.y + along(area.h) } : { x: area.x + along(area.w), y: area.y + 1 };
  const draft: SectionDraft = {
    depth: 8,
    danger: 8,
    dungeon: DUNGEON_OLD_DELVE,
    partySize: 4,
    terrain: new Grid(area.x + area.w, area.y + area.h, 'u8', Terrain.Wall),
    area,
    side,
    entrance,
    seed,
    floorId: 'd8',
    bossFloors: [],
    siblings: [],
    claimed: [],
    scale: (size.w * size.h) / (SMALL.w * SMALL.h),
    nextGroupId: 5,
    rng: Rng.seeded(seed, 'grove'),
    loot: Rng.seeded(seed, 'loot'),
    features: [],
    items: [],
    spawns: [],
  };
  return draft;
}

export function built(size: { w: number; h: number }, side: SectionSide, entry: Entry, seed: number): SectionDraft {
  const draft = draftFor(size, side, entry, seed);
  SECTION_BUILDERS.get(SECTION_ELDER_GROVE.builder).build(draft);
  return draft;
}

/** The section as text: trees and rock #, the curtain |, the keepers K, predators M, the entrance E. */
export function dump(draft: SectionDraft): string {
  const { area, terrain, entrance } = draft;
  const marks = new Map<string, string>();
  const mark = (p: Pos, ch: string) => marks.set(`${p.x},${p.y}`, ch);
  for (const f of draft.features) mark(f.pos, f.feature.kind === 'curtain' ? '|' : 'K');
  for (const s of draft.spawns) mark(s.pos, 'M');
  mark(entrance, 'E');
  const rows: string[] = [];
  for (let y = area.y; y < area.y + area.h; y++) {
    let row = '';
    for (let x = area.x; x < area.x + area.w; x++) row += marks.get(`${x},${y}`) ?? (terrain.get(x, y) === Terrain.Wall ? '#' : '.');
    rows.push(row);
  }
  return rows.join('\n');
}
