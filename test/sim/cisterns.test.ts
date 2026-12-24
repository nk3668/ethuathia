/**
 * The Drowned Cisterns (ETH-137): the Sluice-eel, the Basin snapper and the Sump Matron with her Flood-burst, the
 * stratum's pool, and the mini-boss guard on flooded floors. Hand-built floors with fixed seeds, plus generated ones.
 */
import { describe, expect, it } from 'vitest';
import { defineMonster, MONSTERS, STRATA, STRATUM_DROWNED_CISTERNS } from '../../src/content';
import { Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import {
  floorIdAt,
  checkInvariants,
  createRun,
  ensureFloor,
  floorEcology,
  getEntity,
  getFloor,
  monstersForDanger,
  parseFloorText,
  spawnMonster,
  step,
  Terrain,
} from '../../src/sim';
import type { ActorEntity, EntityId, RunState, SimEvent } from '../../src/sim';
import { MINI_BOSS_HOOK } from '../../src/sim/combat/miniBoss';
import { planFloor } from '../../src/sim/floors/dungeon';
import { GREEK_PROBE } from '../../src/ui/map/theme';
import { coveredCodePoints } from '../ui/fontCmap';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { join } from 'node:path';

withoutClassAbilities();

const FONT_FILES = join(import.meta.dirname, '..', '..', 'node_modules', '@fontsource', 'jetbrains-mono', 'files');

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const UNDERFOLD = 'dungeon.underfold';
const BURST = 'ability.m_flood_burst';

describe('the new defs', () => {
  it('give the eel speed and nothing else, the snapper a heavy bite, and the Matron one ability', () => {
    const eel = MONSTERS.get('monster.sluice_eel');
    expect(eel.family).toBe('family.bogkin');
    expect(eel.tags).toContain('swimmer');
    expect(eel.role).toBe('skirmisher');
    expect(eel.bundle).toBeUndefined();
    expect(eel.abilities ?? []).toEqual([]);
    expect(eel.danger).toEqual({ min: 4, peak: 7, max: 11 });
    expect(eel.glyph.ch).toBe('e');

    const snapper = MONSTERS.get('monster.basin_snapper');
    expect(snapper.family).toBe('family.bogkin');
    expect(snapper.tags).not.toContain('swimmer');
    expect(snapper.stats.damage).toBe(5);
    expect(snapper.danger).toEqual({ min: 5, peak: 8, max: 12 });
    expect(snapper.glyph.ch).toBe('u');

    const matron = MONSTERS.get('monster.sump_matron');
    expect(matron.unique && matron.handPlaced && matron.boss).toBe(true);
    expect(matron.role).toBe('caster');
    expect(matron.abilities).toEqual([BURST]);
    expect(matron.stats.mp).toBe(8);
    // Not the Tarn spitter's T (her own guard): shape, not colour, tells them apart.
    expect(matron.glyph.ch).toBe('τ');
    expect(MONSTERS.get('monster.tarn_spitter').glyph.ch).toBe('T');
    expect(MONSTERS.all().filter((m) => m.glyph.ch === 'τ').map((m) => m.id)).toEqual(['monster.sump_matron']);
  });

  it('draw every new glyph from the bundled Greek or Latin subset in both weights, and probe the Greek one', () => {
    expect(GREEK_PROBE).toContain('τ');
    for (const weight of [400, 700]) {
      const covered = coveredCodePoints(join(FONT_FILES, `jetbrains-mono-greek-${weight}-normal.woff2`));
      expect(covered.has('τ'.codePointAt(0) as number), `τ at ${weight}`).toBe(true);
    }
  });

  it('wire the stratum: guards, the edge spawn, and the pool', () => {
    expect(STRATUM_DROWNED_CISTERNS.miniBoss?.monster).toBe('monster.sump_matron');
    expect(STRATUM_DROWNED_CISTERNS.miniBoss?.guards).toEqual([
      { monster: 'monster.mire_toad', count: { min: 3, max: 4 } },
      { monster: 'monster.tarn_spitter', count: { min: 1, max: 2 } },
    ]);
    expect(STRATUM_DROWNED_CISTERNS.ecology?.tagWeights?.moss_tender).toBe(0.3);
    const ids = (danger: number, eco: typeof STRATUM_DROWNED_CISTERNS.ecology): string[] => monstersForDanger(danger, eco).map((m) => m.id);
    expect(ids(5, STRATUM_DROWNED_CISTERNS.ecology)).toEqual(expect.arrayContaining(['monster.sluice_eel', 'monster.basin_snapper']));
    // Bogkin in the Old Delve's Bogkin strata, but not these two.
    for (const id of ['stratum.upper_workings', 'stratum.middle_workings']) {
      const stratum = STRATA.get(id);
      for (let d = 1; d <= 12; d++) {
        const pool = monstersForDanger(d, stratum.ecology).map((m) => m.id);
        expect(pool, `${id} at ${d}`).not.toContain('monster.sluice_eel');
        expect(pool, `${id} at ${d}`).not.toContain('monster.basin_snapper');
      }
    }
  });
});

describe('Flood-burst', () => {
  const ROOM = ['##############', '#@...........#', '#............#', '#............#', '#............#', '##############'];
  // Three heroes in a row at x = 1, 5 and 6; the Matron stands at x = 9, so the nearest hero is the one at x = 6 and
  // radius 2 around him reaches the hero at x = 5 but not the one at x = 1.
  const LINE = ['##############', '#@...@@......#', '#............#', '##############'];

  function setup(): { state: RunState; hero: ActorEntity } {
    const state = createRun({ party: [HERO], floorText: ROOM, monsters: false }, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    delete (hero as { ai?: unknown }).ai;
    return { state, hero };
  }

  it('hurts everyone within 2 tiles of its target and nobody farther', () => {
    const state = createRun({ party: [HERO, { ...HERO, name: 'Oren' }, { ...HERO, name: 'Bram' }], floorText: LINE, monsters: false }, 1);
    const heroes = state.party.map((id) => getEntity(state, id as EntityId) as ActorEntity);
    for (const h of heroes) delete (h as { ai?: unknown }).ai;
    const byX = [...heroes].sort((a, b) => a.pos.x - b.pos.x);
    expect(byX.map((h) => h.pos.x)).toEqual([1, 5, 6]);
    const matron = spawnMonster(state, 'monster.sump_matron', 'd1', { x: 9, y: 1 }) as ActorEntity;
    for (let i = 0; i < 6; i++) {
      const before = byX.map((h) => h.actor.hp);
      const fired = burstsOf(step(state, []), matron).length > 0;
      if (!fired) continue;
      const lost = byX.map((h, k) => (before[k] as number) - h.actor.hp);
      expect(lost[2], 'the target').toBeGreaterThan(0);
      expect(lost[1], 'one tile from the target').toBeGreaterThan(0);
      expect(lost[0], 'five tiles from the target').toBe(0);
      return;
    }
    throw new Error('the Matron never fired');
  });
  const burstsOf = (events: SimEvent[], who: ActorEntity) => events.filter((e) => e.type === 'abilityUsed' && e.actor === who.id && e.ability === BURST);

  it('hurts the hero, pays 4 MP, and does not fire again while it recharges', () => {
    const { state, hero } = setup();
    const matron = spawnMonster(state, 'monster.sump_matron', 'd1', { x: 5, y: 1 }) as ActorEntity;
    expect(matron.actor.mp).toBe(8);
    const start = hero.actor.hp;
    const events: SimEvent[] = [];
    const turns: number[] = [];
    for (let i = 0; i < 12; i++) {
      const found = burstsOf(step(state, []), matron);
      events.push(...found);
      if (found.length > 0) turns.push(state.turn);
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events.length).toBeLessThanOrEqual(2);
    expect(hero.actor.hp).toBeLessThan(start);
    expect(matron.actor.mp).toBe(8 - 4 * events.length);
    if (turns.length === 2) expect((turns[1] as number) - (turns[0] as number)).toBeGreaterThanOrEqual(8);
  });

  it('is never cast with the pool empty', () => {
    const { state } = setup();
    const matron = spawnMonster(state, 'monster.sump_matron', 'd1', { x: 5, y: 1 }) as ActorEntity;
    matron.actor.mp = 3;
    let bursts = 0;
    for (let i = 0; i < 20; i++) bursts += burstsOf(step(state, []), matron).length;
    expect(bursts).toBe(0);
  });
});

describe('the eel and the snapper in water', () => {
  /** A 12-wide pond between two banks, a hero on the west bank. */
  const POND = ['##############', '#@..~~~~~~~..#', '##############'];

  function race(def: string): number {
    const state = createRun({ party: [HERO], floorText: POND, monsters: false }, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    delete (hero as { ai?: unknown }).ai;
    hero.actor.hp = 33;
    const mob = spawnMonster(state, def, 'd1', { x: 11, y: 1 }) as ActorEntity;
    mob.monster = { ...(mob.monster as NonNullable<ActorEntity['monster']>), sighted: true };
    let turns = 0;
    while (mob.pos.x > 4 && turns < 60) {
      step(state, []);
      turns++;
    }
    return turns;
  }

  it('crosses the pond faster than the snapper wades it, and the swimmer tag is why', () => {
    // The same eel with the swimmer tag taken off: only the tag differs.
    const eel = MONSTERS.get('monster.sluice_eel');
    defineMonster({ ...eel, id: 'monster.test_walking_eel', tags: eel.tags.filter((t) => t !== 'swimmer') });
    const swimming = race('monster.sluice_eel');
    const walking = race('monster.test_walking_eel');
    expect(swimming).toBeLessThan(walking);
    expect(swimming).toBeLessThan(race('monster.basin_snapper'));
  });
});

describe('the mini-boss guard on a flooded floor', () => {
  /** The stairs sit on a three-tile dry patch ringed by water; the dry floor with room for the guard lies beyond, inside the box. */
  const FLOODED = [
    '###########',
    '#@.>.~~..~.#',
    '#..~~~~~...#',
    '#.~~~~~~...#',
    '#.~~~~~~...#',
    '###########',
  ].map((row) => row.padEnd(12, '#'));

  /**
   * A 2-wide pocket holding the stairs, walled off from a big hall by a wall with one water gap at its far bottom end:
   * the hall tiles inside the stairs' box (x 0 to 7, y 0 to 7) are more than 6 steps away, so only the fallback reaches them.
   */
  const POCKET = [
    '################',
    '#>.#...........#',
    '#..#...........#',
    '#..#...........#',
    '#..#...........#',
    '#..#...........#',
    '#..#...........#',
    '#..#...........#',
    '#..#...........#',
    '#..#...........#',
    '#..#...........#',
    '#..~...........#',
    '#@.#...........#',
    '################',
  ];

  const inRect = (p: Pos, r: { x: number; y: number; w: number; h: number }): boolean => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;

  function place(rows: string[], guards: { monster: string; count: { min: number; max: number } }[], seed = 7): { plan: ReturnType<typeof parseFloorText>; notes: string[] } {
    const state = createRun({ party: [HERO], floorText: rows, monsters: false }, 1);
    const plan = parseFloorText(rows);
    const stairsDown = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'down')?.pos as Pos;
    const stratum = { ...STRATUM_DROWNED_CISTERNS, miniBoss: { monster: 'monster.sump_matron', guards } };
    const notes: string[] = [];
    MINI_BOSS_HOOK.apply({
      state,
      floorId: 'd1',
      depth: 7,
      span: { stratum: stratum.id, from: 4, to: 7 } as never,
      stratum,
      plan,
      stairsDown,
      goal: undefined,
      rng: Rng.seeded(seed),
      report: (line) => notes.push(line),
    });
    return { plan, notes };
  }

  it('places the boss and a full guard, all on dry floor, in one group and inside the tether box, instead of cutting it short', () => {
    const { plan, notes } = place(FLOODED, [
      { monster: 'monster.mire_toad', count: { min: 4, max: 4 } },
      { monster: 'monster.tarn_spitter', count: { min: 2, max: 2 } },
    ]);
    const spawns = plan.spawns ?? [];
    expect(notes).toEqual([]);
    expect(spawns).toHaveLength(7);
    expect(spawns.filter((s) => s.def === 'monster.sump_matron')).toHaveLength(1);
    expect(spawns.filter((s) => s.def === 'monster.mire_toad')).toHaveLength(4);
    expect(spawns.filter((s) => s.def === 'monster.tarn_spitter')).toHaveLength(2);
    expect(new Set(spawns.map((s) => s.monster?.groupId)).size).toBe(1);
    expect(new Set(spawns.map((s) => `${s.pos.x},${s.pos.y}`)).size).toBe(7);
    for (const s of spawns) {
      expect(plan.terrain.get(s.pos.x, s.pos.y), `${s.def} at ${s.pos.x},${s.pos.y}`).toBe(Terrain.Floor);
      expect(inRect(s.pos, s.monster?.homeRoom as NonNullable<typeof s.monster>['homeRoom'] & object), `${s.def} at ${s.pos.x},${s.pos.y} in its box`).toBe(true);
    }
  });

  it('reaches past the walk when a wall detour leaves too few tiles near the post, and still stays inside the tether box', () => {
    const { plan, notes } = place(POCKET, [{ monster: 'monster.mire_toad', count: { min: 16, max: 16 } }]);
    const spawns = plan.spawns ?? [];
    expect(notes).toEqual([]);
    expect(spawns).toHaveLength(17);
    // The pocket (x 1 to 2) holds only 13 free tiles; the rest are hall tiles (x >= 4) chosen by fewest steps.
    expect(spawns.filter((s) => s.pos.x >= 4).length).toBeGreaterThanOrEqual(4);
    for (const s of spawns) {
      expect(plan.terrain.get(s.pos.x, s.pos.y)).toBe(Terrain.Floor);
      expect(inRect(s.pos, s.monster?.homeRoom as NonNullable<typeof s.monster>['homeRoom'] & object), `${s.def} at ${s.pos.x},${s.pos.y} in its box`).toBe(true);
    }
  });
});

describe('the shortfall report', () => {
  it('notes a guard kind that cannot fit with the dungeon, floor and seed, the boss still stands, and the next group is still placed', () => {
    const rows = ['#########', '#@.>....#', '#########'];
    const state = createRun({ party: [HERO], floorText: rows, monsters: false }, 5);
    const plan = parseFloorText(rows);
    const stairsDown = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'down')?.pos as Pos;
    const guards = [
      { monster: 'monster.mire_toad', count: { min: 9, max: 9 } },
      { monster: 'monster.tarn_spitter', count: { min: 1, max: 1 } },
    ];
    const stratum = { ...STRATUM_DROWNED_CISTERNS, miniBoss: { monster: 'monster.sump_matron', guards } };
    const notes: string[] = [];
    MINI_BOSS_HOOK.apply({ state, floorId: 'd1', depth: 7, span: { stratum: stratum.id, from: 4, to: 7 } as never, stratum, plan, stairsDown, goal: undefined, rng: Rng.seeded(1), report: (l) => notes.push(l) });
    const spawns = plan.spawns ?? [];
    expect(spawns.filter((s) => s.def === 'monster.sump_matron')).toHaveLength(1);
    // Five free tiles: the boss and four toads fit, then the toads run out and the spitter group after them is reported too.
    expect(spawns).toHaveLength(5);
    expect(notes).toHaveLength(2);
    expect(notes[0]).toContain('monster.mire_toad');
    expect(notes[0]).toContain('4 of 9 placed for monster.sump_matron');
    expect(notes[0]).toContain('d1 seed 5');
    expect(notes[1]).toContain('monster.tarn_spitter');
  });

  it('notes a floor with no post at all', () => {
    const rows = ['###', '#.#', '###'];
    const state = createRun({ party: [HERO], floorText: ['###', '#@#', '###'], monsters: false }, 1);
    const plan = parseFloorText(rows);
    plan.starts = [];
    const stratum = { ...STRATUM_DROWNED_CISTERNS };
    const notes: string[] = [];
    MINI_BOSS_HOOK.apply({ state, floorId: 'd1', depth: 7, span: { stratum: stratum.id, from: 4, to: 7 } as never, stratum, plan, stairsDown: undefined, goal: undefined, rng: Rng.seeded(1), report: (l) => notes.push(l) });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('no post');
  });
});

describe('no boss guard comes up short, in either dungeon', () => {
  it('places every boss with at least its guards\' minimum and reports no shortfall, over a seed sweep', () => {
    const notes: string[] = [];
    let bosses = 0;
    for (const dungeonId of ['dungeon.old_delve', UNDERFOLD]) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const state = createRun({ party: [HERO], dungeonId }, seed);
        for (const span of state.dungeon.strata) {
          const stratum = STRATA.get(span.stratum);
          if (stratum.miniBoss === undefined) continue;
          const floorId = `d${span.to}`;
          notes.push(...(planFloor(state, floorId).notes ?? []));
          ensureFloor(state, floorId);
          const all = getFloor(state, floorId).entities.map((id) => getEntity(state, id));
          const boss = all.find((e) => e.def === stratum.miniBoss?.monster);
          expect(boss, `${dungeonId} seed ${seed} ${floorId}`).toBeDefined();
          bosses++;
          const guards = all.filter((e) => e !== boss && e.monster?.groupId === boss?.monster?.groupId);
          const wanted = stratum.miniBoss.guards.reduce((n, g) => n + g.count.min, 0);
          expect(guards.length, `${dungeonId} seed ${seed} ${floorId} guard`).toBeGreaterThanOrEqual(wanted);
        }
      }
    }
    expect(bosses).toBeGreaterThanOrEqual(36);
    expect(notes).toEqual([]);
  });
});

describe('generated Cisterns floors', () => {
  it('hold the Matron and a complete guard on the last floor, on dry tiles', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const state = createRun({ party: [HERO], dungeonId: UNDERFOLD }, seed);
      const span = state.dungeon.strata.find((s) => s.stratum === 'stratum.drowned_cisterns') as { from: number; to: number };
      const floorId = `d${span.to}`;
      const floor = ensureFloor(state, floorId);
      const all = getFloor(state, floorId).entities.map((id) => getEntity(state, id));
      const boss = all.filter((e) => e.def === 'monster.sump_matron');
      expect(boss, `seed ${seed}`).toHaveLength(1);
      const group = all.filter((e) => e.monster?.groupId === boss[0]?.monster?.groupId);
      const count = (def: string): number => group.filter((e) => e.def === def).length;
      expect(count('monster.mire_toad'), `seed ${seed} toads`).toBeGreaterThanOrEqual(3);
      expect(count('monster.tarn_spitter'), `seed ${seed} spitters`).toBeGreaterThanOrEqual(1);
      for (const e of group) {
        expect(floor.terrain.cells[e.pos.y * floor.terrain.width + e.pos.x], `seed ${seed} ${e.def}`).toBe(Terrain.Floor);
        const room = e.monster?.homeRoom;
        expect(room, `seed ${seed} ${e.def} has a box`).toBeDefined();
        const r = room as { x: number; y: number; w: number; h: number };
        expect(e.pos.x >= r.x && e.pos.x < r.x + r.w && e.pos.y >= r.y && e.pos.y < r.y + r.h, `seed ${seed} ${e.def} at ${e.pos.x},${e.pos.y} in its box`).toBe(true);
      }
      expect(floorEcology(state, floorIdAt(span.to))).toBeDefined();
    }
  });
});
