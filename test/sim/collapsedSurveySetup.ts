/**
 * Shared set-up for the Collapsed Survey tests (ETH-307): runs the builder on a hand-made draft, or
 * plays a generated run whose first floor holds the survey.
 */
import { vi } from 'vitest';
import { BONUS_SECTIONS, DUNGEON_UNDERFOLD, DUNGEONS } from '../../src/content';
import type { BonusSectionDef } from '../../src/content';
import { Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { createRun, floorIdAt, getEntity, joinSection, moveEntity, perceiveParty, SECTION_BUILDERS, stairsOn, step, Terrain } from '../../src/sim';
import type { AiActor, BonusSection, Entity, EntityId, Floor, RunConfig, RunState, SectionDraft, SectionSide, SimEvent } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';

export const SURVEY = 'section.collapsed_survey';
export const NOTES = 'encounter.survey_notes';
export const BURROWER = 'monster.rubble_burrower';
export const SIZES = [
  { w: 40, h: 16 },
  { w: 47, h: 19 },
  { w: 54, h: 22 },
] as const;
export const D1 = floorIdAt(1);
export const D2 = floorIdAt(2);
export const D3 = floorIdAt(3);

/** Generation puts only these types beside floors, whatever else the game has. */
export function onlyTypes(...ids: string[]): void {
  const all = BONUS_SECTIONS.all.bind(BONUS_SECTIONS);
  vi.spyOn(BONUS_SECTIONS, 'all').mockImplementation((): BonusSectionDef[] => all().filter((def) => ids.includes(def.id)));
}

/** A built draft of the survey beside an imagined 64x32 floor, its entrance at `offset` along the edge. */
export function buildDraft({ size = SIZES[0], side = 'right' as SectionSide, offset = 7, seed = 1 }: { size?: { w: number; h: number }; side?: SectionSide; offset?: number; seed?: number } = {}): SectionDraft {
  const area = side === 'right' ? { x: 64, y: 3, ...size } : { x: 5, y: 32, ...size };
  const entrance: Pos = side === 'right' ? { x: area.x + 1, y: area.y + offset } : { x: area.x + offset, y: area.y + 1 };
  const draft: SectionDraft = {
    depth: 4,
    danger: 4,
    dungeon: DUNGEONS.get(DUNGEON_UNDERFOLD.id),
    partySize: 4,
    terrain: new Grid(area.x + area.w, area.y + area.h, 'u8', Terrain.Wall),
    area,
    side,
    entrance,
    seed,
    floorId: floorIdAt(4),
    bossFloors: [6, 12, 18],
    siblings: [floorIdAt(4)],
    claimed: [],
    scale: (size.w * size.h) / (SIZES[0].w * SIZES[0].h),
    nextGroupId: 9,
    rng: Rng.seeded(seed, 'test/build'),
    loot: Rng.seeded(seed, 'test/loot'),
    features: [],
    items: [],
    spawns: [],
  };
  SECTION_BUILDERS.get('builder.collapsed_survey').build(draft);
  return draft;
}

export const floorOf = (state: RunState, id = D1): Floor => state.floors[id] as Floor;
export const sectionOf = (state: RunState): BonusSection => floorOf(state).section as BonusSection;
export const member = (state: RunState, i: number): AiActor => getEntity(state, state.party[i] as EntityId) as AiActor;
export const notesOf = (state: RunState): Entity =>
  Object.values(state.entities).find((e) => e.floor === D1 && e.feature?.kind === 'encounter' && e.feature.encounter === NOTES) as Entity;
export const burrowers = (state: RunState): Entity[] => Object.values(state.entities).filter((e) => e.def === BURROWER);
export const ofType = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

export function config({ stance = 'tactic.steady', depth = 2, extra = {} }: { stance?: string; depth?: number; extra?: Partial<RunConfig> } = {}): RunConfig {
  const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' });
  return { ...base, depth, openSections: [SURVEY], monsters: false, contracts: [], tactics: { ...base.tactics, stance }, ...extra };
}

/** The first seed from `from` whose first floor holds the survey. Needs `onlyTypes(SURVEY, ...)`. */
export function surveyRun(cfg: RunConfig = config(), from = 1): RunState {
  for (let seed = from; seed < from + 200; seed++) {
    const state = createRun(cfg, seed);
    if (state.floors[D1]?.section?.type === SURVEY) return state;
  }
  throw new Error('no seed found with a survey on the first floor');
}

export function possess(state: RunState, i = 0): AiActor {
  const actor = member(state, i);
  step(state, [{ type: 'possess', actor: actor.id }]);
  return actor;
}

export const act = (state: RunState, actor: AiActor, action: Record<string, unknown>): SimEvent[] =>
  step(state, [{ type: 'playerAction', actor: actor.id, action: action as never }]);

/** Joins the section, puts member `i` beside the notes, takes control of it and reads them. */
export function readNotes(state: RunState, i = 0): SimEvent[] {
  joinSection(state, D1);
  const notes = notesOf(state);
  const actor = member(state, i);
  moveEntity(state, actor.id, D1, { x: notes.pos.x - 1, y: notes.pos.y });
  perceiveParty(state);
  possess(state, i);
  return act(state, actor, { id: 'interact' });
}

/** Puts member `i` (under the player's control) on the stairs down of its floor and takes them. */
export function takeStairs(state: RunState, i = 0): SimEvent[] {
  const actor = member(state, i);
  if (actor.ai.possessed !== true) possess(state, i);
  const stairs = stairsOn(state, actor.floor, 'down') as Entity;
  moveEntity(state, actor.id, actor.floor, stairs.pos);
  return act(state, actor, { id: 'stairs', dir: 'down' });
}
