/** Shared set-up for the Trial Hall tests (ETH-308): generated runs whose first floor holds the hall. */
import { vi } from 'vitest';
import { BONUS_SECTIONS } from '../../src/content';
import type { BonusSectionDef } from '../../src/content';
import { createRun, floorIdAt, getEntity, joinSection, moveEntity, perceiveParty, step } from '../../src/sim';
import type { AiActor, Entity, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';

export const HALL = 'section.trial_hall';
export const STONE = 'encounter.challenge_stone';
export const CHAMPION = 'monster.trial_champion';
export const SECOND = 'monster.trial_second';
export const D1 = floorIdAt(1);

/** Generation puts only the Trial Hall beside floors, whatever else the game has. */
export function onlyHall(): void {
  const all = BONUS_SECTIONS.all.bind(BONUS_SECTIONS);
  vi.spyOn(BONUS_SECTIONS, 'all').mockImplementation((): BonusSectionDef[] => all().filter((def) => def.id === HALL));
}

export function config({ stance = 'tactic.steady', depth = 2, extra = {} }: { stance?: string; depth?: number; extra?: Partial<RunConfig> } = {}): RunConfig {
  const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' });
  return { ...base, depth, openSections: [HALL], monsters: false, contracts: [], tactics: { ...base.tactics, stance }, ...extra };
}

/** The first seed from `from` whose first floor holds the hall. Needs `onlyHall()`. */
export function hallRun(cfg: RunConfig = config(), from = 1): RunState {
  for (let seed = from; seed < from + 200; seed++) {
    const state = createRun(cfg, seed);
    if (state.floors[D1]?.section?.type === HALL) return state;
  }
  throw new Error('no seed found with a Trial Hall on the first floor');
}

export const member = (state: RunState, i: number): AiActor => getEntity(state, state.party[i] as EntityId) as AiActor;
export const stageOf = (state: RunState): string | undefined => state.domains.floors.sectionVisits?.[D1];
export const stoneOf = (state: RunState): Entity =>
  Object.values(state.entities).find((e) => e.feature?.kind === 'encounter' && e.feature.encounter === STONE) as Entity;
export const monsters = (state: RunState, def: string): Entity[] => Object.values(state.entities).filter((e) => e.def === def);
export const champion = (state: RunState): Entity => monsters(state, CHAMPION)[0] as Entity;
export const ofType = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

export function possess(state: RunState, i = 0): AiActor {
  const actor = member(state, i);
  step(state, [{ type: 'possess', actor: actor.id }]);
  return actor;
}

export const act = (state: RunState, actor: AiActor, action: Record<string, unknown>): SimEvent[] =>
  step(state, [{ type: 'playerAction', actor: actor.id, action: action as never }]);

/** Joins the hall and puts the whole party around the stone, seen. */
export function atStone(state: RunState): void {
  joinSection(state, D1);
  const stone = stoneOf(state);
  state.party.forEach((id, i) => moveEntity(state, id, D1, { x: stone.pos.x - 1 - (i > 2 ? 1 : 0), y: stone.pos.y - 1 + (i % 3) }));
  perceiveParty(state);
}

/** Member `i`, under the player's control, strikes the stone. */
export function strike(state: RunState, i = 1): SimEvent[] {
  atStone(state);
  const actor = possess(state, i);
  return act(state, actor, { id: 'interact' });
}
