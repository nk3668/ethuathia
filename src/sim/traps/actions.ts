/** Searching and disarming (ETH-046): the two actions, and resting, which counts as searching. */
import { TRAP_SEARCH_BONUS, TRAP_SEARCH_RANGE, TRAP_SEARCH_REACH } from '../../content';
import type { Pos } from '../../core';
import type { ActionRecord } from '../actions';
import type { TurnCtx } from '../domain';
import { isStep } from '../coreActions';
import { getFloor } from '../entities';
import type { Emit } from '../events';
import { fieldOfView } from '../perception';
import type { ActorEntity, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { cachesNear } from './caches';
import { dropDisarmJob, rememberTrap, trapEntityAt, trapWorkOf } from './record';
import { noticeTraps, trapRoll } from './spot';
import { springTrapAt } from './spring';

/** Spend the turn looking hard for traps. */
export interface SearchRequest {
  id: 'search';
}

/** Try to make the known trap one step away in `dir` safe. */
export interface DisarmRequest {
  id: 'disarm';
  dir: Pos;
}

export type TrapRequest = SearchRequest | DisarmRequest;

/** One member's search: a longer, keener look, which answers every call for a search nearby. */
export function search(state: RunState, member: ActorEntity, emit: Emit): void {
  const floor = getFloor(state, member.floor);
  const near = (p: Pos) => Math.max(Math.abs(p.x - member.pos.x), Math.abs(p.y - member.pos.y)) <= TRAP_SEARCH_RANGE;
  // What was asked for before this search, so a trap it turns up still gets its own.
  const asked = (floor.trapWork?.spots ?? []).filter((s) => s.done !== true && near(s));
  const caches = cachesNear(state, member);
  noticeTraps(state, member, fieldOfView(state, member), emit, TRAP_SEARCH_BONUS, TRAP_SEARCH_REACH);
  for (const spot of asked) spot.done = true;
  for (const cache of caches) {
    const spots = trapWorkOf(floor).spots;
    const spot = spots.find((s) => s.x === cache.x && s.y === cache.y);
    if (spot === undefined) spots.push({ x: cache.x, y: cache.y, done: true });
    else spot.done = true;
  }
}

export const TRAP_ACTIONS: ActionRecord<TrapRequest> = {
  search: {
    id: 'search',
    name: 'Search for traps',
    description:
      `Look hard for traps for a turn: every hidden trap in view within ${TRAP_SEARCH_REACH} tiles is checked with ` +
      `+${TRAP_SEARCH_BONUS} to Trap spotting. Resting does the same.`,
    tags: [],
    cost: 100,
    parse: () => ({ id: 'search' }),
    validate: () => null,
    execute: ({ state, actor, emit }) => search(state, actor, emit),
  },

  disarm: {
    id: 'disarm',
    name: 'Disarm a trap',
    description: 'Try once to make a found trap next to you safe, at your Disarm chance. A failure springs it on you.',
    tags: [],
    cost: 100,
    parse: (raw) => (isStep(raw.dir) ? { id: 'disarm', dir: { x: raw.dir.x, y: raw.dir.y } } : 'The direction must be one step'),
    validate: ({ state, actor }, { dir }) => {
      const found = trapEntityAt(state, actor.floor, { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y })?.feature;
      return found?.kind === 'trap' && !found.spent ? null : 'There is no armed trap there';
    },
    execute: ({ state, actor, emit }, { dir }) => {
      const pos = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
      const entity = trapEntityAt(state, actor.floor, pos);
      if (entity?.feature?.kind !== 'trap') return;
      if (trapRoll(state, `traps/disarm/${actor.floor}/${pos.x},${pos.y}`) >= statValue(state, actor, 'disarm')) {
        springTrapAt(state, actor.floor, pos, actor, emit, true);
        return;
      }
      entity.feature.spent = true;
      rememberTrap(state, actor.floor, entity);
      dropDisarmJob(getFloor(state, actor.floor), pos);
      emit({ type: 'trapDisarmed', actor: actor.id, trap: entity.def, floor: actor.floor, pos });
    },
  },
};

/** The rules under which a member who waits is resting, which counts as searching. */
const RESTING: ReadonlySet<string> = new Set(['act.rest', 'act.wait_before_foe']);

/** Turn end: a party member who rested this turn searched as they did. */
export function restSearch({ state, actor, request, emit }: TurnCtx): void {
  if (state.config.traps !== true || request?.id !== 'wait' || state.entities[actor.id] === undefined || actor.actor.hp <= 0) return;
  if (!state.party.includes(actor.id) || actor.ai === undefined) return;
  const { intent, waitingFor } = actor.ai.memory;
  if (intent !== null && RESTING.has(intent.action) && waitingFor === null) search(state, actor, emit);
}
