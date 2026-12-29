/**
 * Fire vents (ETH-311): the terrain, the Burning they give, how the AI goes round them, and the ember-touched who
 * don't care. Hand-built floors drawn with `^`, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { TERRAIN } from '../../src/content';
import {
  checkInvariants,
  chooseRule,
  CODEX_TRACKER,
  createRun,
  deserialize,
  explored,
  floorPathGrid,
  getEntity,
  getFloor,
  getMemory,
  isWalkable,
  memoryPathGrid,
  parseFloorText,
  performAction,
  planToText,
  serialize,
  spawnMonster,
  step,
  STEP_COST,
  Terrain,
  TERRAIN_IDS,
  VENT_PATH_COST,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, MonsterOverlay, RunState, SimEvent } from '../../src/sim';
import { ensureStats } from '../../src/sim/stats/statuses';
import { walksFire } from '../../src/sim/entities';
import { logLines } from '../../src/ui/shell/text';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const EMBER: MonsterOverlay = { templates: ['template.ember_touched'] };
const RAT = 'monster.gloam_rat';
const E = { x: 1, y: 0 };

function setup(floorText: string[], seed = 1): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], floorText, monsters: false }, seed);
  return { state, hero: getEntity(state, state.party[0] as EntityId) as ActorEntity };
}

/** The party knows the whole floor, so its memory grid matches the real one. */
function knowAll(state: RunState): void {
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
}

const onVent = (state: RunState, actor: ActorEntity): boolean => {
  const terrain = getFloor(state, 'd1').terrain;
  return terrain.cells[actor.pos.y * terrain.width + actor.pos.x] === Terrain.FireVent;
};

const burning = (actor: ActorEntity) => actor.stats?.statuses.find((s) => s.status === 'status.burning');

/** A monster that has seen the party and is after it. */
function chaser(state: RunState, x: number, y: number, overlay?: MonsterOverlay): ActorEntity {
  const rat = spawnMonster(state, 'monster.pit_badger', 'd1', { x, y }, overlay) as ActorEntity;
  rat.monster = { ...(rat.monster as NonNullable<ActorEntity['monster']>), sighted: true };
  return rat;
}

describe('the terrain', () => {
  it('has code 3, a glyph, walkability and a floor-text mark', () => {
    expect(Terrain.FireVent).toBe(3);
    expect(TERRAIN_IDS[3]).toBe('terrain.fire_vent');
    expect(TERRAIN.get('terrain.fire_vent').glyph).toEqual({ ch: '^', color: '#e2602c' });
    expect(isWalkable(Terrain.FireVent)).toBe(true);
    const rows = ['#####', '#@^^#', '#.^.#', '#####'];
    const plan = parseFloorText(rows);
    expect(plan.terrain.get(2, 1)).toBe(Terrain.FireVent);
    expect(planToText(plan)).toEqual(rows);
  });

  it('is seen across and counts toward the explored total', () => {
    const { state } = setup(['#####', '#@^.#', '#####']);
    step(state, []);
    expect(getMemory(state, 'd1').terrain.cells[1 * 5 + 3]).toBe(Terrain.Floor + 1);
    expect(explored(state, 'd1').total).toBe(3);
  });
});

describe('burning', () => {
  const MAP = ['########', '#@^^...#', '########'];

  it('catches on stepping in, with a line that names the vent, and bites at the next turn', () => {
    const { state, hero } = setup(MAP);
    delete (hero as { ai?: unknown }).ai;
    const events: SimEvent[] = [];
    performAction(state, hero, { id: 'move', dir: E }, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    expect(burning(hero)?.remaining).toBe(2);
    expect(events.map((e) => e.type)).toContain('ventScorched');
    const [line] = logLines(events.filter((e) => e.type === 'ventScorched').map((event, seq) => ({ seq, event })), () => 'Mira');
    expect(line?.text).toBe('Mira is scorched by a fire vent.');
    const hp = hero.actor.hp;
    const next = [...step(state, []), ...step(state, [])];
    expect(hero.actor.hp).toBeLessThan(hp);
    expect(next.some((e) => e.type === 'damaged' && e.actor === hero.id)).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps burning while standing there, saying the vent only once, and goes out off it', () => {
    const { state, hero } = setup(MAP);
    delete (hero as { ai?: unknown }).ai;
    hero.actor.queued = { id: 'move', dir: E };
    const events = step(state, []);
    for (let i = 0; i < 6; i++) events.push(...step(state, []));
    expect(onVent(state, hero)).toBe(true);
    expect(burning(hero)).toBeDefined();
    expect(events.filter((e) => e.type === 'ventScorched')).toHaveLength(1);
    hero.pos = { x: 5, y: 1 };
    for (let i = 0; i < 4; i++) step(state, []);
    expect(burning(hero)).toBeUndefined();
  });

  it('can kill, and the death follows the vent’s line', () => {
    const { state, hero } = setup(MAP);
    delete (hero as { ai?: unknown }).ai;
    hero.actor.hp = 1;
    hero.actor.queued = { id: 'move', dir: E };
    const events = step(state, []);
    for (let i = 0; i < 4; i++) events.push(...step(state, []));
    const types = events.map((e) => e.type);
    expect(types.indexOf('ventScorched')).toBeGreaterThanOrEqual(0);
    expect(types.indexOf('fell')).toBeGreaterThan(types.indexOf('ventScorched'));
    expect(events.find((e) => e.type === 'runEnded')).toMatchObject({ outcome: 'wipe', cause: 'Mira died burning on floor 1.' });
  });

  it('leaves the ember-touched alone, and keeps that through a save', () => {
    const { state, hero } = setup(MAP);
    hero.pos = { x: 6, y: 1 };
    delete (hero as { ai?: unknown }).ai;
    const rat = spawnMonster(state, RAT, 'd1', { x: 4, y: 1 }, EMBER) as ActorEntity;
    rat.actor.hp = 500;
    expect(walksFire(rat)).toBe(true);
    const events: SimEvent[] = [];
    performAction(state, rat, { id: 'move', dir: { x: -1, y: 0 } }, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    for (let i = 0; i < 4; i++) events.push(...step(state, []));
    expect(events.filter((e) => e.type === 'ventScorched')).toEqual([]);
    expect(burning(rat)).toBeUndefined();
    const loaded = deserialize(serialize(state));
    expect(walksFire(getEntity(loaded, rat.id))).toBe(true);
    expect(walksFire(getEntity(loaded, hero.id))).toBe(false);
  });

  it('hides Burning lines and Codex discovery for an unseen monster scorched by a vent (ETH-438)', () => {
    const { state, hero } = setup(['##########', '#@.#.^..##', '##########']);
    delete (hero as { ai?: unknown }).ai;
    step(state, []);
    const rat = spawnMonster(state, RAT, 'd1', { x: 6, y: 1 }) as ActorEntity;
    ensureStats(rat).base.hp = 500;
    rat.actor.hp = 500;
    const events: SimEvent[] = [];
    performAction(state, rat, { id: 'move', dir: { x: -1, y: 0 } }, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    expect(burning(rat)).toBeDefined();
    for (let i = 0; i < 6; i++) events.push(...step(state, []));
    const scorched = events.filter((e) => e.type === 'ventScorched');
    const applied = events.filter((e) => e.type === 'statusApplied' && e.status === 'status.burning');
    const expired = events.filter((e) => e.type === 'statusExpired' && e.status === 'status.burning');
    const burnDamage = events.filter((e) => e.type === 'damaged' && e.source === 'status.burning');
    expect(scorched.length).toBeGreaterThanOrEqual(1);
    expect(applied.length).toBeGreaterThanOrEqual(1);
    expect(burnDamage.length).toBeGreaterThanOrEqual(1);
    expect(expired.length).toBeGreaterThanOrEqual(1);
    for (const e of [...scorched, ...applied, ...expired, ...burnDamage]) {
      expect((e as { visible?: false }).visible, e.type).toBe(false);
      expect(e, e.type).not.toHaveProperty('actorDef');
      expect(e, e.type).not.toHaveProperty('names');
    }
    const partyOnly = (id: EntityId) => (state.party.includes(id) ? 'Mira' : `#${id}`);
    expect(logLines(events.map((event, seq) => ({ seq, event })), partyOnly)).toEqual([]);
    expect(events.reduce(CODEX_TRACKER.reduce, CODEX_TRACKER.init())).not.toHaveProperty(['status.burning']);
  });

  it('discovers Burning once the party sees an unseen vent-scorched monster still alight, and names visible ones without #id (ETH-438, ETH-391)', () => {
    const { state, hero } = setup(['##########', '#@+^..>..#', '##########']);
    delete (hero as { ai?: unknown }).ai;
    const rat = spawnMonster(state, RAT, 'd1', { x: 4, y: 1 }) as ActorEntity;
    ensureStats(rat).base.hp = 500;
    rat.actor.hp = 500;
    ensureStats(rat).base.speed = 0;
    const events: SimEvent[] = [];
    performAction(state, rat, { id: 'move', dir: { x: -1, y: 0 } }, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    expect(burning(rat)).toBeDefined();
    expect(events.reduce(CODEX_TRACKER.reduce, CODEX_TRACKER.init())).not.toHaveProperty(['status.burning']);
    hero.actor.queued = { id: 'openDoor', dir: { x: 1, y: 0 } };
    const seen = step(state, []);
    expect(seen.some((e) => e.type === 'statusSighted' && e.status === 'status.burning')).toBe(true);
    expect([...events, ...seen].reduce(CODEX_TRACKER.reduce, CODEX_TRACKER.init())).toHaveProperty(['status.burning'], ['seen']);

    const { state: openState, hero: openHero } = setup(['########', '#@.^...#', '########']);
    delete (openHero as { ai?: unknown }).ai;
    step(openState, []);
    const visibleRat = spawnMonster(openState, RAT, 'd1', { x: 4, y: 1 }) as ActorEntity;
    ensureStats(visibleRat).base.hp = 500;
    visibleRat.actor.hp = 500;
    const visibleEvents: SimEvent[] = [];
    performAction(openState, visibleRat, { id: 'move', dir: { x: -1, y: 0 } }, (e) => visibleEvents.push({ ...e, turn: 0 } as SimEvent));
    const partyOnly = (id: EntityId) => (openState.party.includes(id) ? 'Mira' : `#${id}`);
    const lines = logLines(visibleEvents.map((event, seq) => ({ seq, event })), partyOnly).map((l) => l.text);
    expect(lines.some((t) => t.startsWith('The gloam rat is scorched by a fire vent.'))).toBe(true);
    expect(lines.some((t) => t.startsWith('The gloam rat is Burning'))).toBe(true);
    expect(lines.every((t) => !/#\d+/.test(t))).toBe(true);
  });
});

describe('going round', () => {
  // The straight way to the stairs is over one vent; the way round is longer.
  const BYPASS = ['#########', '#@.^...>#', '#..^....#', '#..^....#', '#.......#', '#########'];
  const ONLY = ['########', '#@.^^.>#', '########'];

  it('charges a vent dearly on the real and the remembered floor, and a firewalker nothing extra', () => {
    const { state } = setup(BYPASS);
    knowAll(state);
    const i = 1 * 9 + 3;
    expect(floorPathGrid(state, 'd1').cost[i]).toBe(VENT_PATH_COST);
    expect(memoryPathGrid(state, 'd1').cost[i]).toBe(VENT_PATH_COST);
    expect(floorPathGrid(state, 'd1', { firewalker: true }).cost[i]).toBe(STEP_COST);
    expect(memoryPathGrid(state, 'd1', { firewalker: true }).cost[i]).toBe(STEP_COST);
    expect(floorPathGrid(setup(['####', '#@.#', '####']).state, 'd1').vents).toBeUndefined();
  });

  /** Walks the AI party until it takes the stairs, noting whether it ever stood on a vent. */
  function walk(rows: string[], seed: number): { stood: boolean; left: boolean } {
    const { state, hero } = setup(rows, seed);
    let stood = false;
    let left = false;
    for (let i = 0; i < 200 && !left; i++) {
      const events = step(state, []);
      left = events.some((e) => e.type === 'tookStairs');
      if (!left) stood ||= onVent(state, hero);
    }
    return { stood, left };
  }

  it('keeps the party off vents when there is a way round', () => {
    for (let seed = 1; seed <= 5; seed++) expect(walk(BYPASS, seed), `seed ${seed}`).toEqual({ stood: false, left: true });
  });

  it('lets the party cross when it is the only way', () => {
    expect(walk(ONLY, 1)).toEqual({ stood: true, left: true });
  });

  /** Steps until the rat is beside the hero, noting whether it ever stood on a vent. */
  function chase(rows: string[], x: number, overlay?: MonsterOverlay): { stood: boolean; reached: boolean } {
    const { state, hero } = setup(rows);
    delete (hero as { ai?: unknown }).ai;
    hero.actor.hp = 9999;
    hero.pos = { x: 1, y: 1 };
    const rat = chaser(state, x, 1, overlay);
    rat.actor.hp = 500;
    let stood = false;
    for (let i = 0; i < 80; i++) {
      step(state, []);
      stood ||= onVent(state, rat);
      if (Math.max(Math.abs(rat.pos.x - hero.pos.x), Math.abs(rat.pos.y - hero.pos.y)) === 1) return { stood, reached: true };
    }
    return { stood, reached: false };
  }

  const CHASE = ['##########', '#@..^...>#', '#...^....#', '#...^....#', '#........#', '##########'];

  it('sends an ordinary monster round, over only when it must, and an ember-touched one straight', () => {
    expect(chase(CHASE, 7), 'round').toEqual({ stood: false, reached: true });
    expect(chase(['########', '#@^^^..#', '########'], 6), 'only way').toEqual({ stood: true, reached: true });
    expect(chase(CHASE, 7, EMBER), 'ember').toEqual({ stood: true, reached: true });
  });

  it('lets someone fleeing cross when the dry way is the worse one', () => {
    const { state, hero } = setup(['##########', '#...^.@..#', '##########']);
    knowAll(state);
    const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 8, y: 1 }) as AiActor;
    badger.ai.rules = [];
    delete badger.ai.tactics;
    hero.actor.hp = Math.max(1, Math.round(hero.actor.hp * 0.2));
    const choice = chooseRule({ state, actor: hero as AiActor });
    expect(choice?.action).toBe('act.flee');
    expect(choice?.request).toMatchObject({ id: 'flee', dir: { x: -1, y: 0 } });
  });
});
