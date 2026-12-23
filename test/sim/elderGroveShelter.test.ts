/**
 * Every way a monster moves or appears, held off the curtain and the clearing behind it (ETH-305),
 * and the sight the curtain blocks. Hand-built floors:
 *
 *     x 01234567890123
 *     y1 ......#.....        the curtain (|) hangs at (7, 3), the clearing is x 8..11
 *     y3 ......|.....
 */
import { describe, expect, it } from 'vitest';
import { FEATURE_WILLOW_CURTAIN, defineEncounter, FEATURE_CACHE } from '../../src/content';
import type { Pos } from '../../src/core';
import {
  addEntity,
  arrivalTile,
  buildGoalMap,
  checkInvariants,
  createRun,
  curtainsOn,
  encounterPart,
  floorPathGrid,
  getEntity,
  getFloor,
  getMemory,
  isSheltered,
  memoryPathGrid,
  moveEntity,
  perceiveParty,
  respawnFloor,
  ruleDecide,
  sightBlockers,
  spawnMonster,
  step,
  stepBlocker,
  surgeFloor,
  snapshot,
  UNREACHABLE,
  validateAction,
  zoneTiles,
} from '../../src/sim';
import type { ActorEntity, Decide, Entity, EntityId, RunState } from '../../src/sim';
import { EFFECT_PUSH_BACK } from '../../src/sim/abilities/pushBack';
import { isValidTileTarget } from '../../src/sim/abilities/targets';
import { fieldOfView } from '../../src/sim/perception';
import { areaTilesAt, openFloorBlocker, reachableTiles } from '../../src/ui/input/targetSight';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const ALLY = { name: 'Tam', classId: 'class.vanguard', raceId: 'race.human' };
const RAT = 'monster.gloam_rat';
const CURTAIN = { x: 7, y: 3 };
const INSIDE = { x: 8, y: 1, w: 4, h: 5 };
const EAST = { x: 1, y: 0 };

const MAP = [
  '##############',
  '#@.....#....##',
  '#......#....##',
  '#...........##',
  '#......#....##',
  '#......#....##',
  '##############',
];

function setup(party = [HERO], map = MAP): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party, floorText: map, monsters: false }, 1);
  addEntity(state, { def: FEATURE_WILLOW_CURTAIN.id, floor: 'd1', pos: CURTAIN, feature: { kind: 'curtain', inside: INSIDE } });
  return { state, hero: getEntity(state, state.party[0] as EntityId) as ActorEntity };
}

const rat = (state: RunState, pos: Pos, options = {}): ActorEntity => spawnMonster(state, RAT, 'd1', pos, undefined, options) as ActorEntity;
const sheltered = (state: RunState, e: Entity) => isSheltered(state, e.floor, e.pos);
const monstersOf = (state: RunState) => getFloor(state, 'd1').entities.map((id) => getEntity(state, id)).filter((e) => e.monster !== undefined);
/** The party stands still; monsters play by their own rules. */
const monstersOnly: Decide = (ctx) => (ctx.actor.actor.faction === 'party' ? { id: 'wait' } : ruleDecide(ctx));

function knowAll(state: RunState): void {
  const memory = getMemory(state, 'd1');
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory.terrain.cells[i] = (terrain[i] as number) + 1;
  for (const id of getFloor(state, 'd1').entities) {
    const e = getEntity(state, id);
    if (e.feature !== undefined) memory.features[e.pos.y * getFloor(state, 'd1').terrain.width + e.pos.x] = { def: e.def, feature: structuredClone(e.feature) };
  }
}

describe('stepping', () => {
  it('bars monsters from the curtain and the clearing, and lets the party through', () => {
    const { state, hero } = setup();
    const monster = rat(state, { x: 6, y: 3 });
    expect(stepBlocker(state, 'd1', monster.pos, EAST)).toMatch(/boughs/);
    expect(validateAction(state, monster, { id: 'move', dir: EAST })).not.toBeNull();
    moveEntity(state, monster.id, 'd1', { x: 4, y: 3 });
    moveEntity(state, hero.id, 'd1', { x: 6, y: 3 });
    expect(stepBlocker(state, 'd1', hero.pos, EAST)).toBeNull();
    expect(validateAction(state, hero, { id: 'move', dir: EAST })).toBeNull();
    moveEntity(state, hero.id, 'd1', CURTAIN);
    expect(stepBlocker(state, 'd1', hero.pos, EAST)).toBeNull();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is walked straight through only, as a doorway is', () => {
    // Open ground round the curtain, so only the doorway rule can refuse the diagonal.
    const { state, hero } = setup([HERO], MAP.map((row, y) => (y === 2 || y === 4 ? '#@'.slice(0, 1) + '............#' : row)));
    moveEntity(state, hero.id, 'd1', { x: 6, y: 2 });
    expect(stepBlocker(state, 'd1', hero.pos, { x: 1, y: 1 })).toMatch(/diagonal/);
    moveEntity(state, hero.id, 'd1', CURTAIN);
    expect(stepBlocker(state, 'd1', hero.pos, { x: 1, y: 1 })).toMatch(/diagonal/);
    knowAll(state);
    const paths = memoryPathGrid(state, 'd1');
    expect(paths.doorway[CURTAIN.y * paths.width + CURTAIN.x]).toBe(1);
  });

  it('lets a party member on the curtain be swapped past, never with a monster', () => {
    const { state, hero } = setup([HERO, ALLY]);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    moveEntity(state, ally.id, 'd1', CURTAIN);
    moveEntity(state, hero.id, 'd1', { x: 6, y: 3 });
    expect(validateAction(state, hero, { id: 'swap', dir: EAST })).toBeNull();
    moveEntity(state, ally.id, 'd1', { x: 2, y: 2 });
    const monster = rat(state, { x: 5, y: 3 });
    moveEntity(state, hero.id, 'd1', CURTAIN);
    moveEntity(state, monster.id, 'd1', { x: 6, y: 3 });
    expect(validateAction(state, monster, { id: 'swap', dir: EAST })).not.toBeNull();
    expect(validateAction(state, hero, { id: 'swap', dir: { x: -1, y: 0 } })).not.toBeNull();
  });
});

describe('pushes', () => {
  const push = (state: RunState, target: ActorEntity, from: Pos) =>
    EFFECT_PUSH_BACK.run({ state, emit: () => undefined, self: target.id, source: 'test', potency: 1, pos: from, origin: { kind: 'direct', actor: null } } as never, target, {
      kind: 'pushBack',
      tiles: 4,
    } as never);

  it('stop a monster at the curtain, and carry a party member through', () => {
    const { state, hero } = setup();
    const monster = rat(state, { x: 5, y: 3 });
    push(state, monster, { x: 4, y: 3 });
    expect(monster.pos).toEqual({ x: 6, y: 3 });
    moveEntity(state, monster.id, 'd1', { x: 2, y: 2 });
    moveEntity(state, hero.id, 'd1', { x: 5, y: 3 });
    push(state, hero, { x: 4, y: 3 });
    expect(hero.pos).toEqual({ x: 9, y: 3 });
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('monster pathing', () => {
  it('can’t enter the clearing, but still heads for someone standing on the curtain', () => {
    const { state } = setup();
    const paths = floorPathGrid(state, 'd1');
    expect(buildGoalMap(paths, [{ x: 10, y: 3 }]).get(2, 3)).toBe(UNREACHABLE);
    expect(buildGoalMap(paths, [CURTAIN]).get(2, 3)).not.toBe(UNREACHABLE);
  });

  it('stops a monster chasing a member into the grove, and wandering never takes it in', () => {
    const { state, hero } = setup();
    moveEntity(state, hero.id, 'd1', { x: 5, y: 3 });
    const chaser = rat(state, { x: 1, y: 3 });
    const wanderer = rat(state, { x: 2, y: 5 });
    /** The hero walks in under the boughs while the monsters play. */
    const retreat: Decide = (ctx) => (ctx.actor.actor.faction !== 'party' ? ruleDecide(ctx) : ctx.actor.pos.x < 10 ? { id: 'move', dir: EAST } : { id: 'wait' });
    let closest = 99;
    for (let i = 0; i < 300; i++) {
      step(state, [], { decide: retreat });
      closest = Math.min(closest, CURTAIN.x - chaser.pos.x);
      expect(sheltered(state, chaser)).toBe(false);
      expect(sheltered(state, wanderer)).toBe(false);
    }
    expect(hero.pos).toEqual({ x: 10, y: 3 });
    // It came as far as the boughs after the hero, from the far end of the floor.
    expect(closest).toBe(1);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('brings a monster to a member standing on the curtain, never onto it', () => {
    const { state, hero } = setup();
    moveEntity(state, hero.id, 'd1', CURTAIN);
    const monster = rat(state, { x: 2, y: 3 });
    let attacked = false;
    for (let i = 0; i < 60; i++) {
      attacked ||= step(state, [], { decide: monstersOnly }).some((e) => e.type === 'attacked' || e.type === 'missed');
      expect(sheltered(state, monster)).toBe(false);
    }
    expect(attacked).toBe(true);
  });

  it('patrols and home rooms that reach inside are only walked to the boughs', () => {
    const { state } = setup();
    const patroller = rat(state, { x: 2, y: 3 }, { patrol: { waypoints: [{ x: 10, y: 3 }, { x: 2, y: 2 }], next: 0 } });
    const tethered = rat(state, { x: 6, y: 4 }, { homeRoom: { x: 5, y: 1, w: 6, h: 5 } });
    for (let i = 0; i < 200; i++) {
      step(state, [], { decide: monstersOnly });
      expect(sheltered(state, patroller)).toBe(false);
      expect(sheltered(state, tethered)).toBe(false);
    }
  });
});

describe('spawns', () => {
  it('refuses a monster put on the curtain or in the clearing', () => {
    const { state } = setup();
    expect(() => rat(state, CURTAIN)).toThrow(/sheltered/);
    expect(() => rat(state, { x: 9, y: 2 })).toThrow(/sheltered/);
  });

  // A wide room, the curtain at (7, 3) and a clearing that is most of the free ground.
  const WIDE = ['#########################', '#@.....#...............##', '#......#...............##', '#......................##', '#......#...............##', '#......#...............##', '#########################'];
  const wide = () => {
    const made = setup([HERO], WIDE);
    const curtain = monstersOf(made.state);
    expect(curtain).toEqual([]);
    const entity = getFloor(made.state, 'd1').entities.map((id) => getEntity(made.state, id)).find((e) => e.feature?.kind === 'curtain') as Entity;
    if (entity.feature?.kind === 'curtain') entity.feature.inside = { x: 8, y: 1, w: 15, h: 5 };
    return made;
  };

  it('respawns nothing inside', () => {
    let placed = 0;
    for (let wave = 1; wave <= 40; wave++) {
      const { state } = wide();
      placed += respawnFloor(state, 'd1', { x: 1, y: 1 }, wave, { min: 8, max: 8, stairsDistance: 0 });
      for (const monster of monstersOf(state)) expect(sheltered(state, monster)).toBe(false);
    }
    expect(placed).toBeGreaterThan(0);
  });

  it('surges nothing inside, nor sends a patrol there', () => {
    let placed = 0;
    for (let wave = 1; wave <= 40; wave++) {
      const { state } = wide();
      placed += surgeFloor(state, 'd1', { x: 1, y: 1 }, wave, { min: 10, max: 10, stairsDistance: 0 });
      for (const monster of monstersOf(state)) {
        expect(sheltered(state, monster)).toBe(false);
        for (const p of monster.monster?.patrol?.waypoints ?? []) expect(isSheltered(state, 'd1', p)).toBe(false);
      }
    }
    expect(placed).toBeGreaterThan(0);
  });

  it('brings an encounter’s monsters out on the near side', () => {
    const { state, hero } = setup();
    defineEncounter({
      id: 'encounter.test_grove_alarm',
      name: 'Test alarm',
      description: 'An alarm used by the tests.',
      tags: ['test'],
      feature: FEATURE_CACHE.id,
      reach: 'adjacent',
      uses: 1,
      outcome: { kind: 'spawn', monster: RAT, count: 6 },
      verb: { base: 'ring', present: 'rings', gerund: 'ringing' },
    });
    addEntity(state, { def: FEATURE_CACHE.id, floor: 'd1', pos: { x: 8, y: 3 }, feature: encounterPart('encounter.test_grove_alarm', 1) });
    moveEntity(state, hero.id, 'd1', { x: 9, y: 3 });
    step(state, [{ type: 'possess', actor: hero.id }]);
    step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'interact' } }]);
    const out = monstersOf(state);
    expect(out.length).toBeGreaterThan(0);
    for (const monster of out) expect(sheltered(state, monster)).toBe(false);
  });

  it('can be told to keep an arriver off sheltered ground', () => {
    const { state } = setup();
    const tile = arrivalTile(state, 'd1', { x: 9, y: 3 }, (p) => isSheltered(state, 'd1', p)) as Pos;
    expect(isSheltered(state, 'd1', tile)).toBe(false);
    expect(arrivalTile(state, 'd1', { x: 9, y: 3 })).toEqual({ x: 9, y: 3 });
  });

  it('is checked by an invariant', () => {
    const { state } = setup();
    const monster = rat(state, { x: 2, y: 3 });
    moveEntity(state, monster.id, 'd1', { x: 9, y: 3 });
    expect(checkInvariants(state).join()).toMatch(/sheltered/);
  });
});

describe('sight', () => {
  it('is blocked both ways, but whoever stands in the opening is in view', () => {
    const { state, hero } = setup([HERO, ALLY]);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    moveEntity(state, ally.id, 'd1', { x: 10, y: 3 });
    moveEntity(state, hero.id, 'd1', { x: 5, y: 3 });
    const sees = (viewer: ActorEntity, p: Pos) => fieldOfView(state, viewer).some((q) => q.x === p.x && q.y === p.y);
    expect(sees(hero, CURTAIN)).toBe(true);
    expect(sees(hero, ally.pos)).toBe(false);
    expect(sees(ally, hero.pos)).toBe(false);
    moveEntity(state, ally.id, 'd1', CURTAIN);
    expect(sees(hero, ally.pos)).toBe(true);
    // From the opening itself, both sides are in view.
    expect(sees(ally, hero.pos)).toBe(true);
    expect(sees(ally, { x: 10, y: 3 })).toBe(true);
  });

  it('keeps zones laid from outside off the clearing', () => {
    const { state } = setup();
    const covers = (center: Pos) => zoneTiles(state, 'd1', center, 3);
    expect(covers({ x: 6, y: 3 }).filter((p) => p.x >= INSIDE.x)).toEqual([]);
    const onIt = covers(CURTAIN);
    expect(onIt).toContainEqual(CURTAIN);
    expect(onIt.filter((p) => p.x >= INSIDE.x)).toEqual([]);
    expect(covers({ x: 9, y: 3 }).filter((p) => p.x < CURTAIN.x)).toEqual([]);
    expect(sightBlockers(state, 'd1')(CURTAIN.x, CURTAIN.y)).toBe(true);
  });

  it('lets a tile ability be aimed at the opening, and at nothing past it', () => {
    const { state, hero } = setup();
    moveEntity(state, hero.id, 'd1', { x: 5, y: 3 });
    const res = { range: 8, radius: 1 } as never;
    expect(isValidTileTarget(state, hero, res, CURTAIN)).toBe(true);
    expect(isValidTileTarget(state, hero, res, { x: 9, y: 3 })).toBe(false);
  });

  it('is drawn the same way by the player’s targeting', () => {
    const { state, hero } = setup();
    moveEntity(state, hero.id, 'd1', { x: 5, y: 3 });
    knowAll(state);
    perceiveParty(state);
    const snap = snapshot(state);
    expect(openFloorBlocker(snap)(CURTAIN.x, CURTAIN.y)).toBe(true);
    const targeting = { actor: hero.id, mode: 'tile', range: 8, radius: 3, cursor: CURTAIN, source: { kind: 'throw', index: 0 } } as never;
    expect(reachableTiles(snap, targeting)).toContainEqual(CURTAIN);
    expect(reachableTiles(snap, targeting).filter((p) => p.x >= INSIDE.x)).toEqual([]);
    // A shot's splash and a burst round the caster take in the curtain's tile, as the sim's do.
    for (const mode of ['enemy', 'areaSelf'] as const) {
      const footprint = areaTilesAt(snap, { ...(targeting as object), mode, radius: 3 } as never, CURTAIN);
      expect(footprint, mode).toContainEqual(CURTAIN);
      expect(footprint.filter((p) => p.x >= INSIDE.x), mode).toEqual([]);
    }
    const area = areaTilesAt(snap, targeting, CURTAIN);
    expect(area).toContainEqual(CURTAIN);
    expect(area.filter((p) => p.x >= INSIDE.x)).toEqual([]);
  });
});

describe('resting inside', () => {
  const west = { x: -1, y: 0 };

  it('leaves the monsters massed outside, and the party walks out past them after', () => {
    const { state, hero } = setup([HERO, ALLY]);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    moveEntity(state, hero.id, 'd1', { x: 9, y: 3 });
    moveEntity(state, ally.id, 'd1', { x: 10, y: 3 });
    const pack = [1, 2, 4, 5].map((y) => rat(state, { x: 4, y }, { alert: { pos: CURTAIN, untilTurn: 100_000 } }));
    let most = 0;
    for (let i = 0; i < 200; i++) {
      const events = step(state, [], { decide: monstersOnly });
      expect(events.filter((e) => e.type === 'attacked' || e.type === 'missed')).toEqual([]);
      expect(pack.filter((m) => sheltered(state, m))).toEqual([]);
      most = Math.max(most, pack.filter((m) => CURTAIN.x - m.pos.x <= 2).length);
    }
    expect(most).toBeGreaterThan(1);
    const leave: Decide = (ctx) => (ctx.actor.actor.faction !== 'party' ? ruleDecide(ctx) : ctx.actor.pos.x > 2 ? { id: 'bump', dir: west } : { id: 'wait' });
    for (let i = 0; i < 400 && hero.pos.x >= CURTAIN.x; i++) step(state, [], { decide: leave });
    expect(hero.pos.x).toBeLessThan(CURTAIN.x);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('lets a member past another standing on the curtain', () => {
    const { state, hero } = setup([HERO, ALLY]);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    moveEntity(state, ally.id, 'd1', CURTAIN);
    moveEntity(state, hero.id, 'd1', { x: 9, y: 3 });
    const leave: Decide = (ctx) => (ctx.actor.id === hero.id && ctx.actor.pos.x > 4 ? { id: 'bump', dir: west } : { id: 'wait' });
    for (let i = 0; i < 30 && hero.pos.x > 4; i++) step(state, [], { decide: leave });
    expect(hero.pos).toEqual({ x: 4, y: 3 });
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('a floor without a curtain', () => {
  it('walks, paths and looks as it did', () => {
    const state = createRun({ party: [HERO], floorText: MAP, monsters: false }, 1);
    const monster = rat(state, { x: 6, y: 3 });
    expect(stepBlocker(state, 'd1', monster.pos, EAST)).toBeNull();
    expect(stepBlocker(state, 'd1', monster.pos, { x: 1, y: 1 })).toBe('A wall is in the way');
    const paths = floorPathGrid(state, 'd1');
    const { cells } = getFloor(state, 'd1').terrain;
    expect(Array.from(paths.cost)).toEqual(Array.from(cells, (cell) => (cell === 0 ? 0 : 1)));
    expect(paths.doorway.some((d) => d === 1)).toBe(false);
    const blocks = sightBlockers(state, 'd1');
    expect(Array.from(cells, (_, i) => blocks(i % 14, Math.floor(i / 14)))).toEqual(Array.from(cells, (cell) => cell === 0));
    expect(curtainsOn(state, 'd1')).toEqual([]);
  });
});
