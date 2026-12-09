/**
 * The Buried Vigil's casters in play (ETH-237): the shade's hex and the lector's ward, on a
 * hand-built room with a fixed seed.
 */
import { describe, expect, it } from 'vitest';
import { checkInvariants, createRun, getEntity, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#.........#', '#.........#', '#.........#', '#.........#', '#.........#', '###########'];

function setup(): { state: RunState; hero: ActorEntity } {
  const floorText = ROOM.map((row, y) => (y === 3 ? row.slice(0, 1) + '@' + row.slice(2) : row));
  const state = createRun({ party: [HERO], floorText, depth: 1 }, 1);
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

const statusIds = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);
const used = (events: SimEvent[], who: ActorEntity, ability: string) =>
  events.filter((e) => e.type === 'abilityUsed' && e.actor === who.id && e.ability === ability);

describe('Buried Vigil monsters in play', () => {
  it('the shade throws the hero off (faltering, no damage), spending 2 MP and recovering', () => {
    const { state, hero } = setup();
    const shade = spawnMonster(state, 'monster.weeping_shade', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 2);
    expect(used(events, shade, 'ability.m_regret_chill')).toHaveLength(1);
    expect(statusIds(hero)).toContain('status.faltering');
    expect(hero.actor.hp).toBe(hp);
    expect(shade.actor.mp).toBe(4);
    expect(shade.actor.cooldowns?.['ability.m_regret_chill']).toBeGreaterThan(0);
  });

  it('the lector wards a fighting guardian once, then waits out the cooldown', () => {
    const { state } = setup();
    const warden = spawnMonster(state, 'monster.vigil_warden', 'd1', { x: 2, y: 3 }) as ActorEntity;
    const lector = spawnMonster(state, 'monster.vigil_lector', 'd1', { x: 4, y: 3 }) as ActorEntity;
    const events = run(state, 6);
    const rites = used(events, lector, 'ability.m_warding_rite');
    expect(rites).toHaveLength(1);
    expect(lector.actor.mp).toBe(5);
    expect(statusIds(warden)).toContain('status.warded');
  });

  it('the lector does nothing for a lone ally that is not fighting', () => {
    const { state } = setup();
    spawnMonster(state, 'monster.vigil_warden', 'd1', { x: 9, y: 5 });
    const lector = spawnMonster(state, 'monster.vigil_lector', 'd1', { x: 9, y: 1 }) as ActorEntity;
    const events = run(state, 2);
    expect(used(events, lector, 'ability.m_warding_rite')).toHaveLength(0);
  });
});
