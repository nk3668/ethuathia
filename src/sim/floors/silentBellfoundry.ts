/**
 * The Silent Bellfoundry's layout builder (ETH-306). Content is `src/content/silentBellfoundry.ts`.
 *
 * Inside the area's rock border lie two casting halls side by side, parted by a wall with one wide gap.
 * The hall holding the entrance comes first, and the bell stands against the far wall of the other.
 * Dormant sentinels stand in twos along the top and bottom walls, between the entrance and the bell.
 * A section below a floor can have its entrance anywhere along its top, so the dividing wall moves
 * aside to keep the entrance well inside the first hall. There is no second way out.
 */
import { FEATURE_CASTING_MOULD, MONSTER_BELL_SENTINEL, SECTION_SILENT_BELLFOUNDRY, ENCOUNTERS } from '../../content';
import type { Pos } from '../../core';
import { scaledToDanger } from '../combat/dangerScaling';
import { newMonster } from '../combat/monsters';
import type { Rect } from '../gen/types';
import { Terrain } from '../state';
import { encounterPart } from './encounters';
import { reachPopulation } from './sectionDensity';
import type { SectionBuilderDef, SectionDraft } from './sectionTypes';

/** Sentinel budget for the smallest bellfoundry before Reach density tuning. */
export const BELL_SENTINELS = 8;

/** Where the bellfoundry's parts lie, in joined-floor coordinates. */
export interface BellfoundryPlan {
  /** Everything inside the rock border. */
  readonly inside: Rect;
  /** The left of the dividing wall's two columns. */
  readonly wallX: number;
  /** The rows of the gap through it, inclusive. */
  readonly gap: { readonly y0: number; readonly y1: number };
  readonly bell: Pos;
}

function layOut({ area, entrance }: SectionDraft): BellfoundryPlan {
  const inside: Rect = { x: area.x + 1, y: area.y + 1, w: area.w - 2, h: area.h - 2 };
  const mid = inside.x + Math.floor(inside.w / 2);
  const bellRight = entrance.x < mid;
  const wallX = bellRight ? Math.max(mid - 1, entrance.x + 3) : Math.min(mid - 1, entrance.x - 4);
  const height = Math.max(6, Math.round(inside.h / 2));
  const y0 = inside.y + Math.floor((inside.h - height) / 2);
  const bell: Pos = { x: bellRight ? inside.x + inside.w - 1 : inside.x, y: inside.y + Math.floor(inside.h / 2) };
  return { inside, wallX, gap: { y0, y1: y0 + height - 1 }, bell };
}

const isDivider = (plan: BellfoundryPlan, x: number): boolean => x === plan.wallX || x === plan.wallX + 1;

function carve(draft: SectionDraft, plan: BellfoundryPlan): void {
  const { inside, gap } = plan;
  for (let y = inside.y; y < inside.y + inside.h; y++) {
    for (let x = inside.x; x < inside.x + inside.w; x++) {
      if (!isDivider(plan, x) || (y >= gap.y0 && y <= gap.y1)) draft.terrain.set(x, y, Terrain.Floor);
    }
  }
}

/** Moulds in two rows down the halls, clear of the walls' sentinels, the gap, the entrance and the bell. */
function setMoulds(draft: SectionDraft, plan: BellfoundryPlan): void {
  const { inside, bell } = plan;
  const near = (p: Pos, q: Pos) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= 2;
  for (const y of [inside.y + 3, inside.y + inside.h - 4]) {
    for (let x = inside.x + 4; x < inside.x + inside.w - 4; x += 6) {
      const pos = { x, y };
      if (isDivider(plan, x - 1) || isDivider(plan, x) || isDivider(plan, x + 1) || near(pos, bell) || near(pos, draft.entrance)) continue;
      draft.features.push({ def: FEATURE_CASTING_MOULD.id, pos, feature: { kind: 'scenery' } });
    }
  }
}

/** Sentinels in twos (a three when the count is odd), alternating between the top and bottom walls. */
function postSentinels(draft: SectionDraft, plan: BellfoundryPlan): void {
  const { inside, bell } = plan;
  const count = reachPopulation(BELL_SENTINELS, draft.scale, 'guards');
  const groups = Math.floor(count / 2);
  const toBell = bell.x > draft.entrance.x ? 1 : -1;
  const ends = [draft.entrance.x + 3 * toBell, bell.x - 3 * toBell];
  // Where a group of up to three can start: between the entrance and the bell, and not across the wall.
  const starts: number[] = [];
  for (let x = Math.min(...ends); x + 2 <= Math.max(...ends); x++) {
    if (!isDivider(plan, x) && !isDivider(plan, x + 1) && !isDivider(plan, x + 2)) starts.push(x);
  }
  const perSide = Math.ceil(groups / 2);
  const def = MONSTER_BELL_SENTINEL;
  const overlay = scaledToDanger(def, draft.danger);
  const taken = [new Set<number>(), new Set<number>()] as const;
  for (let g = 0; g < groups; g++) {
    const row = g % 2 === 0 ? 0 : 1;
    const y = row === 0 ? inside.y : inside.y + inside.h - 1;
    const size = g === groups - 1 ? count - 2 * (groups - 1) : 2;
    const preferred = starts[Math.floor(((Math.floor(g / 2) + 0.5) * starts.length) / perSide)];
    const free = (x: number): boolean =>
      !taken[row].has(x) && !taken[row].has(x + 1) && (size === 2 || !taken[row].has(x + 2));
    const x = preferred !== undefined && free(preferred) ? preferred : starts.find(free);
    if (x === undefined) continue;
    for (let i = 0; i < size; i++) {
      taken[row].add(x + i);
      draft.spawns.push(newMonster(def, { x: x + i, y }, overlay, { groupId: draft.nextGroupId + g, asleep: true, dormant: true }));
    }
  }
}

function build(draft: SectionDraft): void {
  const plan = layOut(draft);
  carve(draft, plan);
  const reward = ENCOUNTERS.get(SECTION_SILENT_BELLFOUNDRY.reward);
  draft.features.push({ def: reward.feature, pos: { ...plan.bell }, feature: encounterPart(reward.id, 1) });
  setMoulds(draft, plan);
  postSentinels(draft, plan);
}

export const SILENT_BELLFOUNDRY_BUILDER: SectionBuilderDef = {
  id: 'builder.silent_bellfoundry',
  name: 'Silent Bellfoundry',
  description: 'Two casting halls with dormant sentinels along their walls and a bell at the far end.',
  tags: ['builder'],
  build,
};
