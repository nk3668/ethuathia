/**
 * The Trial Hall's layout builder (ETH-308). Content is `src/content/trialHall.ts`.
 *
 * Inside the area's rock border lies one open hall with the challenge stone in the middle and single
 * tiles of rock standing as pillars. No pillar touches another, the walls, the entrance or the
 * clear ground around the stone, so every open tile stays reachable wherever the entrance falls.
 */
import { ENCOUNTERS, SECTION_TRIAL_HALL } from '../../content';
import type { Pos } from '../../core';
import { Terrain } from '../state';
import { encounterPart } from './encounters';
import type { SectionBuilderDef, SectionDraft } from './sectionTypes';

/** Tiles from one pillar to the next. */
const SPACING = { x: 5, y: 4 } as const;
/** No pillar within this many tiles of the stone, so the champion has room to step out. */
const STONE_CLEAR = 3;

const gap = (a: Pos, b: Pos): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

function build(draft: SectionDraft): void {
  const { area, entrance, terrain } = draft;
  const inside = { x: area.x + 1, y: area.y + 1, w: area.w - 2, h: area.h - 2 };
  const stone: Pos = { x: inside.x + Math.floor(inside.w / 2), y: inside.y + Math.floor(inside.h / 2) };
  for (let y = inside.y; y < inside.y + inside.h; y++) {
    for (let x = inside.x; x < inside.x + inside.w; x++) terrain.set(x, y, Terrain.Floor);
  }
  for (let y = inside.y + 2; y < inside.y + inside.h - 2; y += SPACING.y) {
    for (let x = inside.x + 2; x < inside.x + inside.w - 2; x += SPACING.x) {
      const pillar = { x, y };
      if (gap(pillar, stone) > STONE_CLEAR && gap(pillar, entrance) > 1) terrain.set(x, y, Terrain.Wall);
    }
  }
  const reward = ENCOUNTERS.get(SECTION_TRIAL_HALL.reward);
  draft.features.push({ def: reward.feature, pos: { ...stone }, feature: encounterPart(reward.id, 1) });
}

export const TRIAL_HALL_BUILDER: SectionBuilderDef = {
  id: 'builder.trial_hall',
  name: 'Trial Hall',
  description: 'One open hall with rock pillars and a challenge stone in the middle.',
  tags: ['builder'],
  build,
};
