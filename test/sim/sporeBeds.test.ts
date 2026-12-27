/**
 * Spore beds (ETH-325): the terrain, its slow step and Drowsy, the natives who feel neither, how pathing prices it,
 * what may be put on it during a run, and where generation lays it. Hand-built floors drawn with `"`, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, MONSTERS, TERRAIN } from '../../src/content';
import type { Effect } from '../../src/content';
import { DIRS_8, Rng, seedState } from '../../src/core';
import type { Grid, Pos } from '../../src/core';
import {
  buildThreatFleeMap,
  checkInvariants,
  chooseRule,
  CODEX_TRACKER,
  createRun,
  deserialize,
  floorPathGrid,
  floorStratumDef,
  getEntity,
  getFloor,
  getMemory,
  isFirmGround,
  isWalkable,
  memoryPathGrid,
  parseFloorText,
  performAction,
  planFloor,
  planToText,
  serialize,
  snapshot,
  SPORE_STEP_COST,
  spawnMonster,
  STATE_VERSION,
  step,
  STEP_COST,
  stepToward,
  surgeFloor,
  Terrain,
  TERRAIN_IDS,
  WATER_PATH_COST,
} from '../../src/sim';
import type { ActorEntity, AiActor, Entity, EntityId, FloorPlan, RunConfig, RunState, SimEvent } from '../../src/sim';
import { hatchBlocker } from '../../src/sim/abilities/hatch';
import { EFFECT_PULL } from '../../src/sim/abilities/pull';
import { EFFECT_PUSH_BACK } from '../../src/sim/abilities/pushBack';
import { findReviveSpot } from '../../src/sim/abilities/reviveEffects';
import { ACT_TETHER_WANDER, patrolInvariantProblems } from '../../src/sim/combat/groupAi';
import { buildSurgeFloorContext } from '../../src/sim/combat/surgeContext';
import { stepCost } from '../../src/sim/coreActions';
import { isSporeNative } from '../../src/sim/entities';
import { sendGroup } from '../../src/sim/floors/arrivals';
import { arrivalTile, ensureFloor } from '../../src/sim/floors/dungeon';
import { BED_CLEARANCE, BED_PATCH_MAX, BED_PATCH_MIN } from '../../src/sim/sporeBeds';
import { tileSubject } from '../../src/ui/map/scene';
import { logLines } from '../../src/ui/shell/text';
import { buildRunConfig, defaultRunChoices, newProfile } from '../../src/meta';
import { useSimStore } from '../../src/ui/stores/simStore';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const ALLY = { name: 'Oren', classId: 'class.vanguard', raceId: 'race.human' };
const RAT = 'monster.gloam_rat';
const NATIVES = ['monster.mossling', 'monster.moss_tender', 'monster.spore_puff', 'monster.lantern_cap', 'monster.dustcap', 'monster.elder_brightcap'];
const E = { x: 1, y: 0 };
const W = { x: -1, y: 0 };

function setup(floorText: string[], seed = 1, config: Partial<RunConfig> = {}): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], floorText, monsters: false, ...config }, seed);
  return { state, hero: getEntity(state, state.party[0] as EntityId) as ActorEntity };
}

/** The same, with the party's AI switched off so only the test moves anyone. */
function still(floorText: string[], seed = 1): { state: RunState; hero: ActorEntity } {
  const made = setup(floorText, seed);
  delete (made.hero as { ai?: unknown }).ai;
  return made;
}

function knowAll(state: RunState): void {
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
}

const drowsy = (actor: ActorEntity) => actor.stats?.statuses.find((s) => s.status === 'status.drowsy');

function collect(): { events: SimEvent[]; emit: (e: object) => void } {
  const events: SimEvent[] = [];
  return { events, emit: (e) => void events.push({ ...e, turn: 0 } as SimEvent) };
}

function move(state: RunState, actor: ActorEntity, dir: Pos, id: 'move' | 'swap' = 'move'): SimEvent[] {
  const { events, emit } = collect();
  performAction(state, actor, { id, dir }, emit);
  return events;
}

function monster(state: RunState, def: string, x: number, y: number): ActorEntity {
  const made = spawnMonster(state, def, 'd1', { x, y }) as AiActor;
  made.ai.rules = [];
  delete made.ai.tactics;
  return made;
}

describe('the terrain', () => {
  it('has code 4, a glyph of its own, walkability and a floor-text mark', () => {
    expect(Terrain.SporeBed).toBe(4);
    expect(TERRAIN_IDS[4]).toBe('terrain.spore_bed');
    const def = TERRAIN.get('terrain.spore_bed');
    expect(def.description).toContain('Fungi and Mossfolk');
    for (const other of TERRAIN.all().filter((t) => t.id !== def.id)) {
      expect(def.glyph.ch).not.toBe(other.glyph.ch);
      expect(def.glyph.color).not.toBe(other.glyph.color);
    }
    expect(isWalkable(Terrain.SporeBed)).toBe(true);
    expect(isFirmGround(Terrain.SporeBed)).toBe(true);
    expect([Terrain.Wall, Terrain.DeepWater, Terrain.FireVent].map(isFirmGround)).toEqual([false, false, false]);
    const rows = ['#####', '#@""#', '#.".#', '#####'];
    const plan = parseFloorText(rows);
    expect(plan.terrain.get(2, 1)).toBe(Terrain.SporeBed);
    expect(planToText(plan)).toEqual(rows);
  });

  it('is explained on hover', () => {
    const { state } = setup(['#####', '#@".#', '#####']);
    step(state, []);
    expect(tileSubject(snapshot(state), { x: 2, y: 1 })).toBe('terrain.spore_bed');
  });
});

describe('stepping on', () => {
  const MAP = ['########', '#@.""".#', '########'];

  it('costs a step half again, and a native nothing extra', () => {
    const { state, hero } = still(MAP);
    hero.pos = { x: 2, y: 1 };
    expect(stepCost(state, hero, E)).toBe(SPORE_STEP_COST);
    expect(SPORE_STEP_COST).toBe(150);
    expect(stepCost(state, hero, W)).toBe(100);
    const moss = monster(state, 'monster.mossling', 6, 1);
    expect(stepCost(state, moss, W)).toBe(100);
    moss.pos = { x: 1, y: 1 };
    const rat = monster(state, RAT, 6, 1);
    expect(stepCost(state, rat, W)).toBe(150);
  });

  it('makes a party member Drowsy for 3 turns from firm ground, renews nothing inside the patch, and says so', () => {
    const { state, hero } = still(MAP);
    hero.pos = { x: 2, y: 1 };
    const events = move(state, hero, E);
    const applied = events.find((e) => e.type === 'statusApplied') as { status: string; turns: number; resisted?: number };
    // 3 turns, less what the walker's own status resistance takes off.
    expect([applied.status, applied.turns + (applied.resisted ?? 0)]).toEqual(['status.drowsy', 3]);
    const landed = drowsy(hero)?.remaining;
    expect(landed).toBe(applied.turns);
    expect(events.filter((e) => e.type === 'sporeBedCrossed')).toHaveLength(1);
    const [line] = logLines(events.filter((e) => e.type === 'sporeBedCrossed').map((event, seq) => ({ seq, event })), () => 'Mira');
    expect(line?.text).toBe('Mira sinks into a spore bed. Each step onto one is slow, and going in brings on drowsiness.');
    (drowsy(hero) as { remaining: number }).remaining = 1;
    const deeper = move(state, hero, E);
    expect(drowsy(hero)?.remaining).toBe(1);
    expect(deeper.some((e) => e.type === 'sporeBedCrossed' || e.type === 'statusApplied')).toBe(false);
    move(state, hero, E);
    move(state, hero, E);
    move(state, hero, W);
    expect(drowsy(hero)?.remaining).toBe(landed);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('counts a step from deep water', () => {
    const { state, hero } = still(['#####', '#@~"#', '#####']);
    hero.pos = { x: 2, y: 1 };
    move(state, hero, E);
    expect(drowsy(hero)).toBeDefined();
  });

  it.each(NATIVES)('leaves %s alone', (def) => {
    const { state } = still(['#######', '#@#."##', '#######']);
    const native = monster(state, def, 3, 1);
    expect(isSporeNative(native)).toBe(true);
    move(state, native, E);
    expect(native.pos).toEqual({ x: 4, y: 1 });
    expect(drowsy(native)).toBeUndefined();
  });

  it('counts every Fungus and Mossfolk as native, and nobody else', () => {
    const { state, hero } = still(MAP);
    expect(isSporeNative(hero)).toBe(false);
    expect(isSporeNative(monster(state, RAT, 6, 1))).toBe(false);
    const families = new Set(NATIVES.map((id) => MONSTERS.get(id).family));
    expect([...families].sort()).toEqual(['family.fungi', 'family.mossfolk']);
  });

  it('makes other monsters Drowsy, and says nothing of one out of sight, even when it wakes', () => {
    const { state } = still(['##########', '#@.#..".##', '##########']);
    step(state, []);
    const rat = monster(state, RAT, 5, 1);
    const events = move(state, rat, E);
    expect(drowsy(rat)).toBeDefined();
    expect(events.some((e) => e.type === 'sporeBedCrossed')).toBe(false);
    for (let i = 0; i < 8; i++) events.push(...step(state, []));
    expect(drowsy(rat)).toBeUndefined();
    const statuses = events.filter((e) => e.type === 'statusApplied' || e.type === 'statusExpired');
    expect(statuses.map((e) => e.type)).toEqual(['statusApplied', 'statusExpired']);
    expect(statuses.every((e) => (e as { visible?: false }).visible === false)).toBe(true);
    expect(events.reduce(CODEX_TRACKER.reduce, CODEX_TRACKER.init())).not.toHaveProperty(['status.drowsy']);
  });

  it('puts Drowsy in the Codex for a monster seen stepping on', () => {
    const { state } = still(MAP);
    step(state, []);
    const rat = monster(state, RAT, 6, 1);
    rat.pos = { x: 2, y: 1 };
    const events = move(state, rat, E);
    expect(drowsy(rat)).toBeDefined();
    expect(events.reduce(CODEX_TRACKER.reduce, CODEX_TRACKER.init())).toHaveProperty(['status.drowsy'], ['seen']);
  });

  it('counts being swapped on, for the one moved onto the bed only', () => {
    const state = createRun({ party: [HERO, ALLY], floorText: ['#####', '#@."#', '#####'], monsters: false }, 1);
    const [hero, ally] = state.party.map((id) => getEntity(state, id) as ActorEntity) as [ActorEntity, ActorEntity];
    hero.pos = { x: 2, y: 1 };
    ally.pos = { x: 3, y: 1 };
    const events = move(state, hero, E, 'swap');
    expect(drowsy(hero)).toBeDefined();
    expect(drowsy(ally)).toBeUndefined();
    expect(events.filter((e) => e.type === 'sporeBedCrossed')).toHaveLength(1);
    move(state, hero, W, 'swap');
    expect(drowsy(ally)).toBeDefined();
  });

  const shove = (kind: 'pushBack' | 'pull', map: string[], at: number, from: number) => {
    const { state, hero } = still(map);
    hero.pos = { x: at, y: 1 };
    const origin = monster(state, RAT, from, 1);
    const { events, emit } = collect();
    const handler = (kind === 'pull' ? EFFECT_PULL : EFFECT_PUSH_BACK) as typeof EFFECT_PULL;
    handler.run({ state, emit, self: origin.id, other: origin.id, source: 'test', potency: 1 }, hero, { kind, tiles: 3 } as Extract<Effect, { kind: 'pull' }>);
    return { hero, events };
  };

  it('counts being shoved on, once for the whole shove', () => {
    const { hero, events } = shove('pushBack', ['########', '#.@.""##', '########'], 3, 2);
    expect(hero.pos).toEqual({ x: 5, y: 1 });
    expect(drowsy(hero)).toBeDefined();
    expect(events.filter((e) => e.type === 'statusApplied')).toHaveLength(1);
  });

  it('counts being pulled on', () => {
    const { hero } = shove('pull', ['########', '#.""@..#', '########'], 4, 1);
    expect(hero.pos).toEqual({ x: 2, y: 1 });
    expect(drowsy(hero)).toBeDefined();
  });
});

describe('pathing', () => {
  it('charges a bed as deep water, on the real and the remembered floor, and each walker by its own nature', () => {
    const { state } = setup(['#####', '#@"~#', '#####']);
    knowAll(state);
    const [bed, water] = [1 * 5 + 2, 1 * 5 + 3];
    for (const build of [floorPathGrid, memoryPathGrid]) {
      expect([build(state, 'd1').cost[bed], build(state, 'd1').cost[water]]).toEqual([WATER_PATH_COST, WATER_PATH_COST]);
      const swimmer = build(state, 'd1', { swimmer: true });
      expect([swimmer.cost[bed], swimmer.cost[water], swimmer.water?.[bed], swimmer.water?.[water]]).toEqual([WATER_PATH_COST, STEP_COST, 1, 0]);
      const native = build(state, 'd1', { sporeNative: true });
      expect([native.cost[bed], native.cost[water], native.water?.[bed], native.water?.[water]]).toEqual([STEP_COST, WATER_PATH_COST, 0, 1]);
    }
    expect(floorPathGrid(setup(['#####', '#@".#', '#####']).state, 'd1', { sporeNative: true }).water).toBeUndefined();
  });

  /** Walks the AI party until it takes the stairs, listing where it stood. */
  function walk(rows: string[], seed: number): { trail: Pos[]; stood: boolean; left: boolean } {
    const { state, hero } = setup(rows, seed);
    // Known from the start, so the walk to the stairs is the pathing and not the exploring.
    knowAll(state);
    const trail = [{ ...hero.pos }];
    let left = false;
    for (let i = 0; i < 300 && !left; i++) {
      left = step(state, []).some((e) => e.type === 'tookStairs');
      const last = trail.at(-1) as Pos;
      if (!left && (last.x !== hero.pos.x || last.y !== hero.pos.y)) trail.push({ ...hero.pos });
    }
    const terrain = parseFloorText(rows).terrain;
    return { trail, stood: trail.some((p) => terrain.get(p.x, p.y) === Terrain.SporeBed), left };
  }

  it('takes a short detour round', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { stood, left } = walk(['########', '#@""".>#', '#......#', '########'], seed);
      expect({ stood, left }, `seed ${seed}`).toEqual({ stood: false, left: true });
    }
  });

  it('refuses a long one', () => {
    const rows = ['##########', '#@.."...>#', '#.######.#', '#.######.#', '#.######.#', '#.######.#', '#........#', '##########'];
    const { stood, left } = walk(rows, 1);
    expect({ stood, left }).toEqual({ stood: true, left: true });
  });

  it('crosses when it is the only way, without ever stepping back', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { trail, stood, left } = walk(['##########', '#@.""""">#', '##########'], seed);
      expect({ stood, left }, `seed ${seed}`).toEqual({ stood: true, left: true });
      const xs = trail.map((p) => p.x);
      expect(xs, `seed ${seed}`).toEqual([...xs].sort((a, b) => a - b));
    }
  });

  it.each([
    ['left', ['###########', '#..""@....#', '#####.#####', '#####.#####', '###########'], 1],
    ['right', ['###########', '#....@""..#', '#####.#####', '#####.#####', '###########'], -1],
  ])('keeps someone fleeing off the beds on the %s', (_, rows, away) => {
    const { state, hero } = setup(rows);
    knowAll(state);
    monster(state, 'monster.pit_badger', 5, 3);
    hero.actor.hp = Math.max(1, Math.round(hero.actor.hp * 0.2));
    const paths = memoryPathGrid(state, 'd1');
    expect(stepToward(paths, buildThreatFleeMap(paths, [{ x: 5, y: 3 }]), hero.pos)).toEqual({ x: away, y: 0 });
    const choice = chooseRule({ state, actor: hero as AiActor });
    expect(choice?.action).toBe('act.flee');
    expect(choice?.request).toMatchObject({ id: 'flee', dir: { x: away, y: 0 } });
  });
});

describe('a bed is ground to put things on', () => {
  // Each map twice: with beds and as plain floor. Whatever goes on the floor goes on the beds.
  const HALL = ['############', '#<.........#', '#..""""""""#', '#..""""""""#', '#..""""""""#', '############'];
  const PLAIN = HALL.map((r) => r.replaceAll('"', '.'));
  const both = <T>(run: (state: RunState, hero: ActorEntity) => T): [T, T] =>
    [HALL, PLAIN].map((rows) => {
      const { state, hero } = still(rows.map((r, y) => (y === 1 ? r.replace('#<.', '#<@') : r)));
      return run(state, hero);
    }) as [T, T];

  it('for an arrival tile', () => {
    const [bed, plain] = both((state) => arrivalTile(state, 'd1', { x: 8, y: 3 }));
    expect(bed).toEqual({ x: 8, y: 3 });
    expect(bed).toEqual(plain);
  });

  it('for an arriving group', () => {
    const [bed, plain] = both((state) => {
      state.config.monsters = true;
      const at: Pos[] = [];
      sendGroup(state, 'd1', 'test/group', 3, (arrival) => void at.push(arrival.pos));
      return at;
    });
    expect(bed.length).toBeGreaterThan(0);
    expect(bed).toEqual(plain);
    expect(bed.some((p) => HALL[p.y]?.[p.x] === '"')).toBe(true);
  });

  // Its route bias is measured in path cost, which beds change, so the two maps need not match tile for tile.
  it('for a return-trip surge, its patrols included', () => {
    const [bed, plain] = both((state) => {
      state.config.monsters = true;
      surgeFloor(state, 'd1', { x: 1, y: 1 }, 1, { min: 8, max: 8 });
      expect(patrolInvariantProblems(state)).toEqual([]);
      return Object.values(state.entities)
        .filter((e) => e.monster !== undefined)
        .map((e) => ({ pos: e.pos, patrol: e.monster?.patrol?.waypoints }));
    });
    expect(bed.length).toBe(plain.length);
    expect(bed.some((m) => HALL[m.pos.y]?.[m.pos.x] === '"')).toBe(true);
  });

  it('for a revival', () => {
    const [bed, plain] = both((state, hero) => {
      hero.pos = { x: 8, y: 3 };
      return findReviveSpot(state, undefined, hero);
    });
    expect(bed).toEqual({ x: 8, y: 3 });
    expect(bed).toEqual(plain);
  });

  it('for a hatchling', () => {
    const ability = ABILITIES.all().find((a) => a.effects.some((e) => e.effect.kind === 'hatch'));
    if (ability === undefined) throw new Error('no hatching ability');
    const { state } = still(['#####', '#@#"#', '###"#', '#####']);
    const nurse = monster(state, 'monster.husk_nurse', 3, 1);
    expect(hatchBlocker(state, nurse, ability)).toBeNull();
  });

  it('for a monster roaming back to a home room that is all bed', () => {
    const { state } = still(['########', '#@#.""##', '########']);
    const rat = monster(state, RAT, 3, 1);
    (rat.monster as NonNullable<ActorEntity['monster']>).homeRoom = { x: 4, y: 1, w: 2, h: 1 };
    const found = ACT_TETHER_WANDER.resolve({ state, actor: rat as AiActor }, {});
    expect(found).toHaveProperty('request');
    expect((found as { request: object }).request).toMatchObject({ id: 'move', dir: E });
  });

  it('for the party starting the run', () => {
    const state = createRun({ party: [HERO, ALLY], floorText: ['####', '#@"#', '####'], monsters: false }, 1);
    expect(state.party.map((id) => getEntity(state, id).pos)).toContainEqual({ x: 2, y: 1 });
  });
});

describe('the log', () => {
  it('takes only the first crossing of a run', () => {
    useSimStore.getState().reset();
    const crossed = (actor: number): SimEvent => ({ type: 'sporeBedCrossed', actor, floor: 'd1', pos: { x: 1, y: 1 }, turn: 1 });
    useSimStore.getState().receiveEvents([crossed(1), crossed(2)]);
    useSimStore.getState().receiveEvents([crossed(1)]);
    expect(useSimStore.getState().events).toHaveLength(1);
    useSimStore.getState().reset();
    useSimStore.getState().receiveEvents([crossed(1)]);
    expect(useSimStore.getState().events).toHaveLength(1);
  });
});

describe('placement', () => {
  const PARTY = [HERO];
  const underfold = (seed: number, sporeBeds: boolean): RunState =>
    createRun({ party: PARTY, dungeonId: 'dungeon.underfold', traps: true, ...(sporeBeds ? { sporeBeds: true as const } : {}) }, seed);

  const gap = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

  /** The sizes of the bed patches, by 8-way neighbors. */
  function patches(terrain: Grid): number[] {
    const seen = new Set<number>();
    const sizes: number[] = [];
    for (let i = 0; i < terrain.cells.length; i++) {
      if (terrain.cells[i] !== Terrain.SporeBed || seen.has(i)) continue;
      const queue = [i];
      seen.add(i);
      for (const at of queue) {
        const x = at % terrain.width;
        const y = (at - x) / terrain.width;
        for (const d of DIRS_8) {
          const n = (y + d.y) * terrain.width + x + d.x;
          if (!terrain.inBounds(x + d.x, y + d.y) || seen.has(n) || terrain.cells[n] !== Terrain.SporeBed) continue;
          seen.add(n);
          queue.push(n);
        }
      }
      sizes.push(queue.length);
    }
    return sizes;
  }

  /** True if a 4-way walk over plain floor joins the two. */
  function firmRoute(terrain: Grid, from: Pos, to: Pos): boolean {
    const queue = [from];
    const seen = new Set([from.y * terrain.width + from.x]);
    for (const p of queue) {
      if (p.x === to.x && p.y === to.y) return true;
      for (const d of DIRS_8.filter((d) => d.x === 0 || d.y === 0)) {
        const n = { x: p.x + d.x, y: p.y + d.y };
        const k = n.y * terrain.width + n.x;
        if (!terrain.inBounds(n.x, n.y) || seen.has(k) || terrain.get(n.x, n.y) !== Terrain.Floor) continue;
        seen.add(k);
        queue.push(n);
      }
    }
    return false;
  }

  const placedOn = (plan: FloorPlan): Pos[] => [
    ...plan.starts,
    ...plan.features.map((f) => f.pos),
    ...(plan.items ?? []).map((i) => i.pos),
    ...(plan.traps ?? []).map((t) => t.pos),
    ...(plan.spawns ?? []).flatMap((s) => [s.pos as Pos, ...(s.monster?.patrol?.waypoints ?? [])]),
  ];

  it('lays about a tenth of each Warren floor, in patches, clear of everything, leaving a firm route', () => {
    let floors = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const state = underfold(seed, true);
      for (const [floorId, node] of Object.entries(state.dungeon.nodes)) {
        if (node.depth > 3) continue;
        const where = `seed ${seed} ${floorId}`;
        expect(floorStratumDef(state, floorId)?.id, where).toBe('stratum.mycelial_warren');
        const plan = planFloor(state, floorId);
        const { terrain } = plan;
        floors++;
        let open = 0;
        let beds = 0;
        for (const code of terrain.cells) {
          if (isWalkable(code)) open++;
          if (code === Terrain.SporeBed) beds++;
        }
        expect(beds / open, where).toBeGreaterThan(0.07);
        expect(beds / open, where).toBeLessThan(0.105);
        for (const size of patches(terrain)) {
          expect(size, where).toBeGreaterThanOrEqual(BED_PATCH_MIN);
          expect(size, where).toBeLessThanOrEqual(BED_PATCH_MAX);
        }
        for (const p of placedOn(plan)) expect(terrain.get(p.x, p.y), where).not.toBe(Terrain.SporeBed);
        const ways = plan.features.filter((f) => f.feature.kind === 'stairs' || f.feature.kind === 'gate').map((f) => f.pos);
        if (plan.section !== undefined) ways.push(plan.section.gate);
        for (let i = 0; i < terrain.cells.length; i++) {
          if (terrain.cells[i] !== Terrain.SporeBed) continue;
          const tile = { x: i % terrain.width, y: Math.floor(i / terrain.width) };
          for (const way of ways) expect(gap(way, tile), where).toBeGreaterThan(BED_CLEARANCE);
        }
        expect(plan.section?.stored?.terrain.cells.includes(Terrain.SporeBed) ?? false, where).toBe(false);
        const stairs = (dir: 'up' | 'down') => plan.features.filter((f) => f.feature.kind === 'stairs' && f.feature.dir === dir).map((f) => f.pos);
        for (const down of stairs('down')) expect(firmRoute(terrain, stairs('up')[0] as Pos, down), where).toBe(true);
      }
    }
    expect(floors).toBeGreaterThanOrEqual(60);
  });

  it('changes nothing but the ground of Warren floors, and nothing below them', () => {
    const on = underfold(4, true);
    const off = underfold(4, false);
    for (const [floorId, node] of Object.entries(on.dungeon.nodes)) {
      const with_ = planFloor(on, floorId);
      const without = planFloor(off, floorId);
      expect(without.terrain.cells.includes(Terrain.SporeBed)).toBe(false);
      if (node.depth <= 3) {
        expect(with_.terrain.cells.includes(Terrain.SporeBed)).toBe(true);
        for (let i = 0; i < with_.terrain.cells.length; i++) if (with_.terrain.cells[i] === Terrain.SporeBed) with_.terrain.cells[i] = Terrain.Floor;
      }
      expect(with_, floorId).toEqual(without);
    }
  });

  it('gives the return surge the same rooms and corridor tiles with and without beds', () => {
    let beds = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const [on, off] = [underfold(seed, true), underfold(seed, false)];
      for (const [floorId, node] of Object.entries(on.dungeon.nodes)) {
        if (node.depth > 3) continue;
        const contextOf = (state: RunState) => {
          const floor = ensureFloor(state, floorId);
          beds += floor.terrain.cells.filter((c) => c === Terrain.SporeBed).length;
          const arrival = floor.entities.map((id) => state.entities[id]).find((e) => e?.feature?.kind === 'stairs' && e.feature.dir === 'down');
          return buildSurgeFloorContext(state, floorId, (arrival as Entity).pos, {}, new Rng(seedState(seed, 'surge')));
        };
        const [with_, without] = [contextOf(on), contextOf(off)];
        expect(with_?.rooms, `seed ${seed} ${floorId}`).toEqual(without?.rooms);
        expect(with_?.corridorTiles, `seed ${seed} ${floorId}`).toEqual(without?.corridorTiles);
      }
    }
    expect(beds).toBeGreaterThan(0);
  });

  it('leaves the Old Delve as it was', () => {
    const on = createRun({ party: PARTY, depth: 6, traps: true, sporeBeds: true }, 7);
    const off = createRun({ party: PARTY, depth: 6, traps: true }, 7);
    for (const floorId of Object.keys(on.dungeon.nodes)) expect(planFloor(on, floorId)).toEqual(planFloor(off, floorId));
  });

  it('lasts through a save, and a run saved before beds loads with none', () => {
    const state = underfold(2, true);
    expect(getFloor(state, 'd1').terrain.cells.includes(Terrain.SporeBed)).toBe(true);
    const loaded = deserialize(serialize(state));
    expect(serialize(loaded)).toBe(serialize(state));
    expect(checkInvariants(loaded)).toEqual([]);
    const old = JSON.parse(serialize(underfold(2, false))) as { version: number };
    old.version = 71;
    const migrated = deserialize(JSON.stringify(old));
    expect(migrated.version).toBe(STATE_VERSION);
    expect(migrated.config.sporeBeds).toBeUndefined();
    expect(planFloor(migrated, 'd2').terrain.cells.includes(Terrain.SporeBed)).toBe(false);
  });
});

describe('spore beds (ETH-325)', () => {
  it('are switched on for every run Prepare starts', () => {
    expect(buildRunConfig(newProfile(), defaultRunChoices(), 3).sporeBeds).toBe(true);
  });
});
