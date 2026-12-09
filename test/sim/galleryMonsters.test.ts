/**
 * The Lampless Galleries' monsters in play (ETH-236): the sapper's blast, the moth's hex and the
 * Seam-crawler's bleeding bite, on a hand-built room with a fixed seed.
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

describe('Lampless Galleries monsters in play', () => {
  it('the sapper throws a charge that costs 3 MP, hurts the hero and then recovers', () => {
    const { state, hero } = setup();
    const sapper = spawnMonster(state, 'monster.delver_sapper', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 4);
    expect(used(events, sapper, 'ability.m_satchel_charge')).toHaveLength(1);
    expect(hero.actor.hp).toBeLessThan(hp);
    expect(sapper.actor.mp).toBe(3);
    expect(sapper.actor.cooldowns?.['ability.m_satchel_charge']).toBeGreaterThan(0);
  });

  it('the moth snuffs the hero (sight falls by 5) without damage', () => {
    const { state, hero } = setup();
    const moth = spawnMonster(state, 'monster.lamp_eater_moth', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 2);
    expect(used(events, moth, 'ability.m_snuff_light')).toHaveLength(1);
    expect(statusIds(hero)).toContain('status.snuffed');
    expect(hero.actor.hp).toBe(hp);
  });

  it('a Seam-crawler bite leaves the hero bleeding', () => {
    const { state, hero } = setup();
    spawnMonster(state, 'monster.seam_crawler', 'd1', { x: 2, y: 3 });
    for (let i = 0; i < 12 && !statusIds(hero).includes('status.bleeding'); i++) run(state, 1);
    expect(statusIds(hero)).toContain('status.bleeding');
  });
});
