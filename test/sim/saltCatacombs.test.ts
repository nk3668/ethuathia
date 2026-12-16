/**
 * The Salt Catacombs' casters in play (ETH-140): Salting and the Salted status, the thurifer's censer
 * cloud, a support with no cloud, and the Reliquarian's rules, on hand-built rooms with fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { MONSTERS, ROLE_RULES } from '../../src/content';
import { applyStatus, checkInvariants, createRun, getEntity, runEffect, spawnMonster, step } from '../../src/sim';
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

describe('the censer cloud', () => {
  it('the thurifer lays a cloud on the hero, the hero is made queasy, and it pays MP and recovers', () => {
    const { state, hero } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const events = run(state, 3);
    expect(used(events, thurifer, 'ability.m_smothering_censer')).toHaveLength(1);
    expect(thurifer.actor.mp).toBe(3);
    expect(thurifer.actor.cooldowns?.['ability.m_smothering_censer']).toBeGreaterThan(0);
    expect(statusIds(hero)).toContain('status.queasy');
  });

  it('does not lay a second cloud while the first lasts, then lays another once it has gone and the cooldown is over', () => {
    const { state, hero } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const first = run(state, 6);
    expect(used(first, thurifer, 'ability.m_smothering_censer')).toHaveLength(1);
    const later = run(state, 3);
    expect(used(later, thurifer, 'ability.m_smothering_censer')).toHaveLength(1);
    expect(hero.actor.hp).toBeGreaterThan(0);
  });

  it('a thurifer out of MP lays nothing', () => {
    const { state } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', 'd1', { x: 6, y: 3 }) as ActorEntity;
    thurifer.actor.mp = 0;
    const events = run(state, 3);
    expect(used(events, thurifer, 'ability.m_smothering_censer')).toHaveLength(0);
  });

  it('a support with no zone ability behaves as before: its rule list gains one rule that is inert', () => {
    // The lector wards and then waits, exactly as in the Buried Vigil test; the new rule never fires.
    const { state } = setup();
    const warden = spawnMonster(state, 'monster.vigil_warden', 'd1', { x: 2, y: 3 }) as ActorEntity;
    const lector = spawnMonster(state, 'monster.vigil_lector', 'd1', { x: 4, y: 3 }) as ActorEntity;
    const events = run(state, 6);
    expect(used(events, lector, 'ability.m_warding_rite')).toHaveLength(1);
    expect(events.some((e) => e.type === 'abilityUsed' && e.ability === 'ability.m_smothering_censer')).toBe(false);
    expect(statusIds(warden)).toContain('status.warded');
    expect(ROLE_RULES.support.map((r) => r.action.id)).toContain('act.lay_zone');
  });
});

describe('Salting and the Salted status', () => {
  it('the brineveil salts the nearest adventurer once, with no damage', () => {
    const { state, hero } = setup();
    const veil = spawnMonster(state, 'monster.brineveil', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 3);
    expect(used(events, veil, 'ability.m_salting')).toHaveLength(1);
    expect(statusIds(hero)).toContain('status.salted');
    expect(hero.actor.hp).toBe(hp);
    expect(veil.actor.mp).toBe(4);
  });

  it('does not salt a hero who is already salted', () => {
    const { state, hero } = setup();
    applyStatus(state, hero, 'status.salted', 20, () => undefined);
    const veil = spawnMonster(state, 'monster.brineveil', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const events = run(state, 3);
    expect(used(events, veil, 'ability.m_salting')).toHaveLength(0);
  });

  const healOf = (state: RunState, hero: ActorEntity, amount: number): number => {
    hero.actor.hp = 1;
    runEffect({ state, emit: () => undefined, self: hero.id, source: 'test', potency: 1 }, { kind: 'heal', amount });
    return hero.actor.hp - 1;
  };

  it('halves a heal, rounding up and never below 1, and leaves an unsalted heal as it was', () => {
    const { state, hero } = setup();
    expect(healOf(state, hero, 6)).toBe(6);
    applyStatus(state, hero, 'status.salted', 20, () => undefined);
    expect(healOf(state, hero, 6)).toBe(3);
    expect(healOf(state, hero, 5)).toBe(3);
    expect(healOf(state, hero, 1)).toBe(1);
  });
});

describe('the Reliquarian', () => {
  it('has the caster label but salts first and then stands and fights', () => {
    const def = MONSTERS.get('monster.reliquarian');
    expect(def.role).toBe('caster');
    expect(def.rules?.[0]?.action.id).toBe('act.hex_foe');
    expect(def.rules?.map((r) => r.action.id)).not.toContain('act.fall_back');
    expect(def.rules?.map((r) => r.action.id)).not.toContain('act.keep_distance');
  });

  it('salts the hero, then walks up and strikes instead of keeping away', () => {
    const { state, hero } = setup();
    const boss = spawnMonster(state, 'monster.reliquarian', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const events = run(state, 10);
    expect(used(events, boss, 'ability.m_salting').length).toBeGreaterThanOrEqual(1);
    expect(statusIds(hero)).toContain('status.salted');
    expect(events.some((e) => (e.type === 'attacked' || e.type === 'missed') && e.actor === boss.id)).toBe(true);
  });
});

describe('a healer and a salted ally', () => {
  it('does not loop on healing: the heals stop once the ally is whole or the healer is out of MP', () => {
    const floorText = ROOM.map((row, y) => (y === 3 ? row.slice(0, 1) + '@@' + row.slice(3) : row));
    const state = createRun(
      { party: [{ name: 'Mira', classId: 'class.lorekeeper', raceId: 'race.human' }, { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' }], floorText, depth: 1 },
      1,
    );
    const [healer, ally] = state.party.map((id) => getEntity(state, id) as ActorEntity) as [ActorEntity, ActorEntity];
    ally.actor.hp = 1;
    applyStatus(state, ally, 'status.salted', 200, () => undefined);
    const healedAt: number[] = [];
    for (let i = 0; i < 120; i++) {
      for (const e of step(state, [])) if (e.type === 'healed' && e.actor === ally.id) healedAt.push(i);
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(healedAt.length).toBeGreaterThan(0);
    // The ally ends healed or the healer ends dry, and the last heal is well before the end (no endless casting).
    expect(healedAt[healedAt.length - 1]).toBeLessThan(100);
    expect(ally.actor.hp > 1 || healer.actor.mp < 5).toBe(true);
  });
});
