/**
 * The Collapsed Survey's layout builder (ETH-307). Content is `src/content/collapsedSurvey.ts`.
 *
 * Inside the area's rock border a gallery, broken up by clumps of rubble, runs along from the
 * entrance. At the end farther from it, behind a wall with one opening two tiles wide, lies the
 * camp: the notes in its middle, and the ambush's places against its walls. Rubble is plain rock,
 * and no clump touches another or the gallery's edge, so every open tile stays reachable.
 */
import { BONUS_SECTIONS, ENCOUNTERS, SECTION_COLLAPSED_SURVEY } from '../../content';
import type { Pos, Rng } from '../../core';
import type { Rect } from '../gen/types';
import { Terrain } from '../state';
import { encounterPart } from './encounters';
import { reachPopulation } from './sectionDensity';
import type { SectionBuilderDef, SectionDraft } from './sectionTypes';

/** The camp's share of the section's inner width. */
const CAMP_SHARE = 0.3;
/** Each clump of rubble has a cell of this size to itself. */
const CELL = { w: 5, h: 4 } as const;
/** How many tiles from the opening nothing comes out of the walls, so nobody is jumped in the doorway. */
const OPENING_CLEAR = 3;

export interface SurveyPlan {
  /** The open ground of each part, without the wall between them. */
  readonly gallery: Rect;
  readonly camp: Rect;
  /** The two tiles of the opening, in the wall between gallery and camp. */
  readonly opening: readonly [Pos, Pos];
  readonly notes: Pos;
}

/** The layout for a draft's area and entrance. Draws from `draft.rng`: the opening's row, and a tie between the ends. */
export function layOutSurvey({ area, entrance, rng }: SectionDraft): SurveyPlan {
  const inner = { x: area.x + 1, y: area.y + 1, w: area.w - 2, h: area.h - 2 };
  const campW = Math.round(inner.w * CAMP_SHARE);
  const toLeft = entrance.x - inner.x;
  const toRight = inner.x + inner.w - 1 - entrance.x;
  const campAtRight = toLeft === toRight ? rng.chance(0.5) : toLeft < toRight;
  // A row of rock above and below the camp.
  const camp: Rect = { x: campAtRight ? inner.x + inner.w - campW : inner.x, y: inner.y + 1, w: campW, h: inner.h - 2 };
  const gallery: Rect = { x: campAtRight ? inner.x : inner.x + campW + 1, y: inner.y, w: inner.w - campW - 1, h: inner.h };
  const wallX = campAtRight ? camp.x - 1 : camp.x + camp.w;
  const top = rng.int(camp.y + 2, camp.y + camp.h - 4);
  const notes: Pos = { x: camp.x + Math.floor(camp.w / 2), y: camp.y + Math.floor(camp.h / 2) };
  return { gallery, camp, opening: [{ x: wallX, y: top }, { x: wallX, y: top + 1 }], notes };
}

/** Clumps of rubble, one to a cell, each a tile clear of its cell's edges and two of the entrance. */
function dropRubble(draft: SectionDraft, { gallery }: SurveyPlan): void {
  const { terrain, entrance, rng } = draft;
  for (let top = gallery.y; top + CELL.h <= gallery.y + gallery.h; top += CELL.h) {
    for (let left = gallery.x; left + CELL.w <= gallery.x + gallery.w; left += CELL.w) {
      const w = rng.int(1, CELL.w - 2);
      const h = rng.int(1, CELL.h - 2);
      const x0 = left + rng.int(1, CELL.w - 1 - w);
      const y0 = top + rng.int(1, CELL.h - 1 - h);
      if (entrance.x >= x0 - 2 && entrance.x < x0 + w + 2 && entrance.y >= y0 - 2 && entrance.y < y0 + h + 2) continue;
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) terrain.set(x, y, Terrain.Wall);
    }
  }
}

/** `count` camp tiles against its walls, away from the opening. */
function ambushPlaces({ camp, opening }: SurveyPlan, count: number, rng: Rng): Pos[] {
  const edge: Pos[] = [];
  for (let y = camp.y; y < camp.y + camp.h; y++) {
    for (let x = camp.x; x < camp.x + camp.w; x++) {
      const onEdge = x === camp.x || x === camp.x + camp.w - 1 || y === camp.y || y === camp.y + camp.h - 1;
      const clear = opening.every((o) => Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) > OPENING_CLEAR);
      if (onEdge && clear) edge.push({ x, y });
    }
  }
  return rng.shuffle(edge).slice(0, count);
}

function build(draft: SectionDraft): void {
  const plan = layOutSurvey(draft);
  const { terrain } = draft;
  for (const part of [plan.gallery, plan.camp]) {
    for (let y = part.y; y < part.y + part.h; y++) for (let x = part.x; x < part.x + part.w; x++) terrain.set(x, y, Terrain.Floor);
  }
  for (const p of plan.opening) terrain.set(p.x, p.y, Terrain.Floor);
  dropRubble(draft, plan);
  // The tunnel comes in here, whatever the rubble did.
  terrain.set(draft.entrance.x, draft.entrance.y, Terrain.Floor);

  const def = ENCOUNTERS.get(SECTION_COLLAPSED_SURVEY.reward);
  draft.features.push({ def: def.feature, pos: { ...plan.notes }, feature: encounterPart(def.id, 1) });

  const ambush = BONUS_SECTIONS.get(SECTION_COLLAPSED_SURVEY.id).ambush;
  if (ambush === undefined) return;
  const count = reachPopulation(ambush.count, draft.scale, 'guards');
  draft.ambush = { area: { ...plan.camp }, places: ambushPlaces(plan, count, draft.rng) };
}

export const COLLAPSED_SURVEY_BUILDER: SectionBuilderDef = {
  id: 'builder.collapsed_survey',
  name: 'Collapsed Survey',
  description: 'A rubble gallery with one opening into a lost expedition’s camp.',
  tags: ['builder'],
  build,
};
