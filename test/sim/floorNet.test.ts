/**
 * ETH-322: the floor's turn budget is a real net. A rule that fires every turn without getting anywhere (here a damaging ground
 * zone re-laid under the hero, so `act.leave_zone` wins each decision) used to hold the party past the cap for ever; once the party
 * has spent 1.5 times the budget with no kill and no new ground for 150 turns, `cond.floor_budget_spent -> act.floor_net` takes it
 * to the stairs: down with the party, or up toward the exit once the run is already heading out. It never starts a retreat.
 */
import { describe, expect, it } from 'vitest';
import {
  BASELINE_RULES,
  checkInvariants,
  chooseRule,
  createGroundZone,
  createRun,
  deserialize,
  getEntity,
  perceiveParty,
  serialize,
  spawnMonster,
  statValue,
  step,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { FLOOR_NET_HURT_IDLE_TURNS, FLOOR_NET_IDLE_TURNS, FLOOR_NET_MARGIN } from '../../src/sim/floors/rules';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const CAP = 20;
const W = 40;
const wall = '#'.repeat(W);
const pad = (before: number, mid: string, after: number) => `#${'.'.repeat(before)}${mid}${'.'.repeat(after)}#`;
/** The same hall with the way out (up stairs) at the west end. */
const HALL_UP = [wall, pad(W - 2, '', 0), `#<.....@${'.'.repeat(W - 9)}#`, wall, '#...' + '#'.repeat(W - 4), wall];
const HERO = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const BELOW = [wall, `#<${'.'.repeat(W - 3)}#`, wall];

/** A lit hall with the stairs down at the east end and a sealed pocket (row 4) where the zone's owner hides. */
function fixDown(): string[] {
  const row = `#${'.'.repeat(5)}@${'.'.repeat(W - 9)}>#`;
  return [wall, pad(W - 2, '', 0), row, wall, '#...' + '#'.repeat(W - 4), wall];
}

function setup(floor: string[], depth: number, party: readonly Record<string, unknown>[] = [HERO]) {
  const floorTexts = depth === 2 ? [floor, BELOW] : [floor];
  const state = createRun({ party: party as never, depth, floorTexts, monsters: false, floorTurnCap: CAP } as never, 7);
  perceiveParty(state);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  const owner = spawnMonster(state, 'monster.pollen_mites', hero.floor, { x: 2, y: 4 });
  return { state, hero: hero as AiActor, owner: owner.id };
}

/** Lays a damaging zone under every party member each turn, so `act.leave_zone` fires every decision; keeps the party alive. */
function holdByZone(state: RunState, owner: EntityId): void {
  for (const id of state.party) {
    const e = getEntity(state, id) as ActorEntity;
    e.actor.hp = statValue(state, e, 'hp');
    createGroundZone(
      state,
      { floor: e.floor, pos: { x: e.pos.x, y: e.pos.y }, radius: 1, turns: 3, name: 'Test fire', source: 'ability.test_fire', faction: 'monster', owner, affects: 'foes', effects: [{ kind: 'damage', amount: 1 }] as never },
      () => undefined,
    );
  }
}

function run(state: RunState, owner: EntityId, turns: number, until: () => boolean = () => false): { events: SimEvent[]; at: number } {
  const events: SimEvent[] = [];
  for (let i = 0; i < turns; i++) {
    holdByZone(state, owner);
    events.push(...step(state, []));
    if (until()) return { events, at: state.turn };
  }
  return { events, at: -1 };
}

function withoutNet<T>(fn: () => T): T {
  const rule = BASELINE_RULES.find((r) => r.action.id === 'act.floor_net');
  if (rule === undefined) throw new Error('no net rule');
  rule.enabled = false;
  try {
    return fn();
  } finally {
    rule.enabled = true;
  }
}

describe('the per-floor net (ETH-322)', () => {
  it('without the net a rule that fires every turn holds the party past the budget (control)', () => {
    const { state, hero, owner } = setup(fixDown(), 2);
    withoutNet(() => run(state, owner, 400, () => hero.floor !== 'd1'));
    expect(hero.floor).toBe('d1');
  });

  it('takes the party down past 1.5 x budget and the idle window, says so once, and never retreats the run', () => {
    const { state, hero, owner } = setup(fixDown(), 2);
    const { events, at } = run(state, owner, 400, () => hero.floor !== 'd1');
    expect(hero.floor).toBe('d2');
    expect(at).toBeGreaterThanOrEqual(Math.max(CAP * FLOOR_NET_MARGIN, FLOOR_NET_IDLE_TURNS));
    const said = events.filter((e) => e.type === 'floorBudgetSpent');
    expect(said).toHaveLength(1);
    const e = said[0] as Extract<SimEvent, { type: 'floorBudgetSpent' }>;
    expect(e.detail).toContain('Floor turn budget spent');
    expect(e.detail).toContain(`budget ${CAP}`);
    expect(e.detail).toContain('down with the party');
    expect(e.dir).toBe('down');
    expect(events.some((x) => x.type === 'ruleFired' && x.action === 'act.floor_net' && x.detail.includes('going down'))).toBe(true);
    expect(events.some((x) => x.type === 'ruleFired' && x.action === 'act.retreat_run')).toBe(false);
    expect(state.domains.run.leaving).toBeNull();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('does nothing on the bottom floor or with no stairs known, and says nothing', () => {
    const { state, hero, owner } = setup(fixDown(), 1);
    const { events } = run(state, owner, 300);
    expect(hero.floor).toBe('d1');
    expect(events.some((x) => x.type === 'floorBudgetSpent')).toBe(false);
    expect(state.domains.run.leaving).toBeNull();
  });

  it('takes the party up toward the exit once the run is already heading out', () => {
    const { state, owner } = setup(HALL_UP, 1);
    state.domains.run.leaving = { turn: 0, reason: 'ordered', by: null, announced: false };
    const events: SimEvent[] = [];
    for (let i = 0; i < 400 && state.domains.run.end === null; i++) {
      holdByZone(state, owner);
      events.push(...step(state, []));
    }
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect(events.filter((e) => e.type === 'floorBudgetSpent')).toHaveLength(1);
    const said = events.find((e) => e.type === 'floorBudgetSpent') as Extract<SimEvent, { type: 'floorBudgetSpent' }>;
    expect(said.detail).toContain('up toward the exit');
    expect(said.dir).toBe('up');
    expect(events.some((x) => x.type === 'ruleFired' && x.action === 'act.floor_net' && x.detail.includes('going up'))).toBe(true);
  });

  it('makes a hurt adventurer with a foe next to them wait for the longer idle window', () => {
    const state = createRun({ party: [HERO] as never, depth: 2, floorTexts: [['##########', '#..@...>.#', '#........#', '##########'], BELOW], monsters: false, floorTurnCap: CAP } as never, 7);
    perceiveParty(state);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    spawnMonster(state, 'monster.pollen_mites', hero.floor, { x: hero.pos.x + 1, y: hero.pos.y });
    perceiveParty(state);
    hero.actor.hp = Math.round(statValue(state, hero, 'hp') * 0.2);
    state.turn = 500;
    hero.ai.memory.floorNet = { floor: hero.floor, mark: 300, seen: 1, kills: 0, latched: true };
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.floor_net');
    hero.ai.memory.floorNet.mark = state.turn - FLOOR_NET_HURT_IDLE_TURNS;
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.floor_net');
  });

  it('keeps its progress mark per floor, unlatched while the floor is young, and survives a save round trip', () => {
    const { state, hero, owner } = setup(fixDown(), 2);
    run(state, owner, 60);
    const net = hero.ai.memory.floorNet;
    expect(net?.floor).toBe('d1');
    expect(net?.latched).toBeUndefined();
    const back = deserialize(serialize(state));
    expect((getEntity(back, hero.id) as AiActor).ai.memory.floorNet).toEqual(net);
    expect(checkInvariants(back)).toEqual([]);
  });
});
