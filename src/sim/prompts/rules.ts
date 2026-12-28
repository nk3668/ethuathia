/**
 * Opening, answering and closing decision prompts (ETH-226). A prompt opens and closes at the end
 * of the step that brings or ends its moment (`promptsStepEnd`). Nothing here changes anything the
 * party does or draws randomness: only an answer does, through the rules that read it.
 */
import type { CommandRecord } from '../commands';
import type { StepCtx } from '../domain';
import type { Emit } from '../events';
import { ROUTE_ORDER_COMMANDS } from '../floors/routeOrder';
import { headingOut, partyLead, partyOnFloor } from '../floors/rules';
import { leadPossessed } from '../floors/sectionBar';
import { chartedGate } from '../floors/sectionVerdict';
import { getMemory } from '../perception';
import { registerInvariant } from '../invariants';
import { runOver } from '../run/end';
import type { FloorId, RunState } from '../state';
import type { Pos } from '../../core';
import { promptId, readPromptId } from './answers';
import type { PromptKind, PromptRecord } from './answers';
import { PROMPT_KINDS } from './kinds';
import type { PromptFace, PromptSite } from './kinds';

export interface AnswerPromptCommand {
  type: 'answerPrompt';
  /** The prompt's id (`PromptView.id`). */
  prompt: string;
  /** One of its choices, or `null` to take back the order at a fork. */
  choice: string | null;
}

/** What a prompt event is about. `section` is the Reach of a `reach` or `reward` prompt; `encounter` is the feature of a `curse` prompt. */
interface PromptSubject {
  prompt: string;
  kind: PromptKind;
  floor: FloorId;
  section?: string;
  encounter?: string;
}

export type PromptEvent =
  /** `answered`: the player had already given a fork's order, so there is nothing to pause for. */
  | ({ type: 'promptOpened'; answered?: true } & PromptSubject)
  /** The player chose. A fork's order says it instead (`routeOrdered`). */
  | ({ type: 'promptAnswered'; choice: string } & PromptSubject)
  /** The moment passed. `choice` and `reason` are there when the stance decided it and no other line says so. */
  | ({ type: 'promptClosed'; choice?: string; reason?: string } & PromptSubject);

/** An open prompt, as the UI reads it. */
export interface PromptView extends PromptFace {
  id: string;
  kind: PromptKind;
  floor: FloorId;
  /** The player's choice, or `null` while the stance has it. */
  answer: string | null;
}

type Site = PromptSite & { kind: PromptKind };

/** Whether the prompt is on screen: not while the party heads out or the player controls its lead. */
function shown(state: RunState, record: PromptRecord | undefined, floor: FloorId): boolean {
  return record !== undefined && record.closed !== true && !headingOut(state) && !leadPossessed(state, floor);
}

function subject(state: RunState, id: string, kind: PromptKind, floor: FloorId, at?: Pos): PromptSubject {
  const section = kind === 'reach' || kind === 'reward' ? chartedGate(state, floor)?.section.id : undefined;
  let encounter: string | undefined;
  if (kind === 'curse' && at !== undefined) {
    const memory = getMemory(state, floor);
    const feature = memory.features[at.y * memory.terrain.width + at.x]?.feature;
    if (feature?.kind === 'encounter') encounter = feature.encounter;
  }
  return { prompt: id, kind, floor, ...(section === undefined ? {} : { section }), ...(encounter === undefined ? {} : { encounter }) };
}

/** The floors with a living party member, in party order. */
function partyFloors(state: RunState): FloorId[] {
  const floors = state.party.flatMap((id) => {
    const e = state.entities[id];
    return e !== undefined && (e.actor?.hp ?? 0) > 0 ? [e.floor] : [];
  });
  return [...new Set(floors)];
}

/** Notes the orders given and taken back at forks this step. The order itself stays in `dungeon.routeOrders`. */
function noteOrders(moments: Record<string, PromptRecord>, events: StepCtx['events']): void {
  for (const event of events) {
    if (event.type !== 'routeOrdered' && event.type !== 'routeOrderCancelled') continue;
    const record = moments[promptId('fork', event.floor)];
    if (record === undefined || record.closed === true) continue;
    if (event.type === 'routeOrdered') record.answered = true;
    else delete record.answered;
  }
}

/**
 * Marks the open prompts whose outcome is the player's doing: the floor's lead is under the player's
 * control, or a member the player controls used or took something there this step. The mark stays with
 * a member the player led off the floor, and goes once it is released where it was, or dies.
 */
function noteHands(state: RunState, moments: Record<string, PromptRecord>, events: StepCtx['events']): void {
  const doers = events.flatMap((e) => (e.type === 'encounterUsed' || e.type === 'pickedUp' ? [state.entities[e.actor]] : [])).filter((e) => e?.ai?.possessed === true);
  for (const [id, record] of Object.entries(moments)) {
    if (record.closed === true) continue;
    const { floor } = readPromptId(id) as Site;
    if (record.byHand !== undefined) {
      const marked = state.entities[record.byHand];
      if (marked === undefined || (marked.actor?.hp ?? 0) <= 0 || (marked.floor === floor && marked.ai?.possessed !== true)) delete record.byHand;
    }
    const hand = leadPossessed(state, floor) ? partyLead(state, floor) : doers.find((e) => e?.floor === floor);
    if (hand !== undefined && hand !== null) record.byHand = hand.id;
  }
}

function close(state: RunState, id: string, record: PromptRecord, emit: Emit): void {
  const { kind, floor, at } = readPromptId(id) as Site;
  const outcome = PROMPT_KINDS[kind].passed(state, { floor, at });
  if (outcome === null) return;
  const about = subject(state, id, kind, floor, at);
  const { stance, answer, answered } = record;
  // The stance is credited only for what it wanted and what happened.
  const theirs = answer !== undefined || answered === true || record.byHand !== undefined;
  const decided = !theirs && stance !== undefined && stance.said !== true && outcome.choice === stance.choice;
  record.closed = true;
  delete record.stance;
  delete record.byHand;
  emit({ type: 'promptClosed', ...about, ...(decided ? { choice: stance.choice, reason: stance.reason } : {}) });
}

/** Closes the prompts whose moment has passed, opens those that have come, and keeps each stance's choice to hand. */
export function promptsStepEnd({ state, emit, events }: StepCtx): void {
  if (state.config.prompts !== true || runOver(state)) return;
  const slice = state.domains.prompts;
  if (slice.moments !== undefined) {
    noteOrders(slice.moments, events);
    noteHands(state, slice.moments, events);
    for (const [id, record] of Object.entries(slice.moments)) if (record.closed !== true) close(state, id, record, emit);
  }
  for (const floor of partyFloors(state)) {
    for (const def of Object.values(PROMPT_KINDS)) {
      for (const site of def.find(state, floor)) {
        const id = promptId(def.kind, floor, site.at);
        if (slice.moments?.[id] !== undefined || def.face(state, site) === null) continue;
        // An order given before anything asked is the player's all the same.
        const ordered = def.kind === 'fork' && state.dungeon.routeOrders?.[floor] !== undefined;
        (slice.moments ??= {})[id] = ordered ? { answered: true } : {};
        emit({ type: 'promptOpened', ...subject(state, id, def.kind, floor, site.at), ...(ordered ? { answered: true as const } : {}) });
      }
    }
  }
  for (const [id, record] of Object.entries(slice.moments ?? {})) {
    if (record.closed === true) continue;
    const { kind, floor, at } = readPromptId(id) as Site;
    const face = PROMPT_KINDS[kind].face(state, { floor, at });
    if (face !== null) record.stance = face.stance;
  }
}

/** The prompts on screen now, oldest first. */
export function promptViews(state: RunState): PromptView[] {
  const moments = state.domains.prompts?.moments;
  if (moments === undefined || runOver(state)) return [];
  return Object.entries(moments).flatMap(([id, record]) => {
    const { kind, floor, at } = readPromptId(id) as Site;
    if (!shown(state, record, floor) || partyOnFloor(state, floor).length === 0) return [];
    const face = PROMPT_KINDS[kind].face(state, { floor, at });
    if (face === null) return [];
    const answer = kind === 'fork' ? (state.dungeon.routeOrders?.[floor] ?? null) : (record.answer ?? null);
    return [{ id, kind, floor, answer, ...face }];
  });
}

export const PROMPT_COMMANDS: CommandRecord<AnswerPromptCommand> = {
  answerPrompt: {
    type: 'answerPrompt',
    apply(state, raw, emit) {
      for (const key of Object.keys(raw)) if (key !== 'type' && key !== 'prompt' && key !== 'choice') return `Unknown field "${key}"`;
      const { prompt, choice } = raw;
      if (typeof prompt !== 'string') return '"prompt" must be a prompt id';
      if (choice !== null && typeof choice !== 'string') return '"choice" must be a string or null';
      const site = readPromptId(prompt);
      const record = site === null ? undefined : state.domains.prompts?.moments?.[prompt];
      // One answer for everything that isn't on screen, so a refusal never says what lies where.
      if (site === null || record === undefined || !shown(state, record, site.floor)) return 'There is nothing to decide there';
      const { kind, floor, at } = site;
      // A fork's answer is the route order itself.
      if (kind === 'fork') return ROUTE_ORDER_COMMANDS.orderRoute.apply(state, { type: 'orderRoute', floor, route: choice }, emit);
      const face = PROMPT_KINDS[kind].face(state, { floor, at });
      const picked = face?.choices.find((c) => c.id === choice);
      if (picked === undefined) return 'That is not one of the choices';
      if (record.answer === picked.id) return null;
      record.answer = picked.id;
      emit({ type: 'promptAnswered', ...subject(state, prompt, kind, floor, at), choice: picked.id });
      return null;
    },
  },
};

registerInvariant('prompts.moments', (state) => {
  const problems: string[] = [];
  for (const [id, record] of Object.entries(state.domains.prompts?.moments ?? {})) {
    const say = (why: string) => problems.push(`prompt "${id}": ${why}`);
    const site = readPromptId(id);
    if (site === null) say('not a prompt id');
    else if (state.floors[site.floor] === undefined) say('the floor is not built');
    else if (site.kind === 'fork' && record.answer !== undefined) say('a fork’s answer is its route order');
  }
  return problems;
});
