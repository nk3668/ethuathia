/**
 * The Dustcap (ETH-235) on a hand-built room with a fixed seed: it puffs its drowsing spores once at
 * range, does no damage, holds its distance while the spell recovers, and the hero is slowed.
 */
import { describe, expect, it } from 'vitest';
import { checkInvariants, createRun, getEntity, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { distance } from '../../src/sim/combat/rules';

const ROOM = ['###########', '#.........#', '#.........#', '#.........#', '#.........#', '#.........#', '###########'];

function setup(): { state: RunState; hero: ActorEntity } {
  const floorText = ROOM.map((row, y) => (y === 3 ? row.slice(0, 1) + '@' + row.slice(2) : row));
  const state = createRun({ party: [{ name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' }], floorText, depth: 1 }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  if (hero.ai !== undefined) {
    hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete hero.ai.tactics;
  }
  return { state, hero };
}

function run(state: RunState, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    all.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return all;
}

describe('Dustcap', () => {
  it('puffs drowsing spores once, does no damage, holds range while it recovers, and slows the hero', () => {
    const { state, hero } = setup();
    const cap = spawnMonster(state, 'monster.dustcap', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 3);
    const casts = events.filter((e) => e.type === 'abilityUsed' && e.actor === cap.id && e.ability === 'ability.m_drowsing_spores');
    expect(casts).toHaveLength(1);
    expect(hero.stats?.statuses.map((s) => s.status)).toContain('status.drowsy');
    expect(hero.actor.hp).toBe(hp);
    expect(cap.actor.mp).toBe(2);
    expect(cap.pos).toEqual({ x: 5, y: 3 });
    expect(distance(cap.pos, hero.pos)).toBe(4);
  });
});
