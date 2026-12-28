/**
 * The Cold Crucible's layout builder (ETH-312). Content is `src/content/coldCrucible.ts`.
 *
 * A throat one tile wide leads from the entrance into a cross-shaped hall: the dais with the Quench
 * Anvil in the middle, a trough of deep water on each side of it, and a pillared alcove above and
 * below. No trough or pillar touches another or a wall, so every open tile is reachable dry and there
 * is a dry way round the dais. The Guardian stands beside the anvil and never leaves the hall (its
 * `homeRoom` is the hall, the throat left out); the tenders wait in the alcoves.
 */
import {
  CRUCIBLE_GUARDIAN_ABOVE,
  CRUCIBLE_TENDERS,
  CRUCIBLE_TENDERS_MAX,
  ENCOUNTERS,
  monsterRole,
  SECTION_COLD_CRUCIBLE,
  TEMPLATE_QUENCH_BOUND,
} from '../../content';
import type { MonsterDef, MonsterRole } from '../../content';
import type { Pos } from '../../core';
import { withEliteLoot } from '../combat/eliteLoot';
import { monstersForDanger, newMonster, pickWeightedForDanger } from '../combat/monsters';
import type { Rect } from '../gen/types';
import { canStandOn, Terrain } from '../state';
import { encounterPart } from './encounters';
import { reachPopulation } from './sectionDensity';
import type { SectionBuilderDef, SectionDraft } from './sectionTypes';

/** Tiles between the area's border and the hall on the side the entrance is on. */
const THROAT = 3;
/** Armor that makes a brute count as heavy. */
const HEAVY_ARMOR = 2;
const HEAVY_FAMILIES: readonly string[] = ['family.constructs', 'family.giants'];
const MELEE: readonly MonsterRole[] = ['brute', 'skirmisher', 'swarm'];
const BACK_LINE: readonly MonsterRole[] = ['support', 'caster'];

/** Where the hall's parts lie, in joined-floor coordinates. */
export interface CruciblePlan {
  /** The hall's bounds, the Guardian's `homeRoom`. The throat lies outside it. */
  readonly hall: Rect;
  readonly anvil: Pos;
  /** Where the Guardian stands: beside the anvil, on the side the throat comes in. */
  readonly post: Pos;
}

export function cruciblePlan({ area, side }: Pick<SectionDraft, 'area' | 'side'>): CruciblePlan {
  const hall: Rect =
    side === 'right'
      ? { x: area.x + 1 + THROAT, y: area.y + 1, w: area.w - 2 - THROAT, h: area.h - 2 }
      : { x: area.x + 1, y: area.y + 1 + THROAT, w: area.w - 2, h: area.h - 2 - THROAT };
  const anvil = { x: hall.x + Math.floor(hall.w / 2), y: hall.y + Math.floor(hall.h / 2) };
  const post = side === 'right' ? { x: anvil.x - 1, y: anvil.y } : { x: anvil.x, y: anvil.y - 1 };
  return { hall, anvil, post };
}

/** Half the width of the upright arm and half the height of the flat one. */
const arms = (hall: Rect) => ({ x: Math.floor(hall.w / 5), y: Math.floor(hall.h / 4) });

function carve(draft: SectionDraft, plan: CruciblePlan): void {
  const { terrain, area, side, entrance } = draft;
  const { hall, anvil } = plan;
  const fill = (x0: number, y0: number, x1: number, y1: number, code: number) => {
    for (let y = Math.max(y0, hall.y); y <= Math.min(y1, hall.y + hall.h - 1); y++) {
      for (let x = Math.max(x0, hall.x); x <= Math.min(x1, hall.x + hall.w - 1); x++) terrain.set(x, y, code);
    }
  };
  const open = (x: number, y: number) => terrain.set(x, y, Terrain.Floor);
  const arm = arms(hall);
  // The flat arm, the upright one, and a step between them in the corners.
  fill(hall.x, anvil.y - arm.y, hall.x + hall.w - 1, anvil.y + arm.y, Terrain.Floor);
  fill(anvil.x - arm.x, hall.y, anvil.x + arm.x, hall.y + hall.h - 1, Terrain.Floor);
  fill(anvil.x - arm.x - 3, anvil.y - arm.y - 2, anvil.x + arm.x + 3, anvil.y + arm.y + 2, Terrain.Floor);
  for (const d of [-1, 1]) {
    fill(anvil.x + (d < 0 ? -5 : 4), anvil.y - 1, anvil.x + (d < 0 ? -4 : 5), anvil.y + 1, Terrain.DeepWater);
  }
  for (const y of [hall.y + 2, hall.y + hall.h - 3]) {
    for (const dx of [-arm.x + 2, -2, 2, arm.x - 2]) terrain.set(anvil.x + dx, y, Terrain.Wall);
  }
  // The throat: along the border from the entrance to the hall's middle line, then in.
  if (side === 'right') {
    const x = area.x + 1;
    for (let y = Math.min(entrance.y, anvil.y); y <= Math.max(entrance.y, anvil.y); y++) open(x, y);
    for (let i = x; i < hall.x; i++) open(i, anvil.y);
  } else {
    const y = area.y + 1;
    for (let x = Math.min(entrance.x, anvil.x); x <= Math.max(entrance.x, anvil.x); x++) open(x, y);
    for (let i = y; i < hall.y; i++) open(anvil.x, i);
  }
}

/** A heavy brute of the pool, else any brute, else anything that fights hand to hand. */
export function guardianPool(pool: readonly MonsterDef[]): MonsterDef[] {
  const fit = pool.filter((m) => m.sharesTile !== true && !m.tags.includes('swimmer'));
  const brutes = fit.filter((m) => monsterRole(m) === 'brute');
  const heavy = brutes.filter((m) => HEAVY_FAMILIES.includes(m.family) || m.stats.armor >= HEAVY_ARMOR);
  if (heavy.length > 0) return heavy;
  return brutes.length > 0 ? brutes : fit.filter((m) => MELEE.includes(monsterRole(m)));
}

const standing = (danger: number, draft: SectionDraft): MonsterDef[] =>
  monstersForDanger(danger, draft.dungeon.ecology).filter((m) => canStandOn(m, Terrain.Floor));

function postGuardian(draft: SectionDraft, plan: CruciblePlan): void {
  const danger = draft.danger + CRUCIBLE_GUARDIAN_ABOVE;
  const pool = guardianPool(standing(danger, draft));
  if (pool.length === 0) return;
  const def = pickWeightedForDanger(pool, danger, draft.rng, draft.dungeon.ecology);
  const overlay = withEliteLoot({ templates: [TEMPLATE_QUENCH_BOUND.id] }, draft.loot, {
    seed: draft.seed,
    depth: draft.depth,
    claimed: draft.claimed,
    exclusive: { dungeon: draft.dungeon.id, bossFloors: draft.bossFloors, legendaries: draft.legendaries, key: `${draft.floorId}/crucible` },
  });
  draft.spawns.push(
    newMonster(def, plan.post, overlay, { homeRoom: { ...plan.hall }, leash: { post: { ...plan.post } }, guards: SECTION_COLD_CRUCIBLE.reward }),
  );
}

/** Open tiles of an alcove: the upright arm above or below the step round the dais. */
function alcove(draft: SectionDraft, plan: CruciblePlan, top: boolean): Pos[] {
  const { hall, anvil } = plan;
  const arm = arms(hall);
  const tiles: Pos[] = [];
  for (let y = hall.y; y < hall.y + hall.h; y++) {
    if (top ? y >= anvil.y - arm.y - 2 : y <= anvil.y + arm.y + 2) continue;
    for (let x = anvil.x - arm.x; x <= anvil.x + arm.x; x++) if (draft.terrain.get(x, y) === Terrain.Floor) tiles.push({ x, y });
  }
  return tiles;
}

/** Tenders in turn in the two alcoves: supports and casters while the pool has any. */
function postTenders(draft: SectionDraft, plan: CruciblePlan): void {
  const all = standing(draft.danger, draft);
  if (all.length === 0) return;
  const backLine = all.filter((m) => BACK_LINE.includes(monsterRole(m)));
  const pool = backLine.length > 0 ? backLine : all;
  const count = Math.min(CRUCIBLE_TENDERS_MAX, reachPopulation(CRUCIBLE_TENDERS, draft.scale, 'guards'));
  const spots = [draft.rng.shuffle(alcove(draft, plan, true)), draft.rng.shuffle(alcove(draft, plan, false))];
  for (let i = 0; i < count; i++) {
    const pos = spots[i % 2]?.pop();
    if (pos === undefined) continue;
    const def = pickWeightedForDanger(pool, draft.danger, draft.rng, draft.dungeon.ecology);
    draft.spawns.push(newMonster(def, pos, undefined, { groupId: draft.nextGroupId, homeRoom: { ...plan.hall } }));
  }
}

function build(draft: SectionDraft): void {
  const plan = cruciblePlan(draft);
  carve(draft, plan);
  const reward = ENCOUNTERS.get(SECTION_COLD_CRUCIBLE.reward);
  draft.features.push({ def: reward.feature, pos: { ...plan.anvil }, feature: encounterPart(reward.id, 1) });
  postGuardian(draft, plan);
  postTenders(draft, plan);
}

export const COLD_CRUCIBLE_BUILDER: SectionBuilderDef = {
  id: 'builder.cold_crucible',
  name: 'Cold Crucible',
  description: 'A cross-shaped forge hall behind a narrow throat, with an anvil on a dais between two troughs of brine.',
  tags: ['builder'],
  build,
};
