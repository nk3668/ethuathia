/** Shared set-up for the Cold Crucible tests (ETH-312): generated runs whose first floor holds the forge hall. */
import { vi } from 'vitest';
import { BONUS_SECTIONS, ENCOUNTERS } from '../../src/content';
import type { BonusSectionDef } from '../../src/content';
import type { Pos } from '../../src/core';
import { createRun, floorIdAt, getEntity, joinSection, moveEntity, perceiveParty, step } from '../../src/sim';
import type { ActorEntity, AiActor, Entity, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { performAction, validateAction } from '../../src/sim/actions';
import { chooseRule } from '../../src/sim/ai/engine';
import { updateMonsterTurnState } from '../../src/sim/combat/groupAi';
import { killActor } from '../../src/sim/combat/death';
import { removeEntity } from '../../src/sim/entities';
import { cruciblePlan } from '../../src/sim/floors/coldCrucible';
import type { CruciblePlan } from '../../src/sim/floors/coldCrucible';
import { buildHeadlessConfig } from '../../tools/headless/config';

export const CRUCIBLE = 'section.cold_crucible';
export const ANVIL = 'encounter.quench_anvil';
export const D1 = floorIdAt(1);

/** Generation puts only the Cold Crucible beside floors, whatever else the game has. */
export function onlyCrucible(): void {
  const all = BONUS_SECTIONS.all.bind(BONUS_SECTIONS);
  vi.spyOn(BONUS_SECTIONS, 'all').mockImplementation((): BonusSectionDef[] => all().filter((def) => def.id === CRUCIBLE));
}

export function config({ stance = 'tactic.steady', depth = 2, extra = {} }: { stance?: string; depth?: number; extra?: Partial<RunConfig> } = {}): RunConfig {
  const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' });
  return { ...base, depth, openSections: [CRUCIBLE], contracts: [], tactics: { ...base.tactics, stance }, ...extra };
}

export const member = (state: RunState, i: number): AiActor => getEntity(state, state.party[i] as EntityId) as AiActor;
export const stageOf = (state: RunState): string | undefined => state.domains.floors.sectionVisits?.[D1];
export const anvilOf = (state: RunState): Entity =>
  Object.values(state.entities).find((e) => e.feature?.kind === 'encounter' && e.feature.encounter === ANVIL) as Entity;
export const guardianOf = (state: RunState): ActorEntity => Object.values(state.entities).find((e) => e.monster?.guards === ANVIL) as ActorEntity;
export const ofType = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
export const planOf = (state: RunState): CruciblePlan => {
  const section = state.floors[D1]?.section;
  if (section === undefined) throw new Error('no section');
  return cruciblePlan(section);
};

/** The first seed from `from` whose first floor holds the hall, with the floor's own monsters removed. Needs `onlyCrucible()`. */
export function crucibleRun(cfg: RunConfig = config(), from = 1, side?: 'right' | 'below'): RunState {
  for (let seed = from; seed < from + 400; seed++) {
    const state = createRun(cfg, seed);
    const section = state.floors[D1]?.section;
    if (section?.type !== CRUCIBLE || (side !== undefined && section.side !== side)) continue;
    for (const e of Object.values(state.entities)) if (e.floor === D1 && e.monster !== undefined) removeEntity(state, e.id);
    return state;
  }
  throw new Error('no seed found with a Cold Crucible on the first floor');
}

/** A joined run with the tenders gone, so only the Guardian is left in the hall. */
export function loneGuardian(state: RunState = crucibleRun()): RunState {
  joinSection(state, D1);
  for (const e of Object.values(state.entities)) if (e.monster !== undefined && e.monster.guards === undefined) removeEntity(state, e.id);
  return state;
}

export const perceive = (state: RunState): void => perceiveParty(state);

export function place(state: RunState, i: number, pos: Pos): AiActor {
  const actor = member(state, i);
  moveEntity(state, actor.id, D1, pos);
  return actor;
}

/** The whole party at `pos` and the tiles around it, seen. */
export function partyAt(state: RunState, pos: Pos): void {
  const spots = [pos, { x: pos.x, y: pos.y - 1 }, { x: pos.x, y: pos.y + 1 }, { x: pos.x - 1, y: pos.y }];
  state.party.forEach((_, i) => place(state, i, spots[i] as Pos));
  perceiveParty(state);
}

/** Far out on the main floor, where nothing in the hall can see. */
export function partyHome(state: RunState): void {
  const stairs = Object.values(state.entities).find((e) => e.floor === D1 && e.feature?.kind === 'stairs' && e.feature.dir === 'up');
  state.party.forEach((id) => moveEntity(state, id, D1, (stairs as Entity).pos));
}

export function possess(state: RunState, i = 0): AiActor {
  const actor = member(state, i);
  step(state, [{ type: 'possess', actor: actor.id }]);
  return actor;
}

export const act = (state: RunState, actor: AiActor, action: Record<string, unknown>): SimEvent[] =>
  step(state, [{ type: 'playerAction', actor: actor.id, action: action as never }]);

/** One turn of one monster, nobody else moving: what its rules choose, done. Returns the rule's action. */
export function monsterTurn(state: RunState, monster: ActorEntity, events: SimEvent[] = []): string | null {
  state.turn++;
  updateMonsterTurnState(state, monster);
  const choice = chooseRule({ state, actor: monster as AiActor });
  if (choice === null || validateAction(state, monster, choice.request) !== null) return null;
  performAction(state, monster, choice.request, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
  return choice.action;
}

/** Kills `victim` as an effect or a blow would, and returns the events. */
export function kill(state: RunState, victim: ActorEntity, killer: ActorEntity | null = null, status?: string): SimEvent[] {
  const events: SimEvent[] = [];
  victim.actor.hp = 0;
  killActor(state, victim, (e) => events.push({ ...e, turn: state.turn } as SimEvent), { cause: status ?? 'combat.unknown', killer, ...(status === undefined ? {} : { status: true as const }) });
  return events;
}

export const anvilDef = () => ENCOUNTERS.get(ANVIL);
