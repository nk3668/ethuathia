/**
 * The Black Fathoms (ETH-252): Drowning dread frightens an adventurer into running (the adventurer fear rule), the
 * psalmist's cast and cooldown, and the Tidemarshal's post on generated floors. Hand-built maps with fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { MONSTERS } from '../../src/content';
import { Grid } from '../../src/core';
import { applyStatus, chooseRule, createRun, distance, ensureFloor, getEntity, getFloor, getMemory, runOver, spawnMonster, step, Terrain, waitDecide } from '../../src/sim';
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
  it('makes a cornered adventurer cower under the fear rule, then Resolved lifts it and blocks a second fear', () => {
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

  it('picks a flee step away from the singer on open floor', () => {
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

describe('Drowning dread, both sides AI-driven', () => {
  it('sends the hero away while afraid, never ends the run, and the hero fights again with no second cast while Resolved', () => {
    const { state, hero } = setup(['########################################', '#......................................#', '#...@..................................#', '#......................................#', '########################################'], 7);
    const psalmist = spawnMonster(state, 'monster.dread_psalmist', 'd1', { x: 9, y: 2 }) as ActorEntity;
    psalmist.monster = { ...(psalmist.monster as NonNullable<ActorEntity['monster']>), sighted: true };
    const mp = (): number => psalmist.actor?.mp as number;
    expect(mp()).toBe(6);

    let fearedAt = -1;
    let endedAt = -1;
    let startDist = 0;
    let maxDist = 0;
    let casts = 0;
    let castsWhileResolved = 0;
    let fightsAfter = 0;
    let lastMp = mp();
    for (let i = 0; i < 80 && psalmist.actor !== undefined && psalmist.actor.hp > 0; i++) {
      const events = step(state, []);
      const feared = has(hero, 'status.feared');
      const resolved = has(hero, 'status.resolved');
      if (feared && fearedAt < 0) {
        fearedAt = i;
        startDist = distance(hero.pos, psalmist.pos);
      }
      if (feared) maxDist = Math.max(maxDist, distance(hero.pos, psalmist.pos));
      if (!feared && fearedAt >= 0 && endedAt < 0) endedAt = i;
      if (mp() < lastMp) {
        casts++;
        if (resolved) castsWhileResolved++;
      }
      lastMp = mp();
      if (endedAt >= 0) fightsAfter += events.filter((e) => e.type === 'ruleFired' && e.actor === hero.id && /attack|rush|approach|cast/.test(e.action)).length;
      expect(runOver(state)).toBe(false);
    }
    expect(fearedAt, 'the psalmist cast Drowning dread').toBeGreaterThanOrEqual(0);
    expect(maxDist, 'the hero moved away while afraid').toBeGreaterThan(startDist);
    expect(endedAt, 'the fear ended').toBeGreaterThan(fearedAt);
    expect(fightsAfter, 'the hero acted against it again').toBeGreaterThan(0);
    expect(casts).toBeGreaterThanOrEqual(1);
    expect(castsWhileResolved).toBe(0);
  });

  it('does not waste a cast on a Resolved hero: no cast, MP unchanged', () => {
    const { state, hero } = setup(['###############', '#@..........###', '###############'], 3);
    delete (hero as { ai?: unknown }).ai;
    const mob = spawnMonster(state, 'monster.dread_psalmist', 'd1', { x: 4, y: 1 }) as ActorEntity;
    mob.monster = { ...(mob.monster as NonNullable<ActorEntity['monster']>), sighted: true };
    applyStatus(state, hero, 'status.resolved', 30, noop, 1, false, mob);
    for (let i = 0; i < 15; i++) step(state, []);
    expect(has(hero, 'status.resolved')).toBe(true);
    expect(has(hero, 'status.feared')).toBe(false);
    expect(mob.actor?.mp).toBe(6);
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
        // ETH-137's hook keeps the whole group on dry floor and inside the tether box around the stairs.
        expect(terrain.get(m.pos.x, m.pos.y), `seed ${seed} ${m.def}`).toBe(Terrain.Floor);
        const box = m.monster?.homeRoom as { x: number; y: number; w: number; h: number };
        expect(box, `seed ${seed} ${m.def} has a post`).toBeDefined();
        const inBox = m.pos.x >= box.x && m.pos.x < box.x + box.w && m.pos.y >= box.y && m.pos.y < box.y + box.h;
        expect(inBox, `seed ${seed} ${m.def} in its box`).toBe(true);
      }
      wetSwimmers += mobs.filter((m) => MONSTERS.get(m.def).tags.includes('swimmer') && terrain.get(m.pos.x, m.pos.y) === Terrain.DeepWater).length;
    }
    // Reported to the orchestrator (ETH-137 owns any change to the placement search): the boss plus 5 guards = 6.
    expect(placed.filter((n) => n < 6).length, `groups cut short: ${placed.join(',')}`).toBe(0);
    expect(wetSwimmers).toBeGreaterThan(0);
  });
});
