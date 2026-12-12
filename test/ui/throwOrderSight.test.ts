/** The nearest-throw hint follows the simulation's automatic target selection (ETH-260). */
import { describe, expect, it } from 'vitest';
import { THROW_RANGE } from '../../src/content';
import { createRun, getEntity, moveEntity, perceiveParty, snapshot, spawnMonster } from '../../src/sim';
import type { ActorEntity } from '../../src/sim';
import { nearestThrowTarget } from '../../src/sim/ai/throwOrder';
import { enemyInThrowSight } from '../../src/ui/input/targetSight';

const ROOM = ['#############', '#@..........#', '#...........#', '#...........#', '#############'];

function scene(floorText = ROOM) {
  const state = createRun({ party: [
    { name: 'Kael', classId: 'class.outrider', raceId: 'race.human' },
    { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' },
  ], depth: 1, floorText, monsters: false }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  const ally = getEntity(state, state.party[1] as number) as ActorEntity;
  return { state, hero, ally };
}

describe('nearest throw sight (ETH-260)', () => {
  it('matches the sim for sleepers, awake targets, waking, and the range boundary', () => {
    const { state, hero } = scene();
    const sleeper = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 }) as ActorEntity;
    (sleeper.monster as NonNullable<ActorEntity['monster']>).asleep = true;
    const check = (expected: boolean) => {
      perceiveParty(state);
      expect(nearestThrowTarget(state, hero) !== undefined).toBe(expected);
      expect(enemyInThrowSight(snapshot(state), hero.id)).toBe(expected);
    };
    check(false);
    const awake = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 1 + THROW_RANGE, y: 1 }) as ActorEntity;
    check(true);
    expect(nearestThrowTarget(state, hero)?.id).toBe(awake.id);
    moveEntity(state, awake.id, 'd1', { x: 2 + THROW_RANGE, y: 1 });
    check(false);
    delete (sleeper.monster as NonNullable<ActorEntity['monster']>).asleep;
    check(true);
  });

  it('uses the thrower’s own sight when only an ally sees an in-range enemy', () => {
    const { state, hero, ally } = scene(['#############', '#@..#.......#', '#...#.......#', '#...........#', '#############']);
    moveEntity(state, ally.id, 'd1', { x: 5, y: 2 });
    const enemy = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 5, y: 1 });
    perceiveParty(state);
    const snap = snapshot(state);
    expect(snap.floor.actors.some((a) => a.id === enemy.id)).toBe(true);
    expect(nearestThrowTarget(state, hero)).toBeUndefined();
    expect(enemyInThrowSight(snap, hero.id)).toBe(false);
    expect(nearestThrowTarget(state, ally)?.id).toBe(enemy.id);
    expect(enemyInThrowSight(snap, ally.id)).toBe(true);
  });
});
