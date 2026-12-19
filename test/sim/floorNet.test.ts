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
  getMemory,
  moveEntity,
  perceiveParty,
  serialize,
  spawnMonster,
  statValue,
  step,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { checkFloorNet, floorNetProblem } from '../../src/sim/ai/floorNet';
import { explored } from '../../src/sim/perception';
import { FLOOR_NET_HURT_IDLE_TURNS, FLOOR_NET_IDLE_TURNS, FLOOR_NET_MARGIN } from '../../src/sim/floors/rules';
import { runKills } from '../../src/sim/run/trackers';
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

function setup(floor: string[], depth: number, party: readonly Record<string, unknown>[] = [HERO], extra: Record<string, unknown> = {}) {
  const floorTexts = depth === 2 ? [floor, BELOW] : [floor];
  const state = createRun({ party: party as never, depth, floorTexts, monsters: false, floorTurnCap: CAP, ...extra } as never, 7);
  perceiveParty(state);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  const owner = spawnMonster(state, 'monster.pollen_mites', hero.floor, { x: 2, y: 4 });
  return { state, hero: hero as AiActor, owner: owner.id };
}

/** Lays a damaging zone under every party member each turn, so `act.leave_zone` fires every decision; keeps the party alive. */
/** A small lit hall (stairs in view) over `BELOW`, with no zone owner. */
function small(rows: string[] = ['##########', '#..@...>.#', '#........#', '##########']) {
  const state = createRun({ party: [HERO] as never, depth: 2, floorTexts: [rows, BELOW], monsters: false, floorTurnCap: CAP } as never, 7);
  perceiveParty(state);
  return { state, hero: getEntity(state, state.party[0] as EntityId) as AiActor };
}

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
    expect(e.detail).toContain('on this visit');
    expect(e.detail).toContain('down with the party');
    expect(e.dir).toBe('down');
    expect(events.some((x) => x.type === 'ruleFired' && x.action === 'act.floor_net' && x.detail.includes('going down'))).toBe(true);
    expect(events.some((x) => x.type === 'ruleFired' && x.action === 'act.retreat_run')).toBe(false);
    expect(state.domains.run.leaving).toBeNull();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('does nothing on the bottom floor, and says nothing', () => {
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

  it('does nothing while the stairs are unknown (never seen), and says nothing', () => {
    // The stairs down sit in a sealed cell the party never sees.
    const rows = [wall, pad(W - 2, '', 0), `#${'.'.repeat(5)}@${'.'.repeat(W - 8)}#`, wall, '#..>' + '#'.repeat(W - 4), wall];
    const { state, hero, owner } = setup(rows, 2);
    const { events } = run(state, owner, 300);
    expect(hero.floor).toBe('d1');
    expect(events.some((x) => x.type === 'floorBudgetSpent')).toBe(false);
  });

  it('clears the latch on the next floor and starts that floor afresh', () => {
    const { state, hero, owner } = setup(fixDown(), 2);
    run(state, owner, 400, () => hero.floor !== 'd1');
    expect(hero.floor).toBe('d2');
    step(state, []);
    const net = hero.ai.memory.floorNet;
    expect(net?.floor).toBe('d2');
    expect(net?.latched).toBeUndefined();
    expect(net?.dir).toBeUndefined();
    expect(net?.arrived).toBeGreaterThan(0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('counts the budget from this visit: a floor re-entered on the way home is not over budget already', () => {
    // The floor was first reached on turn 0, but the party stands on it again on turn 1000 with the run heading out.
    const { state, owner } = setup(HALL_UP, 1, [HERO], { floorTurnCap: 200 });
    state.turn = 1000;
    state.domains.run.leaving = { turn: 1000, reason: 'ordered', by: null, announced: false };
    const events: SimEvent[] = [];
    for (let i = 0; i < 500 && state.domains.run.end === null; i++) {
      holdByZone(state, owner);
      events.push(...step(state, []));
    }
    const said = events.find((e) => e.type === 'floorBudgetSpent');
    expect(said?.turn).toBeGreaterThanOrEqual(1000 + 200 * FLOOR_NET_MARGIN);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('never goes down under the Fall back stance, which is the order to go home', () => {
    const state = createRun({ party: [HERO] as never, depth: 2, floorTexts: [['##########', '#..@...>.#', '#........#', '##########'], BELOW], monsters: false, floorTurnCap: CAP, tactics: { stance: 'tactic.fall_back' } } as never, 7);
    perceiveParty(state);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    spawnMonster(state, 'monster.pollen_mites', hero.floor, { x: hero.pos.x + 1, y: hero.pos.y });
    perceiveParty(state);
    state.turn = 500;
    const base = { floor: hero.floor, arrived: 0, mark: 0, seen: explored(state, hero.floor).seen, kills: runKills(state) };
    hero.ai.memory.floorNet = { ...base, latched: true, dir: 'down' };
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.floor_net');
    const events: SimEvent[] = [];
    hero.ai.memory.floorNet = { ...base };
    checkFloorNet({ state, actor: hero }, ((e: unknown) => events.push(e as SimEvent)) as never, () => 0);
    expect(events).toEqual([]);
    expect(hero.ai.memory.floorNet?.latched).toBeUndefined();
  });

  /** Two heroes in a small hall, the second hurt with a foe next to them; nobody has made progress for `idle` turns. */
  function hurtPair(idle: number) {
    const state = createRun({ party: [HERO, { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }] as never, depth: 2, floorTexts: [['##########', '#..@...>.#', '#........#', '##########'], BELOW], monsters: false, floorTurnCap: CAP } as never, 7);
    perceiveParty(state);
    const [a, b] = state.party.map((id) => getEntity(state, id) as AiActor) as [AiActor, AiActor];
    spawnMonster(state, 'monster.pollen_mites', b.floor, { x: b.pos.x + 1, y: b.pos.y });
    perceiveParty(state);
    state.turn = 1000;
    for (const h of [a, b]) h.ai.memory.floorNet = { floor: h.floor, arrived: 0, mark: state.turn - idle, seen: explored(state, h.floor).seen, kills: runKills(state) };
    b.actor.hp = Math.round(statValue(state, b, 'hp') * 0.2);
    return { state, a, b };
  }

  it('holds the whole party back while any member is hurt in a fight, until the longer idle window passes', () => {
    const { state, a, b } = hurtPair(FLOOR_NET_IDLE_TURNS + 50);
    const events: SimEvent[] = [];
    const emit = ((e: unknown) => events.push(e as SimEvent)) as never;
    checkFloorNet({ state, actor: a }, emit, () => 0);
    checkFloorNet({ state, actor: b }, emit, () => 0);
    expect(events).toEqual([]);
    expect(a.ai.memory.floorNet?.latched).toBeUndefined();
    // The hurt member recovers: now the net latches.
    b.actor.hp = statValue(state, b, 'hp');
    checkFloorNet({ state, actor: a }, emit, () => 0);
    expect(events.map((e) => e.type)).toEqual(['floorBudgetSpent']);
    // And past the longer window it latches even with the hurt member still fighting.
    const late = hurtPair(FLOOR_NET_HURT_IDLE_TURNS);
    const lateEvents: SimEvent[] = [];
    checkFloorNet({ state: late.state, actor: late.a }, ((e: unknown) => lateEvents.push(e as SimEvent)) as never, () => 0);
    expect(lateEvents.map((e) => e.type)).toEqual(['floorBudgetSpent']);
  });

  it('never latches while kills keep coming, and latches once they stop', () => {
    const { state, hero } = small();
    const events: SimEvent[] = [];
    const emit = ((e: unknown) => events.push(e as SimEvent)) as never;
    let kills = 0;
    for (let t = 1; t <= 1000; t++) {
      state.turn = t;
      if (t % 100 === 0) state.domains.run.trackers['track.kills'] = { kills: ++kills } as never;
      checkFloorNet({ state, actor: hero }, emit, () => 0);
    }
    expect(events).toEqual([]);
    for (let t = 1001; t <= 1300; t++) {
      state.turn = t;
      checkFloorNet({ state, actor: hero }, emit, () => 0);
    }
    expect(events.map((e) => e.type)).toEqual(['floorBudgetSpent']);
  });

  it('re-evaluates for the new direction when the run turns home after the net latched going down', () => {
    const rows = ['##########', '#<..@..>.#', '#........#', '##########'];
    const { state, hero } = small(rows);
    const events: Extract<SimEvent, { type: 'floorBudgetSpent' }>[] = [];
    const emit = ((e: unknown) => events.push(e as Extract<SimEvent, { type: 'floorBudgetSpent' }>)) as never;
    state.turn = 1000;
    hero.ai.memory.floorNet = { floor: hero.floor, arrived: 0, mark: 0, seen: explored(state, hero.floor).seen, kills: runKills(state) };
    checkFloorNet({ state, actor: hero }, emit, () => 0);
    expect(events.map((e) => e.dir)).toEqual(['down']);
    state.domains.run.leaving = { turn: 1000, reason: 'ordered', by: null, announced: false };
    checkFloorNet({ state, actor: hero }, emit, () => 0);
    expect(events.map((e) => e.dir)).toEqual(['down', 'up']);
    expect(hero.ai.memory.floorNet?.dir).toBe('up');
  });

  it.each([
    { option: 'tactic.berserker', action: 'act.charge', dir: 'down' },
    { option: 'tactic.reckless', action: 'act.charge', dir: 'down' },
    { option: 'tactic.finisher', action: 'act.finish_wounded', dir: 'down' },
    { option: 'tactic.finisher', action: 'act.finish_wounded', dir: 'up' },
  ] as const)('$option stops chasing when the floor net can lead the party $dir (ETH-349)', ({ option, action, dir }) => {
    const state = createRun({
      party: [{
        ...HERO,
        classId: option === 'tactic.berserker' ? 'class.reaver' : HERO.classId,
        tactics: {
          role: option === 'tactic.berserker' ? option : 'tactic.damage',
          habits: option === 'tactic.finisher' ? [option] : [],
        },
      }],
      tactics: { stance: option === 'tactic.reckless' ? option : 'tactic.steady' },
      depth: 2, floorTurnCap: CAP, monsters: false,
      floorTexts: [['##########', '#<..@..>.#', '##########'], BELOW],
    }, 35);
    const actor = getEntity(state, state.party[0] as EntityId) as AiActor;
    const ctx = { state, actor };
    // Put the wounded foe in the opposite direction from the stairs.
    const foe = spawnMonster(state, 'monster.gloam_rat', actor.floor, { x: dir === 'down' ? 2 : 6, y: 1 }) as ActorEntity;
    foe.actor.hp = 1;
    perceiveParty(state);
    if (dir === 'up') state.domains.run.leaving = { turn: 0, reason: 'ordered', by: null, announced: false };
    expect(chooseRule(ctx)).toMatchObject({ action, rule: { option } });
    checkFloorNet(ctx, () => undefined, () => 0);
    state.turn = FLOOR_NET_HURT_IDLE_TURNS + 1;
    checkFloorNet(ctx, () => undefined, () => 0);
    expect(actor.ai.memory.floorNet?.dir).toBe(dir);
    expect(chooseRule(ctx)?.action).toBe('act.floor_net');

    // A latch alone must not suppress pursuit if the route is no longer known.
    const { cells, width } = getMemory(state, actor.floor).terrain;
    cells[width + (dir === 'down' ? 5 : 3)] = 0;
    expect(chooseRule(ctx)).toMatchObject({ action, rule: { option } });
  });

  it('waits at the stairs for the rest of the party instead of returning nothing, so a gathered member is not pulled away', () => {
    const { state, a, b } = hurtPair(FLOOR_NET_HURT_IDLE_TURNS);
    b.actor.hp = statValue(state, b, 'hp');
    // b stands on the stairs down; a is elsewhere, so b must wait for a.
    moveEntity(state, b.id, b.floor, { x: 7, y: 1 });
    perceiveParty(state);
    b.ai.memory.floorNet = { floor: b.floor, arrived: 0, mark: 0, seen: explored(state, b.floor).seen, kills: runKills(state), latched: true, dir: 'down' };
    const choice = chooseRule({ state, actor: b });
    expect(choice?.action).toBe('act.floor_net');
    expect(choice?.request.id).toBe('wait');
    expect(choice?.idle).toBe(true);
    expect(b.ai.memory.intent).toBeNull();
    expect(a.ai.memory.floorNet?.latched).toBeUndefined();
  });

  it('keeps its memory valid and survives a save round trip', () => {
    const { state, hero, owner } = setup(fixDown(), 2);
    run(state, owner, 60);
    const net = hero.ai.memory.floorNet;
    expect(net?.floor).toBe('d1');
    expect(net?.latched).toBeUndefined();
    const back = deserialize(serialize(state));
    expect((getEntity(back, hero.id) as AiActor).ai.memory.floorNet).toEqual(net);
    expect(checkInvariants(back)).toEqual([]);
    const arrived = state.domains.floors.arrived;
    expect(floorNetProblem({ ...hero.ai.memory, floorNet: { floor: 'd9', arrived: 0, mark: 0, seen: 0, kills: 0 } }, state.turn, arrived)).toContain('never reached');
    expect(floorNetProblem({ ...hero.ai.memory, floorNet: { floor: 'd1', arrived: 0, mark: 0, seen: 0, kills: 0, latched: false as never } }, state.turn, arrived)).toContain('latched');
  });

  it('a walk of the net blocked in a corridor still trips stuck detection (only the gathering wait is idle)', () => {
    const corridor = ['#########', '#@.....>#', '#########'];
    const state = createRun({ party: [HERO] as never, depth: 2, floorTexts: [corridor, BELOW], monsters: false, floorTurnCap: CAP } as never, 7);
    perceiveParty(state);
    const a = getEntity(state, state.party[0] as EntityId) as AiActor;
    // A foe fills the 1-wide corridor and never acts; the net outranks fighting it, so the walk waits for it to move.
    const foe = spawnMonster(state, 'monster.pollen_mites', a.floor, { x: 3, y: 1 });
    perceiveParty(state);
    state.turn = 500;
    a.ai.memory.floorNet = { floor: a.floor, arrived: 0, mark: 0, seen: explored(state, a.floor).seen, kills: runKills(state), latched: true, dir: 'down' };
    const stuck: SimEvent[] = [];
    for (let i = 0; i < 60; i++) {
      (foe as ActorEntity).actor.energy = 0;
      for (const e of step(state, [])) if (e.type === 'stuck' && e.actor === a.id) stuck.push(e);
    }
    expect(stuck.length).toBeGreaterThan(0);
    const first = stuck[0];
    expect(first?.type === 'stuck' && first.action).toBe('act.floor_net');
  });
});
