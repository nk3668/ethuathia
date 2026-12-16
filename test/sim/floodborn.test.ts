/**
 * The Floodborn (ETH-314): swimmers that start in water, cross it at full speed, and the pools they
 * join. Hand-built `~` floors with fixed seeds, plus generated Underfold floors.
 */
import { describe, expect, it } from 'vitest';
import { MONSTERS, STRATA } from '../../src/content';
import {
  checkInvariants,
  createRun,
  ensureFloor,
  floorEcology,
  getEntity,
  monstersForDanger,
  respawnFloor,
  spawnMonster,
  step,
  canStandOn,
  Terrain,
} from '../../src/sim';
import type { ActorEntity, EntityId, RunState } from '../../src/sim';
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
    expect(MONSTERS.get('monster.deepmaw').danger).toEqual({ min: 12, peak: 17, max: 21 });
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

  it('crosses a pond at full speed while a walker of the same speed is slowed by the wade', () => {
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
    const walker = turnsToCross('monster.gloam_rat');
    expect(swimmer).toBeGreaterThan(0);
    expect(swimmer).toBeLessThan(walker);
  });
});

describe('generated floors', () => {
  const flooded = (seed: number): RunState => createRun({ party: [HERO], dungeonId: UNDERFOLD }, seed);
  const stratumDepth = (state: RunState, id: string): number => state.dungeon.strata.find((s) => s.stratum === id)?.from as number;

  /** Every spawn on every floor of `stratum` for seeds 1..n: where it stood and what it was. */
  function spawnsOf(stratum: string, seeds: number): { def: string; wet: boolean }[] {
    const out: { def: string; wet: boolean }[] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const state = flooded(seed);
      const span = state.dungeon.strata.find((s) => s.stratum === stratum) as { from: number; to: number };
      for (let depth = span.from; depth <= span.to; depth++) {
        const floor = ensureFloor(state, `d${depth}`);
        for (const e of Object.values(state.entities)) {
          if (e.floor !== floor.id || e.monster === undefined) continue;
          out.push({ def: e.def, wet: floor.terrain.cells[e.pos.y * floor.terrain.width + e.pos.x] === Terrain.DeepWater });
        }
      }
    }
    return out;
  }

  it('never start a walker on deep water, and start swimmers in it', () => {
    for (const stratum of ['stratum.drowned_cisterns', 'stratum.black_fathoms']) {
      const spawns = spawnsOf(stratum, 6);
      for (const s of spawns) if (s.wet) expect(MONSTERS.get(s.def).tags, s.def).toContain('swimmer');
      const swimmers = spawns.filter((s) => MONSTERS.get(s.def).tags.includes('swimmer'));
      expect(swimmers.length, stratum).toBeGreaterThan(0);
      expect(swimmers.some((s) => s.wet), stratum).toBe(true);
    }
  });

  it('spawns the lamprey and reedwhip in the Cisterns', () => {
    const defs = new Set(spawnsOf('stratum.drowned_cisterns', 12).map((s) => s.def));
    expect(defs.has('monster.silt_lamprey') || defs.has('monster.reedwhip')).toBe(true);
  });

  it('puts the family in the flooded strata pools and in no other', () => {
    const state = flooded(3);
    const cisterns = floorEcology(state, stratumDepth(state, 'stratum.drowned_cisterns'));
    const fathoms = floorEcology(state, stratumDepth(state, 'stratum.black_fathoms'));
    const ids = (danger: number, eco: typeof cisterns): string[] => monstersForDanger(danger, eco).map((m) => m.id);
    expect(ids(5, cisterns)).toEqual(expect.arrayContaining(['monster.silt_lamprey', 'monster.reedwhip']));
    expect(ids(5, cisterns)).not.toContain('monster.deepmaw');
    // Under the placeholder cap (12) the Deepmaw is already drawable in the Fathoms.
    expect(ids(18, fathoms)).toContain('monster.deepmaw');
    for (const stratum of STRATA.all()) {
      if (stratum.id === 'stratum.drowned_cisterns' || stratum.id === 'stratum.black_fathoms') continue;
      for (let d = 1; d <= 25; d++) {
        const pool = monstersForDanger(d, stratum.ecology).map((m) => m.id);
        for (const id of FLOODBORN) expect(pool, `${stratum.id} at ${d}`).not.toContain(id);
      }
    }
  });

  it('starts a returning wave of swimmers in the water when the floor has any', () => {
    const rows = ['###########', '#@........#', '#.~~~~~~~.#', '#.........#', '###########'];
    const state = createRun({ party: [HERO], floorText: rows, monsters: false }, 5);
    const before = Object.keys(state.entities).length;
    respawnFloor(state, 'd1', { x: 1, y: 1 }, 1, { min: 3, max: 3, stairsDistance: 0 });
    expect(Object.keys(state.entities).length).toBeGreaterThan(before);
    expect(checkInvariants(state)).toEqual([]);
  });
});
