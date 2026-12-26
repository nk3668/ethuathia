/**
 * Fetching Gather goods on the way home (ETH-027): when the party turned back with its contracts done, what
 * keeps a survivor from going back, and that nobody is left behind or walks to and fro. Fixed seeds, hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import { defineContract, ITEM_WARDLAMP, STANCE_CAUTIOUS, STANCE_FALL_BACK } from '../../src/content';
import { checkInvariants, createRun, floorItems, getEntity, getFloor, getMemory, inventoryOf, moveEntity, removeEntity, snapshot, spawnMonster, step } from '../../src/sim';
import type { AiActor, EntityId, Command, RunConfig, RunState, SimEvent } from '../../src/sim';
import { reapDead } from '../../src/sim/combat/death';
import { ensureFloor } from '../../src/sim/floors/dungeon';
import { FETCH_BREAK_LIMIT } from '../../src/sim/quests/fetchRules';
import { leashClock } from '../../src/sim/floors/floorClock';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const LAMP = ITEM_WARDLAMP.id;
const member = (name: string) => ({ name, classId: 'class.vanguard', raceId: 'race.human' });

/** One lamp on floor 1, so hand-built floors can hold the whole contract. */
const ONE = defineContract({
  id: 'contract.test_fetch_one',
  name: 'One lamp home',
  description: 'Test.',
  tags: ['contract'],
  objective: { kind: 'gather', item: LAMP, count: 1, from: 1, to: 1 },
  reward: { renown: 10 },
}).id;

// The stairs up are at the left end; the bearer falls far to the right.
const HALL = ['##################################', '#<@............................>.#', '#................................#', '##################################'];
const DEEP = ['##################################', '#<.............................>.#', '#................................#', '##################################'];
/** A room the party has no way into. */
const WALLED = ['####################', '#<@.......>....#...#', '####################'];

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('expected a value');
  return value;
}

const at = (state: RunState, i: number) => getEntity(state, state.party[i] as EntityId) as AiActor;
const lampsOf = (a: AiActor) => inventoryOf(a).reduce((n, i) => (i.def === LAMP ? n + i.qty : n), 0);
const fired = (events: SimEvent[], action: string) => events.filter((e) => e.type === 'ruleFired' && e.action === action);

function play(state: RunState, commands: Command[] = []): SimEvent[] {
  const events = step(state, commands);
  expect(checkInvariants(state)).toEqual([]);
  return events;
}

function playOut(state: RunState, cap = 600, each: (events: SimEvent[]) => void = () => undefined): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < cap && state.domains.run.end === null; i++) {
    const events = play(state);
    all.push(...events);
    each(events);
  }
  return all;
}

/** The party remembers the whole floor, as one that walked it does. */
function seen(state: RunState, floor: string): void {
  const terrain = getFloor(state, floor).terrain.cells;
  const memory = getMemory(state, floor).terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
}

/** Puts `actor`'s share of the lamp on floor 1 in its pack. */
function hand(state: RunState, actor: AiActor): void {
  const lamp = must(floorItems(state, 'd1').find((e) => e.item.def === LAMP));
  removeEntity(state, lamp.id);
  actor.inventory = { items: [...(actor.inventory?.items ?? []), { def: LAMP, qty: 1 }] };
  Reflect.deleteProperty(state.domains.items.known, 'd1');
}

/**
 * A run where the first member carries the lamp at (`x`, 1) on `floor`, the others stand near the stairs up there, and
 * the party has just turned for home.
 */
function homeward(config: Partial<RunConfig> = {}, { x = 24, y = 2, floor = 'd1', before = [] as Command[] } = {}): { state: RunState; bearer: AiActor; survivor: AiActor } {
  const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 2, floorTexts: [HALL, DEEP], forks: {}, monsters: false, contracts: [ONE], ...config }, 1);
  const bearer = at(state, 0);
  hand(state, bearer);
  if (floor !== 'd1') {
    ensureFloor(state, floor);
    state.domains.floors.deepest = 2;
    state.domains.floors.arrived[floor] = state.turn;
  }
  seen(state, floor);
  state.party.forEach((id, i) => moveEntity(state, id, floor, { x: i === 0 ? x : 3 + i, y: i === 0 ? 1 : y }));
  // Apart, they lose what standing together adds to their HP.
  for (const id of state.party) (getEntity(state, id) as AiActor).actor.hp -= 4;
  play(state, before);
  return { state, bearer, survivor: at(state, 1) };
}

/** The bearer falls where it stands. */
function fall(state: RunState, bearer: AiActor): SimEvent[] {
  const events: SimEvent[] = [];
  bearer.actor.hp = 0;
  reapDead(state, bearer.floor, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
  expect(events.map((e) => e.type)).toContain('contractGoodsDropped');
  return events;
}

const short = (state: RunState) => snapshot(state).domains.quests.contracts[0]?.impossible === true;

describe('on the way home with the contracts done', () => {
  it('a survivor picks up the fallen lamp and the lost contract is a victory again', () => {
    const { state, bearer, survivor } = homeward();
    expect(state.domains.run.leaving).toMatchObject({ reason: 'rule', done: true });
    fall(state, bearer);
    expect(short(state)).toBe(false);
    const first = play(state);
    expect(fired(first, 'act.fetch_goods')[0]).toMatchObject({ actor: survivor.id, condition: 'cond.free_to_fetch' });
    expect(survivor.ai.memory.intent).toMatchObject({ action: 'act.fetch_goods' });
    expect(survivor.ai.memory.intent?.detail).toMatch(/^Fetch goods: going for the Wardlamp, \d+ turns away/);
    const events = playOut(state);
    expect(events.some((e) => e.type === 'contractImpossible')).toBe(false);
    expect(lampsOf(survivor)).toBe(1);
    expect(state.domains.run.end?.outcome).toBe('victory');
  });

  it('the others at the stairs wait for the one fetching, and all leave the floor together', () => {
    const party = [member('Brannoc'), member('Mira'), member('Oren')];
    const { state, bearer } = homeward({ party }, { floor: 'd2' });
    const [mira, oren] = [at(state, 1), at(state, 2)];
    // Mira starts on the stairs up, and Oren beside the lamp.
    moveEntity(state, mira.id, 'd2', { x: 1, y: 1 });
    moveEntity(state, oren.id, 'd2', { x: 22, y: 1 });
    fall(state, bearer);
    const floors: string[] = [];
    let carried = false;
    const events = playOut(state, 600, () => {
      carried ||= lampsOf(mira) + lampsOf(oren) === 1;
      if (!carried) floors.push(mira.floor, oren.floor);
    });
    expect(floors.length).toBeGreaterThan(0);
    expect(new Set(floors)).toEqual(new Set(['d2']));
    expect(fired(events, 'act.fetch_goods').length).toBeGreaterThan(0);
    // Whoever gets to the stairs first waits for the one bringing the lamp.
    expect(fired(events, 'act.gather').some((e) => e.type === 'ruleFired' && e.detail.includes('waiting at the stairs up for'))).toBe(true);
    expect(state.domains.run.end?.outcome).toBe('victory');
  });

  it('stores no flag in a run with nothing the rule could fetch', () => {
    // A Delve asks for no item. (A relic is one the rule fetches since ETH-431.)
    const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 8, floorTexts: Array.from({ length: 8 }, () => DEEP), forks: {}, monsters: false, contracts: ['contract.deep_sounding'] }, 1);
    for (let floor = 2; floor <= 8; floor++) ensureFloor(state, `d${floor}`);
    state.domains.floors.deepest = 8;
    for (let floor = 2; floor <= 8; floor++) state.domains.floors.arrived[`d${floor}`] = state.turn;
    state.party.forEach((id, i) => moveEntity(state, id, 'd8', { x: 3 + i, y: 1 }));
    for (const id of state.party) (getEntity(state, id) as AiActor).actor.hp -= 4;
    play(state);
    expect(state.domains.run.leaving).toMatchObject({ reason: 'rule' });
    expect(state.domains.run.leaving?.done).toBeUndefined();
  });

  it('counts goods on a floor still to be climbed, and fetches them on the way', () => {
    const { state, bearer } = homeward({}, { floor: 'd2' });
    const survivor = at(state, 1);
    seen(state, 'd1');
    moveEntity(state, bearer.id, 'd1', { x: 24, y: 1 });
    fall(state, bearer);
    expect(short(state)).toBe(false);
    const events = playOut(state);
    expect(events.some((e) => e.type === 'contractImpossible')).toBe(false);
    expect(lampsOf(survivor)).toBe(1);
    expect(state.domains.run.end?.outcome).toBe('victory');
  });

  it('leaves goods on a floor already left, and says the contract is lost', () => {
    const { state, bearer, survivor } = homeward();
    ensureFloor(state, 'd2');
    state.domains.floors.deepest = 2;
    state.domains.floors.arrived.d2 = state.turn;
    moveEntity(state, bearer.id, 'd2', { x: 24, y: 1 });
    fall(state, bearer);
    const events = playOut(state);
    expect(events.filter((e) => e.type === 'contractImpossible')).toHaveLength(1);
    expect(fired(events, 'act.fetch_goods')).toEqual([]);
    expect(lampsOf(survivor)).toBe(0);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });
});

describe('no fetching', () => {
  const walksPast = (state: RunState, survivor: AiActor, cap?: number) => {
    const events = playOut(state, cap);
    expect(fired(events, 'act.fetch_goods')).toEqual([]);
    expect(lampsOf(survivor)).toBe(0);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  };

  it('after the player ordered the retreat', () => {
    const { state, bearer, survivor } = homeward({}, { before: [{ type: 'retreat' }] });
    expect(state.domains.run.leaving).toEqual(expect.not.objectContaining({ done: true }));
    fall(state, bearer);
    walksPast(state, survivor);
  });

  it('when Fall back is picked on the way', () => {
    const { state, bearer, survivor } = homeward();
    fall(state, bearer);
    expect(fired(play(state, [{ type: 'setTactics', stance: STANCE_FALL_BACK.id }]), 'act.fetch_goods')).toEqual([]);
    walksPast(state, survivor);
  });

  it('when Fall back is what turned the party, contracts done or not', () => {
    const { state, bearer, survivor } = homeward({ tactics: { stance: STANCE_FALL_BACK.id } });
    expect(state.domains.run.leaving?.done).toBeUndefined();
    fall(state, bearer);
    walksPast(state, survivor);
  });

  it('while Cautious would turn for home, and again once the party is no longer worn', () => {
    const { state, bearer, survivor } = homeward({ tactics: { stance: STANCE_CAUTIOUS.id } }, { x: 30 });
    expect(state.domains.run.leaving?.done).toBe(true);
    fall(state, bearer);
    const full = survivor.actor.hp;
    survivor.actor.hp = 1;
    expect(fired(play(state), 'act.fetch_goods')).toEqual([]);
    survivor.actor.hp = full;
    expect(fired(play(state), 'act.fetch_goods')).toHaveLength(1);
  });

  it('ends, however often the worn party mends and is hurt again', () => {
    const { state, bearer, survivor } = homeward({ tactics: { stance: STANCE_CAUTIOUS.id }, floorTurnCap: 60 }, { x: 30 });
    fall(state, bearer);
    const full = survivor.actor.hp;
    // Worn and mended by turns, so that each mend walks back toward the lamp and each hurt walks away again.
    let i = 0;
    let fetched = 0;
    playOut(state, 400, (events) => {
      fetched += fired(events, 'act.fetch_goods').length;
      survivor.actor.hp = Math.floor(++i / 4) % 2 === 0 ? full : 1;
    });
    expect(fetched).toBeGreaterThan(0);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('while it is still running from something', () => {
    const { state, bearer, survivor } = homeward();
    fall(state, bearer);
    // Hurt, or the flight would be over at once.
    const full = survivor.actor.hp;
    survivor.actor.hp = 1;
    survivor.ai.memory.fleeing = { since: state.turn, lastSeen: state.turn, held: 0 };
    expect(fired(play(state), 'act.fetch_goods')).toEqual([]);
    survivor.actor.hp = full;
    survivor.ai.memory.fleeing = null;
    expect(fired(play(state), 'act.fetch_goods')).toHaveLength(1);
  });

  it('while a threat is in sight, even well away from the way to the goods', () => {
    const wide = ['##################################', '#<@............................>.#', ...Array.from({ length: 11 }, () => '#................................#'), '##################################'];
    const { state, bearer } = homeward({ floorTexts: [wide, DEEP] });
    fall(state, bearer);
    const onlooker = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 4, y: 9 });
    must(onlooker.ai).rules = [];
    expect(fired(play(state), 'act.fetch_goods')).toEqual([]);
    removeEntity(state, onlooker.id);
    expect(fired(play(state), 'act.fetch_goods')).toHaveLength(1);
  });

  it('once the floor’s time is up', () => {
    const { state, bearer, survivor } = homeward({ floorTurnCap: 3 });
    for (let i = 0; i < 3; i++) play(state);
    fall(state, bearer);
    walksPast(state, survivor);
  });

  it('once the Short Leash limit is up', () => {
    const { state, bearer, survivor } = homeward({ omens: [{ id: 'omen.short_leash', rank: 3 }] });
    state.turn += must(leashClock(state, 'd1')).limit;
    // The leash counts from the party's arrival; this one's own visit to the floor is only just begun.
    Object.assign(must(survivor.ai.memory.floorNet), { arrived: state.turn, mark: state.turn });
    fall(state, bearer);
    walksPast(state, survivor);
  });

  it('of goods the survivor can’t walk to', () => {
    const { state, bearer, survivor } = homeward({ floorTexts: [WALLED, DEEP] }, { x: 9, y: 1 });
    moveEntity(state, bearer.id, 'd1', { x: 17, y: 1 });
    fall(state, bearer);
    walksPast(state, survivor);
  });

  it('past a threat: it breaks off, does not come back to the same way, and everyone gets out', () => {
    const { state, bearer, survivor } = homeward({}, { x: 30 });
    fall(state, bearer);
    const guard = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 27, y: 1 });
    // It holds its ground.
    must(guard.ai).rules = [];
    // Each change between going for the lamp and going home.
    let turnsBack = 0;
    let last = '';
    playOut(state, 400, (events) => {
      for (const e of events) {
        if (e.type !== 'ruleFired' || e.actor !== survivor.id) continue;
        if (last !== '' && (e.action === 'act.fetch_goods') !== (last === 'act.fetch_goods')) turnsBack++;
        last = e.action;
      }
    });
    expect(turnsBack).toBeLessThanOrEqual(1);
    expect(lampsOf(survivor)).toBe(0);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('by those escorting a hurt member out, or by the one they escort', () => {
    const party = [member('Brannoc'), member('Mira'), member('Oren')];
    const { state, bearer } = homeward({ party }, { x: 30 });
    const [mira, oren] = [at(state, 1), at(state, 2)];
    fall(state, bearer);
    // Oren could not get past a foe and the others have come back for him.
    oren.actor.hp = 1;
    oren.ai.memory.fleeCycle = { episodes: 3, last: state.turn, pos: { ...oren.pos }, blocked: { ...oren.pos } };
    oren.ai.memory.escort = { floor: 'd1', failed: 0, on: true };
    const first = play(state);
    expect(fired(first, 'act.escort_ally').length + fired(first, 'act.head_out_escorted').length).toBe(2);
    expect(fired(first, 'act.fetch_goods')).toEqual([]);
    playOut(state);
    expect(lampsOf(mira) + lampsOf(oren)).toBeLessThanOrEqual(1);
    expect(state.domains.run.end).not.toBeNull();
  });
});

/** A long way along the top, with a wide hall off it to the lower right: a foe there is in sight of the way but well off it. */
const OFF_ROUTE = [
  '#'.repeat(40),
  `#<@${'.'.repeat(35)}>#`,
  ...Array.from({ length: 16 }, () => `${'#'.repeat(20)}${'.'.repeat(19)}#`),
  '#'.repeat(40),
];

describe('a foe that keeps breaking the fetching off', () => {
  const party = [member('Brannoc'), member('Mira'), member('Oren')];

  /** The bearer falls at the far end with a foe in the hall below; plays on and returns what each survivor did. */
  function harried(spawn: (state: RunState) => void) {
    const { state, bearer } = homeward({ party, floorTexts: [OFF_ROUTE, DEEP] }, { x: 34, y: 1 });
    fall(state, bearer);
    spawn(state);
    const start = state.turn;
    const tries = new Map<number, number>();
    const last = new Map<number, string>();
    const events = playOut(state, 1500, (step) => {
      for (const e of step) {
        if (e.type !== 'ruleFired') continue;
        if (e.action === 'act.fetch_goods' && last.get(e.actor) !== e.action) tries.set(e.actor, (tries.get(e.actor) ?? 0) + 1);
        last.set(e.actor, e.action);
      }
    });
    return { state, events, tries: [...tries.values()], turns: state.turn - start };
  }

  const settles = ({ state, events, tries, turns }: ReturnType<typeof harried>) => {
    expect(state.domains.run.end).not.toBeNull();
    // The walk out alone is about 35 turns: whoever waits at the stairs isn't held for long.
    expect(turns).toBeLessThan(150);
    expect(Math.max(0, ...tries)).toBeLessThanOrEqual(FETCH_BREAK_LIMIT);
    expect(events.filter((e) => e.type === 'stuck' && e.detail.includes('No progress'))).toEqual([]);
  };

  it('holding its ground in sight of the way but well off it', () => {
    settles(
      harried((state) => {
        must(spawnMonster(state, 'monster.pit_badger', 'd1', { x: 25, y: 9 }).ai).rules = [];
      }),
    );
  });

  it('keeping to its hall, as a leashed monster does', () => {
    settles(
      harried((state) => {
        spawnMonster(state, 'monster.pit_badger', 'd1', { x: 25, y: 6 }, undefined, { homeRoom: { x: 20, y: 3, w: 19, h: 15 }, leash: { post: { x: 25, y: 6 } } });
      }),
    );
  });
});

describe('only while nobody has gone on ahead', () => {
  const party = [member('Brannoc'), member('Mira'), member('Oren')];

  it('a bearer killed just after another member has climbed leaves its goods', () => {
    const { state, bearer } = homeward({ party }, { floor: 'd2' });
    const [mira, oren] = [at(state, 1), at(state, 2)];
    seen(state, 'd1');
    moveEntity(state, mira.id, 'd1', { x: 30, y: 1 });
    fall(state, bearer);
    const events = playOut(state);
    expect(fired(events, 'act.fetch_goods')).toEqual([]);
    expect(lampsOf(oren)).toBe(0);
    expect(events.filter((e) => e.type === 'contractImpossible')).toHaveLength(1);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('counts goods passed over between those ahead and those behind as lost', () => {
    const { state, bearer } = homeward({ party, depth: 3, floorTexts: [HALL, DEEP, DEEP] }, { floor: 'd2' });
    const [mira, oren] = [at(state, 1), at(state, 2)];
    seen(state, 'd1');
    ensureFloor(state, 'd3');
    seen(state, 'd3');
    state.domains.floors.deepest = 3;
    state.domains.floors.arrived.d3 = state.turn;
    moveEntity(state, mira.id, 'd1', { x: 30, y: 1 });
    moveEntity(state, oren.id, 'd3', { x: 30, y: 1 });
    fall(state, bearer);
    expect(short(state)).toBe(true);
  });
});

describe('an old sighting', () => {
  // The stairs down are at x = 39, past them a walled-off pocket where a foe can be out of sight.
  const LONG = ['#'.repeat(44), `#<@${'.'.repeat(36)}>#..#`, '#'.repeat(44)];

  it('on a tile the party now sees is empty no longer blocks the way', () => {
    const { state, bearer, survivor } = homeward({ floorTexts: [LONG, DEEP] }, { x: 30, y: 1 });
    moveEntity(state, survivor.id, 'd1', { x: 16, y: 1 });
    fall(state, bearer);
    const foe = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 42, y: 1 });
    must(foe.ai).rules = [];
    survivor.ai.memory.threats = [{ id: foe.id, name: 'pit badger', floor: 'd1', pos: { x: 11, y: 1 }, seen: state.turn }];
    expect(fired(play(state), 'act.fetch_goods')).toHaveLength(1);
  });
});
