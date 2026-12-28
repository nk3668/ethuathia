/**
 * The Treasure Vault's layout builder (ETH-304). Content is `src/content/treasureVault.ts`.
 *
 * Inside the area's rock border a passage one tile wide runs all the way round. Within it, behind a wall
 * of rock, lie a gallery running left to right that opens onto the passage at both ends, and a strongroom
 * above or below the gallery's end farther from the entrance, behind a closed door. So the chest is never
 * reached without crossing the gallery. The entrance is on the passage wherever the gate put it: its
 * left side for a section on the right, its top for one below.
 */
import { ENCOUNTERS, FEATURE_DOOR, SECTION_TREASURE_VAULT } from '../../content';
import type { MonsterDef } from '../../content';
import type { Pos } from '../../core';
import { monstersForDanger, newMonster, pickWeightedForDanger } from '../combat/monsters';
import type { NewMonsterOptions } from '../combat/monsters';
import type { Rect } from '../gen/types';
import { canStandOn, Terrain } from '../state';
import { encounterPart } from './encounters';
import { lootData } from './encounterLoot';
import { reachPopulation } from './sectionDensity';
import type { SectionBuilderDef, SectionDraft } from './sectionTypes';

/** Population budgets for the smallest vault before Reach density tuning. */
export const VAULT_SENTRIES = 6;
export const VAULT_PATROL = 2;

/** Where the vault's parts lie, in joined-floor coordinates. */
export interface VaultPlan {
  /** The passage's outer corners, inclusive. */
  readonly ring: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  readonly gallery: Rect;
  readonly strongroom: Rect;
  readonly door: Pos;
  readonly chest: Pos;
  /** The gaps in the rock at the gallery's two ends. */
  readonly openings: readonly [Pos, Pos];
}

/** The layout for a draft's area and entrance. Draws from `draft.rng`: which side of the gallery, and a tie between its ends. */
function layOut({ area, entrance, rng }: SectionDraft): VaultPlan {
  const ring = { x0: area.x + 1, y0: area.y + 1, x1: area.x + area.w - 2, y1: area.y + area.h - 2 };
  // The block inside the passage, a wall of rock between them.
  const bx0 = ring.x0 + 2;
  const bx1 = ring.x1 - 2;
  const by0 = ring.y0 + 2;
  const by1 = ring.y1 - 2;
  const height = by1 - by0 + 1;
  const galleryH = Math.ceil((height - 1) / 2);
  const roomH = height - 1 - galleryH;
  const roomW = Math.round((bx1 - bx0 + 1) / 4);
  const above = rng.chance(0.5);
  const gallery: Rect = { x: bx0, y: above ? by1 - galleryH + 1 : by0, w: bx1 - bx0 + 1, h: galleryH };
  const toLeft = entrance.x - ring.x0;
  const toRight = ring.x1 - entrance.x;
  const atRight = toLeft === toRight ? rng.chance(0.5) : toLeft < toRight;
  const strongroom: Rect = { x: atRight ? bx1 - roomW + 1 : bx0, y: above ? by0 : by1 - roomH + 1, w: roomW, h: roomH };
  const door: Pos = { x: strongroom.x + Math.floor(roomW / 2), y: above ? gallery.y - 1 : gallery.y + galleryH };
  // Against the far wall, one tile in, so nobody outside the room is ever next to it.
  const chest: Pos = { x: door.x, y: above ? strongroom.y + 1 : strongroom.y + roomH - 2 };
  const mid = gallery.y + Math.floor(galleryH / 2);
  return { ring, gallery, strongroom, door, chest, openings: [{ x: ring.x0 + 1, y: mid }, { x: ring.x1 - 1, y: mid }] };
}

/** The passage's tiles clockwise from its top left corner, and the index of each corner. */
function ringTiles({ x0, y0, x1, y1 }: VaultPlan['ring']): { tiles: Pos[]; corners: number[] } {
  const tiles: Pos[] = [];
  const corners: number[] = [];
  const run = (from: Pos, dx: number, dy: number, steps: number) => {
    corners.push(tiles.length);
    for (let i = 0; i < steps; i++) tiles.push({ x: from.x + dx * i, y: from.y + dy * i });
  };
  run({ x: x0, y: y0 }, 1, 0, x1 - x0);
  run({ x: x1, y: y0 }, 0, 1, y1 - y0);
  run({ x: x1, y: y1 }, -1, 0, x1 - x0);
  run({ x: x0, y: y1 }, 0, -1, y1 - y0);
  return { tiles, corners };
}

function carve(draft: SectionDraft, plan: VaultPlan): void {
  const { terrain } = draft;
  const floor = (p: Pos) => terrain.set(p.x, p.y, Terrain.Floor);
  for (const p of ringTiles(plan.ring).tiles) floor(p);
  for (const room of [plan.gallery, plan.strongroom]) {
    for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) floor({ x, y });
  }
  for (const p of [...plan.openings, plan.door]) floor(p);
}

/** One guard from `pool`, onto the draft. */
function guard(draft: SectionDraft, pool: readonly MonsterDef[], pos: Pos, options: NewMonsterOptions): void {
  const def = pickWeightedForDanger(pool, draft.danger, draft.rng, draft.dungeon.ecology);
  draft.spawns.push(newMonster(def, pos, undefined, options));
}

/** Sentries in twos (a three when the count is odd), spread along the gallery and alternating between its two sides. */
function postSentries(draft: SectionDraft, plan: VaultPlan, pool: readonly MonsterDef[], firstGroup: number): number {
  const count = reachPopulation(VAULT_SENTRIES, draft.scale, 'guards');
  const groups = Math.floor(count / 2);
  const { gallery } = plan;
  // Three tiles clear of each end, so nobody stands in an opening.
  const left = gallery.x + 3;
  const width = gallery.w - 6;
  const taken = new Set<string>();
  for (let g = 0; g < groups; g++) {
    const center = { x: left + Math.floor(((g + 0.5) * width) / groups), y: g % 2 === 0 ? gallery.y + 1 : gallery.y + gallery.h - 2 };
    const near: Pos[] = [];
    for (let y = center.y - 1; y <= center.y + 1; y++) {
      for (let x = center.x - 1; x <= center.x + 1; x++) if (!taken.has(`${x},${y}`)) near.push({ x, y });
    }
    const size = g === groups - 1 ? count - 2 * (groups - 1) : 2;
    for (const pos of draft.rng.shuffle(near).slice(0, size)) {
      taken.add(`${pos.x},${pos.y}`);
      guard(draft, pool, pos, { groupId: firstGroup + g, homeRoom: { ...gallery } });
    }
  }
  return firstGroup + groups;
}

/** A squad walking the passage corner to corner, starting at the corner farthest from the entrance. */
function postPatrol(draft: SectionDraft, plan: VaultPlan, pool: readonly MonsterDef[], groupId: number): void {
  const { tiles, corners } = ringTiles(plan.ring);
  const waypoints = corners.map((i) => tiles[i] as Pos);
  const away = (p: Pos) => Math.abs(p.x - draft.entrance.x) + Math.abs(p.y - draft.entrance.y);
  const start = waypoints.reduce((best, p, i) => (away(p) > away(waypoints[best] as Pos) ? i : best), 0);
  const count = Math.min(reachPopulation(VAULT_PATROL, draft.scale, 'patrols'), tiles.length);
  for (let i = 0; i < count; i++) {
    // Behind the leader, along the passage.
    const pos = tiles[((corners[start] as number) - i + tiles.length) % tiles.length] as Pos;
    if (away(pos) <= 1) break;
    guard(draft, pool, pos, { groupId, patrol: { waypoints: waypoints.map((w) => ({ ...w })), next: (start + 1) % waypoints.length } });
  }
}

function build(draft: SectionDraft): void {
  const plan = layOut(draft);
  carve(draft, plan);
  draft.features.push({ def: FEATURE_DOOR.id, pos: { ...plan.door }, feature: { kind: 'door', open: false } });

  const def = ENCOUNTERS.get(SECTION_TREASURE_VAULT.reward);
  const chest = encounterPart(def.id, 1);
  const data = lootData(def, draft.loot, {
    seed: draft.seed,
    depth: draft.depth,
    claimed: draft.claimed,
    ...(draft.risk === undefined ? {} : { risk: draft.risk }),
    exclusive: { dungeon: draft.dungeon.id, bossFloors: draft.bossFloors, legendaries: draft.legendaries, key: `${draft.floorId}/vault` },
  });
  if (data !== undefined) chest.data = data;
  draft.features.push({ def: def.feature, pos: { ...plan.chest }, feature: chest });

  const pool = monstersForDanger(draft.danger, draft.dungeon.ecology).filter((m) => canStandOn(m, Terrain.Floor));
  if (pool.length === 0) return;
  const next = postSentries(draft, plan, pool, draft.nextGroupId);
  postPatrol(draft, plan, pool, next);
}

export const TREASURE_VAULT_BUILDER: SectionBuilderDef = {
  id: 'builder.treasure_vault',
  name: 'Treasure Vault',
  description: 'A patrolled passage round a sentry gallery, with a strongroom off the gallery’s far end.',
  tags: ['builder'],
  build,
};
