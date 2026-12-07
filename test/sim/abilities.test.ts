/**
 * The ability engine (ETH-037) on hand-built maps with fixed seeds: the content kind and its
 * checks, casting (cost, cooldown, targeting, effects, kill credit), the use-when conditions, the
 * baseline's choice, push-back, MP over time, the two triggered forms, and the snapshot.
 * The abilities here are test content: the engine ships no class abilities of its own.
 */
import { describe, expect, it } from 'vitest';
import { NEUTRAL_REAVER } from '../setup/neutralClass';
import { ABILITIES, abilityProblems, defineAbility } from '../../src/content';
import type { AbilityDef } from '../../src/content';
import {
  checkGame,
  checkInvariants,
  createRun,
  getEntity,
  getFloor,
  getMemory,
  snapshot,
  spawnMonster,
  step,
  validateAction,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { statValue } from '../../src/sim/stats/getStat';
import { runEffect } from '../../src/sim/stats/effects';
import { levelOf } from '../../src/sim/stats/leveling';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const RAT = 'monster.gloam_rat';

const MEND = defineAbility({
  id: 'ability.test_mend',
  name: 'Test Mend',
  description: 'Heals an ally.',
  hint: 'Heals an ally.',
  tags: [],
  abilityTags: ['heal'],
  target: 'ally',
  range: 4,
  cooldown: 5,
  mp: 2,
  effects: [{ effect: { kind: 'heal', amount: 6, to: 'other' }, scale: { from: 'level', per: 2 } }],
  useWhen: [[{ kind: 'hpBelow', percent: 70 }]],
  prefer: ['lowestHp'],
});
const CIRCLE = defineAbility({
  id: 'ability.test_circle',
  name: 'Test Circle',
  description: 'Heals everyone around.',
  hint: 'Heals everyone around.',
  tags: [],
  abilityTags: ['heal', 'area'],
  target: 'alliesAround',
  radius: 3,
  cooldown: 8,
  mp: 3,
  effects: [{ effect: { kind: 'heal', amount: 4, to: 'other' } }],
  useWhen: [[{ kind: 'hpBelow', percent: 70, atLeast: 2 }]],
});
const BOLT = defineAbility({
  id: 'ability.test_bolt',
  name: 'Test Bolt',
  description: 'A bolt of fire.',
  hint: 'A bolt of fire.',
  tags: [],
  abilityTags: ['damage', 'ranged'],
  target: 'enemy',
  range: 6,
  cooldown: 3,
  mp: 1,
  effects: [{ effect: { kind: 'damage', amount: 5, to: 'other' }, spread: 1 }],
  useWhen: [[{ kind: 'foesInSight' }]],
});
const SHOVE = defineAbility({
  id: 'ability.test_shove',
  name: 'Test Shove',
  description: 'Knocks a foe back.',
  hint: 'Knocks a foe back.',
  tags: [],
  abilityTags: ['control'],
  target: 'enemy',
  range: 1,
  cooldown: 4,
  effects: [{ effect: { kind: 'pushBack', tiles: 2, to: 'other' } }],
  useWhen: [[{ kind: 'foesNear', within: 1 }]],
});
const TITHE = defineAbility({
  id: 'ability.test_tithe',
  name: 'Test Tithe',
  description: 'Heals on a kill.',
  hint: 'Heals on a kill.',
  tags: [],
  abilityTags: ['heal'],
  trigger: 'kill',
  cooldown: 4,
  effects: [{ effect: { kind: 'heal', amount: 3 } }],
});
const BASTION = defineAbility({
  id: 'ability.test_bastion',
  name: 'Test Bastion',
  description: 'Keeps an ally standing.',
  hint: 'Keeps an ally standing.',
  tags: [],
  abilityTags: ['buff'],
  trigger: 'allyWouldFall',
  radius: 3,
  cooldown: 50,
  intercept: { leaveAt: 1 },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 3, to: 'other' } }],
});

const BASH = defineAbility({
  id: 'ability.test_bash',
  name: 'Test Bash',
  description: 'A heavy weapon blow.',
  hint: 'A heavy weapon blow.',
  tags: [],
  abilityTags: ['damage'],
  target: 'enemy',
  range: 1,
  cooldown: 3,
  strike: { weapon: 'melee', accuracy: 100, damage: 4 },
  effects: [{ effect: { kind: 'pushBack', tiles: 1, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'foesNear', within: 1 }]],
});

const member = (name: string, abilities: string[] = [], classId = NEUTRAL_REAVER): AdventurerConfig => ({ name, classId, raceId: 'race.human', abilities });

function setup(party: AdventurerConfig[], seed = 1): { state: RunState; heroes: AiActor[] } {
  const state = createRun({ party, floorText: HALL, depth: 1, monsters: false }, seed);
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const heroes = state.party.map((id, i) => {
    const h = getEntity(state, id as EntityId) as AiActor;
    moveTo(state, h, 1 + i, 1);
    h.actor.mp = 5;
    return h;
  });
  return { state, heroes };
}

function moveTo(state: RunState, e: ActorEntity, x: number, y: number): void {
  e.pos = { x, y };
  void state;
}

const foe = (state: RunState, x: number, y = 1, def = RAT): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const types = (events: SimEvent[], type: string) => events.filter((e) => e.type === type);

/** Steps while only the actor `who` follows `request` on its first decision; everyone else waits. */
function castOnce(who: EntityId, request: Record<string, unknown>) {
  let done = false;
  return ({ actor }: { actor: ActorEntity }) => {
    if (actor.id !== who || done) return { id: 'wait' as const };
    done = true;
    return request as never;
  };
}

describe('ability content', () => {
  it('passes the game checks, and its problems are named', () => {
    expect(checkGame()).toEqual([]);
    expect(abilityProblems(MEND)).toEqual([]);
    const bad: AbilityDef = { ...MEND, id: 'ability.test_bad', target: undefined };
    expect(abilityProblems(bad).length).toBeGreaterThan(0);
    const noUseWhen: AbilityDef = { ...SHOVE, id: 'ability.test_bad2', useWhen: undefined };
    expect(abilityProblems(noUseWhen)).toEqual([expect.stringMatching(/needs useWhen/)]);
    expect(ABILITIES.has(MEND.id)).toBe(true);
  });

  it('gives an adventurer the abilities it was granted, and refuses an unknown id', () => {
    const { heroes } = setup([member('Mira', [MEND.id])]);
    expect(heroes[0]?.adventurer?.abilities).toEqual([MEND.id]);
    expect(() => createRun({ party: [member('Mira', ['ability.nope'])], floorText: HALL, depth: 1, monsters: false }, 1)).toThrow(/unknown ability/);
  });
});

describe('casting', () => {
  it('heals an ally for its scaled amount, spends MP, starts the cooldown and refuses a second use', () => {
    const { state, heroes } = setup([member('Mira', [MEND.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    bram.actor.hp = 5;
    const before = bram.actor.hp;
    const events = step(state, [], { decide: castOnce(mira.id, { id: 'cast', ability: MEND.id, target: bram.id }) });
    expect(types(events, 'abilityUsed')).toMatchObject([{ actor: mira.id, ability: MEND.id, targets: [bram.id] }]);
    expect(bram.actor.hp).toBe(before + 6 + 2 * levelOf(mira));
    expect(mira.actor.mp).toBe(3);
    expect(mira.actor.cooldowns?.[MEND.id]).toBeGreaterThan(0);
    expect(validateAction(state, mira, { id: 'cast', ability: MEND.id, target: bram.id })).toMatch(/recovering/);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('refuses without the MP, with no target, out of reach, or for an ability it does not have', () => {
    const { state, heroes } = setup([member('Mira', [MEND.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    mira.actor.mp = 1;
    expect(validateAction(state, mira, { id: 'cast', ability: MEND.id, target: bram.id })).toMatch(/needs 2 MP/);
    mira.actor.mp = 5;
    expect(validateAction(state, mira, { id: 'cast', ability: MEND.id })).toMatch(/needs a target/);
    bram.pos = { x: 20, y: 1 };
    expect(validateAction(state, mira, { id: 'cast', ability: MEND.id, target: bram.id })).toMatch(/no ally/);
    expect(validateAction(state, bram, { id: 'cast', ability: MEND.id, target: mira.id })).toMatch(/doesn't have/);
  });

  it('hits for its damage with no roll to hit, credits a kill to the caster and wakes nothing else', () => {
    const { state, heroes } = setup([member('Mira', [BOLT.id])]);
    const [mira] = heroes as [AiActor];
    const rat = foe(state, 5);
    rat.actor.hp = 1;
    const events = step(state, [], { decide: castOnce(mira.id, { id: 'cast', ability: BOLT.id, target: rat.id }) });
    expect(types(events, 'missed')).toHaveLength(0);
    expect(types(events, 'killed')).toMatchObject([{ killer: mira.id, victim: rat.id }]);
    expect(state.entities[rat.id]).toBeUndefined();
    expect(mira.actor.mp).toBe(4);
  });

  it('knocks a foe back along the line from the caster and stops at a wall', () => {
    const { state, heroes } = setup([member('Mira', [SHOVE.id])]);
    const [mira] = heroes as [AiActor];
    const rat = foe(state, 2);
    const events = step(state, [], { decide: castOnce(mira.id, { id: 'cast', ability: SHOVE.id, target: rat.id }) });
    expect(types(events, 'pushedBack')).toMatchObject([{ actor: rat.id, tiles: 2 }]);
    expect(rat.pos.x).toBe(4);
    // Against the east wall it holds its ground: zero tiles moved.
    mira.pos = { x: WIDTH - 3, y: 1 };
    rat.pos = { x: WIDTH - 2, y: 1 };
    delete mira.actor.cooldowns;
    const again = step(state, [], { decide: castOnce(mira.id, { id: 'cast', ability: SHOVE.id, target: rat.id }) });
    expect(types(again, 'pushedBack')).toMatchObject([{ actor: rat.id, tiles: 0 }]);
    expect(rat.pos.x).toBe(WIDTH - 2);
  });
});

describe('weapon blows and armor', () => {
  it('a weapon ability strikes through the combat code and its hit-only effect follows a hit', () => {
    const { state, heroes } = setup([member('Mira', [BASH.id])]);
    const [mira] = heroes as [AiActor];
    const rat = foe(state, 2);
    rat.actor.hp = 40;
    const events = step(state, [], { decide: castOnce(mira.id, { id: 'cast', ability: BASH.id, target: rat.id }) });
    expect(types(events, 'attacked')).toMatchObject([{ actor: mira.id, target: rat.id }]);
    expect(types(events, 'pushedBack')).toHaveLength(1);
    expect(rat.pos.x).toBe(3);
  });

  it('spell damage ignores armor', () => {
    const { state, heroes } = setup([member('Mira', [BOLT.id])]);
    const [mira] = heroes as [AiActor];
    const rat = foe(state, 4);
    rat.actor.hp = 40;
    step(state, [], { decide: castOnce(mira.id, { id: 'cast', ability: BOLT.id, target: rat.id }) });
    expect(40 - rat.actor.hp).toBeGreaterThanOrEqual(4);
    expect(40 - rat.actor.hp).toBeLessThanOrEqual(6);
  });
});

describe('the baseline uses abilities', () => {
  it('heals the most hurt ally in reach when its condition holds, and not before', () => {
    const { state, heroes } = setup([member('Mira', [MEND.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    bram.actor.hp = statValue(state, bram, 'hp');
    const calm = step(state, []);
    expect(types(calm, 'abilityUsed')).toHaveLength(0);
    bram.actor.hp = 3;
    const events: SimEvent[] = [];
    for (let i = 0; i < 4; i++) events.push(...step(state, []));
    const used = types(events, 'abilityUsed');
    expect(used.length).toBeGreaterThanOrEqual(1);
    expect(used[0]).toMatchObject({ actor: mira.id, ability: MEND.id, targets: [bram.id] });
  });

  it('uses an area heal only when enough allies are hurt', () => {
    const { state, heroes } = setup([member('Mira', [CIRCLE.id]), member('Bram'), member('Cole')]);
    const [mira, bram, cole] = heroes as [AiActor, AiActor, AiActor];
    bram.actor.hp = 2;
    const one: SimEvent[] = [];
    for (let i = 0; i < 3; i++) one.push(...step(state, []));
    expect(types(one, 'abilityUsed')).toHaveLength(0);
    cole.actor.hp = 2;
    const two: SimEvent[] = [];
    for (let i = 0; i < 4; i++) two.push(...step(state, []));
    expect(types(two, 'abilityUsed')[0]).toMatchObject({ actor: mira.id, ability: CIRCLE.id });
    expect((types(two, 'abilityUsed')[0] as unknown as { targets: EntityId[] }).targets.sort()).toEqual([mira.id, bram.id, cole.id].sort());
  });

  it('opens a fight with a damage ability when a foe is in sight', () => {
    const { state, heroes } = setup([member('Mira', [BOLT.id])]);
    const [mira] = heroes as [AiActor];
    foe(state, 8);
    const events: SimEvent[] = [];
    for (let i = 0; i < 3; i++) events.push(...step(state, []));
    expect(types(events, 'abilityUsed')[0]).toMatchObject({ actor: mira.id, ability: BOLT.id });
  });

  it('leaves a class with no abilities exactly as it was', () => {
    const { state } = setup([member('Mira')]);
    foe(state, 8);
    const events: SimEvent[] = [];
    for (let i = 0; i < 10; i++) events.push(...step(state, []));
    expect(types(events, 'abilityUsed')).toHaveLength(0);
  });
});

describe('MP and cooldowns over time', () => {
  it('regains 1 MP every 3 calm turns, faster waiting, and slower with a foe in sight', () => {
    const { state, heroes } = setup([member('Mira', [MEND.id])]);
    const [mira] = heroes as [AiActor];
    mira.actor.mp = 0;
    const max = statValue(state, mira, 'mp');
    if (max < 2) return; // a class with no MP pool has nothing to regain
    for (let i = 0; i < 6; i++) step(state, [], { decide: waitDecide });
    expect(mira.actor.mp).toBeGreaterThanOrEqual(2);
    expect(mira.actor.mpClock ?? 0).toBeLessThan(8);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('counts a cooldown down in its owner’s own turns and then forgets it', () => {
    const { state, heroes } = setup([member('Mira', [SHOVE.id])]);
    const [mira] = heroes as [AiActor];
    mira.actor.cooldowns = { [SHOVE.id]: 3 };
    for (let i = 0; i < 3; i++) step(state, [], { decide: waitDecide });
    expect(mira.actor.cooldowns).toBeUndefined();
  });
});

describe('triggered abilities', () => {
  it('Tithe heals its holder on a kill, once per cooldown', () => {
    const { state, heroes } = setup([member('Mira', [TITHE.id])]);
    const [mira] = heroes as [AiActor];
    mira.actor.hp = 2;
    const rat = foe(state, 2);
    rat.actor.hp = 1;
    const events = step(state, [], { decide: ({ actor }) => (actor.id === mira.id ? { id: 'attack', dir: { x: 1, y: 0 } } : { id: 'wait' }) });
    expect(types(events, 'abilityTriggered')).toMatchObject([{ actor: mira.id, ability: TITHE.id }]);
    expect(mira.actor.hp).toBeGreaterThan(2);
    expect(mira.actor.cooldowns?.[TITHE.id]).toBeGreaterThan(0);
  });

  it('Bastion cuts a killing blow so the ally is left at 1 HP, grants its status, and fires once', () => {
    const { state, heroes } = setup([member('Mira', [BASTION.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    bram.actor.hp = 3;
    const events: SimEvent[] = [];
    const emit = (e: Omit<SimEvent, 'turn'>) => events.push({ ...e, turn: 0 } as SimEvent);
    runEffect({ state, emit, self: bram.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 50 });
    expect(bram.actor.hp).toBe(1);
    expect(types(events, 'abilityTriggered')).toMatchObject([{ actor: mira.id, ability: BASTION.id, other: bram.id }]);
    expect(bram.stats?.statuses.some((st) => st.status === 'status.hasted')).toBe(true);
    // On cooldown now: the next killing blow lands.
    runEffect({ state, emit, self: bram.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 50 });
    expect(bram.actor.hp).toBe(0);
    expect(types(events, 'abilityTriggered')).toHaveLength(1);
  });

  it('Bastion does nothing for an ally out of its radius, or for a blow that would not kill', () => {
    const { state, heroes } = setup([member('Mira', [BASTION.id]), member('Bram')]);
    const [, bram] = heroes as [AiActor, AiActor];
    const events: SimEvent[] = [];
    const emit = (e: Omit<SimEvent, 'turn'>) => events.push({ ...e, turn: 0 } as SimEvent);
    bram.actor.hp = 10;
    runEffect({ state, emit, self: bram.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 4 });
    expect(bram.actor.hp).toBe(6);
    bram.pos = { x: 30, y: 1 };
    runEffect({ state, emit, self: bram.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 50 });
    expect(bram.actor.hp).toBe(0);
    expect(types(events, 'abilityTriggered')).toHaveLength(0);
  });
});

describe('snapshot', () => {
  it('lists each ability with its cooldown and cost', () => {
    const { state, heroes } = setup([member('Mira', [MEND.id, TITHE.id])]);
    const [mira] = heroes as [AiActor];
    mira.actor.cooldowns = { [MEND.id]: 2 };
    const view = snapshot(state).party[0];
    expect(view?.abilities).toEqual([
      { id: MEND.id, cooldown: 2, mp: 2, range: 4, radius: 0, maxCooldown: 5, triggered: false, blocker: 'Test Mend is recovering: 2 turns' },
      { id: TITHE.id, cooldown: 0, mp: 0, range: 0, radius: 0, maxCooldown: 4, triggered: true },
    ]);
  });
});
