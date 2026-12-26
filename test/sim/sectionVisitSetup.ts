/**
 * Shared set-up for the bonus section visit tests (ETH-376): a generated floor `d1` holding the test
 * section, with no monsters, its gate already seen and, unless asked otherwise, the whole main floor
 * in the party's memory. Call `registerTestSection` first.
 */
import { DIRS_8 } from '../../src/core';
import type { Pos } from '../../src/core';
import { FORMATION_STICK_TOGETHER } from '../../src/content';
import { createRun, floorIdAt, getEntity, moveEntity, perceiveParty, step, Terrain } from '../../src/sim';
import type { ActorEntity, AiActor, BonusSection, EntityId, Floor, RunConfig, RunState, SimEvent } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { TEST_SECTION_ID } from '../../tools/testSection';
import { hideShippedSections } from '../onlyTestSections';

// The set-up picks a seed whose first floor has a section: it must be the test one.
hideShippedSections();

export const D1 = floorIdAt(1);
export const STEADY = 'tactic.steady';

export const floorOf = (state: RunState): Floor => state.floors[D1] as Floor;
export const sectionOf = (state: RunState): BonusSection => floorOf(state).section as BonusSection;
export const member = (state: RunState, i: number): AiActor => getEntity(state, state.party[i] as EntityId) as AiActor;
export const stageOf = (state: RunState): string | undefined => state.domains.floors.sectionVisits?.[D1];
export const ofType = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
export const fired = (events: readonly SimEvent[]) => ofType(events, 'ruleFired');

/** Inside the section's ground, its tunnel or its gate. */
export function inSection(state: RunState, e: { pos: Pos; floor: string }): boolean {
  const { area, gate, tunnel } = sectionOf(state);
  const { x, y } = e.pos;
  return e.floor === D1 && ((x >= area.x && y >= area.y && x < area.x + area.w && y < area.y + area.h) || [gate, ...tunnel].some((p) => p.x === x && p.y === y));
}

/**
 * Writes what walking the whole floor would show into the party's memory: open ground and the rock
 * beside it, stairs, doors and gate included. Rock further in stays unseen, as a tunnel may yet be
 * carved there.
 */
export function revealFloor(state: RunState): void {
  const memory = state.memory[D1] as RunState['memory'][string];
  const { terrain } = floorOf(state);
  const { width, height, cells } = terrain;
  cells.forEach((cell, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    const shown = DIRS_8.concat({ x: 0, y: 0 }).some(({ x: dx, y: dy }) => {
      const nx = x + dx;
      const ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < width && ny < height && cells[ny * width + nx] !== Terrain.Wall;
    });
    if (shown) memory.terrain.cells[i] = cell + 1;
  });
  for (const e of Object.values(state.entities)) {
    if (e.floor === D1 && e.feature !== undefined) memory.features[e.pos.y * terrain.width + e.pos.x] = { def: e.def, feature: structuredClone(e.feature) };
  }
}

export interface SetupOptions {
  stance?: string;
  /** 2 by default: stairs down on the gate's floor. 1 makes it the bottom floor. */
  depth?: number;
  extra?: Partial<RunConfig>;
  /** The party has seen only the gate and the stairs' surroundings, not the whole floor. */
  reveal?: boolean;
}

export function config({ stance = STEADY, depth = 2, extra = {} }: SetupOptions = {}): RunConfig {
  const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' });
  return { ...base, depth, openSections: [TEST_SECTION_ID], monsters: false, contracts: [], tactics: { ...base.tactics, stance, formation: FORMATION_STICK_TOGETHER.id }, ...extra };
}

/** A run whose party remembers the gate: nobody has moved or decided anything yet. */
export function setup(options: SetupOptions = {}): RunState {
  const cfg = config(options);
  let seed = 1;
  let state = createRun(cfg, seed);
  while (state.floors[D1]?.section === undefined) state = createRun(cfg, ++seed);
  const lead = member(state, 0);
  const home = { ...lead.pos };
  moveEntity(state, lead.id, D1, sectionOf(state).approach);
  perceiveParty(state);
  moveEntity(state, lead.id, D1, home);
  if (options.reveal !== false) revealFloor(state);
  return state;
}

/** Steps until `done`, at most `limit` times, and returns every event. */
export function until(state: RunState, done: (events: readonly SimEvent[]) => boolean, limit = 1500): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < limit; i++) {
    const next = step(state, []);
    events.push(...next);
    if (done(next)) return events;
  }
  throw new Error(`not reached in ${limit} steps (turn ${state.turn}, stage ${stageOf(state)})`);
}

export const livingParty = (state: RunState): ActorEntity[] => state.party.map((id) => getEntity(state, id) as ActorEntity).filter((e) => e.actor.hp > 0);
