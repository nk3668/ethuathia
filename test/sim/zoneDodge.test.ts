/**
 * ETH-323: an adventurer that keeps stepping out of a damage-free harmful zone (a Thurifer's censer smoke) and walking back
 * in stops dodging it, and goes for the foe that laid it. The chase is bounded.
 */
import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  chooseRule,
  createGroundZone,
  createRun,
  deserialize,
  getEntity,
  noteZoneChoice,
  perceiveParty,
  removeEntity,
  serialize,
  spawnMonster,
  step,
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

function setup(seed = 11) {
  const state = createRun({ party: [HERO], depth: 1, floorTexts: [CORRIDOR], monsters: false }, seed);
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

describe('ETH-323 harmless zones and their owners', () => {
  it('stops stepping out of a re-laid smoke after three tries instead of flip-flopping (owner out of sight)', () => {
    const { state, hero } = setup();
    const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 3 }) as ActorEntity;
    const events: SimEvent[] = [];
    for (let i = 0; i < 60; i++) {
      if (state.turn % 6 === 0) lay(state, hero, owner.id, 5);
      events.push(...step(state, []));
    }
    const stuck = events.filter((e) => e.type === 'stuck' && e.action === 'act.leave_zone');
    // One line says it stops dodging; stuck detection never has to drop the rule.
    expect(stuck.map((e) => (e.type === 'stuck' ? e.detail.slice(0, 20) : ''))).toEqual(['Stepped out of Cense']);
    expect(hero.pos.x).toBeGreaterThan(7);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('goes for the foe that laid the smoke, closes in on it, and does not step out first', () => {
    const { state, hero } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', hero.floor, { x: 11, y: 1 }) as ActorEntity;
    let closest = 99;
    const events: SimEvent[] = [];
    for (let i = 0; i < 80; i++) {
      if (i === 8) lay(state, hero, thurifer.id, hero.pos.x + 1);
      events.push(...step(state, []));
      closest = Math.min(closest, Math.abs(thurifer.pos.x - hero.pos.x));
    }
    const hunted = events.filter((e) => e.type === 'ruleFired' && e.action === 'act.hunt_zone_owner');
    expect(hunted.length).toBeGreaterThan(0);
    // It walked up to the owner through the smoke (the owner backs off, but it is reached).
    expect(closest).toBeLessThanOrEqual(1);
    // It stepped out three times first (tolerance), said so once, and only then went for the owner.
    const said = events.filter((e) => e.type === 'stuck' && e.action === 'act.leave_zone');
    expect(said).toHaveLength(1);
    expect(events.findIndex((e) => e.type === 'ruleFired' && e.action === 'act.hunt_zone_owner')).toBeGreaterThan(events.indexOf(said[0] as SimEvent));
  });

  it('does not hunt a zone owner before the adventurer has started tolerating its smoke, nor without a smoke source in sight', () => {
    const { state, hero } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', hero.floor, { x: 6, y: 1 }) as ActorEntity;
    lay(state, hero, thurifer.id, hero.pos.x);
    expect(chooseRule(ctxOf(state, hero))?.action).toBe('act.leave_zone');
    (hero as AiActor).ai.memory.zoneDodge = { floor: hero.floor, leaves: 0, since: state.turn, tolerate: { until: state.turn + 40 } };
    expect(chooseRule(ctxOf(state, hero))?.action).toBe('act.hunt_zone_owner');
    // Owner dead: back to normal behavior (no hunt).
    removeEntity(state, thurifer.id);
    expect(chooseRule(ctxOf(state, hero))?.action).not.toBe('act.hunt_zone_owner');
  });

  it('keeps dodging a zone that does damage and never tolerates it', () => {
    const { state, hero } = setup();
    const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 3 }) as ActorEntity;
    for (let i = 0; i < 3; i++) {
      state.domains.combat.zones = undefined;
      lay(state, hero, owner.id, hero.pos.x, [{ kind: 'damage', amount: 2 }]);
      const choice = chooseRule(ctxOf(state, hero));
      expect(choice?.action).toBe('act.leave_zone');
      noteZoneChoice(ctxOf(state, hero), 'act.leave_zone', 'move', (choice as NonNullable<typeof choice>).rule, () => undefined);
    }
    expect((hero as AiActor).ai.memory.zoneDodge?.tolerate).toBeUndefined();
    expect(chooseRule(ctxOf(state, hero))?.action).toBe('act.leave_zone');
  });

  it('gives up chasing an owner it cannot reach, for a while, and says so once', () => {
    const { state, hero } = setup();
    const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 6, y: 1 }) as ActorEntity;
    lay(state, hero, owner.id, hero.pos.x);
    (hero as AiActor).ai.memory.zoneDodge = { floor: hero.floor, leaves: 0, since: state.turn, tolerate: { until: state.turn + 40 } };
    const ctx = ctxOf(state, hero);
    const first = chooseRule(ctx);
    expect(first?.action).toBe('act.hunt_zone_owner');
    expect(first?.detail).toContain('its smoke');
    const said: SimEventBody[] = [];
    for (let i = 0; i < ZONE_HUNT_TURNS + 3; i++) {
      state.turn += 1;
      noteZoneChoice(ctx, 'act.hunt_zone_owner', 'move', (first as NonNullable<typeof first>).rule, (e) => said.push(e));
    }
    expect(said.filter((e) => e.type === 'stuck')).toHaveLength(1);
    const memory = (hero as AiActor).ai.memory;
    expect(memory.zoneDodge?.huntOff).toBeGreaterThan(state.turn);
    expect(memory.zoneDodge?.huntOff).toBeLessThanOrEqual(state.turn + ZONE_HUNT_MEMORY);
    expect(chooseRule(ctx)?.action).not.toBe('act.hunt_zone_owner');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('round-trips the dodge memory through a save', () => {
    const { state, hero } = setup();
    (hero as AiActor).ai.memory.zoneDodge = { floor: hero.floor, leaves: 2, since: 0, tolerate: { until: 30 }, hunt: 4, huntOff: 90 };
    expect(checkInvariants(state)).toEqual([]);
    const back = deserialize(serialize(state));
    expect((getEntity(back, hero.id) as AiActor).ai.memory.zoneDodge).toEqual((hero as AiActor).ai.memory.zoneDodge);
  });
});
