/**
 * The hand-built corridor the bounty giver suites share (ETH-030): one giver, remembered, and the
 * ways to use it, walk to it and count its bounty.
 */
import { expect } from 'vitest';
import { BOUNTY_GIVER_IDS } from '../../src/content';
import { checkInvariants, chooseRule, createRun, getEntity, getFloor, getMemory, moveEntity, spawnMonster, step, waitDecide } from '../../src/sim';
import type { ActorEntity, AiActor, BountyRecord, Command, Entity, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { syncQuests } from '../../src/sim/quests/bounties';

export const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
export const HUNTER = 'tactic.bounty_hunter';
export const CAGE = 'encounter.captive_cage';
export const SHRINE = 'encounter.leaning_shrine';
export const LETTER = 'encounter.last_letter';
export const FOUNTAIN = 'encounter.fountain';
/** The kill bounty the tests use, and the creature it asks for. */
export const TENDERS = 'bounty.found_moss_tenders';
export const TENDER = 'monster.moss_tender';
export const MOSSLINGS = 'bounty.found_mosslings';
export const WATER = 'bounty.found_delve_water';
export const SNARES = 'bounty.found_delve_snares';
export const CARRY = 'bounty.found_delve_letter';

export const WIDTH = 40;

/** A walled one-row corridor with the adventurer at x = 1. */
export function corridor(put: Record<number, string> = {}): string[] {
  const row = `#@${'.'.repeat(WIDTH - 3)}#`.split('');
  for (const [x, ch] of Object.entries(put)) row[Number(x)] = ch;
  return ['#'.repeat(WIDTH), row.join(''), '#'.repeat(WIDTH)];
}

export interface Setup {
  giver?: string;
  bounty?: string;
  at?: number;
  hunter?: boolean;
  /** A hand-built dungeon instead of the one corridor. */
  floors?: string[][];
  config?: Partial<RunConfig>;
}

/** A run with one giver at x = `at`, the whole corridor known and the giver remembered. */
export function setup({ giver = CAGE, bounty = TENDERS, at = 6, hunter = false, floors, config = {} }: Setup = {}) {
  const state = createRun(
    {
      party: [{ ...HERO, tactics: { habits: hunter ? [HUNTER] : [] } }],
      ...(floors === undefined ? { floorText: corridor(), depth: 1 } : { floorTexts: floors, depth: floors.length }),
      monsters: false,
      habitSlots: 1,
      bountyEncounters: true,
      placedEncounters: [{ encounter: giver, depth: 1, pos: { x: at, y: 1 }, data: { bounty } }],
      ...config,
    },
    7,
  );
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  const memory = getMemory(state, 'd1').terrain.cells;
  getFloor(state, 'd1').terrain.cells.forEach((t, i) => (memory[i] = t + 1));
  moveEntity(state, hero.id, 'd1', { x: Math.max(1, at - 3), y: 1 });
  step(state, [], { decide: waitDecide });
  moveEntity(state, hero.id, 'd1', { x: 1, y: 1 });
  return { state, hero };
}

export const giverOf = (state: RunState): Entity => Object.values(state.entities).find((e) => e.feature?.kind === 'encounter' && BOUNTY_GIVER_IDS.includes(e.feature.encounter)) as Entity;
export const choose = (state: RunState, actor: AiActor) => chooseRule({ state, actor });
export const seeks = (state: RunState, actor: AiActor) => choose(state, actor)?.action === 'act.seek_bounty';
export const of = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
export const bounties = (state: RunState) => state.domains.quests.bounties;
/** What the run's bounty tracker holds: the records the results, history and summary read. */
export const records = (state: RunState) => (state.domains.run.trackers['track.bounties'] as { bounties: BountyRecord[] } | undefined)?.bounties;

/** Puts the adventurer beside the giver and has the player use it. */
export function use(state: RunState, hero: AiActor): SimEvent[] {
  const giver = giverOf(state);
  moveEntity(state, hero.id, hero.floor, { x: giver.pos.x - 1, y: 1 });
  const commands: Command[] = [
    { type: 'possess', actor: hero.id },
    { type: 'playerAction', actor: hero.id, action: { id: 'interact' } },
  ];
  const events: SimEvent[] = [];
  for (let i = 0; i < 20 && !events.some((e) => e.type === 'encounterUsed'); i++) events.push(...step(state, i === 0 ? commands : []));
  expect(checkInvariants(state)).toEqual([]);
  events.push(...step(state, [{ type: 'release', actor: hero.id }]));
  return events;
}

/** A run that walks to the giver by itself and uses it. */
export function walkAndUse(state: RunState): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < 60 && of(events, 'bountyFound').length === 0; i++) events.push(...step(state, []));
  return events;
}

/** Keeps a moss tender with 2 HP (hurt ones flee) beside the hero until `count` monsters have died. */
export function hunt(state: RunState, hero: AiActor, count = 4): SimEvent[] {
  const events: SimEvent[] = [];
  // Away from the giver, so nothing stands on it.
  moveEntity(state, hero.id, hero.floor, { x: 15, y: 1 });
  for (let i = 0; i < 300 && of(events, 'killed').length < count; i++) {
    const beside = { x: hero.pos.x + 1, y: 1 };
    const prey = getFloor(state, 'd1').entities.find((id) => state.entities[id]?.def === TENDER);
    if (prey === undefined) (spawnMonster(state, TENDER, 'd1', beside) as ActorEntity).actor.hp = 2;
    else moveEntity(state, prey, 'd1', beside);
    // A moss tender steps away from a neighbour, and the party does not chase it: hold it still.
    for (const id of getFloor(state, 'd1').entities) if (state.entities[id]?.def === TENDER) (state.entities[id] as ActorEntity).actor.energy = 0;
    events.push(...step(state, []));
  }
  return events;
}

/** One step's quest sync over events made up by the test. */
export function sync(state: RunState, events: SimEvent[]): void {
  syncQuests(state, (e) => void events.push({ ...e, turn: state.turn } as SimEvent), events, true);
}

export const killedTarget = (state: RunState): SimEvent =>
  ({ type: 'killed', turn: state.turn, victim: 99, victimDef: TENDER, killer: state.party[0], killerDef: 'class.vanguard', byParty: true, floor: 'd1', pos: { x: 3, y: 1 } }) as never;
