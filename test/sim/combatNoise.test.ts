import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../../src/content';
import { Rng } from '../../src/core';
import { createRun, ensureFloor, getEntity, moveEntity, NOISE_WAKE_CHANCE, spawnMonster, stateHash, strike } from '../../src/sim';
import type { ActorEntity, EntityId } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import type { SimEventBody } from '../../src/sim/events';

const hall = ['######################', '#@...................#', '######################'];
const rat = 'monster.gloam_rat';
type Action = 'attack' | 'shield_bash' | 'mend' | 'ember_bolt' | 'fireburst' | 'wellspring';

// Resolve the action directly so no sleeper gets a proximity turn. Even the closest is seven tiles away.
function play(action: Action, seed: number, sleepers: number[], options: { otherFloor?: boolean; groupId?: number } = {}) {
  const melee = action === 'attack' || action === 'shield_bash';
  const classId = melee ? 'class.vanguard' : action === 'mend' ? 'class.lorekeeper' : 'class.mistcaller';
  const state = createRun({ party: [{ name: 'Mira', classId, raceId: 'race.human' }], floorText: hall, depth: 2, monsters: false }, seed);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  const target = spawnMonster(state, rat, 'd1', { x: melee ? 2 : 5, y: 1 }) as ActorEntity;
  if (action === 'fireburst') spawnMonster(state, rat, 'd1', { x: 6, y: 1 });
  const listeners: EntityId[] = [];
  if (options.otherFloor) ensureFloor(state, 'd2');
  for (const x of sleepers) {
    const listener = spawnMonster(state, rat, 'd1', { x, y: 1 }, undefined, { asleep: true, ...(options.groupId === undefined ? {} : { groupId: options.groupId }) });
    if (listener.monster) listener.monster.sighted = true;
    listeners.push(listener.id);
    if (options.otherFloor) moveEntity(state, listener.id, 'd2', { x, y: 1 });
  }
  const events: SimEventBody[] = [];
  const emit = (event: SimEventBody) => events.push(event);
  hero.actor.hp--;
  if (action === 'attack') strike(state, hero, target, emit);
  else if (action === 'wellspring') runCast(state, hero, ABILITIES.get('ability.wellspring'), undefined, emit, { x: 4, y: 1 });
  else runCast(state, hero, ABILITIES.get('ability.' + action), action === 'mend' ? hero : target, emit);
  return { events, listeners, combat: state.rng.combat, hash: stateHash(state) };
}

function checkRoll(action: Action, seed: number, impact: number) {
  const control = play(action, seed, []);
  expect(play(action, seed, [impact + 9]).combat).toEqual(control.combat);
  const near = play(action, seed, [impact + 8]);
  new Rng(control.combat).chance(NOISE_WAKE_CHANCE);
  expect(near.combat).toEqual(control.combat);
  return near;
}

describe('combat noise (ETH-258)', () => {
  for (const action of ['attack', 'shield_bash'] as const) {
    it(action + ' rolls once on a hit and once on a miss', () => {
      expect(checkRoll(action, 1, 2).events.some((e) => e.type === 'attacked')).toBe(true);
      expect(checkRoll(action, 2, 2).events.some((e) => e.type === 'missed')).toBe(true);
    });
  }

  it('rolls at the selected foe, including one roll for a two-target blast', () => {
    checkRoll('ember_bolt', 1, 5);
    const blast = checkRoll('fireburst', 1, 5);
    expect(blast.events.find((e) => e.type === 'abilityUsed')?.targets).toHaveLength(2);
  });

  it('uses the selected empty tile for a zone and the caster for self healing', () => {
    checkRoll('wellspring', 1, 4);
    checkRoll('mend', 6, 1);
  });

  it('rolls in ID order for independent sleepers even when the first roll fails', () => {
    const control = play('mend', 3, []);
    const rng = new Rng(control.combat);
    expect(rng.chance(NOISE_WAKE_CHANCE)).toBe(false);
    expect(rng.chance(NOISE_WAKE_CHANCE)).toBe(true);

    // Spawn the farther listener first so sorting by distance would wake the wrong rat.
    const pair = play('mend', 3, [9, 8]);
    expect(pair.combat).toEqual(control.combat);
    expect(pair.events.filter((e) => e.type === 'monsterWoke')).toEqual([
      expect.objectContaining({ monster: pair.listeners[1], cause: 'noise', kin: 0 }),
    ]);
    expect(play('mend', 3, [9, 8])).toEqual(pair);
  });

  it('skips another floor and skips the second sleeper when the first wakes its group', () => {
    const control = play('mend', 6, []);
    expect(play('mend', 6, [9], { otherFloor: true }).combat).toEqual(control.combat);
    const group = play('mend', 6, [8, 9], { groupId: 77 });
    expect(group.events.filter((e) => e.type === 'monsterWoke')).toEqual([expect.objectContaining({ cause: 'noise', kin: 1 })]);
    new Rng(control.combat).chance(NOISE_WAKE_CHANCE);
    expect(group.combat).toEqual(control.combat);
    expect(play('mend', 6, [8, 9], { groupId: 77 })).toEqual(group);
  });
});
