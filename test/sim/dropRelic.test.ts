/**
 * The relic and the building quests' items fall with their bearer (ETH-431): every way of dying drops them, a survivor
 * fetches them again, and the run says once when nobody can. Fixed seeds, hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import { CONTRACTS, defineContract, ITEM_EMBER_RELIQUARY, ITEM_WARDLAMP, ITEMS, STANCE_FALL_BACK } from '../../src/content';
import {
  applyStatus,
  checkInvariants,
  createRun,
  floorItems,
  getEntity,
  getFloor,
  getMemory,
  inventoryOf,
  knownItems,
  moveEntity,
  removeEntity,
  snapshot,
  spawnMonster,
  step,
  strike,
  Terrain,
} from '../../src/sim';
import { CONDITIONS } from '../../src/sim/registries';
import type { AiActor, Command, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { EFFECT_REVIVE } from '../../src/sim/abilities/reviveEffects';
import { reapDead } from '../../src/sim/combat/death';
import { ensureFloor } from '../../src/sim/floors/dungeon';
import { springTrapAt } from '../../src/sim/traps/spring';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { DART, hide } from './trapsSetup';

withoutClassAbilities();

const RELIC = ITEM_EMBER_RELIQUARY.id;
const SPARE = 'item.trail_biscuit';
/** Every contract the game ships that asks for one item: the relic's and the building quests'. */
const RECOVER = CONTRACTS.all().filter((c) => c.objective.kind === 'recover');
const member = (name: string) => ({ name, classId: 'class.vanguard', raceId: 'race.human' });

/** The relic on floor 1, so hand-built floors can hold the whole contract. */
const ONE = defineContract({
  id: 'contract.test_drop_relic',
  name: 'Relic home',
  description: 'Test.',
  tags: ['contract'],
  objective: { kind: 'recover', item: RELIC, depth: 1 },
  reward: { renown: 10 },
}).id;

/** One lamp on floor 1, to lie beside the relic. */
const LAMP = defineContract({
  id: 'contract.test_drop_lamp',
  name: 'Lamp home',
  description: 'Test.',
  tags: ['contract'],
  objective: { kind: 'gather', item: ITEM_WARDLAMP.id, count: 1, from: 1, to: 1 },
  reward: { renown: 10 },
}).id;

const HALL = ['##################################', '#<@............................>.#', '#................................#', '##################################'];
const DEEP = ['##################################', '#<.............................>.#', '#................................#', '##################################'];
function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('expected a value');
  return value;
}

const at = (state: RunState, i: number) => getEntity(state, state.party[i] as EntityId) as AiActor;
const relicsOf = (a: AiActor) => inventoryOf(a).filter((i) => i.def === RELIC).length;
const lying = (state: RunState) => Object.values(state.entities).filter((e) => e.item?.def === RELIC);
const fired = (events: SimEvent[], action: string) => events.filter((e) => e.type === 'ruleFired' && e.action === action);
const count = (events: SimEvent[], type: SimEvent['type']) => events.filter((e) => e.type === type).length;
const view = (state: RunState) => must(snapshot(state).domains.quests.contracts[0]);
const emitter = (state: RunState, events: SimEvent[]) => (e: object) => void events.push({ ...e, turn: state.turn } as SimEvent);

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

/** Builds `floor` and every one above it, as a party that walked down has, and stands the whole party near its stairs up. */
function below(state: RunState, floor: string): void {
  const depth = Number(floor.slice(1));
  for (let d = 2; d <= depth; d++) {
    ensureFloor(state, `d${d}`);
    state.domains.floors.arrived[`d${d}`] ??= state.turn;
  }
  state.domains.floors.deepest = Math.max(state.domains.floors.deepest, depth);
  // Nobody has seen anything on the floors gone past.
  Reflect.deleteProperty(state.domains.items.known, 'd1');
  state.party.forEach((id, i) => moveEntity(state, id, floor, { x: 3 + i, y: 1 }));
}

/** Moves the relic from floor 1 into `actor`'s pack. */
function hand(state: RunState, actor: AiActor): void {
  const relic = must(floorItems(state, 'd1').find((e) => e.item.def === RELIC));
  removeEntity(state, relic.id);
  actor.inventory = { items: [...(actor.inventory?.items ?? []), { def: RELIC, qty: 1 }] };
  Reflect.deleteProperty(state.domains.items.known, 'd1');
}

interface Setup {
  x?: number;
  floor?: string;
  before?: Command[];
}

/**
 * A run where the first member carries the relic at (`x`, 1) and the others stand near the stairs up. Stepped once, so
 * the party has turned for home with its contract done.
 */
function carrying(config: Partial<RunConfig> = {}, { x = 24, floor = 'd1', before = [] }: Setup = {}): { state: RunState; bearer: AiActor; survivor: AiActor; first: SimEvent[] } {
  const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 2, floorTexts: [HALL, DEEP], forks: {}, monsters: false, contracts: [ONE], ...config }, 1);
  const bearer = at(state, 0);
  hand(state, bearer);
  if (floor !== 'd1') {
    ensureFloor(state, floor);
    state.domains.floors.deepest = 2;
    state.domains.floors.arrived[floor] = state.turn;
  }
  seen(state, floor);
  state.party.forEach((id, i) => moveEntity(state, id, floor, { x: i === 0 ? x : 3 + i, y: i === 0 ? 1 : 2 }));
  // Apart, they lose what standing together adds to their HP.
  for (const id of state.party) (getEntity(state, id) as AiActor).actor.hp -= 4;
  const first = play(state, before);
  return { state, bearer, survivor: at(state, 1), first };
}

/** The bearer falls where it stands. */
function fall(state: RunState, bearer: AiActor): SimEvent[] {
  const events: SimEvent[] = [];
  bearer.actor.hp = 0;
  reapDead(state, bearer.floor, emitter(state, events));
  return events;
}

describe('a bearer who dies drops it', () => {
  /** The relic lies under the body, the party remembers it, the rest of the pack stays, and one line says so. */
  function expectDropped(state: RunState, bearer: AiActor, events: SimEvent[]): void {
    expect(bearer.actor.hp).toBe(0);
    expect(events.filter((e) => e.type === 'contractGoodsDropped')).toMatchObject([{ actor: bearer.id, item: RELIC, qty: 1 }]);
    expect(lying(state).map((e) => e.pos)).toEqual([bearer.pos]);
    const width = getFloor(state, bearer.floor).terrain.width;
    expect(knownItems(state, bearer.floor)[bearer.pos.y * width + bearer.pos.x]?.map((k) => k.def)).toContain(RELIC);
    expect(relicsOf(bearer)).toBe(0);
    expect(inventoryOf(bearer).map((i) => i.def)).toContain(SPARE);
    expect(checkInvariants(state)).toEqual([]);
  }

  const bearing = () => {
    const made = carrying();
    made.bearer.inventory = { items: [...inventoryOf(made.bearer), { def: SPARE, qty: 1 }] };
    made.bearer.actor.hp = 1;
    return made;
  };

  it('to a blow', () => {
    const { state, bearer } = bearing();
    const events: SimEvent[] = [];
    const brute = spawnMonster(state, 'monster.pit_badger', 'd1', { x: bearer.pos.x + 1, y: bearer.pos.y });
    for (let i = 0; i < 40 && bearer.actor.hp > 0; i++) strike(state, brute as never, bearer, emitter(state, events));
    removeEntity(state, brute.id);
    expectDropped(state, bearer, events);
  });

  it('to a status', () => {
    const { state, bearer } = bearing();
    applyStatus(state, bearer, 'status.burning', 10, () => undefined, 5, false);
    const events = play(state);
    expect(events.some((e) => e.type === 'contractLost')).toBe(true);
    expectDropped(state, bearer, events);
  });

  it('to a trap', () => {
    const { state, bearer } = bearing();
    const events: SimEvent[] = [];
    hide(state, bearer.pos.x, bearer.pos.y, DART);
    springTrapAt(state, 'd1', bearer.pos, bearer, emitter(state, events));
    reapDead(state, 'd1', emitter(state, events));
    expectDropped(state, bearer, events);
  });

  it('whichever contract asks for the item', () => {
    expect(RECOVER.length).toBeGreaterThan(5);
    for (const { id, objective } of RECOVER) {
      if (objective.kind !== 'recover') continue;
      const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 1, floorTexts: [HALL], forks: {}, monsters: false, contracts: [id] }, 1);
      const bearer = at(state, 0);
      const found = must(floorItems(state, 'd1').find((e) => e.item.def === objective.item));
      removeEntity(state, found.id);
      bearer.inventory = { items: [{ def: objective.item, qty: 1 }] };
      fall(state, bearer);
      expect(floorItems(state, 'd1').filter((e) => e.item.def === objective.item)).toHaveLength(1);
      expect(inventoryOf(bearer)).toEqual([]);
    }
  });

  it('says it falls, and no longer that it is never dropped', () => {
    const items = RECOVER.flatMap((c) => (c.objective.kind === 'recover' && c.id !== ONE ? [c, ITEMS.get(c.objective.item)] : []));
    expect(items.length).toBeGreaterThan(8);
    for (const def of items) {
      expect(def.description).toContain('falls');
      expect(def.description).not.toMatch(/never dropped|no longer complete/);
    }
  });
});

describe('before the party turns home', () => {
  /** The bearer falls before anyone has seen the contract done. */
  function fallen(config: Partial<RunConfig> = {}) {
    const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 2, floorTexts: [HALL, DEEP], forks: {}, monsters: false, contracts: [ONE], ...config }, 1);
    const bearer = at(state, 0);
    hand(state, bearer);
    seen(state, 'd1');
    moveEntity(state, bearer.id, 'd1', { x: 30, y: 1 });
    fall(state, bearer);
    return { state, survivor: at(state, 1) };
  }

  it.each([
    ['at once', {}],
    ['long after the floor’s time is up', { floorTurnCap: 1 }],
  ])('a survivor fetches it %s, and the contract is complete again', (_, config) => {
    const { state, survivor } = fallen(config);
    expect(state.domains.run.leaving).toBeNull();
    if ('floorTurnCap' in config) state.turn += 50;
    const events = playOut(state);
    expect(fired(events, 'act.recover_contract_item').length).toBeGreaterThan(0);
    expect(relicsOf(survivor)).toBe(1);
    expect(state.domains.run.end?.outcome).toBe('victory');
  });
});

describe('on the way home with the contracts done', () => {
  it('a survivor picks up the fallen relic by the Gather rules and wins', () => {
    const { state, bearer, survivor } = carrying();
    expect(state.domains.run.leaving).toMatchObject({ reason: 'rule', done: true });
    fall(state, bearer);
    expect(view(state).impossible).toBeUndefined();
    const first = play(state);
    expect(fired(first, 'act.fetch_goods')).toMatchObject([{ actor: survivor.id, condition: 'cond.free_to_fetch' }]);
    expect(survivor.ai.memory.intent?.detail).toMatch(/^Fetch goods: going for the Ember Reliquary, \d+ turns away/);
    const events = playOut(state);
    expect(count(events, 'contractImpossible')).toBe(0);
    expect(count(events, 'contractCompleted')).toBe(1);
    expect(relicsOf(survivor)).toBe(1);
    expect(lying(state)).toEqual([]);
    expect(state.domains.run.end?.outcome).toBe('victory');
  });

  it('leaves it once the floor’s time is up', () => {
    const { state, bearer, survivor } = carrying({ floorTurnCap: 3 });
    for (let i = 0; i < 3; i++) play(state);
    fall(state, bearer);
    const events = playOut(state);
    expect(fired(events, 'act.fetch_goods')).toEqual([]);
    expect(fired(events, 'act.recover_contract_item')).toEqual([]);
    expect(relicsOf(survivor)).toBe(0);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('keeps those limits when the way out is cut and the older errand is all that is left', () => {
    const { state, bearer, survivor } = carrying({ floorTurnCap: 3 });
    // A wall between the survivor and the stairs up, so the walk home has nowhere to go.
    moveEntity(state, survivor.id, 'd1', { x: 16, y: 2 });
    for (const y of [1, 2]) getFloor(state, 'd1').terrain.cells[y * getFloor(state, 'd1').terrain.width + 6] = Terrain.Wall;
    seen(state, 'd1');
    expect(state.domains.run.leaving?.done).toBe(true);
    for (let i = 0; i < 3; i++) play(state);
    fall(state, bearer);
    const events = playOut(state, 60);
    // The pack's own loot rule may still pick a relic up from a few steps off, as it may Gather goods.
    expect(fired(events, 'act.recover_contract_item')).toEqual([]);
  });

  it('does not pace beside a foe that holds its ground', () => {
    const { state, bearer, survivor } = carrying({}, { x: 30 });
    fall(state, bearer);
    const guard = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 27, y: 1 });
    must(guard.ai).rules = [];
    moveEntity(state, guard.id, 'd1', { x: 27, y: 2 });
    let turnsBack = 0;
    let last = '';
    const events = playOut(state, 400, (played) => {
      for (const e of played) {
        if (e.type !== 'ruleFired' || e.actor !== survivor.id) continue;
        if (last !== '' && (e.action === 'act.fetch_goods') !== (last === 'act.fetch_goods')) turnsBack++;
        last = e.action;
      }
    });
    expect(state.domains.run.end).not.toBeNull();
    expect(fired(events, 'act.fetch_goods').length).toBeGreaterThan(0);
    expect(turnsBack).toBeLessThanOrEqual(1);
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
  });

  const ordered: [string, Partial<RunConfig>, Setup] = ['the player ordered the retreat', {}, { before: [{ type: 'retreat' }] }];
  const fallBack: [string, Partial<RunConfig>, Setup] = ['Fall back turned the party', { tactics: { stance: STANCE_FALL_BACK.id } }, {}];

  it.each([ordered, fallBack])('is not the case when %s: nobody goes back for it', (_, config, setup) => {
    const { state, bearer, survivor } = carrying(config, { ...setup, floor: 'd2' });
    expect(state.domains.run.leaving?.done).toBeUndefined();
    seen(state, 'd1');
    fall(state, bearer);
    const floors = new Set<string>();
    const events = playOut(state, 600, () => floors.add(survivor.floor));
    // The survivor climbed away from the floor it lies on, which the status says and the log doesn't.
    expect(floors).toContain('d1');
    expect(view(state).impossible).toBe(true);
    expect(fired(events, 'act.fetch_goods')).toEqual([]);
    expect(fired(events, 'act.recover_contract_item')).toEqual([]);
    expect(relicsOf(survivor)).toBe(0);
    // Giving up is what lost it, so the log has nothing to add.
    expect(count(events, 'contractImpossible')).toBe(0);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });
});

describe('one relic only', () => {
  it('a revived bearer comes back without it, and it waits on the floor', () => {
    const { state, bearer, survivor } = carrying();
    fall(state, bearer);
    EFFECT_REVIVE.run({ state, emit: () => undefined, self: survivor.id, potency: 1 } as never, bearer, { kind: 'revive', hpShare: 0.5 });
    expect(bearer.actor.hp).toBeGreaterThan(0);
    expect(relicsOf(bearer)).toBe(0);
    expect(lying(state)).toHaveLength(1);
    expect(checkInvariants(state)).toEqual([]);
    playOut(state);
    expect(relicsOf(bearer) + relicsOf(survivor) + lying(state).length).toBe(1);
  });
});

describe('when nobody can walk to it', () => {
  it('says so once, in the log and the status, when it lies on a floor already left', () => {
    const { state, bearer, survivor } = carrying();
    ensureFloor(state, 'd2');
    state.domains.floors.deepest = 2;
    state.domains.floors.arrived.d2 = state.turn;
    moveEntity(state, bearer.id, 'd2', { x: 24, y: 1 });
    fall(state, bearer);
    expect(view(state).impossible).toBe(true);
    const events = playOut(state);
    expect(events.filter((e) => e.type === 'contractImpossible')).toMatchObject([{ contract: ONE }]);
    expect(fired(events, 'act.fetch_goods')).toEqual([]);
    expect(relicsOf(survivor)).toBe(0);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('says nothing of an unseen relic no floor is named for, however far the party climbs from it', () => {
    const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 2, floorTexts: [HALL, DEEP], forks: {}, monsters: false, contracts: ['contract.recover_relic'] }, 1);
    below(state, 'd2');
    const events = [...play(state, [{ type: 'retreat' }])];
    events.push(...playOut(state, 600, () => expect(view(state).impossible).toBeUndefined()));
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect(count(events, 'contractImpossible')).toBe(0);
  });

  it('says so of a seen relic the whole party has gone down past', () => {
    const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 2, floorTexts: [HALL, DEEP], forks: {}, monsters: false, contracts: [ONE] }, 1);
    ensureFloor(state, 'd2');
    state.domains.floors.deepest = 2;
    state.domains.floors.arrived.d2 = state.turn;
    seen(state, 'd1');
    const bearer = at(state, 0);
    hand(state, bearer);
    moveEntity(state, bearer.id, 'd1', { x: 30, y: 1 });
    fall(state, bearer);
    // While someone is still on that floor, or above it, it can be had.
    expect(view(state).impossible).toBeUndefined();
    moveEntity(state, at(state, 1).id, 'd2', { x: 4, y: 1 });
    expect(view(state).impossible).toBe(true);
  });

  describe('a building quest names its floor', () => {
    const anvil = CONTRACTS.get('contract.cold_anvil');
    const build = (depth: number) =>
      createRun({ party: [member('Brannoc'), member('Mira')], depth, floorTexts: [HALL, DEEP, DEEP, DEEP].slice(0, depth), forks: {}, monsters: false, contracts: [anvil.id] }, 1);

    it('says once that an unseen item is left behind when the whole party goes below that floor', () => {
      expect(anvil.objective).toMatchObject({ kind: 'recover', depth: 3 });
      const state = build(4);
      below(state, 'd3');
      for (let i = 0; i < 2; i++) expect(count(play(state), 'contractImpossible')).toBe(0);
      expect(view(state).impossible).toBeUndefined();
      below(state, 'd4');
      const events = [...play(state), ...play(state), ...play(state)];
      expect(view(state).impossible).toBe(true);
      expect(events.filter((e) => e.type === 'contractImpossible')).toMatchObject([{ contract: anvil.id }]);
    });

    it('keeps that status while the party climbs back, until the item is carried', () => {
      const state = build(4);
      below(state, 'd4');
      expect(count(play(state), 'contractImpossible')).toBe(1);
      // Turning for home puts floor 3 ahead again; the status doesn't go back on what the log said.
      const events = [...play(state, [{ type: 'retreat' }]), ...play(state)];
      expect(state.party.map((id) => must(state.entities[id]).floor)).toEqual(['d4', 'd4']);
      expect(view(state).impossible).toBe(true);
      expect(count(events, 'contractImpossible')).toBe(0);

      const item = must(floorItems(state, 'd3').find((e) => e.item.def === 'item.guild_anvil'));
      for (const id of state.party) moveEntity(state, id, 'd3', { x: id === state.party[0] ? item.pos.x : 3, y: item.pos.y });
      play(state);
      expect(view(state)).toMatchObject({ complete: true, current: 1 });
      expect(view(state).impossible).toBeUndefined();

      // Lost again, on a floor the other is still on: open, not impossible.
      const bearer = at(state, 0);
      fall(state, bearer);
      const after = play(state);
      expect(view(state)).toMatchObject({ complete: false, current: 0 });
      expect(view(state).impossible).toBeUndefined();
      expect(count(after, 'contractImpossible')).toBe(0);
    });

    it('says nothing in a dungeon too shallow for that floor, so the bottom is not given away', () => {
      const state = build(2);
      below(state, 'd2');
      const events = [...play(state, [{ type: 'retreat' }])];
      events.push(...playOut(state, 600, () => expect(view(state).impossible).toBeUndefined()));
      expect(state.domains.run.end?.outcome).toBe('retreat');
      expect(count(events, 'contractImpossible')).toBe(0);
    });
  });

  it('says nothing of a floor the party has still to climb through, when the bearer fell ahead of it', () => {
    const { state, bearer, survivor } = carrying({}, { floor: 'd2', before: [{ type: 'retreat' }] });
    seen(state, 'd1');
    // Off the straight way to the stairs, so nobody comes to stand on it.
    moveEntity(state, bearer.id, 'd1', { x: 24, y: 2 });
    fall(state, bearer);
    expect(survivor.floor).toBe('d2');
    expect(view(state).impossible).toBeUndefined();
    const events = playOut(state, 600, () => expect(view(state).impossible).toBeUndefined());
    expect(count(events, 'contractImpossible')).toBe(0);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('says nothing of a relic on a floor the party gave up before reaching', () => {
    const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 2, floorTexts: [HALL, DEEP], forks: {}, monsters: false, contracts: ['contract.recover_relic'] }, 1);
    const events = [...play(state, [{ type: 'retreat' }])];
    expect(view(state).impossible).toBeUndefined();
    events.push(...playOut(state));
    expect(count(events, 'contractImpossible')).toBe(0);
  });
});

describe('underfoot on the way out', () => {
  const ordered = { before: [{ type: 'retreat' as const }] };
  const taken = (events: SimEvent[]) => fired(events, 'act.take_contract_item');
  const holds = (state: RunState, actor: AiActor) => CONDITIONS.get('cond.contract_item_underfoot').evaluate({ state, actor, cache: {} } as never, {} as never).ok;

  function revive(state: RunState, bearer: AiActor, by: AiActor): void {
    EFFECT_REVIVE.run({ state, emit: () => undefined, self: by.id, potency: 1 } as never, bearer, { kind: 'revive', hpShare: 0.5 });
    expect(bearer.actor.hp).toBeGreaterThan(0);
  }

  it.each<[string, Partial<RunConfig>, Setup]>([
    ['ordered', {}, ordered],
    ['turned by Fall back', { tactics: { stance: STANCE_FALL_BACK.id } }, {}],
  ])('a revived bearer picks it up again on a retreat %s, and the run is won', (_, config, setup) => {
    const { state, bearer, survivor } = carrying(config, setup);
    expect(state.domains.run.leaving?.done).toBeUndefined();
    fall(state, bearer);
    revive(state, bearer, survivor);
    // Already, before the contract's progress has been synced again.
    expect(holds(state, bearer)).toBe(true);
    const events = playOut(state);
    expect(taken(events)).toMatchObject([{ actor: bearer.id, condition: 'cond.contract_item_underfoot', detail: 'Pick up the contract item: picking up the Ember Reliquary (the party is heading out)' }]);
    expect(relicsOf(bearer)).toBe(1);
    expect(state.domains.run.end?.outcome).toBe('victory');
  });

  it('is so of a building quest’s item too', () => {
    const anvil = CONTRACTS.get('contract.cold_anvil');
    const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 1, floorTexts: [HALL], forks: {}, monsters: false, contracts: [anvil.id] }, 1);
    const bearer = at(state, 0);
    const found = must(floorItems(state, 'd1').find((e) => e.item.def === 'item.guild_anvil'));
    removeEntity(state, found.id);
    bearer.inventory = { items: [{ def: 'item.guild_anvil', qty: 1 }] };
    seen(state, 'd1');
    state.party.forEach((id, i) => moveEntity(state, id, 'd1', { x: 24 - i * 10, y: 1 }));
    for (const id of state.party) (getEntity(state, id) as AiActor).actor.hp -= 4;
    play(state, [{ type: 'retreat' }]);
    fall(state, bearer);
    revive(state, bearer, at(state, 1));
    const events = playOut(state);
    expect(taken(events)).toMatchObject([{ actor: bearer.id, detail: 'Pick up the contract item: picking up the Guild anvil (the party is heading out)' }]);
    expect(state.domains.run.end?.outcome).toBe('victory');
  });

  it('is never walked to on an early retreat, not even from the next tile', () => {
    const { state, bearer, survivor } = carrying({}, ordered);
    fall(state, bearer);
    moveEntity(state, survivor.id, 'd1', { x: bearer.pos.x, y: 2 });
    const events = playOut(state);
    expect(taken(events)).toEqual([]);
    expect(relicsOf(survivor)).toBe(0);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('is left while an enemy is next to the adventurer', () => {
    const { state, bearer, survivor } = carrying({}, ordered);
    fall(state, bearer);
    moveEntity(state, survivor.id, 'd1', bearer.pos);
    expect(holds(state, survivor)).toBe(true);
    const foe = spawnMonster(state, 'monster.pit_badger', 'd1', { x: bearer.pos.x + 1, y: 1 });
    must(foe.ai).rules = [];
    expect(holds(state, survivor)).toBe(false);
    expect(taken(play(state))).toEqual([]);
    expect(relicsOf(survivor)).toBe(0);
  });

  it('is taken past a foe merely in sight on an early retreat', () => {
    const { state, bearer, survivor } = carrying({}, ordered);
    fall(state, bearer);
    moveEntity(state, survivor.id, 'd1', bearer.pos);
    must(spawnMonster(state, 'monster.pit_badger', 'd1', { x: bearer.pos.x - 4, y: 2 }).ai).rules = [];
    expect(taken(play(state))).toHaveLength(1);
  });

  it('leaves Gather goods on the same tile', () => {
    const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 1, floorTexts: [HALL], forks: {}, monsters: false, contracts: [ONE, LAMP] }, 1);
    const bearer = at(state, 0);
    hand(state, bearer);
    const lamp = must(floorItems(state, 'd1').find((e) => e.item.def === ITEM_WARDLAMP.id));
    removeEntity(state, lamp.id);
    bearer.inventory = { items: [...inventoryOf(bearer), { def: ITEM_WARDLAMP.id, qty: 1 }] };
    seen(state, 'd1');
    state.party.forEach((id, i) => moveEntity(state, id, 'd1', { x: 24 - i * 10, y: 1 }));
    for (const id of state.party) (getEntity(state, id) as AiActor).actor.hp -= 4;
    play(state, [{ type: 'retreat' }]);
    fall(state, bearer);
    moveEntity(state, at(state, 1).id, 'd1', bearer.pos);
    playOut(state);
    expect(relicsOf(at(state, 1))).toBe(1);
    expect(inventoryOf(at(state, 1)).filter((i) => i.def === ITEM_WARDLAMP.id)).toEqual([]);
  });

  describe('with the contracts done and the fetching over', () => {
    const overs: [string, Partial<RunConfig>, (state: RunState, survivor: AiActor) => void][] = [
      ['the floor’s time is up', { floorTurnCap: 3 }, (state) => {
        for (let i = 0; i < 3; i++) play(state);
      }],
      ['threats have broken it off twice', {}, (_, survivor) => {
        survivor.ai.memory.fetch = { floor: 'd1', broken: 2 };
      }],
    ];

    /** The survivor stands on the fallen relic with the errand given up. */
    function standing(config: Partial<RunConfig>, spend: (state: RunState, survivor: AiActor) => void) {
      const made = carrying(config);
      spend(made.state, made.survivor);
      fall(made.state, made.bearer);
      moveEntity(made.state, made.survivor.id, 'd1', made.bearer.pos);
      return made;
    }

    it.each(overs)('takes one underfoot when %s', (_, config, spend) => {
      const { state, survivor } = standing(config, spend);
      const events = play(state);
      expect(taken(events)).toHaveLength(1);
      expect(fired(events, 'act.fetch_goods')).toEqual([]);
      expect(relicsOf(survivor)).toBe(1);
    });

    it.each(overs)('but not with a foe in sight, when %s', (_, config, spend) => {
      const { state, bearer, survivor } = standing(config, spend);
      must(spawnMonster(state, 'monster.pit_badger', 'd1', { x: bearer.pos.x - 4, y: 2 }).ai).rules = [];
      expect(holds(state, survivor)).toBe(false);
      expect(taken(play(state))).toEqual([]);
    });
  });

  it('a relic reported lost and then taken after all reads as done', () => {
    const state = createRun({ party: [member('Brannoc'), member('Mira')], depth: 4, floorTexts: [HALL, DEEP, DEEP, DEEP], forks: {}, monsters: false, contracts: ['contract.cold_anvil'] }, 1);
    below(state, 'd4');
    expect(count(play(state), 'contractImpossible')).toBe(1);
    // The party turns back and climbs onto the anvil on its way.
    const anvil = must(floorItems(state, 'd3').find((e) => e.item.def === 'item.guild_anvil'));
    for (const id of state.party) moveEntity(state, id, 'd3', { x: id === state.party[0] ? anvil.pos.x : 3, y: anvil.pos.y });
    const events = play(state, [{ type: 'retreat' }]);
    expect(taken(events)).toHaveLength(1);
    expect(view(state)).toMatchObject({ complete: true });
    expect(view(state).impossible).toBeUndefined();
    expect(count(events, 'contractImpossible')).toBe(0);
  });
});
