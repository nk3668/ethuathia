/**
 * The Drowned Cisterns (ETH-137): the Sluice-eel, the Basin snapper and the Sump Matron with her Flood-burst, the
 * stratum's pool, and the mini-boss guard on flooded floors. Hand-built floors with fixed seeds, plus generated ones.
 */
import { describe, expect, it } from 'vitest';
import { MONSTERS, STRATA, STRATUM_DROWNED_CISTERNS } from '../../src/content';
import { Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import {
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
import { GUARD_SHORTFALLS, MINI_BOSS_HOOK } from '../../src/sim/combat/miniBoss';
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
    expect(eel.danger).toEqual({ min: 4, peak: 5, max: 9 });
    expect(eel.glyph.ch).toBe('e');

    const snapper = MONSTERS.get('monster.basin_snapper');
    expect(snapper.family).toBe('family.bogkin');
    expect(snapper.tags).not.toContain('swimmer');
    expect(snapper.stats.damage).toBe(4);
    expect(snapper.danger).toEqual({ min: 5, peak: 6, max: 10 });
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

  function setup(): { state: RunState; hero: ActorEntity } {
    const state = createRun({ party: [HERO], floorText: ROOM, monsters: false }, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    delete (hero as { ai?: unknown }).ai;
    return { state, hero };
  }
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

  it('crosses the pond faster than the snapper wades it', () => {
    expect(race('monster.sluice_eel')).toBeLessThan(race('monster.basin_snapper'));
  });
});

describe('the mini-boss guard on a flooded floor', () => {
  /** The stairs sit on a three-tile dry patch ringed by water; the dry floor with room for the guard lies beyond. */
  const FLOODED = [
    '#######################',
    '#@.>.~~~~~~~~~~~......#',
    '#..~~~~~~~~~~~~~......#',
    '#.~~~~~~~~~~~~~~......#',
    '#######################',
  ];

  it('places the boss and a full guard, all on dry floor and in one group, instead of cutting it short', () => {
    const state = createRun({ party: [HERO], floorText: FLOODED, monsters: false }, 1);
    const plan = parseFloorText(FLOODED);
    const stairsDown = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'down')?.pos as Pos;
    const stratum = {
      ...STRATUM_DROWNED_CISTERNS,
      miniBoss: {
        monster: 'monster.sump_matron',
        guards: [
          { monster: 'monster.mire_toad', count: { min: 4, max: 4 } },
          { monster: 'monster.tarn_spitter', count: { min: 2, max: 2 } },
        ],
      },
    };
    MINI_BOSS_HOOK.apply({
      state,
      floorId: 'd1',
      depth: 7,
      span: { stratum: stratum.id, from: 4, to: 7 } as never,
      stratum,
      plan,
      stairsDown,
      goal: undefined,
      rng: Rng.seeded(7),
    });
    const spawns = plan.spawns ?? [];
    expect(spawns).toHaveLength(7);
    expect(spawns.filter((s) => s.def === 'monster.sump_matron')).toHaveLength(1);
    expect(spawns.filter((s) => s.def === 'monster.mire_toad')).toHaveLength(4);
    expect(spawns.filter((s) => s.def === 'monster.tarn_spitter')).toHaveLength(2);
    expect(new Set(spawns.map((s) => s.monster?.groupId)).size).toBe(1);
    expect(new Set(spawns.map((s) => `${s.pos.x},${s.pos.y}`)).size).toBe(7);
    for (const s of spawns) expect(plan.terrain.get(s.pos.x, s.pos.y), `${s.def} at ${s.pos.x},${s.pos.y}`).toBe(Terrain.Floor);
  });
});

describe('the shortfall signal', () => {
  it('notes a guard that cannot fit, and the boss still stands', () => {
    GUARD_SHORTFALLS.length = 0;
    const rows = ['#######', '#@.>..#', '#######'];
    const state = createRun({ party: [HERO], floorText: rows, monsters: false }, 1);
    const plan = parseFloorText(rows);
    const stairsDown = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'down')?.pos as Pos;
    const stratum = { ...STRATUM_DROWNED_CISTERNS, miniBoss: { monster: 'monster.sump_matron', guards: [{ monster: 'monster.mire_toad', count: { min: 9, max: 9 } }] } };
    MINI_BOSS_HOOK.apply({ state, floorId: 'd1', depth: 7, span: { stratum: stratum.id, from: 4, to: 7 } as never, stratum, plan, stairsDown, goal: undefined, rng: Rng.seeded(1) });
    expect((plan.spawns ?? []).filter((s) => s.def === 'monster.sump_matron')).toHaveLength(1);
    expect(GUARD_SHORTFALLS).toHaveLength(1);
    expect(GUARD_SHORTFALLS[0]).toContain('monster.mire_toad');
    GUARD_SHORTFALLS.length = 0;
  });
});

describe('no boss guard comes up short, in either dungeon', () => {
  it('places every boss with at least its guards\' minimum and logs no shortfall, over a seed sweep', () => {
    GUARD_SHORTFALLS.length = 0;
    let bosses = 0;
    for (const dungeonId of ['dungeon.old_delve', UNDERFOLD]) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const state = createRun({ party: [HERO], dungeonId }, seed);
        for (const span of state.dungeon.strata) {
          const stratum = STRATA.get(span.stratum);
          if (stratum.miniBoss === undefined) continue;
          const floorId = `d${span.to}`;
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
    expect(GUARD_SHORTFALLS).toEqual([]);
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
      for (const e of group) expect(floor.terrain.cells[e.pos.y * floor.terrain.width + e.pos.x], `seed ${seed} ${e.def}`).toBe(Terrain.Floor);
      expect(floorEcology(state, span.to)).toBeDefined();
    }
  });
});
