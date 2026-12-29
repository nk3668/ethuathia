/**
 * ETH-199 mechanics: Ward in combat, Guarded blow interception, Rooted movement blocks,
 * Silenced power blocks, and Taunted / Feared monster AI (with post-control immunities and
 * serialize round-trip invariants) on hand-built maps with fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { defineBundle } from '../../src/content';
import {
  addToInventory,
  applyStatus,
  attachBundle,
  bumpTarget,
  checkInvariants,
  chooseRule,
  createRun,
  deserialize,
  distance,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  performAction,
  removeStatus,
  serialize,
  spawnMonster,
  step,
  validateAction,
  waitDecide,
} from '../../src/sim';
import type { ActionRequest, ActorEntity, AdventurerConfig, AiActor, EntityId, RunState, SimEvent, SimEventBody } from '../../src/sim';
import { statValue } from '../../src/sim/stats/getStat';

const WALL = '############';
const ROOM = [WALL, '#@.........#', '#..........#', '#..........#', '#.........>#', WALL];
const TWO_HERO_ROOM = [WALL, '#@@........#', '#..........#', '#.<.......>#', WALL];

const VANGUARD: AdventurerConfig = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const LOREKEEPER: AdventurerConfig = { name: 'Mira', classId: 'class.lorekeeper', raceId: 'race.human' };
const OUTRIDER: AdventurerConfig = { name: 'Sera', classId: 'class.outrider', raceId: 'race.human' };

const WARD_THORNS = defineBundle({
  id: 'bundle.test_ward_thorns',
  name: 'Test ward thorns',
  description: 'Reflects 1 damage when struck.',
  tags: [],
  bundle: { triggers: [{ on: 'trigger.struck', effects: [{ kind: 'damage', amount: 1, to: 'other' }] }] },
});

function setup(party: AdventurerConfig[] = [VANGUARD], floorText = ROOM, seed = 1): { state: RunState; actors: AiActor[] } {
  const state = createRun({ party, floorText, depth: 2, monsters: false }, seed);
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const actors = state.party.map((id) => getEntity(state, id as EntityId) as AiActor);
  return { state, actors };
}

const monster = (state: RunState, def: string, x: number, y: number): AiActor =>
  spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const has = (e: ActorEntity, status: string) => e.stats?.statuses.some((s) => s.status === status) === true;

/** Swings until an `attacked` event lands (since hit chance caps at 95%), returning the last swing's events. */
function hitTarget(
  state: RunState,
  attacker: AiActor,
  req: ActionRequest,
  emit: (e: SimEventBody) => void,
  events: SimEventBody[],
  assertEachSwing?: () => void,
): void {
  for (let i = 0; i < 15; i++) {
    events.length = 0;
    performAction(state, attacker, req, emit);
    assertEachSwing?.();
    if (events.some((e) => e.type === 'attacked')) return;
  }
  throw new Error('Expected attack to land within 15 swings');
}

describe('Ward in combat (ETH-199)', () => {
  it('absorbs strike damage partially and fully, emitting shieldAbsorbed and shattering at 0', () => {
    const { state, actors } = setup([VANGUARD], ROOM, 42);
    const [hero] = actors as [AiActor];
    // Give the monster high accuracy and enough damage to break a small Ward on hit.
    const brute = monster(state, 'monster.cavern_brute', 2, 1);
    if (brute.stats !== undefined) brute.stats.base.accuracy = 30;
    if (hero.stats !== undefined) hero.stats.base.armor = 0;
    Reflect.deleteProperty(hero, 'inventory'); // no kit armor: the Vanguard wears a jerkin and a shield (ETH-211)
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);

    // Large Ward: absorbs the whole hit (0 HP lost).
    applyStatus(state, hero, 'status.warded', 8, emit, 1, false, undefined, 25);
    const hpBefore = hero.actor.hp;
    hitTarget(state, brute, { id: 'attack', dir: { x: -1, y: 0 } }, emit, events);
    expect(hero.actor.hp).toBe(hpBefore);
    const fullAbsorb = events.find((e) => e.type === 'shieldAbsorbed');
    const fullAttack = events.find((e) => e.type === 'attacked');
    expect(fullAbsorb).toMatchObject({ actor: hero.id, status: 'status.warded', source: brute.def });
    expect(fullAttack).toMatchObject({ target: hero.id, damage: 0, hp: hpBefore });
    expect(has(hero, 'status.warded')).toBe(true);

    // Tiny Ward: absorbs 2 and shatters, remainder drops HP.
    removeStatus(state, hero, 'status.warded', emit);
    applyStatus(state, hero, 'status.warded', 8, emit, 1, false, undefined, 2);
    hitTarget(state, brute, { id: 'attack', dir: { x: -1, y: 0 } }, emit, events);
    const shatter = events.find((e) => e.type === 'shieldAbsorbed');
    const partialAttack = events.find((e) => e.type === 'attacked');
    expect(shatter).toEqual({ type: 'shieldAbsorbed', actor: hero.id, status: 'status.warded', amount: 2, remaining: 0, source: brute.def });
    expect((partialAttack as Extract<SimEventBody, { type: 'attacked' }>).damage).toBeGreaterThan(0);
    expect(hero.actor.hp).toBeLessThan(hpBefore);
    expect(has(hero, 'status.warded')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('skips hit and struck triggers when Ward absorbs the whole blow, and fires both on partial absorb', () => {
    const { state, actors } = setup([VANGUARD], ROOM, 43);
    const [hero] = actors as [AiActor];
    const stalker = monster(state, 'monster.fetid_stalker', 2, 1);
    if (stalker.stats !== undefined) {
      stalker.stats.base.accuracy = 30;
      stalker.stats.base.damage = 5;
    }
    if (hero.stats !== undefined) hero.stats.base.armor = 0;
    attachBundle(state, hero, WARD_THORNS.id);
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);

    // Full absorb: neither the stalker's venomous trigger.hit nor the hero's trigger.struck fires.
    applyStatus(state, hero, 'status.warded', 8, emit, 1, false, undefined, 25);
    const heroHpBefore = hero.actor.hp;
    const stalkerHpBefore = stalker.actor.hp;
    hitTarget(state, stalker, { id: 'attack', dir: { x: -1, y: 0 } }, emit, events);
    expect(hero.actor.hp).toBe(heroHpBefore);
    expect(events.find((e) => e.type === 'attacked')).toMatchObject({ target: hero.id, damage: 0 });
    expect(events.some((e) => e.type === 'shieldAbsorbed')).toBe(true);
    expect(has(hero, 'status.poisoned')).toBe(false);
    expect(events.some((e) => e.type === 'statusApplied' && e.status === 'status.poisoned')).toBe(false);
    expect(stalker.actor.hp).toBe(stalkerHpBefore);
    expect(events.some((e) => e.type === 'damaged' && e.actor === stalker.id)).toBe(false);

    // Partial absorb: Ward shatters, remainder drops HP, and both triggers fire.
    removeStatus(state, hero, 'status.warded', emit);
    applyStatus(state, hero, 'status.warded', 8, emit, 1, false, undefined, 2);
    hitTarget(state, stalker, { id: 'attack', dir: { x: -1, y: 0 } }, emit, events);
    expect(events.find((e) => e.type === 'shieldAbsorbed')).toMatchObject({ amount: 2, remaining: 0 });
    expect((events.find((e) => e.type === 'attacked') as Extract<SimEventBody, { type: 'attacked' }>).damage).toBeGreaterThan(0);
    expect(hero.actor.hp).toBeLessThan(heroHpBefore);
    expect(has(hero, 'status.warded')).toBe(false);
    expect(has(hero, 'status.poisoned')).toBe(true);
    expect(stalker.actor.hp).toBe(stalkerHpBefore - 1);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('Guarded blow redirection (ETH-199)', () => {
  it('redirects adjacent melee and ranged bolts to the guard, emitting guarded', () => {
    const { state, actors } = setup([VANGUARD, LOREKEEPER], TWO_HERO_ROOM, 7);
    const [guard, ward] = actors as [AiActor, AiActor];
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);

    applyStatus(state, ward, 'status.guarded', 4, emit, 1, false, guard);
    const brute = monster(state, 'monster.cavern_brute', 3, 1); // adjacent to Lorekeeper (2,1), not to Vanguard (1,1)
    if (brute.stats !== undefined) brute.stats.base.accuracy = 30;
    const wardHp = ward.actor.hp;
    const guardHp = guard.actor.hp;

    hitTarget(state, brute, { id: 'attack', dir: { x: -1, y: 0 } }, emit, events);
    expect(events.some((e) => e.type === 'guarded' && e.actor === guard.id && e.protected === ward.id && e.attacker === brute.id)).toBe(true);
    expect(events.some((e) => e.type === 'attacked' && e.target === guard.id)).toBe(true);
    expect(ward.actor.hp).toBe(wardHp);
    expect(guard.actor.hp).toBeLessThan(guardHp);

    // Ranged bolt aimed at ward also redirects to guard.
    const toad = monster(state, 'monster.mire_toad', 5, 1);
    if (toad.stats !== undefined) toad.stats.base.accuracy = 30;
    const guardHpBeforeBolt = guard.actor.hp;
    hitTarget(state, toad, { id: 'cast', ability: 'ability.m_bog_slime', target: ward.id }, emit, events);
    expect(events.some((e) => e.type === 'guarded' && e.actor === guard.id && e.protected === ward.id && e.attacker === toad.id)).toBe(true);
    expect(ward.actor.hp).toBe(wardHp);
    expect(guard.actor.hp).toBeLessThan(guardHpBeforeBolt);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('never redirects when the guard is out of reach, dead, stunned, the attacker, or chained', () => {
    const { state, actors } = setup([VANGUARD, LOREKEEPER, OUTRIDER], TWO_HERO_ROOM, 11);
    const [bram, mira, sera] = actors as [AiActor, AiActor, AiActor];
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);
    const noGuard = () => expect(events.some((e) => e.type === 'guarded')).toBe(false);

    // Move Sera next to Mira; Bram moves away (>1 tile from Mira).
    moveEntity(state, sera.id, 'd1', { x: 3, y: 1 });
    moveEntity(state, bram.id, 'd1', { x: 1, y: 3 });

    const brute = monster(state, 'monster.cavern_brute', 2, 2);
    if (brute.stats !== undefined) brute.stats.base.accuracy = 30;

    // 1. Out of range: Bram > 1 tile from Mira.
    applyStatus(state, mira, 'status.guarded', 4, emit, 1, false, bram);
    hitTarget(state, brute, { id: 'attack', dir: { x: 0, y: -1 } }, emit, events, noGuard);
    expect(events.some((e) => e.type === 'attacked' && e.target === mira.id)).toBe(true);

    // 2. Stunned guard does not intercept.
    mira.actor.hp = statValue(state, mira, 'hp');
    moveEntity(state, bram.id, 'd1', { x: 1, y: 1 });
    applyStatus(state, bram, 'status.stunned', 2, emit, 1, false);
    hitTarget(state, brute, { id: 'attack', dir: { x: 0, y: -1 } }, emit, events, noGuard);
    removeStatus(state, bram, 'status.stunned', emit);

    // 3. Dead guard does not intercept.
    mira.actor.hp = statValue(state, mira, 'hp');
    bram.actor.hp = 0;
    hitTarget(state, brute, { id: 'attack', dir: { x: 0, y: -1 } }, emit, events, noGuard);
    bram.actor.hp = statValue(state, bram, 'hp');

    // 4. Guard is the attacker (no self-redirect).
    const rat = monster(state, 'monster.gloam_rat', 1, 2);
    if (bram.stats !== undefined) bram.stats.base.accuracy = 30;
    applyStatus(state, rat, 'status.guarded', 4, emit, 1, false, bram);
    // Bram attacks rat directly: guardId === bram.id, must not redirect to Bram.
    hitTarget(state, bram, { id: 'attack', dir: { x: 0, y: 1 } }, emit, events, noGuard);
    expect(events.some((e) => e.type === 'attacked' && e.target === rat.id)).toBe(true);

    // 5. No chaining: Sera guards Mira, Bram guards Sera -> blow aimed at Mira lands on Sera once, not Bram.
    mira.actor.hp = statValue(state, mira, 'hp');
    applyStatus(state, mira, 'status.guarded', 4, emit, 1, false, sera);
    applyStatus(state, sera, 'status.guarded', 4, emit, 1, false, bram);
    hitTarget(state, brute, { id: 'attack', dir: { x: 0, y: -1 } }, emit, events);
    expect(events.filter((e) => e.type === 'guarded')).toHaveLength(1);
    expect(events.find((e) => e.type === 'guarded')).toMatchObject({ actor: sera.id, protected: mira.id });
    expect(events.some((e) => e.type === 'attacked' && e.target === sera.id)).toBe(true);
  });
});

describe('Rooted and Sure-footed (ETH-199)', () => {
  it('blocks move, swap, flee and stairs while allowing attack, door, use and throw, then leaves Sure-footed', () => {
    const { state, actors } = setup([VANGUARD, LOREKEEPER], TWO_HERO_ROOM, 3);
    const [hero, ally] = actors as [AiActor, AiActor];
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);

    // Place hero on stairs up (2,3) and ally adjacent at (3,3), plus monster adjacent at (2,2).
    moveEntity(state, hero.id, 'd1', { x: 2, y: 3 });
    moveEntity(state, ally.id, 'd1', { x: 3, y: 3 });
    const rat = monster(state, 'monster.gloam_rat', 2, 2);
    addToInventory(hero, { def: 'item.mending_draught', qty: 1 });
    addToInventory(hero, { def: 'item.thunderpod', qty: 1 });

    applyStatus(state, hero, 'status.rooted', 2, emit, 1, false);
    expect(validateAction(state, hero, { id: 'move', dir: { x: -1, y: 0 } })).toMatch(/Rooted/);
    expect(validateAction(state, hero, { id: 'flee', dir: { x: -1, y: 0 } })).toMatch(/Rooted/);
    expect(validateAction(state, hero, { id: 'swap', dir: { x: 1, y: 0 } })).toMatch(/Rooted/);
    expect(validateAction(state, ally, { id: 'swap', dir: { x: -1, y: 0 } })).toMatch(/rooted/i);
    expect(validateAction(state, hero, { id: 'stairs', dir: 'up' })).toMatch(/Rooted/);

    // Attack, use, throw and bump-attack remain allowed.
    expect(validateAction(state, hero, { id: 'attack', dir: { x: 0, y: -1 } })).toBeNull();
    expect(bumpTarget({ state, actor: hero }, { x: 0, y: -1 })).toEqual({ id: 'attack', dir: { x: 0, y: -1 } });
    expect(typeof bumpTarget({ state, actor: hero }, { x: -1, y: 0 })).toBe('string');
    expect(validateAction(state, hero, { id: 'use', index: 0 })).toBeNull();
    expect(validateAction(state, hero, { id: 'throw', index: 1, target: rat.id })).toBeNull();

    // Wait 2 turns for Rooted to expire into Sure-footed (6 turns), blocking re-root.
    const stepped: SimEvent[] = [];
    for (let i = 0; i < 3; i++) stepped.push(...step(state, [], { decide: waitDecide }));
    expect(has(hero, 'status.rooted')).toBe(false);
    expect(has(hero, 'status.sure_footed')).toBe(true);
    expect(applyStatus(state, hero, 'status.rooted', 2, emit, 1, false)).toBe(false);
    expect(events.some((e) => e.type === 'statusResisted' && e.status === 'status.rooted' && e.by === 'status.sure_footed')).toBe(true);
    expect(stepped.length).toBeGreaterThan(0);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('Silenced and Clear-voiced (ETH-199)', () => {
  it('blocks monster bolt and aid powers, prevents adventurers rushing silenced casters, and leaves Clear-voiced', () => {
    const { state, actors } = setup([VANGUARD], ROOM, 5);
    const [hero] = actors as [AiActor];
    const toad = monster(state, 'monster.mire_toad', 4, 1);
    const tender = monster(state, 'monster.moss_tender', 5, 2);
    const rat = monster(state, 'monster.gloam_rat', 6, 2);
    rat.actor.hp = 1;

    // Before silence: toad can bolt and hero sees it as in bolt range.
    const bolt = { id: 'cast', ability: 'ability.m_bog_slime' } as const;
    const mend = { id: 'cast', ability: 'ability.m_moss_pack' } as const;
    const croak = { id: 'cast', ability: 'ability.m_moss_croak' } as const;
    expect(validateAction(state, toad, { ...bolt, target: hero.id })).toBeNull();
    expect(validateAction(state, tender, { ...mend, target: rat.id })).toBeNull();
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.rush_caster');
    expect(chooseRule({ state, actor: toad })?.request.id).toBe('cast');

    // Apply Silence: bolt and aid are blocked, toad approaches instead of bolting, hero no longer sees a firing caster.
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);
    applyStatus(state, toad, 'status.silenced', 2, emit, 1, false);
    applyStatus(state, tender, 'status.silenced', 2, emit, 1, false);

    expect(validateAction(state, toad, { ...bolt, target: hero.id })).toMatch(/Silenced/);
    expect(validateAction(state, tender, { ...mend, target: rat.id })).toMatch(/Silenced/);
    expect(validateAction(state, tender, { ...croak, target: rat.id })).toMatch(/Silenced/);
    expect(chooseRule({ state, actor: toad })?.request.id).toBe('move');
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.rush_caster');

    // Expire Silence into Clear-voiced (6 turns), blocking re-silence.
    for (let i = 0; i < 4; i++) step(state, [], { decide: waitDecide });
    expect(has(toad, 'status.silenced')).toBe(false);
    expect(has(toad, 'status.clear_voiced')).toBe(true);
    expect(applyStatus(state, toad, 'status.silenced', 2, emit, 1, false)).toBe(false);
    expect(events.some((e) => e.type === 'statusResisted' && e.status === 'status.silenced' && e.by === 'status.clear_voiced')).toBe(true);
  });
});

describe('Taunted and Wary (ETH-199)', () => {
  it('forces adjacent attack, bolt, or pursuit of the taunter; waits when unreachable; clears on taunter death', () => {
    const { state, actors } = setup([VANGUARD, LOREKEEPER], TWO_HERO_ROOM, 9);
    const [taunter, ally] = actors as [AiActor, AiActor];
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);

    // Hurt ally right next to gnawer (normally weak target), while taunter stands adjacent on the other side.
    moveEntity(state, taunter.id, 'd1', { x: 3, y: 1 });
    moveEntity(state, ally.id, 'd1', { x: 1, y: 1 });
    ally.actor.hp = 1;
    const gnawer = monster(state, 'monster.bone_gnawer', 2, 1);
    applyStatus(state, gnawer, 'status.taunted', 3, emit, 1, false, taunter);

    // Adjacent to both -> attacks taunter at (3,1), not ally at (1,1).
    const c1 = chooseRule({ state, actor: gnawer });
    expect(c1?.rule).toEqual({ set: 'status', index: 1 });
    expect(c1?.request).toEqual({ id: 'attack', dir: { x: 1, y: 0 } });

    // Non-adjacent -> pursues taunter even though ally is right next to it!
    moveEntity(state, taunter.id, 'd1', { x: 6, y: 1 });
    const c2 = chooseRule({ state, actor: gnawer });
    expect(c2?.request).toEqual({ id: 'move', dir: { x: 1, y: 0 } });

    // Rooted while non-adjacent -> waits instead of striking adjacent ally.
    applyStatus(state, gnawer, 'status.rooted', 2, emit, 1, false);
    const c3 = chooseRule({ state, actor: gnawer });
    expect(c3?.request).toEqual({ id: 'wait' });
    removeStatus(state, gnawer, 'status.rooted', emit);

    // Caster bolts taunter at range, unless silenced (then closes in).
    const toad = monster(state, 'monster.mire_toad', 2, 2);
    applyStatus(state, toad, 'status.taunted', 3, emit, 1, false, taunter);
    expect(chooseRule({ state, actor: toad })?.request).toEqual({ id: 'cast', ability: 'ability.m_bog_slime', target: taunter.id });
    applyStatus(state, toad, 'status.silenced', 2, emit, 1, false);
    expect(chooseRule({ state, actor: toad })?.request.id).toBe('move');

    // If taunter dies, monster immediately falls back to normal rules (attacks adjacent ally).
    taunter.actor.hp = 0;
    const c4 = chooseRule({ state, actor: gnawer });
    expect(c4?.rule.set).toBe('own');
    expect(c4?.request).toEqual({ id: 'attack', dir: { x: -1, y: 0 } });

    // Expiry leaves Wary (4 turns) which blocks re-taunt.
    taunter.actor.hp = statValue(state, taunter, 'hp');
    for (let i = 0; i < 4; i++) step(state, [], { decide: waitDecide });
    expect(has(gnawer, 'status.taunted')).toBe(false);
    expect(has(gnawer, 'status.wary')).toBe(true);
    expect(applyStatus(state, gnawer, 'status.taunted', 2, emit, 1, false, taunter)).toBe(false);
  });
});

describe('Feared and Resolved (ETH-199)', () => {
  it('flees from the fear source, takes priority over Taunted, cowers when cornered/rooted, and leaves Resolved', () => {
    const { state, actors } = setup([VANGUARD], ROOM, 13);
    const [hero] = actors as [AiActor];
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);

    const gnawer = monster(state, 'monster.bone_gnawer', 3, 1);
    moveEntity(state, hero.id, 'd1', { x: 2, y: 1 });
    applyStatus(state, gnawer, 'status.taunted', 3, emit, 1, false, hero);
    applyStatus(state, gnawer, 'status.feared', 2, emit, 1, false, hero);

    // Feared beats Taunted and flees away from hero (distance increases).
    const c1 = chooseRule({ state, actor: gnawer });
    expect(c1?.rule).toEqual({ set: 'status', index: 0 });
    expect(c1?.request.id).toBe('flee');
    if (c1?.request.id === 'flee') {
      const nextPos = { x: gnawer.pos.x + c1.request.dir.x, y: gnawer.pos.y + c1.request.dir.y };
      expect(distance(nextPos, hero.pos)).toBeGreaterThan(distance(gnawer.pos, hero.pos));
    }

    // Rooted while feared -> cowers (`wait`) instead of attacking adjacent hero.
    applyStatus(state, gnawer, 'status.rooted', 2, emit, 1, false);
    expect(chooseRule({ state, actor: gnawer })?.request).toEqual({ id: 'wait' });
    removeStatus(state, gnawer, 'status.rooted', emit);

    // Cornered in a 1-wide dead end -> cowers (`wait`).
    const cornered = setup([VANGUARD], ['#####', '#@..#', '#####'], 1);
    const cHero = cornered.actors[0] as AiActor;
    const cFoe = monster(cornered.state, 'monster.bone_gnawer', 2, 1);
    moveEntity(cornered.state, cHero.id, 'd1', { x: 3, y: 1 });
    moveEntity(cornered.state, cFoe.id, 'd1', { x: 1, y: 1 });
    applyStatus(cornered.state, cFoe, 'status.feared', 2, emit, 1, false, cHero);
    expect(chooseRule({ state: cornered.state, actor: cFoe })?.request).toEqual({ id: 'wait' });

    // Expiry leaves Resolved (6 turns) which blocks re-fear.
    for (let i = 0; i < 4; i++) step(state, [], { decide: waitDecide });
    expect(has(gnawer, 'status.feared')).toBe(false);
    expect(has(gnawer, 'status.resolved')).toBe(true);
    expect(applyStatus(state, gnawer, 'status.feared', 2, emit, 1, false, hero)).toBe(false);
  });
});

describe('Serialize round-trip and invariants with ETH-199 statuses', () => {
  it('serializes, deserializes and passes checkInvariants with all new statuses active', () => {
    const { state, actors } = setup([VANGUARD, LOREKEEPER], TWO_HERO_ROOM, 17);
    const [hero, ally] = actors as [AiActor, AiActor];
    const rat = monster(state, 'monster.gloam_rat', 4, 1);
    const noop = () => undefined;

    applyStatus(state, hero, 'status.renewing', 5, noop, 2, false);
    applyStatus(state, hero, 'status.warded', 6, noop, 1, false, hero, 12);
    applyStatus(state, hero, 'status.fortified', 4, noop, 1, false);
    applyStatus(state, hero, 'status.inspired', 4, noop, 1, false);
    applyStatus(state, ally, 'status.guarded', 4, noop, 1, false, hero);
    applyStatus(state, rat, 'status.burning', 3, noop, 1, false, hero);
    applyStatus(state, rat, 'status.bleeding', 3, noop, 1, false, hero);
    applyStatus(state, rat, 'status.taunted', 3, noop, 1, false, hero);
    applyStatus(state, rat, 'status.feared', 2, noop, 1, false, hero);
    applyStatus(state, rat, 'status.rooted', 2, noop, 1, false, hero);
    applyStatus(state, rat, 'status.chilled', 4, noop, 1, false, hero);
    applyStatus(state, rat, 'status.weakened', 4, noop, 1, false, hero);
    applyStatus(state, rat, 'status.exposed', 4, noop, 1, false, hero);
    applyStatus(state, rat, 'status.silenced', 2, noop, 1, false, hero);

    expect(checkInvariants(state)).toEqual([]);
    const restored = deserialize(serialize(state));
    expect(checkInvariants(restored)).toEqual([]);
    const e1 = step(state, [], { decide: waitDecide });
    const e2 = step(restored, [], { decide: waitDecide });
    expect(e2).toEqual(e1);
  });
});

describe('Control avoid resist mode on fixed seed (ETH-199)', () => {
  it('lets high statusResist shrug off 1-turn control statuses whole without triggering immunities, while 0 resist draws no RNG', () => {
    const controlStatuses = [
      ['status.stunned', 'status.steadied'],
      ['status.rooted', 'status.sure_footed'],
      ['status.feared', 'status.resolved'],
      ['status.taunted', 'status.wary'],
      ['status.silenced', 'status.clear_voiced'],
    ] as const;

    for (const [statusId, immunityId] of controlStatuses) {
      let shrugged = false;
      for (let seed = 1; seed <= 10 && !shrugged; seed++) {
        const { state, actors } = setup([VANGUARD], ROOM, seed);
        const [hero] = actors as [AiActor];
        const target = monster(state, 'monster.gloam_rat', 4, 1);
        if (target.stats !== undefined) target.stats.base.statusResist = 75;
        const events: SimEventBody[] = [];
        const ok = applyStatus(state, target, statusId, 1, (e) => events.push(e), 1, true, hero);
        if (!ok) {
          shrugged = true;
          expect(events).toEqual([{ type: 'statusResisted', actor: target.id, actorDef: 'monster.gloam_rat', status: statusId, chance: 75 }]);
          expect(has(target, statusId)).toBe(false);
          expect(has(target, immunityId)).toBe(false);
        }
      }
      expect(shrugged, `${statusId} should shrug off on high statusResist`).toBe(true);

      // 0% statusResist draws nothing from RNG and always lands.
      const zero = setup([VANGUARD], ROOM, 1);
      const [zHero] = zero.actors as [AiActor];
      const rat = monster(zero.state, 'monster.gloam_rat', 3, 1);
      const rngBefore = JSON.stringify(zero.state.rng);
      expect(applyStatus(zero.state, rat, statusId, 1, () => undefined, 1, true, zHero)).toBe(true);
      expect(JSON.stringify(zero.state.rng)).toBe(rngBefore);
    }
  });
});

describe('Ranged shoot through Ward and Guarded (ETH-199 + ETH-208)', () => {
  it('routes ranged shots through Ward absorption (skipping triggers on full absorb) and Guarded redirect', () => {
    const { state, actors } = setup([LOREKEEPER], ROOM, 19);
    const [lore] = actors as [AiActor];
    if (lore.stats !== undefined) lore.stats.base.accuracy = 30;
    const target = monster(state, 'monster.gloam_rat', 4, 1);
    const guard = monster(state, 'monster.cavern_brute', 3, 1);
    target.actor.hp = 20;
    if (target.stats !== undefined) target.stats.base.armor = 0;
    if (guard.stats !== undefined) guard.stats.base.armor = 0;
    attachBundle(state, target, WARD_THORNS.id);
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);

    // Full Ward absorb on a ranged Sling shot skips `trigger.struck` on the target.
    applyStatus(state, target, 'status.warded', 6, emit, 1, false, undefined, 25);
    const loreHp = lore.actor.hp;
    const targetHp = target.actor.hp;
    hitTarget(state, lore, { id: 'shoot', target: target.id }, emit, events);
    expect(events.find((e) => e.type === 'attacked')).toMatchObject({ target: target.id, damage: 0, ranged: true, weapon: 'item.sling' });
    expect(events.some((e) => e.type === 'shieldAbsorbed')).toBe(true);
    expect(target.actor.hp).toBe(targetHp);
    expect(lore.actor.hp).toBe(loreHp);

    // Partial Ward absorb shatters the shield and fires `trigger.struck`.
    removeStatus(state, target, 'status.warded', emit);
    applyStatus(state, target, 'status.warded', 6, emit, 1, false, undefined, 1);
    hitTarget(state, lore, { id: 'shoot', target: target.id }, emit, events);
    expect(has(target, 'status.warded')).toBe(false);
    expect(target.actor.hp).toBeLessThan(targetHp);
    expect(lore.actor.hp).toBe(loreHp - 1);

    // Guarded redirects a ranged shot to the adjacent guard.
    const targetHpBeforeGuard = target.actor.hp;
    const guardHp = guard.actor.hp;
    applyStatus(state, target, 'status.guarded', 4, emit, 1, false, guard);
    hitTarget(state, lore, { id: 'shoot', target: target.id }, emit, events);
    expect(events.some((e) => e.type === 'guarded' && e.actor === guard.id && e.protected === target.id && e.attacker === lore.id)).toBe(true);
    expect(events.some((e) => e.type === 'attacked' && e.target === guard.id && e.ranged === true && e.weapon === 'item.sling')).toBe(true);
    expect(target.actor.hp).toBe(targetHpBeforeGuard);
    expect(guard.actor.hp).toBeLessThan(guardHp);
    expect(checkInvariants(state)).toEqual([]);
  });
});
