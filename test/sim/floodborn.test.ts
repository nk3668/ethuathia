/**
 * The Floodborn (ETH-314): swimmers that start in water, cross it at full speed, and the pools they
 * join. Hand-built `~` floors with fixed seeds, plus generated Underfold floors.
 */
import { describe, expect, it } from 'vitest';
import { defineMonster, MONSTERS, STRATA } from '../../src/content';
import { Grid } from '../../src/core';
import type { Pos } from '../../src/core';
import {
  floorIdAt,
  checkInvariants,
  createRun,
  ensureFloor,
  floorEcology,
  getFloor,
  stairsOn,
  surgeFloor,
  getEntity,
  monstersForDanger,
  respawnFloor,
  spawnMonster,
  step,
  canStandOn,
  Terrain,
} from '../../src/sim';
import type { ActorEntity, Entity, EntityId, RunState } from '../../src/sim';
import { spawnWaterProblems } from '../../src/sim/combat/encounterShared';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const FLOODBORN = ['monster.silt_lamprey', 'monster.reedwhip', 'monster.deepmaw'];
const UNDERFOLD = 'dungeon.underfold';

function setup(floorText: string[], seed = 1): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], floorText, monsters: false }, seed);
  return { state, hero: getEntity(state, state.party[0] as EntityId) as ActorEntity };
}

describe('the family', () => {
  it('has three swimmers with the stats and statuses the spec gives', () => {
    for (const id of FLOODBORN) {
      const def = MONSTERS.get(id);
      expect(def.family).toBe('family.floodborn');
      expect(def.tags).toContain('swimmer');
    }
    const lamprey = MONSTERS.get('monster.silt_lamprey');
    expect(JSON.stringify(lamprey.bundle)).toContain('status.bleeding');
    expect(lamprey.role).toBe('skirmisher');
    const reed = MONSTERS.get('monster.reedwhip');
    expect(reed.role).toBe('caster');
    expect(reed.abilities).toEqual(['ability.m_snaring_lash']);
    expect(MONSTERS.get('monster.deepmaw').danger).toEqual({ min: 16, peak: 21, max: 25 });
  });

  it('uses three Greek letters nothing else uses', () => {
    const letters = FLOODBORN.map((id) => MONSTERS.get(id).glyph.ch);
    expect(letters).toEqual(['ζ', 'Γ', 'Θ']);
    for (const m of MONSTERS.all().filter((d) => !FLOODBORN.includes(d.id))) expect(letters).not.toContain(m.glyph.ch);
  });
});

describe('standing in water', () => {
  it('lets only a swimmer stand on deep water, and nobody in a wall', () => {
    const lamprey = MONSTERS.get('monster.silt_lamprey');
    const rat = MONSTERS.get('monster.gloam_rat');
    expect(canStandOn(lamprey, Terrain.DeepWater)).toBe(true);
    expect(canStandOn(rat, Terrain.DeepWater)).toBe(false);
    expect(canStandOn(lamprey, Terrain.Wall)).toBe(false);
    expect(canStandOn(rat, Terrain.Floor)).toBe(true);
  });

  it('places a swimmer on a water tile by hand, and still refuses a wall or a walker', () => {
    const { state } = setup(['#######', '#@.~~.#', '#######']);
    const eel = spawnMonster(state, 'monster.silt_lamprey', 'd1', { x: 3, y: 1 });
    expect(eel.pos).toEqual({ x: 3, y: 1 });
    expect(checkInvariants(state)).toEqual([]);
    expect(() => spawnMonster(state, 'monster.silt_lamprey', 'd1', { x: 0, y: 1 })).toThrow(/wall/);
    expect(() => spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 1 })).toThrow(/deep water/);
  });

  it('crosses a pond at full speed while a walker of the same stats is slowed by the wade', () => {
    const walker = defineMonster({ ...MONSTERS.get('monster.silt_lamprey'), id: 'monster.test_walker_lamprey', name: 'Test walker', tags: ['beast'] });
    const rows = ['##########', '#@~~~~~~.#', '##########'];
    const turnsToCross = (def: string): number => {
      const { state, hero } = setup(rows);
      delete (hero as { ai?: unknown }).ai;
      const mob = spawnMonster(state, def, 'd1', { x: 8, y: 1 }) as ActorEntity;
      mob.monster = { ...(mob.monster as NonNullable<ActorEntity['monster']>), sighted: true };
      for (let i = 0; i < 120 && mob.pos.x > 3; i++) step(state, []);
      return state.turn;
    };
    const swimmer = turnsToCross('monster.silt_lamprey');
    const slowed = turnsToCross(walker.id);
    expect(swimmer).toBeGreaterThan(0);
    // Same speed and attacks: only the wade (double energy per step) separates them.
    expect(slowed).toBeGreaterThanOrEqual(swimmer * 1.5);
  });
});

describe('what each one does', () => {
  /** A hero who stands still, a monster that has seen them, on a dry corridor. */
  function duel(def: string, gap: number): { state: RunState; hero: ActorEntity; mob: ActorEntity } {
    const { state, hero } = setup(['###########', `#@${'.'.repeat(gap)}${'.'.repeat(8 - gap)}#`, '###########']);
    delete (hero as { ai?: unknown }).ai;
    const mob = spawnMonster(state, def, 'd1', { x: 1 + gap, y: 1 }) as ActorEntity;
    mob.monster = { ...(mob.monster as NonNullable<ActorEntity['monster']>), sighted: true };
    return { state, hero, mob };
  }
  const statusesOf = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);

  it('the lamprey bite makes the hero bleed', () => {
    const { state, hero } = duel('monster.silt_lamprey', 1);
    for (let i = 0; i < 40 && !statusesOf(hero).includes('status.bleeding'); i++) step(state, []);
    expect(statusesOf(hero)).toContain('status.bleeding');
  });

  it('the reedwhip lashes once, pays 2 MP, waits out its cooldown and never casts past its pool', () => {
    const { state, hero, mob } = duel('monster.reedwhip', 3);
    expect(mob.actor?.mp).toBe(4);
    let lashes = 0;
    let mp = mob.actor?.mp as number;
    const mpAfterFirst: number[] = [];
    for (let i = 0; i < 60; i++) {
      step(state, []);
      const now = mob.actor?.mp as number;
      if (now < mp) {
        lashes++;
        expect(mp - now).toBe(2);
        mpAfterFirst.push(state.turn);
        if (lashes === 1) expect(statusesOf(hero)).toContain('status.hobbled');
      }
      mp = now;
      expect(now).toBeGreaterThanOrEqual(0);
    }
    expect(lashes).toBeGreaterThanOrEqual(1);
    // 4 MP is two lashes at most while a foe stays in sight, and the second is at least 5 turns after the first.
    expect(lashes).toBeLessThanOrEqual(2);
    if (mpAfterFirst.length === 2) expect((mpAfterFirst[1] as number) - (mpAfterFirst[0] as number)).toBeGreaterThanOrEqual(5);
  });

  it('the deepmaw hits for about its damage', () => {
    const { state, hero } = duel('monster.deepmaw', 1);
    const start = hero.actor?.hp as number;
    let drop = 0;
    for (let i = 0; i < 60 && drop === 0; i++) {
      step(state, []);
      drop = start - (hero.actor?.hp as number);
    }
    expect(drop).toBeGreaterThanOrEqual(8);
  });
});

describe('generated floors', () => {
  const flooded = (seed: number): RunState => createRun({ party: [HERO], dungeonId: UNDERFOLD }, seed);
  const stratumDepth = (state: RunState, id: string): number => state.dungeon.strata.find((s) => s.stratum === id)?.from as number;

  /** Every spawn on every floor of `stratum` for seeds 1..n: what it was, whether it stood in water, and any placement problems. */
  function spawnsOf(stratum: string, seeds: number): { defs: { def: string; wet: boolean }[]; problems: string[] } {
    const defs: { def: string; wet: boolean }[] = [];
    const problems: string[] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const state = flooded(seed);
      const span = state.dungeon.strata.find((s) => s.stratum === stratum) as { from: number; to: number };
      for (let depth = span.from; depth <= span.to; depth++) {
        const floor = ensureFloor(state, `d${depth}`);
        const monsters = Object.values(state.entities).filter((e) => e.floor === floor.id && e.monster !== undefined);
        problems.push(...spawnWaterProblems(monsters, Grid.wrap(floor.terrain)));
        for (const e of monsters) defs.push({ def: e.def, wet: floor.terrain.cells[e.pos.y * floor.terrain.width + e.pos.x] === Terrain.DeepWater });
      }
    }
    return { defs, problems };
  }

  it('never start a walker on deep water, and start swimmers in it', () => {
    for (const stratum of ['stratum.drowned_cisterns', 'stratum.black_fathoms']) {
      const { defs, problems } = spawnsOf(stratum, 8);
      expect(problems, stratum).toEqual([]);
      const swimmers = defs.filter((s) => MONSTERS.get(s.def).tags.includes('swimmer'));
      expect(swimmers.length, stratum).toBeGreaterThan(0);
      expect(swimmers.some((s) => s.wet), stratum).toBe(true);
      if (stratum === 'stratum.black_fathoms') expect(defs.some((s) => s.def === 'monster.deepmaw')).toBe(true);
      else expect(defs.some((s) => s.def === 'monster.silt_lamprey' || s.def === 'monster.reedwhip')).toBe(true);
    }
  });

  it('flags a walker that starts in water, and nobody else', () => {
    const terrain = new Grid(4, 1, 'u8', Terrain.Floor);
    terrain.set(2, 0, Terrain.DeepWater);
    const spawns = [
      { def: 'monster.gloam_rat', pos: { x: 2, y: 0 } },
      { def: 'monster.silt_lamprey', pos: { x: 2, y: 0 } },
      { def: 'monster.gloam_rat', pos: { x: 1, y: 0 } },
    ];
    expect(spawnWaterProblems(spawns, terrain)).toEqual([expect.stringContaining('monster.gloam_rat starts at (2, 0)')]);
  });

  it('puts the family in the flooded strata pools and in no other, the Deepmaw in the Fathoms only', () => {
    const state = flooded(3);
    const cisterns = floorEcology(state, floorIdAt(stratumDepth(state, 'stratum.drowned_cisterns')));
    const fathoms = floorEcology(state, floorIdAt(stratumDepth(state, 'stratum.black_fathoms')));
    const ids = (danger: number, eco: typeof cisterns): string[] => monstersForDanger(danger, eco).map((m) => m.id);
    expect(ids(5, cisterns)).toEqual(expect.arrayContaining(['monster.silt_lamprey', 'monster.reedwhip']));
    for (let d = 1; d <= 25; d++) expect(ids(d, cisterns), `Cisterns at ${d}`).not.toContain('monster.deepmaw');
    // The Deepmaw (band 12 to 21) is drawable in the Fathoms.
    expect(ids(18, fathoms)).toContain('monster.deepmaw');
    for (const stratum of STRATA.all()) {
      if (stratum.id === 'stratum.drowned_cisterns' || stratum.id === 'stratum.black_fathoms') continue;
      for (let d = 1; d <= 25; d++) {
        const pool = monstersForDanger(d, stratum.ecology).map((m) => m.id);
        for (const id of FLOODBORN) expect(pool, `${stratum.id} at ${d}`).not.toContain(id);
      }
    }
  });

  /** A built Cisterns floor of a run, its arrival stairs, and the monsters on it now. */
  function cisternsFloor(seed: number): { state: RunState; floorId: string; arrival: Pos } {
    const state = flooded(seed);
    const floorId = `d${stratumDepth(state, 'stratum.drowned_cisterns')}`;
    ensureFloor(state, floorId);
    return { state, floorId, arrival: (stairsOn(state, floorId, 'up') as { pos: Pos }).pos };
  }
  const monstersOn = (state: RunState, floorId: string): Entity[] => Object.values(state.entities).filter((e) => e.floor === floorId && e.monster !== undefined);
  const wetAt = (state: RunState, e: Entity): boolean => {
    const terrain = getFloor(state, e.floor).terrain;
    return terrain.cells[e.pos.y * terrain.width + e.pos.x] === Terrain.DeepWater;
  };

  it('starts a returning (non-surge) wave of swimmers in the water, and walkers on dry floor', () => {
    let swimmers = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { state, floorId, arrival } = cisternsFloor(seed);
      const before = new Set(monstersOn(state, floorId).map((e) => e.id));
      respawnFloor(state, floorId, arrival, 1, { min: 10, max: 10, depthShift: 0, stairsDistance: 0 });
      for (const e of monstersOn(state, floorId).filter((m) => !before.has(m.id))) {
        if (MONSTERS.get(e.def).tags.includes('swimmer')) {
          swimmers++;
          expect(wetAt(state, e), `${e.def} seed ${seed}`).toBe(true);
        } else {
          expect(wetAt(state, e), `${e.def} seed ${seed}`).toBe(false);
        }
      }
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(swimmers).toBeGreaterThan(0);
  });

  it('puts no Deepmaw and no swimmer in the water in a Cisterns return surge', () => {
    let swimmers = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { state, floorId, arrival } = cisternsFloor(seed);
      const before = new Set(monstersOn(state, floorId).map((e) => e.id));
      // The bottom Danger of an Underfold run is 21 to 25: the surge's window is far deeper than this floor.
      surgeFloor(state, floorId, arrival, 1, { min: 8, max: 8, stairsDistance: 0 });
      const added = monstersOn(state, floorId).filter((m) => !before.has(m.id));
      expect(added.length).toBeGreaterThan(0);
      for (const e of added) {
        expect(e.def, `seed ${seed}`).not.toBe('monster.deepmaw');
        expect(wetAt(state, e), `${e.def} seed ${seed} starts dry in a surge`).toBe(false);
        if (MONSTERS.get(e.def).tags.includes('swimmer')) swimmers++;
      }
    }
    expect(swimmers).toBeGreaterThan(0);
  });
});
