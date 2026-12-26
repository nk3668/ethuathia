/**
 * Gather and Delve contracts (ETH-027): the goods on the floors, progress across living packs, what
 * happens to goods when a bearer falls, when the goal can't be met any more, and the floors Delve and
 * Reckless don't skip. Fixed seeds and hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import {
  checkContractFloors,
  CONTRACT_DEEP_SOUNDING,
  CONTRACT_LAMP_COUNT,
  CONTRACT_LONG_SOUNDING,
  CONTRACT_LOST_WAYSTONES,
  CONTRACT_RECOVER_RELIC,
  CONTRACTS,
  defineContract,
  DUNGEON_OLD_DELVE,
  DUNGEON_UNDERFOLD,
  DUNGEONS,
  ITEM_EMBER_RELIQUARY,
  ITEM_WARDLAMP,
  STANCE_CAUTIOUS,
  STANCE_FALL_BACK,
  STANCE_DELVE,
  STANCE_RECKLESS,
} from '../../src/content';
import type { ContractDef } from '../../src/content';
import {
  applyStatus,
  checkInvariants,
  createRun,
  deserialize,
  floorItems,
  getEntity,
  getFloor,
  getMemory,
  inventoryOf,
  knownItems,
  moveEntity,
  planFloor,
  removeEntity,
  serialize,
  snapshot,
  spawnMonster,
  stateHash,
  step,
  wantsItem,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { EFFECT_REVIVE } from '../../src/sim/abilities/reviveEffects';
import { killActor, reapDead } from '../../src/sim/combat/death';
import { ensureFloor } from '../../src/sim/floors/dungeon';
import { leashClock } from '../../src/sim/floors/floorClock';
import { floorOverstay } from '../../src/sim/floors/rules';
import { droppableIndices, placeItem } from '../../src/sim/items/inventory';
import { QUESTS_LOG_TEXT } from '../../src/ui/shell/logText/quests';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const MIRA = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const LAMP = ITEM_WARDLAMP.id;
const COUNT = CONTRACT_LAMP_COUNT.id;

/** One lamp on floor 1, so a hand-built single floor can hold the whole contract. */
const ONE = defineContract({
  id: 'contract.test_one_lamp',
  name: 'One lamp',
  description: 'Test.',
  tags: ['contract'],
  objective: { kind: 'gather', item: LAMP, count: 1, from: 1, to: 1 },
  reward: { renown: 10 },
}).id;

const D1 = ['############', '#<@.....>..#', '############'];
const DN = ['############', '#<......>..#', '############'];
const EIGHT = [D1, ...Array.from({ length: 7 }, () => DN)];
// The way down is beside the way up, and the far half is round a corner, out of sight of both.
const CORNER = ['#############', '#<.>........#', '###########.#', '#...........#', '#############'];
const CORNER1 = ['#############', '#<@>........#', '###########.#', '#...........#', '#############'];

function run(config: Partial<RunConfig> = {}, seed = 1): RunState {
  return createRun({ party: [HERO, MIRA], depth: 8, floorTexts: EIGHT, forks: {}, monsters: false, contracts: [COUNT], ...config }, seed);
}

/** A two-floor run with the one-lamp contract, after its first turn (the lamp is on floor 1). */
function one(seed = 1): RunState {
  const state = run({ depth: 2, floorTexts: [D1, DN], contracts: [ONE] }, seed);
  step(state, []);
  return state;
}

function stepUntil(state: RunState, done: (events: SimEvent[]) => boolean = () => false, cap = 1500): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < cap && state.domains.run.end === null && !done(events); i++) {
    events.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return events;
}

/** A required value: fails the test if it is missing. */
const must = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Error('expected a value');
  return value;
};
const silent = () => undefined;
const has = (type: SimEvent['type']) => (events: SimEvent[]) => events.some((e) => e.type === type);
const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const member = (state: RunState, i: number) => getEntity(state, state.party[i] as EntityId) as AiActor;
const lampsOf = (actor: ActorEntity) => inventoryOf(actor).reduce((n, i) => (i.def === LAMP ? n + i.qty : n), 0);
const lying = (state: RunState, floor: string) => floorItems(state, floor).filter((e) => e.item.def === LAMP);

/** Moves the lamp lying on `floor` into `actor`'s pack, as if picked up, keeping the count of lamps right. */
function hand(state: RunState, floor: string, actor: ActorEntity): void {
  const lamp = lying(state, floor)[0];
  if (lamp === undefined) throw new Error('no lamp to hand over');
  removeEntity(state, lamp.id);
  actor.inventory ??= { items: [] };
  const held = actor.inventory.items.find((i) => i.def === LAMP);
  if (held === undefined) actor.inventory.items.push({ def: LAMP, qty: 1 });
  else held.qty += 1;
  Reflect.deleteProperty(state.domains.items.known, floor);
}

describe('the contracts', () => {
  it('are one Gather and one Delve per dungeon, with every floor in the shallowest roll', () => {
    const own = (dungeon: string) => CONTRACTS.all().filter((c) => c.dungeon === dungeon && c.opens === undefined && c.foe === undefined);
    for (const dungeon of [DUNGEON_OLD_DELVE.id, DUNGEON_UNDERFOLD.id]) {
      expect(own(dungeon).map((c) => c.objective.kind).sort()).toEqual(['gather', 'reach']);
    }
    expect(own(DUNGEON_OLD_DELVE.id).map((c) => c.id)).toEqual([CONTRACT_LAMP_COUNT.id, CONTRACT_DEEP_SOUNDING.id]);
    expect(own(DUNGEON_UNDERFOLD.id).map((c) => c.id)).toEqual([CONTRACT_LOST_WAYSTONES.id, CONTRACT_LONG_SOUNDING.id]);
    expect(checkContractFloors(CONTRACTS.all().filter((c) => c.id !== ONE))).toEqual([]);
  });

  it('are refused by the content check when a floor is past the shallowest roll or the range is too small', () => {
    const shallow = DUNGEONS.get(DUNGEON_OLD_DELVE.id).depth.min;
    const gather = (to: number, count = 4): ContractDef => ({ ...CONTRACT_LAMP_COUNT, objective: { kind: 'gather', item: LAMP, count, from: 2, to } });
    expect(checkContractFloors([gather(shallow)])).toEqual([]);
    expect(checkContractFloors([gather(shallow + 1)]).join()).toMatch(/asks for floor 10/);
    expect(checkContractFloors([gather(4)]).join()).toMatch(/asks for 4 goods/);
    expect(checkContractFloors([{ ...CONTRACT_DEEP_SOUNDING, objective: { kind: 'reach', depth: shallow + 1 } }]).join()).toMatch(/asks for floor 10/);
  });
});

describe('where the goods lie', () => {
  it('is one reachable tile in the far half of each floor in the range, and nowhere without the contract', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const state = createRun({ party: [HERO], dungeonId: DUNGEON_OLD_DELVE.id, contracts: [COUNT] }, seed);
      const without = createRun({ party: [HERO], dungeonId: DUNGEON_OLD_DELVE.id }, seed);
      for (let depth = 1; depth <= 9; depth++) {
        const floorId = `d${depth}`;
        const plan = planFloor(state, floorId);
        const lamps = (plan.items ?? []).filter((i) => i.item.def === LAMP);
        expect(lamps.length, `seed ${seed} floor ${depth}`).toBe(depth >= 2 && depth <= 7 ? 1 : 0);
        expect((planFloor(without, floorId).items ?? []).filter((i) => i.item.def === LAMP)).toEqual([]);
        const lamp = lamps[0];
        if (lamp === undefined) continue;
        const up = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up')?.pos ?? plan.starts[0];
        const dist = new Map<string, number>([[`${must(up).x},${must(up).y}`, 0]]);
        const queue = [must(up)];
        for (const p of queue) {
          for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
              const q = { x: p.x + dx, y: p.y + dy };
              if (dist.has(`${q.x},${q.y}`) || !plan.terrain.inBounds(q.x, q.y) || plan.terrain.get(q.x, q.y) !== plan.terrain.get(must(up).x, must(up).y)) continue;
              dist.set(`${q.x},${q.y}`, must(dist.get(`${p.x},${p.y}`)) + 1);
              queue.push(q);
            }
          }
        }
        const at = dist.get(`${lamp.pos.x},${lamp.pos.y}`);
        expect(at, `seed ${seed} floor ${depth} reachable`).toBeDefined();
        // Every tile taken by something else aside, the farthest floor tile bounds the farthest free one.
        expect(must(at)).toBeGreaterThanOrEqual(Math.floor(Math.max(...dist.values()) / 2) - 3);
      }
    }
  });
});

describe('gathering', () => {
  it('counts 4 lamps up from the floors, then wins on the way out', () => {
    const state = run();
    const events = stepUntil(state);
    const progress = ofType(events, 'contractProgress').map((e) => e.current);
    expect(progress.slice(0, 3)).toEqual([1, 2, 3]);
    expect(ofType(events, 'contractCompleted')[0]).toMatchObject({ contract: COUNT, reward: { renown: 120 } });
    expect(state.domains.run.end?.outcome).toBe('victory');
    expect(state.domains.quests.contracts[0]).toMatchObject({ complete: true, progress: { current: 4, target: 4 } });
  });

  it('is the same after a save and load mid-run', () => {
    const state = run();
    stepUntil(state, has('contractProgress'));
    const copy = deserialize(serialize(state));
    stepUntil(state);
    stepUntil(copy);
    expect(stateHash(copy)).toBe(stateHash(state));
  });

  it('adds up stacks across living members, and never drops or refuses a lamp for weight', () => {
    const state = run();
    step(state, []);
    const [a, b] = [member(state, 0), member(state, 1)];
    a.inventory = { items: [{ def: LAMP, qty: 3 }, { def: 'item.mending_draught', qty: 60 }] };
    b.inventory = { items: [{ def: LAMP, qty: 1 }] };
    step(state, []);
    expect(state.domains.quests.contracts[0]).toMatchObject({ complete: true, progress: { current: 4, target: 4 } });
    expect(droppableIndices(a)).not.toContain(a.inventory.items.findIndex((i) => i.def === LAMP));
    expect(wantsItem(state, a, { def: LAMP, qty: 1 })).toBe(true);
    for (let i = 0; i < 40; i++) step(state, []);
    expect(lampsOf(a) + lampsOf(b)).toBe(4);
  });
});

describe('a fallen bearer', () => {
  /** The bearer has the floor's lamp and stands on a tile of its own. */
  function bearing(): { state: RunState; bearer: AiActor; survivor: AiActor } {
    const state = one();
    const [bearer, survivor] = [member(state, 0), member(state, 1)];
    hand(state, 'd1', bearer);
    moveEntity(state, bearer.id, 'd1', { x: 5, y: 1 });
    moveEntity(state, survivor.id, 'd1', { x: 2, y: 1 });
    step(state, []);
    expect(state.domains.quests.contracts[0]?.complete).toBe(true);
    return { state, bearer, survivor };
  }

  const expectDropped = (state: RunState, bearer: ActorEntity, events: SimEvent[]) => {
    expect(ofType(events, 'contractGoodsDropped')).toMatchObject([{ actor: bearer.id, item: LAMP, qty: 1, floor: 'd1' }]);
    expect(lampsOf(bearer)).toBe(0);
    expect(checkInvariants(state)).toEqual([]);
  };

  it('drops it when struck down, and the survivor picks it up', () => {
    // Before the contract is ever complete, so nobody has turned for home yet.
    const state = one();
    const [bearer, survivor] = [member(state, 0), member(state, 1)];
    hand(state, 'd1', bearer);
    moveEntity(state, bearer.id, 'd1', { x: 5, y: 1 });
    moveEntity(state, survivor.id, 'd1', { x: 2, y: 1 });
    const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 10, y: 1 });
    const events: SimEvent[] = [];
    bearer.actor.hp = 0;
    killActor(state, bearer, (e) => events.push({ ...e, turn: state.turn } as SimEvent), { cause: badger.def, killer: badger });
    expectDropped(state, bearer, events);
    expect(has('killed')(events)).toBe(true);
    removeEntity(state, badger.id);
    const after = stepUntil(state, has('contractCompleted'), 200);
    expect(ofType(after, 'contractCompleted')[0]?.actor).toBe(survivor.id);
  });

  it('lowers the count when the bearer of a complete contract falls', () => {
    const { state, bearer } = bearing();
    bearer.actor.hp = 0;
    const events = step(state, []);
    expect(has('contractGoodsDropped')(events)).toBe(true);
    expect(has('contractLost')(events)).toBe(true);
    expect(state.domains.quests.contracts[0]).toMatchObject({ complete: false, progress: { current: 0, target: 1 } });
  });

  it('drops it when a status finishes the bearer', () => {
    const { state, bearer } = bearing();
    bearer.actor.hp = 1;
    applyStatus(state, bearer, 'status.burning', 10, silent, 5, false);
    const events = stepUntil(state, has('fell'), 40);
    expect(has('contractGoodsDropped')(events)).toBe(true);
    expect(lampsOf(bearer)).toBe(0);
  });

  it('drops it once when nothing says what killed the bearer, and keeps the rest of the pack', () => {
    const { state, bearer } = bearing();
    must(bearer.inventory).items.push({ def: 'item.mending_draught', qty: 1 });
    bearer.actor.hp = 0;
    const events: SimEvent[] = [];
    reapDead(state, 'd1', (e) => events.push({ ...e, turn: state.turn } as SimEvent));
    reapDead(state, 'd1', (e) => events.push({ ...e, turn: state.turn } as SimEvent));
    expectDropped(state, bearer, events);
    expect(lying(state, 'd1')).toHaveLength(1);
    expect(knownItems(state, 'd1')[bearer.pos.y * 12 + bearer.pos.x]?.[0]?.def).toBe(LAMP);
    expect(inventoryOf(bearer).map((i) => i.def)).toEqual(['item.mending_draught']);
    const logged = QUESTS_LOG_TEXT.contractGoodsDropped.text(events[0] as never, () => 'Brannoc');
    expect(JSON.stringify(logged)).toContain('A wardlamp falls from ');
  });

  it('remembers it even when nobody else has the tile in view', () => {
    const state = run({ depth: 2, floorTexts: [CORNER1, CORNER], contracts: [ONE] });
    step(state, []);
    const bearer = member(state, 0);
    hand(state, 'd1', bearer);
    moveEntity(state, bearer.id, 'd1', { x: 2, y: 3 });
    bearer.actor.hp = 0;
    step(state, []);
    expect(knownItems(state, 'd1')[3 * 13 + 2]?.[0]?.def).toBe(LAMP);
  });

  it('comes back without the lamp when revived', () => {
    const { state, bearer, survivor } = bearing();
    bearer.actor.hp = 0;
    step(state, []);
    EFFECT_REVIVE.run({ state, emit: silent, self: survivor.id, potency: 1 } as never, bearer, { kind: 'revive', hpShare: 0.5 });
    expect(bearer.actor.hp).toBeGreaterThan(0);
    expect(lampsOf(bearer)).toBe(0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('leaves it on the floor in a solo wipe, and says nothing about the contract being impossible', () => {
    const state = run({ party: [HERO], depth: 2, floorTexts: [D1, DN], contracts: [ONE] });
    step(state, []);
    const bearer = member(state, 0);
    hand(state, 'd1', bearer);
    bearer.actor.hp = 1;
    applyStatus(state, bearer, 'status.burning', 10, silent, 5, false);
    const events = stepUntil(state);
    expect(state.domains.run.end?.outcome).toBe('wipe');
    expect(has('contractGoodsDropped')(events)).toBe(true);
    expect(has('contractImpossible')(events)).toBe(false);
  });

  /** The bearer takes the floor's lamp down to floor 2 and dies there before anyone has seen the contract done. */
  function diesBelow(state: RunState): void {
    const bearer = member(state, 0);
    hand(state, 'd1', bearer);
    ensureFloor(state, 'd2');
    moveEntity(state, bearer.id, 'd2', { x: 4, y: 1 });
    state.domains.floors.deepest = 2;
    state.domains.floors.arrived.d2 = state.turn;
    bearer.actor.hp = 0;
    const events: SimEvent[] = [];
    reapDead(state, 'd2', (e) => events.push({ ...e, turn: state.turn } as SimEvent));
    expect(ofType(events, 'contractGoodsDropped')).toMatchObject([{ floor: 'd2' }]);
  }

  it('leaves goods below the survivors in reach: nothing is said, and they walk down and finish the contract', () => {
    const state = one();
    diesBelow(state);
    expect(snapshot(state).domains.quests.contracts[0]?.impossible).toBeUndefined();
    const events = stepUntil(state, has('contractCompleted'), 300);
    expect(has('contractImpossible')(events)).toBe(false);
    expect(ofType(events, 'contractCompleted')[0]?.actor).toBe(member(state, 1).id);
  });

  it('counts goods below the survivors as lost once the party is heading out, without saying they ran short', () => {
    const state = one();
    step(state, [{ type: 'retreat' }]);
    diesBelow(state);
    // Turning home is what put them out of reach.
    expect(ofType(step(state, []), 'contractImpossible')).toHaveLength(0);
    expect(snapshot(state).domains.quests.contracts[0]?.impossible).toBe(true);
  });

  it('counts goods on a floor above the survivors as out of reach until a member walks back', () => {
    const state = one();
    const [bearer, other] = [member(state, 0), member(state, 1)];
    hand(state, 'd1', bearer);
    ensureFloor(state, 'd2');
    moveEntity(state, other.id, 'd2', { x: 4, y: 1 });
    state.domains.floors.deepest = 2;
    state.domains.floors.arrived.d2 = state.turn;
    bearer.actor.hp = 0;
    reapDead(state, 'd1', silent);
    expect(ofType(step(state, []), 'contractImpossible')).toHaveLength(1);
    expect(snapshot(state).domains.quests.contracts[0]?.impossible).toBe(true);
    moveEntity(state, other.id, 'd1', { x: 2, y: 1 });
    expect(snapshot(state).domains.quests.contracts[0]?.impossible).toBeUndefined();
  });
});

describe('too few left', () => {
  /** A party pushed down by the floor turn limit, past goods round corners it never sees. */
  const rushed = () =>
    run({ depth: 8, floorTexts: [CORNER1, ...Array.from({ length: 7 }, () => CORNER)], floorTurnCap: 1 });

  it('is said once, when the floors still ahead can no longer make up the count, and the run goes on', () => {
    const state = rushed();
    const events = stepUntil(state, (es) => ofType(es, 'floorEntered').some((e) => e.depth === 8), 300);
    const said = events.findIndex((e) => e.type === 'contractImpossible');
    expect(ofType(events, 'contractImpossible')).toHaveLength(1);
    const reached = ofType(events.slice(0, said), 'floorEntered').map((e) => e.depth);
    // Floors 2 to 4 are behind: the lamp on 5 and those on 6 and 7 make only three of the four.
    expect(Math.max(...reached)).toBe(5);
    expect(state.domains.quests.contracts[0]?.impossible).toBe(true);
    expect(state.domains.run.end).toBeNull();
    expect(snapshot(state).domains.quests.contracts[0]?.impossible).toBe(true);
    expect(deserialize(serialize(state)).domains.quests.contracts[0]?.impossible).toBe(true);
    const text = QUESTS_LOG_TEXT.contractImpossible.text(events[said] as never, () => '');
    expect(JSON.stringify(text)).toContain('too few wardlamps are left to find');
  });

  it('is not said again if the goal comes back into reach and goes out again', () => {
    const state = run();
    step(state, []);
    const c = must(state.domains.quests.contracts[0]);
    state.domains.floors.deepest = 7;
    expect(ofType(step(state, []), 'contractImpossible')).toHaveLength(1);
    state.domains.floors.deepest = 1;
    step(state, []);
    expect(snapshot(state).domains.quests.contracts[0]?.impossible).toBeUndefined();
    state.domains.floors.deepest = 7;
    expect(ofType(step(state, []), 'contractImpossible')).toHaveLength(0);
    expect(c.impossible).toBe(true);
  });
});

describe('turning home early', () => {
  const ways: readonly [string, Partial<RunConfig>, (state: RunState) => SimEvent[]][] = [
    ['on an order', {}, (state) => step(state, [{ type: 'retreat' }])],
    ['under Fall back', { tactics: { stance: STANCE_FALL_BACK.id } }, (state) => step(state, [])],
    [
      'under Cautious, worn down',
      { tactics: { stance: STANCE_CAUTIOUS.id } },
      (state) => {
        for (const i of [0, 1]) member(state, i).actor.hp = 1;
        return step(state, []);
      },
    ],
  ];

  for (const [how, config, turnHome] of ways) {
    it(`${how} with the goal unmet logs no shortage, though the contract can’t be completed`, () => {
      const state = run(config);
      const events = [...turnHome(state), ...step(state, []), ...step(state, [])];
      expect(state.domains.run.leaving).not.toBeNull();
      expect(has('contractImpossible')(events)).toBe(false);
      expect(snapshot(state).domains.quests.contracts[0]?.impossible).toBe(true);
    });

    it(`${how} after the goods have run short still says so, once`, () => {
      const state = run(config);
      state.domains.floors.deepest = 7;
      const events = [...turnHome(state), ...step(state, []), ...step(state, [])];
      expect(state.domains.run.leaving).not.toBeNull();
      expect(ofType(events, 'contractImpossible')).toHaveLength(1);
    });
  }
});

describe('Delve and Reckless', () => {
  const W = 80;
  const WALL = '#'.repeat(W);
  const HALL = [WALL, `#<@${'.'.repeat(3)}>${'.'.repeat(W - 8)}#`, `#${'.'.repeat(W - 2)}#`, WALL];

  /** A hall with the stairs known and most of it remembered, under `stance`, with or without a lamp somewhere far off. */
  function hall(stance: string, gather: boolean, extra: Partial<RunConfig> = {}): { state: RunState; hero: AiActor } {
    const config: RunConfig = { party: [HERO], floorText: HALL, depth: 2, monsters: false, tactics: { stance }, contracts: gather ? [ONE] : [], ...extra };
    const state = createRun(config, 5);
    const hero = member(state, 0);
    const terrain = getFloor(state, 'd1').terrain.cells;
    const memory = getMemory(state, 'd1').terrain.cells;
    for (let i = 0; i < terrain.length; i++) memory[i] = i % W <= 70 ? (terrain[i] as number) + 1 : 0;
    return { state, hero };
  }

  const decisions = (state: RunState, hero: ActorEntity, n: number) => {
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      for (const e of ofType(step(state, []), 'ruleFired')) if (e.actor === hero.id) out.push(`${e.rule.set}:${e.action}:${e.detail}`);
    }
    return out;
  };

  for (const stance of [STANCE_DELVE.id, STANCE_RECKLESS.id]) {
    it(`${stance} stays on a floor whose lamp is not found, until the floor's time is up`, () => {
      const free = hall(stance, false);
      expect(decisions(free.state, free.hero, 1)[0]).toMatch(/^own:act\.descend/);
      const held = hall(stance, true);
      expect(decisions(held.state, held.hero, 1)[0]).toMatch(/:act\.explore/);
      const timed = hall(stance, true, { floorTurnCap: 4 });
      const all = decisions(timed.state, timed.hero, 12);
      expect(all[0]).toMatch(/:act\.explore/);
      expect(all.some((d) => /^own:act\.descend/.test(d))).toBe(true);
    });
  }

  /** Two goods over two floors: one lies here, and the other floor is behind a party that has been to it. */
  const TWO = defineContract({
    id: 'contract.test_two_lamps',
    name: 'Two lamps',
    description: 'Test.',
    tags: ['contract'],
    objective: { kind: 'gather', item: LAMP, count: 2, from: 1, to: 2 },
    reward: { renown: 10 },
  }).id;

  it('head down past a lamp once the contract can’t be met, whatever the saved flag says', () => {
    const met = hall(STANCE_DELVE.id, false, { contracts: [TWO] });
    must(met.state.domains.quests.contracts[0]).impossible = true;
    expect(decisions(met.state, met.hero, 1)[0]).toMatch(/:act\.explore/);
    const short = hall(STANCE_DELVE.id, false, { contracts: [TWO] });
    short.state.domains.floors.deepest = 2;
    expect(lying(short.state, 'd1')).toHaveLength(1);
    expect(decisions(short.state, short.hero, 1)[0]).toMatch(/^own:act\.descend/);
  });

  it('stop holding once the Short Leash limit is up', () => {
    const { state, hero } = hall(STANCE_DELVE.id, true, { omens: [{ id: 'omen.short_leash', rank: 3 }] });
    expect(decisions(state, hero, 1)[0]).toMatch(/:act\.explore/);
    const limit = must(leashClock(state, 'd1')).limit;
    // The leash counts from this visit and the floor's own cap from the first arrival, so only the leash has run out.
    state.domains.floors.leash = { d1: { visit: 2, since: state.turn - limit, packs: 0 } };
    expect(decisions(state, hero, 3).some((d) => d.startsWith('own:act.descend'))).toBe(true);
  });

  /** The hall with the lamp already spotted, further off than the party can walk before its time is up. */
  function spotted(stance: string, extra: Partial<RunConfig> = {}, contracts: string[] = [ONE]) {
    const made = hall(stance, false, { contracts, ...extra });
    moveEntity(made.state, must(lying(made.state, 'd1')[0]).id, 'd1', { x: 20, y: 1 });
    made.state.domains.items.known.d1 = { [W + 20]: [{ def: LAMP, qty: 1 }] };
    return made;
  }
  const acts = (made: string[]) => made.map((d) => must(d.split(':')[1]));
  /** Plays `turn` until `hero` is past its floor's limit, failing rather than looping if it never is. */
  const untilOverstayed = (state: RunState, hero: AiActor, turn: () => void) => {
    for (let i = 0; i < 40 && floorOverstay(state, hero) === null; i++) turn();
    expect(floorOverstay(state, hero)).not.toBeNull();
  };
  /** Every decision left on this floor is for the stairs, and `hero` takes them. */
  const expectTakesStairs = (state: RunState, hero: AiActor) => {
    const made: string[] = [];
    for (let i = 0; i < 20 && hero.floor === 'd1'; i++) made.push(...acts(decisions(state, hero, 1)));
    expect(hero.floor).toBe('d2');
    expect(made.length).toBeGreaterThan(1);
    expect(made.every((a) => a === 'act.descend')).toBe(true);
  };

  for (const stance of [STANCE_DELVE.id, STANCE_RECKLESS.id]) {
    it(`${stance} goes after a spotted lamp until the floor's turn limit, then makes for the stairs`, () => {
      const { state, hero } = spotted(stance, { floorTurnCap: 8 });
      const before = acts(decisions(state, hero, 1));
      expect(Object.keys(knownItems(state, 'd1'))).toHaveLength(1);
      untilOverstayed(state, hero, () => before.push(...acts(decisions(state, hero, 1))));
      // The decision taken on the turn the limit is reached may fall either side of it.
      expect(before.slice(0, -1).every((a) => a === 'act.recover_contract_item')).toBe(true);
      expect(before.length).toBeGreaterThan(3);
      expectTakesStairs(state, hero);
    });

    it(`${stance} goes after a spotted lamp until the Short Leash limit, then makes for the stairs`, () => {
      const { state, hero } = spotted(stance, { omens: [{ id: 'omen.short_leash', rank: 3 }] });
      expect(acts(decisions(state, hero, 1))).toEqual(['act.recover_contract_item']);
      const limit = must(leashClock(state, 'd1')).limit;
      // As above: only the leash runs out, the floor's own cap is far off.
      state.domains.floors.leash = { d1: { visit: 2, since: state.turn - limit + 9, packs: 0 } };
      expect(acts(decisions(state, hero, 2))).toEqual(['act.recover_contract_item', 'act.recover_contract_item']);
      untilOverstayed(state, hero, () => decisions(state, hero, 1));
      expect(floorOverstay(state, hero)?.leash).toBe(true);
      expectTakesStairs(state, hero);
    });
  }

  it('leave a lamp underfoot once the floor’s time is up', () => {
    const { state, hero } = hall(STANCE_DELVE.id, true, { floorTurnCap: 8 });
    decisions(state, hero, 1);
    untilOverstayed(state, hero, () => decisions(state, hero, 1));
    moveEntity(state, must(lying(state, 'd1')[0]).id, 'd1', hero.pos);
    expect(acts(decisions(state, hero, 1))).not.toContain('act.recover_contract_item');
  });

  it('still fetch a seen relic past the floor’s turn limit, beside a gather contract', () => {
    const { state, hero } = spotted(STANCE_DELVE.id, { floorTurnCap: 8 }, [CONTRACT_RECOVER_RELIC.id, ONE]);
    placeItem(state, 'd1', { x: 40, y: 1 }, { def: ITEM_EMBER_RELIQUARY.id, qty: 1 });
    state.domains.items.known.d1 = { ...state.domains.items.known.d1, [W + 40]: [{ def: ITEM_EMBER_RELIQUARY.id, qty: 1 }] };
    decisions(state, hero, 1);
    untilOverstayed(state, hero, () => decisions(state, hero, 1));
    const after = decisions(state, hero, 3);
    expect(after.every((d) => d.includes('act.recover_contract_item') && d.includes('Reliquary'))).toBe(true);
  });

  it('decide the same wherever the unseen lamp lies', () => {
    const at = (x: number, y: number) => {
      const { state, hero } = hall(STANCE_DELVE.id, true);
      const lamp = must(lying(state, 'd1')[0]);
      moveEntity(state, lamp.id, 'd1', { x, y });
      const made = decisions(state, hero, 12);
      expect(knownItems(state, 'd1')).toEqual({});
      return made;
    };
    expect(at(78, 2)).toEqual(at(45, 1));
  });
});

describe('Delve contracts', () => {
  for (const [def, depth] of [
    [CONTRACT_DEEP_SOUNDING, 8],
    [CONTRACT_LONG_SOUNDING, 18],
  ] as const) {
    it(`${def.name} completes on reaching floor ${depth} and the party walks out`, () => {
      const state = run({ depth: depth + 2, floorTexts: [D1, ...Array.from({ length: depth + 1 }, () => DN)], contracts: [def.id] });
      const events = stepUntil(state, undefined, 3000);
      const done = ofType(events, 'contractCompleted')[0];
      expect(done).toMatchObject({ contract: def.id, reward: { renown: def.reward.renown } });
      expect(state.domains.run.end?.outcome).toBe('victory');
      expect(state.domains.floors.deepest).toBe(depth);
    });
  }
});
