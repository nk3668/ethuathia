import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core';
import {
  addToInventory, applyStatus, checkInvariants, createRun, ensureFloor, getEntity, isAsleep, moveEntity,
  NOISE_WAKE_CHANCE, performAction, spawnMonster,
} from '../../src/sim';
import type { ActorEntity } from '../../src/sim';
import type { SimEventBody } from '../../src/sim/events';

const HALL = ['######################', '#@...................#', '######################'];
const RAT = 'monster.gloam_rat';
const POD = 'item.thunderpod';
const TAR = 'item.hobbling_tar';
const IMPACT_X = 5;

function setup(item: string, seed: number) {
  const state = createRun({
    party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
    floorText: HALL,
    depth: 2,
    monsters: false,
  }, seed);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  const events: SimEventBody[] = [];
  const emit = (event: SimEventBody) => events.push(event);
  addToInventory(hero, { def: item, qty: 2 });

  function rat(x: number, { asleep = true, sighted = true, groupId }: { asleep?: boolean; sighted?: boolean; groupId?: number } = {}) {
    const monster = spawnMonster(state, RAT, 'd1', { x, y: 1 }, undefined, {
      ...(asleep ? { asleep: true } : {}),
      ...(groupId === undefined ? {} : { groupId }),
    }) as ActorEntity;
    if (monster.monster !== undefined) monster.monster.sighted = sighted;
    return monster;
  }

  // Resolve through the action API so proximity checks and later monster turns cannot wake the fixture.
  const throwAt = (target: ActorEntity) => performAction(state, hero, { id: 'throw', index: 0, target: target.id }, emit);
  return { state, hero, events, emit, rat, throwAt };
}

describe('thrown flasks against sleepers (ETH-277)', () => {
  it.each([
    [POD, 'status.stunned'],
    [TAR, 'status.hobbled'],
  ])('%s wakes and alerts its target and distant packmates when the status lands', (item, status) => {
    const { state, hero, events, rat, throwAt } = setup(item, 3);
    const target = rat(IMPACT_X, { groupId: 1 });
    const mate = rat(17, { groupId: 1 });
    const combat = state.rng.combat.slice() as typeof state.rng.combat;

    expect(throwAt(target)).toBe(100);
    expect(events).toContainEqual(expect.objectContaining({ type: 'statusApplied', actor: target.id, status }));
    expect(hero.inventory?.items).toMatchObject([{ def: item, qty: 1 }]);
    expect(events.filter((e) => e.type === 'monsterWoke')).toMatchObject([
      { monster: target.id, cause: 'damage', kin: 1, by: hero.id },
    ]);
    for (const member of [target, mate]) {
      expect(isAsleep(member)).toBe(false);
      expect(member.ai?.rules.some((rule) => rule.action.id === 'act.sleep')).toBe(false);
      expect(member.monster?.alert?.pos).toEqual(hero.pos);
    }
    expect(state.rng.combat).toEqual(combat);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('wakes on a shortened application that refreshes a status', () => {
    const { state, events, emit, rat, throwAt } = setup(TAR, 3);
    const target = rat(IMPACT_X);
    if (target.stats === undefined) throw new Error('rat has no stats');
    target.stats.base.statusResist = 50;
    applyStatus(state, target, 'status.hobbled', 1, emit);
    events.length = 0;

    throwAt(target);
    expect(events).toContainEqual(expect.objectContaining({
      type: 'statusApplied', status: 'status.hobbled', mode: 'refreshed', turns: 4, resisted: 4,
    }));
    expect(isAsleep(target)).toBe(false);
  });

  it('alerts an already awake target and its distant packmate when a status lands', () => {
    const { state, hero, events, rat, throwAt } = setup(TAR, 3);
    const awake = rat(IMPACT_X, { asleep: false, groupId: 1 });
    const mate = rat(17, { asleep: false, groupId: 1 });

    throwAt(awake);
    expect(awake.monster?.alert?.pos).toEqual(hero.pos);
    expect(mate.monster?.alert).toEqual(awake.monster?.alert);
    expect(events.some((event) => event.type === 'monsterWoke')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it.each([[3, false], [6, true]] as const)('a blocked stun can wake only through noise (seed %s)', (seed, wakes) => {
    const { state, events, emit, rat, throwAt } = setup(POD, seed);
    const target = rat(IMPACT_X);
    const combat = state.rng.combat.slice() as typeof state.rng.combat;
    expect(new Rng(combat).chance(NOISE_WAKE_CHANCE)).toBe(wakes);
    applyStatus(state, target, 'status.steadied', 6, emit);

    throwAt(target);
    expect(events).toContainEqual(expect.objectContaining({ type: 'statusResisted', actor: target.id, by: 'status.steadied' }));
    expect(isAsleep(target)).toBe(!wakes);
    expect(Boolean(target.monster?.alert)).toBe(wakes);
    expect(events.filter((e) => e.type === 'monsterWoke')).toMatchObject(wakes ? [{ monster: target.id, cause: 'noise' }] : []);
    expect(state.rng.combat).toEqual(combat);
  });

  it.each([[4, true], [7, false]] as const)('rolls for stun avoidance before rolling for noise (seed %s)', (seed, wakes) => {
    const { state, events, rat, throwAt } = setup(POD, seed);
    const target = rat(IMPACT_X);
    if (target.stats === undefined) throw new Error('rat has no stats');
    const resist = 75;
    target.stats.base.statusResist = resist;
    const expectedRng = new Rng(state.rng.combat.slice() as typeof state.rng.combat);
    expect(expectedRng.chance(resist / 100)).toBe(true);
    expect(expectedRng.chance(NOISE_WAKE_CHANCE)).toBe(wakes);

    throwAt(target);
    expect(events).toContainEqual({ type: 'statusResisted', actor: target.id, actorDef: 'monster.gloam_rat', status: 'status.stunned', chance: resist });
    expect(isAsleep(target)).toBe(!wakes);
    expect(target.monster?.alert?.pos).toEqual(wakes ? target.pos : undefined);
    expect(events.filter((event) => event.type === 'monsterWoke')).toMatchObject(wakes ? [{ monster: target.id, cause: 'noise' }] : []);
    expect(state.rng.combat).toEqual(expectedRng.state);
  });

  it('rolls once at the impact boundary, skipping other floors and keeping unsighted wakes hidden', () => {
    const { state, events, rat, throwAt } = setup(TAR, 6);
    ensureFloor(state, 'd2');
    const target = rat(IMPACT_X, { asleep: false });
    const listener = rat(IMPACT_X + 8, { sighted: false });
    const distant = rat(IMPACT_X + 9);
    const otherFloor = rat(7);
    moveEntity(state, otherFloor.id, 'd2', { x: 7, y: 1 });
    const combat = state.rng.combat.slice() as typeof state.rng.combat;
    expect(new Rng(combat).chance(NOISE_WAKE_CHANCE)).toBe(true);

    throwAt(target);
    expect(isAsleep(listener)).toBe(false);
    expect(listener.monster?.alert?.pos).toEqual(target.pos);
    expect(isAsleep(distant)).toBe(true);
    expect(isAsleep(otherFloor)).toBe(true);
    expect(events.some((event) => event.type === 'monsterWoke')).toBe(false);
    expect(state.rng.combat).toEqual(combat);
  });

  it('rejects an out-of-range throw without using an item or rolling noise', () => {
    const { state, hero, events, rat, throwAt } = setup(TAR, 6);
    const target = rat(IMPACT_X + 3);
    const combat = state.rng.combat.slice() as typeof state.rng.combat;

    throwAt(target);
    expect(events.filter((event) => event.type !== 'waited')).toMatchObject([{ type: 'actionFailed', action: 'throw' }]);
    expect(hero.inventory?.items).toMatchObject([{ def: TAR, qty: 2 }]);
    expect(isAsleep(target)).toBe(true);
    expect(state.rng.combat).toEqual(combat);
  });
});
