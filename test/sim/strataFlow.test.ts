/**
 * Dungeon strata in play (ETH-229): walking the stairs through every band, the dungeon floor type
 * fallback, and the return trip (`surgeFloor`, `respawnFloor`) under a stratum's allow/deny ecology.
 * Fixture strata and dungeons are registered here under `*.test_*` ids.
 */
import { describe, expect, it } from 'vitest';
import { Grid } from '../../src/core';
import { defineDungeon, defineFloorType, defineStratum, DUNGEON_OLD_DELVE, FLOOR_HALLS, MONSTERS, STRATA } from '../../src/content';
import {
  createRun,
  ensureFloor,
  floorDanger,
  floorTypeOf,
  getEntity,
  getFloor,
  moveEntity,
  respawnFloor,
  snapshot,
  stairsOn,
  step,
  surgeFloor,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, Command, EntityId, RunState, SimEvent } from '../../src/sim';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const stairs = (state: RunState, hero: ActorEntity, dir: 'up' | 'down'): SimEvent[] => {
  const here = stairsOn(state, hero.floor, dir);
  if (here === undefined) throw new Error(`no ${dir} stairs on ${hero.floor}`);
  moveEntity(state, hero.id, hero.floor, here.pos);
  const command: Command = { type: 'playerAction', actor: hero.id, action: { id: 'stairs', dir } };
  return step(state, [command], { decide: waitDecide });
};
const entered = (events: SimEvent[]) => events.filter((e): e is Extract<SimEvent, { type: 'stratumEntered' }> => e.type === 'stratumEntered');

describe('walking through the strata', () => {
  it('announces each stratum once at its first floor, quietly after, and never shows the next band early', () => {
    const state = createRun({ party: [HERO], forks: {}, monsters: false }, 6);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const depth = Object.keys(state.dungeon.nodes).length;
    const starts = state.dungeon.strata.map((s) => s.from);
    const seen: number[] = [];
    seen.push(...entered(step(state, [], { decide: waitDecide })).map((e) => e.depth));
    for (let d = 1; d < depth; d++) {
      const events = stairs(state, hero, 'down');
      expect(hero.floor).toBe(`d${d + 1}`);
      const here = entered(events);
      seen.push(...here.map((e) => e.depth));
      expect(here.length).toBe(starts.includes(d + 1) ? 1 : 0);
      // The snapshot names only the floors reached, never the next band.
      const snap = snapshot(state).domains.floors.strata;
      expect(Object.keys(snap).map(Number)).toEqual(Array.from({ length: d + 1 }, (_, i) => i + 1));
      const later = state.dungeon.strata.filter((s) => s.from > d + 1).map((s) => s.stratum);
      for (const id of later) expect(JSON.stringify(snap)).not.toContain(id);
      // A visit back up and down again is quiet.
      if (d === 2) {
        expect(entered(stairs(state, hero, 'up'))).toEqual([]);
        expect(entered(stairs(state, hero, 'down'))).toEqual([]);
        expect(hero.floor).toBe('d3');
      }
    }
    expect(seen).toEqual(starts);
  });
});

describe('the dungeon floor type', () => {
  it('is used when a floor has no stratum floor type, not the global default', () => {
    const cave = defineFloorType({ ...FLOOR_HALLS, id: 'floor.test_cave', name: 'Test cave', size: { w: 40, h: 24 } });
    const dungeon = defineDungeon({ ...DUNGEON_OLD_DELVE, id: 'dungeon.test_cave', depth: { min: 3, max: 3 }, floorType: cave.id, strata: undefined } as never);
    const state = createRun({ party: [HERO], dungeonId: dungeon.id, monsters: false }, 3);
    expect(floorTypeOf(state, 'd1')).toBe('floor.test_cave');
    expect(Grid.wrap(getFloor(state, 'd1').terrain).width).toBe(40);
    ensureFloor(state, 'd2');
    expect(Grid.wrap(getFloor(state, 'd2').terrain).width).toBe(40);
  });
});

describe('the return trip across strata ecologies', () => {
  const beastOnly = defineStratum({ ...STRATA.get('stratum.upper_workings'), id: 'stratum.test_beasts', ecology: { allowTags: ['beast'] } });
  const noBeasts = defineStratum({ ...STRATA.get('stratum.upper_workings'), id: 'stratum.test_nobeasts', ecology: { denyTags: ['beast'] } });
  const dungeon = defineDungeon({
    ...DUNGEON_OLD_DELVE,
    id: 'dungeon.test_ecology',
    depth: { min: 6, max: 6 },
    strata: [
      { stratum: beastOnly.id, length: { min: 3, max: 3 } },
      { stratum: noBeasts.id, length: { min: 3, max: 3 } },
    ],
  });

  const wave = (run: (state: RunState, floor: string, at: { x: number; y: number }) => number) => (floor: string) => {
    const state = createRun({ party: [HERO], dungeonId: dungeon.id, monsters: false }, 5);
    ensureFloor(state, floor);
    const at = stairsOn(state, floor, 'up')?.pos ?? { x: 1, y: 1 };
    const placed = run(state, floor, at);
    const defs = Object.values(state.entities)
      .filter((e) => e.floor === floor && e.monster !== undefined)
      .map((e) => MONSTERS.get(e.def));
    return { placed, defs };
  };

  it('respawns from the floor stratum ecology', () => {
    const respawn = wave((s, f, at) => respawnFloor(s, f, at, 1, { min: 4, max: 4, depthShift: 0, stairsDistance: 0 }));
    const top = respawn('d1');
    expect(top.placed).toBe(4);
    for (const def of top.defs) expect(def.tags).toContain('beast');
    const lower = respawn('d4');
    expect(lower.placed).toBe(4);
    for (const def of lower.defs) expect(def.tags).not.toContain('beast');
  });

  it('surges from the floor stratum ecology, whatever the bottom Danger', () => {
    const surge = wave((s, f, at) => surgeFloor(s, f, at, 1, { min: 3, max: 3, stairsDistance: 0 }));
    const top = surge('d1');
    expect(top.placed).toBeGreaterThan(0);
    for (const def of top.defs) expect(def.tags).toContain('beast');
    const lower = surge('d5');
    expect(lower.placed).toBeGreaterThan(0);
    for (const def of lower.defs) expect(def.tags).not.toContain('beast');
  });

  it('keeps the Danger curve over the whole dungeon, not per stratum', () => {
    const state = createRun({ party: [HERO], dungeonId: dungeon.id, monsters: false }, 5);
    for (let d = 1; d <= 6; d++) expect(floorDanger(state, d)).toBe(d);
  });
});
