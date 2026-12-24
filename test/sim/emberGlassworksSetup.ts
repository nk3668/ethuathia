/**
 * Shared set-up for the Ember Glassworks tests (ETH-311): runs its builder on a hand-made draft of any
 * size and entrance, or plays a generated floor that holds one.
 */
import { vi } from 'vitest';
import { BONUS_SECTIONS, DUNGEON_UNDERFOLD, DUNGEONS } from '../../src/content';
import type { BonusSectionDef } from '../../src/content';
import { Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { createRun, floorIdAt, getEntity, joinSection, moveEntity, perceiveParty, SECTION_BUILDERS, Terrain } from '../../src/sim';
import type { AiActor, Entity, EntityId, RunConfig, RunState, SectionDraft, SectionSide, SimEvent } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';

export const GLASSWORKS = 'section.ember_glassworks';
export const BRAZIER = 'encounter.ever_burning_brazier';
export const EMBER = 'template.ember_touched';
export const SIZES = [
  { w: 38, h: 22 },
  { w: 45, h: 26 },
  { w: 52, h: 30 },
] as const;
export const SIDES: readonly SectionSide[] = ['right', 'below'];
/** Where along its edge the entrance is: at one corner, between, at the other. */
export const ALONG = [0, 0.25, 0.5, 0.75, 1] as const;
export const D1 = floorIdAt(1);

export interface DraftOptions {
  size?: { w: number; h: number };
  side?: SectionSide;
  along?: number;
  seed?: number;
  depth?: number;
  dungeon?: string;
}

/** A built draft of the glassworks, beside an imagined 64x32 floor. */
export function buildDraft({ size = SIZES[0], side = 'right', along = 0.5, seed = 1, depth = 4, dungeon = DUNGEON_UNDERFOLD.id }: DraftOptions = {}): SectionDraft {
  const area = side === 'right' ? { x: 64, y: 1, ...size } : { x: 5, y: 32, ...size };
  const span = (side === 'right' ? size.h : size.w) - 3;
  const offset = 1 + Math.round(span * along);
  const entrance: Pos = side === 'right' ? { x: area.x + 1, y: area.y + offset } : { x: area.x + offset, y: area.y + 1 };
  const draft: SectionDraft = {
    depth,
    danger: depth,
    dungeon: DUNGEONS.get(dungeon),
    partySize: 4,
    terrain: new Grid(area.x + area.w, area.y + area.h, 'u8', Terrain.Wall),
    area,
    side,
    entrance,
    seed,
    floorId: floorIdAt(depth),
    bossFloors: [6, 12, 18],
    siblings: [floorIdAt(depth)],
    claimed: [],
    scale: (size.w * size.h) / (SIZES[0].w * SIZES[0].h),
    nextGroupId: 9,
    rng: Rng.seeded(seed, 'test/build'),
    loot: Rng.seeded(seed, 'test/loot'),
    features: [],
    items: [],
    spawns: [],
  };
  SECTION_BUILDERS.get('builder.ember_glassworks').build(draft);
  return draft;
}

/** Generation puts only the glassworks beside floors, whatever other types the game has. */
export function onlyGlassworks(): void {
  const all = BONUS_SECTIONS.all.bind(BONUS_SECTIONS);
  vi.spyOn(BONUS_SECTIONS, 'all').mockImplementation((): BonusSectionDef[] => all().filter((def) => def.id === GLASSWORKS));
}

export function config({ stance = 'tactic.steady', extra = {} }: { stance?: string; extra?: Partial<RunConfig> } = {}): RunConfig {
  const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' });
  return { ...base, depth: 2, openSections: [GLASSWORKS], contracts: [], tactics: { ...base.tactics, stance }, ...extra };
}

/** The first seed from `from` whose first floor holds the glassworks. Needs `onlyGlassworks()`. */
export function glassworksRun(cfg: RunConfig = config(), from = 1): RunState {
  for (let seed = from; seed < from + 200; seed++) {
    const state = createRun(cfg, seed);
    if (state.floors[D1]?.section?.type === GLASSWORKS) return state;
  }
  throw new Error('no seed found with an Ember Glassworks on the first floor');
}

export const member = (state: RunState, i: number): AiActor => getEntity(state, state.party[i] as EntityId) as AiActor;
export const brazierOf = (state: RunState): Entity =>
  Object.values(state.entities).find((e) => e.feature?.kind === 'encounter' && e.feature.encounter === BRAZIER) as Entity;
export const ofType = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

/** Joins the glassworks and puts the party beside the brazier, seen. */
export function atBrazier(state: RunState): void {
  joinSection(state, D1);
  const brazier = brazierOf(state);
  const dx = brazier.pos.x > (state.floors[D1]?.section?.entrance.x as number) ? -1 : 1;
  state.party.forEach((id, i) => moveEntity(state, id, D1, { x: brazier.pos.x + dx * (i > 2 ? 2 : 1), y: brazier.pos.y - 1 + (i % 3) }));
  perceiveParty(state);
}
