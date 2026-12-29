/**
 * ETH-345: a status put on a creature out of the party's sight discovers nothing until the party sees
 * it (`statusSighted`), on hand-built maps with fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { FEATURE_GROVE_KEEPERS, STATUSES } from '../../src/content';
import { applyRunResult, newProfile } from '../../src/meta';
import {
  addEntity,
  CODEX_TRACKER,
  createRun,
  deserialize,
  discoveriesOf,
  emptyRunResult,
  ensureFloor,
  getEntity,
  getFloor,
  moveEntity,
  serialize,
  snapshot,
  spawnMonster,
  stateHash,
  step,
} from '../../src/sim';
import type { ActorEntity, CodexDiscoveries, RunState, SimEvent } from '../../src/sim';
import { noticeStatuses } from '../../src/sim/stats/sighting';
import { newStatsPart } from '../../src/sim/stats/getStat';
import { applyStatus, ensureStats } from '../../src/sim/stats/statuses';
import { STATS_LOG_TEXT } from '../../src/ui/shell/logText/stats';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
/** A closed door at (6,3) between the adventurer, beside it, and the far room. */
const DOORS = ['##############', '#.....#......#', '#.....#......#', '#....@+......#', '#.....#......#', '#.....#......#', '##############'];
const HALL = ['########################', '#......................#', '#.@....................#', '#......................#', '########################'];
/** Every helpful status with a duration; a lasting shield only ever goes on the party. */
const HELPFUL = STATUSES.all().filter((s) => !s.harmful && s.untilSpent !== true).map((s) => s.id);

function setup(floorText: string[] = DOORS): { state: RunState; hero: ActorEntity; log: SimEvent[] } {
  const state = createRun({ party: [HERO], floorText, depth: 1 }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  still(hero);
  const log: SimEvent[] = [];
  log.push(...step(state, []));
  return { state, hero, log };
}

/** The adventurer only waits, unless an action is queued. */
function still(hero: ActorEntity): void {
  if (hero.ai === undefined) return;
  hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
  delete hero.ai.tactics;
}

/** A rat that never takes a turn, so it stays put and its statuses don't tick down. */
function rat(state: RunState, x: number, y: number, floor = 'd1'): ActorEntity {
  const m = spawnMonster(state, 'monster.gloam_rat', floor, { x, y }) as ActorEntity;
  ensureStats(m).base.speed = 0;
  return m;
}

/** Puts `status` on `target` and returns the events it made. */
function put(state: RunState, target: ActorEntity, status: string, log: SimEvent[], turns = 50, quiet = false): SimEvent[] {
  const made: SimEvent[] = [];
  applyStatus(state, target, status, turns, (body) => made.push({ ...body, turn: state.turn } as SimEvent), 1, false, undefined, undefined, quiet);
  log.push(...made);
  // As `step` does with its events.
  state.domains.run.trackers[CODEX_TRACKER.id] = made.reduce(CODEX_TRACKER.reduce, kept(state));
  return made;
}

function run(state: RunState, log: SimEvent[], steps = 1): SimEvent[] {
  const made: SimEvent[] = [];
  for (let i = 0; i < steps; i++) made.push(...step(state, []));
  log.push(...made);
  return made;
}

function openDoor(state: RunState, hero: ActorEntity, log: SimEvent[]): SimEvent[] {
  hero.actor.queued = { id: 'openDoor', dir: { x: 1, y: 0 } };
  return run(state, log);
}

function setDoor(state: RunState, open: boolean): void {
  const door = getFloor(state, 'd1').entities.map((id) => getEntity(state, id)).find((e) => e.feature?.kind === 'door');
  if (door?.feature?.kind !== 'door') throw new Error('no door');
  door.feature.open = open;
}

/** The Codex as the UI builds it, from every event it received. */
const live = (log: readonly SimEvent[]): CodexDiscoveries => log.reduce(CODEX_TRACKER.reduce, CODEX_TRACKER.init());
const kept = (state: RunState): CodexDiscoveries => state.domains.run.trackers[CODEX_TRACKER.id] as CodexDiscoveries;
/** The profile's Codex if the run ended and banked now. */
const banked = (state: RunState): CodexDiscoveries =>
  applyRunResult(newProfile(), { ...emptyRunResult('retreat'), extras: { [CODEX_TRACKER.id]: kept(state) } }).codex.entries;
const sightings = (events: readonly SimEvent[], status?: string) =>
  events.filter((e) => e.type === 'statusSighted' && (status === undefined || e.status === status));

function expectUnknown(state: RunState, log: readonly SimEvent[], status: string): void {
  expect(live(log)[status]).toBeUndefined();
  expect(kept(state)[status]).toBeUndefined();
  expect(banked(state)[status]).toBeUndefined();
  expect(sightings(log, status)).toEqual([]);
}

function expectFound(state: RunState, log: readonly SimEvent[], status: string): void {
  expect(live(log)[status]).toEqual(['seen']);
  expect(kept(state)[status]).toEqual(['seen']);
  expect(banked(state)[status]).toEqual(['seen']);
}

describe('a helpful status put on out of sight (ETH-345)', () => {
  it('covers the three named buffs', () => {
    expect(HELPFUL).toEqual(expect.arrayContaining(['status.stoked', 'status.veiled', 'status.guttering']));
  });

  it.each(HELPFUL)('%s reveals nothing until the monster is seen, then is discovered once', (status) => {
    const { state, hero, log } = setup();
    const m = rat(state, 9, 3);
    const made = put(state, m, status, log);
    expect(made).toMatchObject([{ type: 'statusApplied', status, visible: false }]);
    expect(made[0]).not.toHaveProperty('actorDef');
    expect(discoveriesOf(made[0] as SimEvent)).toEqual([]);
    expect(STATS_LOG_TEXT.statusApplied.quietWhen?.(made[0] as never)).toBe(true);
    run(state, log, 3);
    expectUnknown(state, log, status);
    expect(snapshot(state).floor.actors.map((a) => a.id)).not.toContain(m.id);

    const seen = openDoor(state, hero, log);
    expect(sightings(seen, status)).toEqual([{ type: 'statusSighted', actor: m.id, status, turn: expect.any(Number) }]);
    expectFound(state, log, status);
    expect(STATS_LOG_TEXT.statusSighted.quiet).toBe(true);
    expect(sightings(run(state, log, 3))).toEqual([]);
  });

  it('is discovered on a monster already met, which monsterSighted never announces again', () => {
    const { state, hero, log } = setup();
    const m = rat(state, 9, 3);
    openDoor(state, hero, log);
    expect(log.some((e) => e.type === 'monsterSighted' && e.monster === m.id)).toBe(true);
    setDoor(state, false);
    put(state, m, 'status.veiled', log);
    run(state, log, 2);
    expectUnknown(state, log, 'status.veiled');
    setDoor(state, true);
    const seen = run(state, log);
    expect(seen.filter((e) => e.type === 'monsterSighted')).toEqual([]);
    expect(sightings(seen, 'status.veiled')).toHaveLength(1);
    expectFound(state, log, 'status.veiled');
  });

  it('is discovered although its later refreshes are quiet', () => {
    const { state, hero, log } = setup();
    const m = rat(state, 9, 3);
    put(state, m, 'status.stoked', log, 3);
    expect(put(state, m, 'status.stoked', log, 50, true)).toEqual([]);
    openDoor(state, hero, log);
    expect(put(state, m, 'status.stoked', log, 50, true)).toEqual([]);
    expectFound(state, log, 'status.stoked');
  });

  it('is never discovered if it ran out unseen', () => {
    const { state, hero, log } = setup();
    const m = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 9, y: 3 }) as ActorEntity;
    put(state, m, 'status.guttering', log, 2);
    run(state, log, 5);
    expect(m.stats?.statuses ?? []).toEqual([]);
    moveEntity(state, m.id, 'd1', { x: 9, y: 3 });
    openDoor(state, hero, log);
    expect(snapshot(state).floor.actors.map((a) => a.id)).toContain(m.id);
    expectUnknown(state, log, 'status.guttering');
  });

  it('is discovered when the monster walks into view', () => {
    const { state, log } = setup();
    const m = rat(state, 9, 3);
    put(state, m, 'status.stoked', log);
    run(state, log);
    expectUnknown(state, log, 'status.stoked');
    moveEntity(state, m.id, 'd1', { x: 3, y: 3 });
    run(state, log);
    expectFound(state, log, 'status.stoked');
  });

  it('is discovered when the party walks up to it', () => {
    const { state, hero, log } = setup(HALL);
    put(state, rat(state, 14, 2), 'status.stoked', log);
    run(state, log);
    expectUnknown(state, log, 'status.stoked');
    for (let i = 0; i < 6; i++) {
      hero.actor.queued = { id: 'move', dir: { x: 1, y: 0 } };
      run(state, log);
    }
    expect(sightings(log, 'status.stoked')).toHaveLength(1);
    expectFound(state, log, 'status.stoked');
  });

  it('is discovered when the party comes to see farther', () => {
    const { state, hero, log } = setup(HALL);
    put(state, rat(state, 14, 2), 'status.stoked', log);
    run(state, log);
    expectUnknown(state, log, 'status.stoked');
    ensureStats(hero).base.sight = 14;
    run(state, log);
    expectFound(state, log, 'status.stoked');
  });

  it('is discovered on arriving at its floor', () => {
    const floorTexts = [['#####', '#@>.#', '#####'], ['######', '#.<..#', '######'], ['#####', '#.<.#', '#####']];
    const state = createRun({ party: [HERO], depth: 3, floorTexts }, 1);
    const hero = getEntity(state, state.party[0] as number) as ActorEntity;
    still(hero);
    const log: SimEvent[] = [...step(state, [])];
    ensureFloor(state, 'd2');
    put(state, rat(state, 4, 1, 'd2'), 'status.stoked', log);
    run(state, log);
    expectUnknown(state, log, 'status.stoked');
    hero.actor.queued = { id: 'move', dir: { x: 1, y: 0 } };
    run(state, log);
    hero.actor.queued = { id: 'stairs', dir: 'down' };
    run(state, log);
    expect(hero.floor).toBe('d2');
    expectFound(state, log, 'status.stoked');
  });

  it('survives a save between landing and sighting, keeping what was already discovered', () => {
    const { state, hero, log } = setup();
    put(state, hero, 'status.hasted', log);
    run(state, log);
    put(state, rat(state, 9, 3), 'status.veiled', log);
    run(state, log);
    const saved = deserialize(serialize(state));
    expect(stateHash(saved)).toBe(stateHash(state));
    const after = [...log];
    const events = openDoor(state, hero, log);
    expect(openDoor(saved, getEntity(saved, hero.id) as ActorEntity, after)).toEqual(events);
    expect(stateHash(saved)).toBe(stateHash(state));
    expectFound(saved, after, 'status.veiled');
    expectFound(saved, after, 'status.hasted');
  });

  it('is not announced again where it was seen landing, or for the party', () => {
    const { state, hero, log } = setup();
    openDoor(state, hero, log);
    const m = rat(state, 9, 3);
    expect(put(state, m, 'status.stoked', log)[0]).not.toHaveProperty('visible');
    put(state, hero, 'status.hasted', log);
    run(state, log);
    expect(sightings(log)).toEqual([]);
    expect(live(log)['status.stoked']).toEqual(['seen']);
    expect(live(log)['status.hasted']).toEqual(['seen']);
  });

  it('looking changes nothing in the run, randomness included', () => {
    const { state, log } = setup();
    put(state, rat(state, 9, 3), 'status.stoked', log);
    setDoor(state, true);
    const before = stateHash(state);
    const made: string[] = [];
    noticeStatuses({ state, events: [], emit: (body) => made.push(body.type) });
    expect(made).toEqual(['statusSighted']);
    expect(stateHash(state)).toBe(before);
  });

  it('still emits statusSighted when a concealed grove keeper receives the same status this step', () => {
    const { state } = setup(HALL);
    const m = rat(state, 5, 2);
    applyStatus(state, m, 'status.stoked', 50, () => undefined);
    const keeper = addEntity(state, {
      floor: 'd1',
      pos: { x: 20, y: 2 },
      def: FEATURE_GROVE_KEEPERS.id,
      groveKeeper: { home: { x: 20, y: 2 }, patrolAt: 0 },
      actor: { faction: 'party', hp: 20, mp: 0, energy: 100 },
      stats: newStatsPart({ hp: 20, speed: 0 }),
    });
    const made: SimEvent[] = [];
    noticeStatuses({
      state,
      events: [{ type: 'statusApplied', turn: state.turn, actor: keeper.id, status: 'status.stoked', turns: 5, potency: 1, mode: 'new' }],
      emit: (body) => made.push({ ...body, turn: state.turn } as SimEvent),
    });
    expect(sightings(made, 'status.stoked')).toEqual([{ type: 'statusSighted', actor: m.id, status: 'status.stoked', turn: state.turn }]);
  });
});

describe('the Kilnmaster stoked out of sight (ETH-345)', () => {
  it('is quiet and undiscovered, then discovered on sight by the real mechanic', () => {
    const room = Array.from({ length: 5 }, () => '#......................#');
    room[2] = '#.@....................#';
    const { state, hero, log } = setup(['########################', ...room, '########################']);
    const orsolt = spawnMonster(state, 'monster.kilnmaster_orsolt', 'd1', { x: 21, y: 1 }, undefined, { groupId: 7 }) as ActorEntity;
    spawnMonster(state, 'monster.cinder_flue', 'd1', { x: 21, y: 5 }, undefined, { groupId: 7 });
    run(state, log, 6);
    expect(orsolt.stats?.statuses.map((s) => s.status)).toContain('status.stoked');
    expectUnknown(state, log, 'status.stoked');
    moveEntity(state, hero.id, 'd1', { x: 17, y: 3 });
    run(state, log);
    expectFound(state, log, 'status.stoked');
  });
});
