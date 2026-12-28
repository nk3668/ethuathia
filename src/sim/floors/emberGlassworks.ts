/**
 * The Ember Glassworks' layout builder (ETH-311). Content is `src/content/emberGlassworks.ts`.
 *
 * Inside the area's rock border a catwalk runs along the top wall and another along the bottom one.
 * A landing joins them at the end holding the entrance and the Heart-Furnace deck joins them at the
 * other, so there are always two ways out, wherever on its wall the entrance fell. Between the
 * catwalks lie fire vents, with four hearth-piers of plain floor standing in them.
 */
import { ENCOUNTERS, SECTION_EMBER_GLASSWORKS, TEMPLATE_EMBER_TOUCHED } from '../../content';
import type { MonsterDef } from '../../content';
import type { Pos } from '../../core';
import { monstersForDanger, newMonster, pickWeightedForDanger } from '../combat/monsters';
import type { Rect } from '../gen/types';
import { canStandOn, Terrain } from '../state';
import { encounterPart } from './encounters';
import { reachPopulation } from './sectionDensity';
import type { SectionBuilderDef, SectionDraft } from './sectionTypes';

/** Guard budget for the smallest glassworks before Reach density tuning. */
export const GLASSWORKS_GUARDS = 5;
/** The share of them posted on the piers; the rest hold the catwalks. */
export const PIER_SHARE = 2 / 5;
/** Tiles of landing at the entrance end. */
const LANDING = 3;
/** A pier's width and height. */
const PIER = 3;
/** No guard starts within this many tiles of the entrance. */
const ENTRANCE_CLEAR = 5;

/** Where the glassworks' parts lie, in joined-floor coordinates. */
export interface GlassworksPlan {
  /** Everything inside the rock border. */
  readonly inside: Rect;
  /** The catwalks' width. */
  readonly catwalk: number;
  /** The vent field between the catwalks, the landing and the deck, piers included. */
  readonly field: Rect;
  /** The Heart-Furnace deck, at the end away from the entrance. */
  readonly deck: Rect;
  readonly piers: readonly Rect[];
  readonly brazier: Pos;
}

function layOut({ area, entrance }: SectionDraft): GlassworksPlan {
  const inside: Rect = { x: area.x + 1, y: area.y + 1, w: area.w - 2, h: area.h - 2 };
  const deckRight = entrance.x < inside.x + inside.w / 2;
  const catwalk = inside.h >= 24 ? 3 : 2;
  const deckW = Math.round(inside.w / 5);
  const deck: Rect = { x: deckRight ? inside.x + inside.w - deckW : inside.x, y: inside.y, w: deckW, h: inside.h };
  const field: Rect = {
    x: deckRight ? inside.x + LANDING : inside.x + deckW,
    y: inside.y + catwalk,
    w: inside.w - LANDING - deckW,
    h: inside.h - 2 * catwalk,
  };
  const piers: Rect[] = [];
  for (const fy of [1, 3]) {
    for (const fx of [1, 3]) {
      piers.push({
        x: field.x + Math.round((field.w * fx) / 4) - 1,
        y: field.y + Math.round((field.h * fy) / 4) - 1,
        w: PIER,
        h: PIER,
      });
    }
  }
  // Against the far wall, one tile in.
  const brazier: Pos = { x: deckRight ? inside.x + inside.w - 2 : inside.x + 1, y: inside.y + Math.floor(inside.h / 2) };
  return { inside, catwalk, field, deck, piers, brazier };
}

function fill(draft: SectionDraft, rect: Rect, code: Terrain): void {
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) draft.terrain.set(x, y, code);
  }
}

/** The floor's monsters that fit `first`, else `second`, else any that stand on dry floor. */
function poolFor(pool: readonly MonsterDef[], first: (m: MonsterDef) => boolean, second?: (m: MonsterDef) => boolean): readonly MonsterDef[] {
  const preferred = pool.filter(first);
  if (preferred.length > 0) return preferred;
  const next = second === undefined ? [] : pool.filter(second);
  return next.length > 0 ? next : pool;
}

function guard(draft: SectionDraft, pool: readonly MonsterDef[], pos: Pos, groupId: number, homeRoom: Rect): void {
  const def = pickWeightedForDanger(pool, draft.danger, draft.rng, draft.dungeon.ecology);
  draft.spawns.push(newMonster(def, pos, { templates: [TEMPLATE_EMBER_TOUCHED.id] }, { groupId, homeRoom: { ...homeRoom } }));
}

/** Casters and supports on the piers, one to each in turn, passing over one too near the entrance. Each pier is a group. */
function postPierGuards(draft: SectionDraft, plan: GlassworksPlan, pool: readonly MonsterDef[], count: number): void {
  const piers = draft.rng.shuffle([...plan.piers]);
  const taken = new Set<string>();
  const open = (pier: Rect): Pos[] => {
    const free: Pos[] = [];
    for (let y = pier.y; y < pier.y + pier.h; y++) {
      for (let x = pier.x; x < pier.x + pier.w; x++) if (!taken.has(`${x},${y}`) && clearOfEntrance(draft, { x, y })) free.push({ x, y });
    }
    return free;
  };
  for (let i = 0, next = 0; i < count && next < count * piers.length; next++) {
    const at = next % piers.length;
    const pier = piers[at] as Rect;
    const free = open(pier);
    if (free.length === 0) continue;
    const pos = draft.rng.pick(free);
    taken.add(`${pos.x},${pos.y}`);
    guard(draft, pool, pos, draft.nextGroupId + at, pier);
    i++;
  }
}

const clearOfEntrance = ({ entrance }: SectionDraft, pos: Pos): boolean =>
  Math.max(Math.abs(pos.x - entrance.x), Math.abs(pos.y - entrance.y)) > ENTRANCE_CLEAR;

/** The rest along the two catwalks in turn, spread out between the landing and the deck. Each catwalk is a group. */
function postCatwalkGuards(draft: SectionDraft, plan: GlassworksPlan, pool: readonly MonsterDef[], count: number): void {
  const { inside, field, catwalk } = plan;
  const { entrance } = draft;
  const sides = draft.rng.shuffle([inside.y, inside.y + inside.h - catwalk]);
  sides.forEach((y, side) => {
    const rect: Rect = { x: field.x, y, w: field.w, h: catwalk };
    const columns: number[] = [];
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const clear = Math.abs(x - entrance.x) > ENTRANCE_CLEAR || Math.min(Math.abs(y - entrance.y), Math.abs(y + catwalk - 1 - entrance.y)) > ENTRANCE_CLEAR;
      if (clear) columns.push(x);
    }
    const wanted = Math.min(Math.ceil((count - side) / 2), columns.length);
    for (let i = 0; i < wanted; i++) {
      const x = columns[Math.floor(((i + 0.5) * columns.length) / wanted)] as number;
      guard(draft, pool, { x, y: y + draft.rng.int(0, catwalk - 1) }, draft.nextGroupId + plan.piers.length + side, rect);
    }
  });
}

function build(draft: SectionDraft): void {
  const plan = layOut(draft);
  fill(draft, plan.inside, Terrain.Floor);
  fill(draft, plan.field, Terrain.FireVent);
  for (const pier of plan.piers) fill(draft, pier, Terrain.Floor);
  const reward = ENCOUNTERS.get(SECTION_EMBER_GLASSWORKS.reward);
  draft.features.push({ def: reward.feature, pos: { ...plan.brazier }, feature: encounterPart(reward.id, 1) });

  const pool = monstersForDanger(draft.danger, draft.dungeon.ecology).filter((m) => canStandOn(m, Terrain.Floor));
  if (pool.length === 0) return;
  const total = reachPopulation(GLASSWORKS_GUARDS, draft.scale, 'guards');
  const onPiers = Math.round(total * PIER_SHARE);
  const ranged = (m: MonsterDef) => m.role === 'caster' || m.role === 'support';
  postPierGuards(draft, plan, poolFor(pool, ranged, (m) => m.role === 'skirmisher'), onPiers);
  postCatwalkGuards(draft, plan, poolFor(pool, (m) => !ranged(m)), total - onPiers);
}

export const EMBER_GLASSWORKS_BUILDER: SectionBuilderDef = {
  id: 'builder.ember_glassworks',
  name: 'Ember Glassworks',
  description: 'Two catwalks over a field of fire vents with hearth-piers, joined at both ends, and a brazier at the far one.',
  tags: ['builder'],
  build,
};
