/**
 * The Black Fathoms (ETH-252): Drowning dread frightens an adventurer into running (the adventurer fear rule), the
 * psalmist's cast and cooldown, and the Tidemarshal's post on generated floors. Hand-built maps with fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { MONSTERS } from '../../src/content';
import { Grid } from '../../src/core';
import { applyStatus, chooseRule, createRun, distance, ensureFloor, getEntity, getFloor, getMemory, spawnMonster, step, Terrain, waitDecide } from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEventBody } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['##############', '#@...........#', '#............#', '#............#', '##############'];

function setup(floorText = ROOM, seed = 1): { state: RunState; hero: AiActor } {
  const state = createRun({ party: [HERO], floorText, depth: 2, monsters: false }, seed);
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  return { state, hero: getEntity(state, state.party[0] as EntityId) as AiActor };
}
const noop = (): void => undefined;
const has = (e: ActorEntity, status: string): boolean => e.stats?.statuses.some((s) => s.status === status) === true;

describe('Drowning dread on an adventurer (the adventurer fear rule)', () => {
  it('makes the adventurer run from the singer, then fight again once it ends, and never retreats the run', () => {
    const { state, hero } = setup();
    const psalmist = spawnMonster(state, 'monster.dread_psalmist', 'd1', { x: 4, y: 1 }) as AiActor;
    const events: SimEventBody[] = [];
    expect(applyStatus(state, hero, 'status.feared', 3, (e) => events.push(e), 1, false, psalmist)).toBe(true);

    const c = chooseRule({ state, actor: hero });
    expect(c?.rule).toEqual({ set: 'status', index: 0 });
    expect(c?.request.id).toMatch(/^(flee|wait)$/);
    expect(c?.detail).toMatch(/fear/);

    // Cornered on the west wall, so it cowers, but it never attacks or walks toward the singer while afraid.
    for (let i = 0; i < 2; i++) {
      expect(chooseRule({ state, actor: hero })?.rule).toEqual({ set: 'status', index: 0 });
      step(state, []);
      expect(hero.pos.x).toBe(1);
    }

    for (let i = 0; i < 6; i++) step(state, [], { decide: waitDecide });
    expect(has(hero, 'status.feared')).toBe(false);
    expect(has(hero, 'status.resolved')).toBe(true);
    // Resolved blocks a new fear, so the party is never chain-feared.
    expect(applyStatus(state, hero, 'status.feared', 3, noop, 1, false, psalmist)).toBe(false);
    expect(chooseRule({ state, actor: hero })?.rule.set).not.toBe('status');
  });

  it('runs away from a singer across open floor', () => {
    const { state, hero } = setup(['################', '#..............#', '#......@.......#', '#..............#', '################'], 5);
    const psalmist = spawnMonster(state, 'monster.dread_psalmist', 'd1', { x: 5, y: 2 }) as AiActor;
    applyStatus(state, hero, 'status.feared', 3, noop, 1, false, psalmist);
    const c = chooseRule({ state, actor: hero });
    expect(c?.request.id).toBe('flee');
    if (c?.request.id === 'flee') {
      const next = { x: hero.pos.x + c.request.dir.x, y: hero.pos.y + c.request.dir.y };
      expect(distance(next, psalmist.pos)).toBeGreaterThan(distance(hero.pos, psalmist.pos));
    }
  });
});

describe('the Dread-psalmist', () => {
  it('casts Drowning dread on the hero in sight, spends 2 MP and waits out its cooldown', () => {
    const { state, hero } = setup(['###############', '#@..........###', '###############'], 3);
    delete (hero as { ai?: unknown }).ai;
    const mob = spawnMonster(state, 'monster.dread_psalmist', 'd1', { x: 4, y: 1 }) as ActorEntity;
    mob.monster = { ...(mob.monster as NonNullable<ActorEntity['monster']>), sighted: true };
    expect(mob.actor?.mp).toBe(6);
    let first = -1;
    for (let i = 0; i < 12 && first < 0; i++) {
      step(state, []);
      if ((mob.actor?.mp as number) < 6) first = state.turn;
    }
    expect(first).toBeGreaterThan(0);
    expect(mob.actor?.mp).toBe(4);
    expect(has(hero, 'status.feared') || has(hero, 'status.resolved')).toBe(true);
  });
});

describe('generated Fathoms floors', () => {
  const SEEDS = 40;

  it('places the Tidemarshal and all five guards on the stratum last floor, and swimmers start in the water', () => {
    const placed: number[] = [];
    let wetSwimmers = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const state = createRun({ party: [HERO], dungeonId: 'dungeon.underfold' }, seed);
      const span = state.dungeon.strata.find((s) => s.stratum === 'stratum.black_fathoms') as { from: number; to: number };
      const floor = ensureFloor(state, `d${span.to}`);
      const terrain = Grid.wrap(floor.terrain);
      const mobs = Object.values(state.entities).filter((e) => e.floor === floor.id && e.monster !== undefined) as ActorEntity[];
      const boss = mobs.find((m) => m.def === 'monster.tidemarshal');
      expect(boss, `seed ${seed}`).toBeDefined();
      const group = mobs.filter((m) => m.monster?.groupId !== undefined && m.monster.groupId === boss?.monster?.groupId);
      placed.push(group.length);
      for (const m of group) {
        if (!MONSTERS.get(m.def).tags.includes('swimmer')) expect(terrain.get(m.pos.x, m.pos.y), `seed ${seed} ${m.def}`).not.toBe(Terrain.DeepWater);
      }
      wetSwimmers += mobs.filter((m) => MONSTERS.get(m.def).tags.includes('swimmer') && terrain.get(m.pos.x, m.pos.y) === Terrain.DeepWater).length;
    }
    // Reported to the orchestrator (ETH-137 owns any change to the placement search): the boss plus 5 guards = 6.
    expect(placed.filter((n) => n < 6).length, `groups cut short: ${placed.join(',')}`).toBe(0);
    expect(wetSwimmers).toBeGreaterThan(0);
  });
});
