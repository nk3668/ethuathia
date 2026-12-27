import { STANCE_FALL_BACK } from '../../content';
import { stanceOf } from '../ai/stanceParams';
import type { AiActor } from '../ai/types';
import type { Emit } from '../events';
import { floorNode, isBottomFloor } from '../floors/dungeon';
import { partyOnFloor } from '../floors/rules';
import { promptId } from '../prompts/answers';
import { contractsComplete } from '../quests/contracts';
import { hasFetchContract } from '../quests/fetchRules';
import type { ActorEntity, EntityId, FloorId, RunConfig, RunState } from '../state';

export const EXTRA_FLOOR_PROMPT = 'extraFloor';
export const EXTRA_FLOOR_DESCEND = 'descend';
export const EXTRA_FLOOR_HOME = 'home';
export const EXTRA_FLOOR_DEFAULT = 'No answer sends the party home';

export interface ExtraFloorVisit {
  floor: FloorId;
  depth: number;
  /** Percentage points. */
  rate: number;
  vacated?: true;
}

export interface ExtraFloorState {
  offer?: FloorId;
  visits: ExtraFloorVisit[];
}

export interface ExtraFloorEvent {
  type: 'extraFloorEntered';
  floor: FloorId;
  depth: number;
  rate: number;
  ordinal: number;
}

export function extraFloorLimit(config: RunConfig): number {
  const limit = config.maxExtraFloors;
  return limit !== undefined && Number.isSafeInteger(limit) && limit > 0 ? limit : 0;
}

/** The first two extra floors pay 10 and 20 points. Every later floor pays 30. */
export function extraFloorRate(ordinal: number): number {
  return Math.min(ordinal, 3) * 10;
}

/** While waiting or pushing, skip just the ordinary contracts-complete turn for home. */
export function onExtraFloorPush(state: RunState): boolean {
  return state.domains.run.extraFloors !== undefined && state.domains.run.leaving === null;
}

function canAsk(state: RunState, floor: FloorId): boolean {
  const run = state.domains.run;
  return run.end === null && run.leaving === null && contractsComplete(state)
    && (run.extraFloors?.visits.length ?? 0) < extraFloorLimit(state.config)
    && state.floors[floor]?.depth === state.domains.floors.deepest && !isBottomFloor(state, floor)
    && partyOnFloor(state, floor).some((member) => member.ai !== undefined && stanceOf(member as AiActor) !== STANCE_FALL_BACK.id);
}

/** Ask before the normal completed-contract return, including with the lead possessed. */
export function offerFirstExtraFloor(state: RunState): boolean {
  if (extraFloorLimit(state.config) === 0 || state.domains.run.extraFloors !== undefined) return false;
  for (const id of state.party) {
    const member = state.entities[id];
    if (member?.actor === undefined || member.actor.hp <= 0 || !canAsk(state, member.floor)) continue;
    state.domains.run.extraFloors = { offer: member.floor, visits: [] };
    return true;
  }
  return false;
}

/** True while this floor's decision can be shown and answered. */
export function hasExtraFloorOffer(state: RunState, floor: FloorId): boolean {
  return state.domains.run.extraFloors?.offer === floor && canAsk(state, floor);
}

/** Take the ordinary return path for completed contracts, including fetching dropped quest goods. */
export function extraFloorHeadHome(state: RunState, by: EntityId | null = null): void {
  const run = state.domains.run;
  if (run.leaving !== null) return;
  run.leaving = {
    reason: 'rule',
    by,
    turn: state.turn,
    announced: false,
    ...(hasFetchContract(state) ? { done: true as const } : {}),
  };
}

export function extraFloorAnswer(state: RunState, floor: FloorId): string | undefined {
  const moment = state.domains.prompts.moments?.[promptId(EXTRA_FLOOR_PROMPT, floor)];
  return moment?.closed === true ? undefined : moment?.answer;
}

/** An unanswered choice defaults home on the first advancing step after it has been shown. */
export function settleExtraFloorOffer(state: RunState, emit: Emit, advancing: boolean): void {
  const extra = state.domains.run.extraFloors;
  if (extra === undefined || state.domains.run.leaving !== null) return;
  const floor = extra.offer;
  const canContinue = floor === undefined ? contractsComplete(state) : hasExtraFloorOffer(state, floor);
  if (!canContinue) {
    if (state.party.some((id) => (state.entities[id]?.actor?.hp ?? 0) > 0)) extraFloorHeadHome(state);
    return;
  }
  if (!advancing || floor === undefined) return;
  const prompt = promptId(EXTRA_FLOOR_PROMPT, floor);
  const moment = state.domains.prompts.moments?.[prompt];
  if (moment === undefined || moment.answer === EXTRA_FLOOR_DESCEND) return;
  // Emit before walking out, which can end the run before the prompts' step-end hook.
  moment.closed = true;
  delete moment.stance;
  emit({ type: 'promptClosed', kind: EXTRA_FLOOR_PROMPT, prompt, floor, ...(moment.answer === undefined ? { choice: EXTRA_FLOOR_HOME, reason: EXTRA_FLOOR_DEFAULT } : {}) });
  extraFloorHeadHome(state);
}

/** The floor timer may use an agreed descent, and otherwise takes the upward safety path. */
export function extraFloorNeedsSafetyReturn(state: RunState, actor: ActorEntity): boolean {
  return onExtraFloorPush(state) && state.floors[actor.floor]?.depth === state.domains.floors.deepest
    && extraFloorAnswer(state, actor.floor) !== EXTRA_FLOOR_DESCEND;
}

/** Decide whether a party member can use this stair link. Checked before floor generation or route settlement. */
export function allowExtraFloorDescent(state: RunState, from: FloorId, to: FloorId, emit: Emit): boolean {
  if (extraFloorLimit(state.config) === 0) return true;
  const run = state.domains.run;
  const depth = floorNode(state, to).depth;
  if (depth <= state.domains.floors.deepest) return true;
  if (run.extraFloors === undefined && !contractsComplete(state)) return true;
  if (run.leaving !== null) return false;
  if (run.extraFloors === undefined) offerFirstExtraFloor(state);
  const extra = run.extraFloors;
  if (extra === undefined) return false;
  if (extra.offer === from && extraFloorAnswer(state, from) === EXTRA_FLOOR_DESCEND && contractsComplete(state)) {
    const ordinal = extra.visits.length + 1;
    const rate = extraFloorRate(ordinal);
    extra.visits.push({ floor: to, depth, rate });
    delete extra.offer;
    emit({ type: 'extraFloorEntered', floor: to, depth, rate, ordinal });
    return true;
  }
  if (extra.offer === undefined) {
    if (canAsk(state, from)) extra.offer = from;
    else extraFloorHeadHome(state);
  }
  return false;
}

/** Later visits pay the ordinary rate, even before the party starts for home. */
export function noteExtraFloorVacated(state: RunState, floor: FloorId): void {
  if (!onExtraFloorPush(state)) return;
  const visit = state.domains.run.extraFloors?.visits.find((v) => v.floor === floor);
  if (visit !== undefined && partyOnFloor(state, floor).length === 0) visit.vacated = true;
}

export function activeExtraFloorRate(state: RunState, floor: FloorId): number | undefined {
  if (!onExtraFloorPush(state)) return undefined;
  return state.domains.run.extraFloors?.visits.find((v) => v.floor === floor && v.vacated !== true)?.rate;
}
