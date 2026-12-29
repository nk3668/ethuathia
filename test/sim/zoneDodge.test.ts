/**
 * ETH-323: an adventurer that keeps stepping out of a damage-free harmful zone (a Thurifer's censer smoke) and walking back
 * in stops dodging it, and goes for the foe that laid it. The chase is bounded and polite (it never overrides a fight in reach,
 * a distance-keeping Range pick, a Healer or Scout, or a party heading out).
 */
import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  chooseRule,
  createGroundZone,
  createRun,
  deserialize,
  getEntity,
  moveEntity,
  noteHuntChoice,
  noteZoneChoice,
  perceiveParty,
  removeEntity,
  serialize,
  spawnMonster,
  step,
  zoneStatusOnly,
  ZONE_DODGE_LEAVES,
  ZONE_DODGE_WINDOW,
  ZONE_HUNT_MEMORY,
  ZONE_HUNT_TURNS,
} from '../../src/sim';
import type { ActorEntity, AiActor, AiCtx, EntityId, RunState, SimEvent, SimEventBody } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

/** A one-tile corridor with the stairs at the far end and a sealed pocket (row 3) where a harmless owner can hide. */
const CORRIDOR = [
  '##########################',
  '#@......................>#',
  '##########################',
  '#...######################',
  '##########################',
];

const HERO = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const SMOKE = [{ kind: 'applyStatus', status: 'status.queasy', turns: 3 }] as const;

function setup(seed = 11, party: readonly Record<string, unknown>[] = [HERO]) {
  const state = createRun({ party: party as never, depth: 1, floorTexts: [CORRIDOR], monsters: false }, seed);
  perceiveParty(state);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  return { state, hero };
}

function lay(state: RunState, hero: ActorEntity, owner: EntityId, x: number, effects: readonly unknown[] = SMOKE): void {
  createGroundZone(
    state,
    {
      floor: hero.floor,
      pos: { x, y: 1 },
      radius: 1,
      turns: 5,
      name: 'Censer smoke',
      source: 'ability.test_censer',
      faction: 'monster',
      owner,
      affects: 'foes',
      effects: effects as never,
    },
    () => undefined,
  );
}

function ctxOf(state: RunState, hero: ActorEntity): AiCtx {
  return { state, actor: hero as AiActor };
}

/** The adventurer has already stopped dodging mild zones (as after three step-outs). */
function tolerate(state: RunState, hero: ActorEntity): void {
  (hero as AiActor).ai.memory.zoneDodge = { floor: hero.floor, leaves: 0, since: state.turn, tolerate: { until: state.turn + 40 } };
}

describe('ETH-323 harmless zones and their owners', () => {
  it('stops stepping out of a re-laid smoke after three tries instead of flip-flopping (owner out of sight)', () => {
    const { state, hero } = setup();
    const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 3 }) as ActorEntity;
    const events: SimEvent[] = [];
    for (let i = 0; i < 60; i++) {
      if (state.turn % 6 === 0) lay(state, hero, owner.id, 5);
      events.push(...step(state, []));
    }
    // One notice says it stops dodging; it is not a stuck event, and stuck detection never has to step in.
    const notices = events.filter((e) => e.type === 'zoneTolerated');
    expect(notices.map((e) => (e.type === 'zoneTolerated' ? e.detail.slice(0, 20) : ''))).toEqual(['Stepped out of Cense']);
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
    expect(hero.pos.x).toBeGreaterThan(7);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('goes for the foe that laid the smoke after it stops dodging it, and closes in on it', () => {
    const { state, hero } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', hero.floor, { x: 11, y: 1 }) as ActorEntity;
    let closest = 99;
    const events: SimEvent[] = [];
    for (let i = 0; i < 80; i++) {
      if (i === 8) lay(state, hero, thurifer.id, hero.pos.x + 1);
      events.push(...step(state, []));
      closest = Math.min(closest, Math.abs(thurifer.pos.x - hero.pos.x));
    }
    const hunted = events.findIndex((e) => e.type === 'ruleFired' && e.action === 'act.hunt_zone_owner');
    const said = events.findIndex((e) => e.type === 'zoneTolerated');
    expect(said).toBeGreaterThanOrEqual(0);
    expect(hunted).toBeGreaterThan(said);
    expect(closest).toBeLessThanOrEqual(1);
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
  });

  it('does not hunt before tolerance starts, and stops when the owner is gone', () => {
    const { state, hero } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', hero.floor, { x: 6, y: 1 }) as ActorEntity;
    lay(state, hero, thurifer.id, hero.pos.x);
    expect(chooseRule(ctxOf(state, hero))?.action).toBe('act.leave_zone');
    tolerate(state, hero);
    const choice = chooseRule(ctxOf(state, hero));
    expect(choice?.action).toBe('act.hunt_zone_owner');
    expect(choice?.detail).toContain('its smoke');
    removeEntity(state, thurifer.id);
    expect(chooseRule(ctxOf(state, hero))?.action).not.toBe('act.hunt_zone_owner');
  });

  it('ends the chase when the zone is gone or tolerance ends', () => {
    const { state, hero } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', hero.floor, { x: 6, y: 1 }) as ActorEntity;
    lay(state, hero, thurifer.id, hero.pos.x);
    tolerate(state, hero);
    expect(chooseRule(ctxOf(state, hero))?.action).toBe('act.hunt_zone_owner');
    state.domains.combat.zones = undefined;
    expect(chooseRule(ctxOf(state, hero))?.action).not.toBe('act.hunt_zone_owner');
    lay(state, hero, thurifer.id, hero.pos.x);
    state.turn += 41;
    lay(state, hero, thurifer.id, hero.pos.x);
    expect(chooseRule(ctxOf(state, hero))?.action).toBe('act.leave_zone');
  });

  it.each([
    ['a Back line adventurer', { range: 'tactic.back_line' }],
    ['a Keep away adventurer', { range: 'tactic.keep_away' }],
    ['a Healer', { role: 'tactic.healer' }],
    ['a Scout', { role: 'tactic.scout' }],
  ])('%s tolerates the smoke but does not chase its owner', (_name, tactics) => {
    const { state, hero } = setup(11, [{ ...HERO, tactics }]);
    const thurifer = spawnMonster(state, 'monster.thurifer', hero.floor, { x: 6, y: 1 }) as ActorEntity;
    lay(state, hero, thurifer.id, hero.pos.x);
    tolerate(state, hero);
    if (hero.inventory === undefined) throw new Error('hero has no inventory');
    hero.inventory.items.push({ def: 'item.hobbling_tar', qty: 1 }, { def: 'item.quickstep_tonic', qty: 1 });
    expect(chooseRule(ctxOf(state, hero))?.action).not.toBe('act.hunt_zone_owner');
    expect(chooseRule(ctxOf(state, hero))?.action).not.toBe('act.leave_zone');
  });

  it('does not chase while the party is heading out (Fall back)', () => {
    const { state, hero } = setup(11, [{ ...HERO, tactics: { role: 'tactic.tank' } }]);
    if (hero.inventory === undefined) throw new Error('hero has no inventory');
    hero.inventory.items.push({ def: 'item.hobbling_tar', qty: 1 }, { def: 'item.quickstep_tonic', qty: 1 });
    const thurifer = spawnMonster(state, 'monster.thurifer', hero.floor, { x: 6, y: 1 }) as ActorEntity;
    lay(state, hero, thurifer.id, hero.pos.x);
    tolerate(state, hero);
    expect(chooseRule(ctxOf(state, hero))?.action).toBe('act.hunt_zone_owner');
    state.domains.run.leaving = { turn: state.turn, reason: 'ordered', by: hero.id, announced: true };
    expect(chooseRule(ctxOf(state, hero))?.action).not.toBe('act.hunt_zone_owner');
  });

  it('strikes a foe in reach before going for the owner', () => {
    const { state, hero } = setup(11, [{ ...HERO, tactics: { role: 'tactic.tank' } }]);
    if (hero.inventory === undefined) throw new Error('hero has no inventory');
    hero.inventory.items.push({ def: 'item.quickstep_tonic', qty: 1 });
    const thurifer = spawnMonster(state, 'monster.thurifer', hero.floor, { x: 8, y: 1 }) as ActorEntity;
    const rat = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: hero.pos.x + 1, y: 1 }) as ActorEntity;
    lay(state, hero, thurifer.id, hero.pos.x);
    tolerate(state, hero);
    const choice = chooseRule(ctxOf(state, hero));
    expect(choice?.action).toBe('act.attack_adjacent');
    expect(choice?.request).toMatchObject({ id: 'attack', dir: { x: rat.pos.x - hero.pos.x, y: 0 } });
  });

  it('keeps dodging a zone that does damage, however often it steps out, and the memory stays valid', () => {
    const { state, hero } = setup();
    const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 3 }) as ActorEntity;
    for (let i = 0; i < ZONE_DODGE_LEAVES + 3; i++) {
      state.domains.combat.zones = undefined;
      lay(state, hero, owner.id, hero.pos.x, [{ kind: 'damage', amount: 2 }]);
      const choice = chooseRule(ctxOf(state, hero));
      expect(choice?.action).toBe('act.leave_zone');
      noteZoneChoice(ctxOf(state, hero), 'act.leave_zone', (choice as NonNullable<typeof choice>).rule, () => undefined);
      state.turn += 1;
      expect(checkInvariants(state)).toEqual([]);
    }
    expect((hero as AiActor).ai.memory.zoneDodge?.tolerate).toBeUndefined();
    expect((hero as AiActor).ai.memory.zoneDodge?.leaves).toBe(ZONE_DODGE_LEAVES);
    // A zone with smoke and damage together is no more tolerable.
    state.domains.combat.zones = undefined;
    lay(state, hero, owner.id, hero.pos.x, [...SMOKE, { kind: 'damage', amount: 1 }]);
    const mixed = chooseRule(ctxOf(state, hero));
    noteZoneChoice(ctxOf(state, hero), 'act.leave_zone', (mixed as NonNullable<typeof mixed>).rule, () => undefined);
    expect((hero as AiActor).ai.memory.zoneDodge?.tolerate).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('counts step-outs afresh after 24 quiet turns and on another floor', () => {
    const { state, hero } = setup();
    const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 3 }) as ActorEntity;
    lay(state, hero, owner.id, hero.pos.x);
    const ctx = ctxOf(state, hero);
    const rule = (chooseRule(ctx) as NonNullable<ReturnType<typeof chooseRule>>).rule;
    const leave = () => noteZoneChoice(ctx, 'act.leave_zone', rule, () => undefined);
    leave();
    state.turn += 2;
    leave();
    expect((hero as AiActor).ai.memory.zoneDodge?.leaves).toBe(2);
    state.turn += ZONE_DODGE_WINDOW + 1;
    leave();
    expect((hero as AiActor).ai.memory.zoneDodge?.leaves).toBe(1);
    (hero as AiActor).ai.memory.zoneDodge = { floor: 'd9' as never, leaves: 2, since: state.turn };
    leave();
    expect((hero as AiActor).ai.memory.zoneDodge).toMatchObject({ floor: hero.floor, leaves: 1 });
    expect((hero as AiActor).ai.memory.zoneDodge?.tolerate).toBeUndefined();
  });

  it('gives up chasing after 30 decisions, waits included, says so once, and a blow resets the count', () => {
    const { state, hero } = setup();
    const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 6, y: 1 }) as ActorEntity;
    lay(state, hero, owner.id, hero.pos.x);
    tolerate(state, hero);
    const ctx = ctxOf(state, hero);
    const first = chooseRule(ctx) as NonNullable<ReturnType<typeof chooseRule>>;
    expect(first.action).toBe('act.hunt_zone_owner');
    const said: SimEventBody[] = [];
    const hunt = (id: string) => noteHuntChoice(ctx, 'act.hunt_zone_owner', id, first.rule, (e) => said.push(e));
    for (let i = 0; i < ZONE_HUNT_TURNS - 1; i++) hunt('wait');
    noteHuntChoice(ctx, 'act.attack_adjacent', 'attack', first.rule, (e) => said.push(e));
    expect((hero as AiActor).ai.memory.zoneDodge?.hunt).toBeUndefined();
    for (let i = 0; i < ZONE_HUNT_TURNS + 3; i++) {
      state.turn += 1;
      hunt(i % 2 === 0 ? 'wait' : 'move');
    }
    expect(said.filter((e) => e.type === 'stuck')).toHaveLength(1);
    const memory = (hero as AiActor).ai.memory;
    expect(memory.zoneDodge?.huntOff).toBeGreaterThan(state.turn);
    expect(memory.zoneDodge?.huntOff).toBeLessThanOrEqual(state.turn + ZONE_HUNT_MEMORY);
    expect(chooseRule(ctx)?.action).not.toBe('act.hunt_zone_owner');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('counts the turns held up behind a fighting ally in the corridor toward the give-up (engine level)', () => {
    const { state, hero } = setup(11, [{ ...HERO, tactics: { role: 'tactic.damage' } }, { ...HERO, name: 'Cato' }]);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    moveEntity(state, ally.id, hero.floor, { x: hero.pos.x + 1, y: 1 });
    const owner = spawnMonster(state, 'monster.thurifer', hero.floor, { x: 6, y: 1 });
    const rat = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: hero.pos.x + 2, y: 1 }) as ActorEntity;
    if (rat.stats === undefined) throw new Error('rat has no stats');
    rat.stats.base.hp = 100;
    rat.actor.hp = 100;
    tolerate(state, hero);
    tolerate(state, ally);
    lay(state, hero, owner.id, hero.pos.x);
    hero.inventory = { items: [{ def: 'item.hobbling_tar', qty: 1 }, { def: 'item.quickstep_tonic', qty: 1 }] };
    perceiveParty(state);
    expect(ally.id).not.toBe(hero.id);
    // The ally has already chosen to strike the rat. Its fighting intent prevents a swap.
    const strike = chooseRule(ctxOf(state, ally));
    if (strike === null) throw new Error('ally made no decision');
    expect(strike.action).toBe('act.attack_adjacent');
    (ally as AiActor).ai.memory.intent = { action: strike.action, rule: strike.rule, detail: strike.detail, goal: { ...rat.pos } };
    expect(chooseRule(ctxOf(state, hero))?.request.id).toBe('wait');
    let heldUp = 0;
    let counted = 0;
    // The one in front has a fight in reach while the other is trying to go for the owner.
    for (let i = 0; i < 5; i++) {
      for (const e of step(state, [])) {
        if (e.type === 'ruleFired' && e.action === 'act.hunt_zone_owner' && e.detail.includes('holding behind')) {
          heldUp++;
          expect(hero.inventory?.items.map((i) => i.def)).toEqual(['item.hobbling_tar', 'item.quickstep_tonic']);
          const who = getEntity(state, e.actor) as AiActor;
          if ((who.ai.memory.zoneDodge?.hunt ?? 0) > 0) counted++;
        }
      }
    }
    expect(rat.pos.x).toBeGreaterThan(0);
    expect(heldUp).toBeGreaterThan(0);
    expect(counted).toBe(heldUp);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('only tolerates zones that hold nothing but mild statuses', () => {
    expect(zoneStatusOnly({ effects: SMOKE as never })).toBe(true);
    expect(zoneStatusOnly({ effects: [{ kind: 'applyStatus', status: 'status.dazzled', turns: 3 }] as never })).toBe(true);
    expect(zoneStatusOnly({ effects: [{ kind: 'damage', amount: 1 }] as never })).toBe(false);
    expect(zoneStatusOnly({ effects: [] })).toBe(false);
    for (const status of ['status.poisoned', 'status.stunned', 'status.burning', 'status.bleeding', 'status.rooted', 'status.feared', 'status.taunted', 'status.silenced']) {
      expect(zoneStatusOnly({ effects: [{ kind: 'applyStatus', status, turns: 3 }] as never }), status).toBe(false);
    }
  });

  it('round-trips the dodge and hunt memory through a save', () => {
    const { state, hero } = setup();
    (hero as AiActor).ai.memory.zoneDodge = { floor: hero.floor, leaves: 2, since: 0, tolerate: { until: 30 }, hunt: 4, huntOff: 90 };
    expect(checkInvariants(state)).toEqual([]);
    const back = deserialize(serialize(state));
    expect((getEntity(back, hero.id) as AiActor).ai.memory.zoneDodge).toEqual((hero as AiActor).ai.memory.zoneDodge);
  });
});
