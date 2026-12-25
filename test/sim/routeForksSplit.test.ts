/**
 * Route forks (ETH-297) when the party is apart or in trouble: a member fighting or fleeing on the
 * fork floor while another makes the choice, and what comes back up an alternate branch.
 */
import { describe, expect, it } from 'vitest';
import { DUNGEON_UNDERFOLD, FEATURE_COLLAPSED_STAIRS, MONSTERS, STRATA } from '../../src/content';
import { Rng } from '../../src/core';
import { ensureFloor, floorDanger, floorEcology, moveEntity, removeEntity, routeFloorId, spawnMonster, stairsOn, step, surgeFloor } from '../../src/sim';
import type { Entity, EntityId, FloorId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { monsterWeightAt } from '../../src/sim/combat/monsters';
import { pickSurgeSource } from '../../src/sim/combat/surgeSource';
import { contractsComplete } from '../../src/sim/quests/contracts';
import { stairsTarget } from '../../src/sim/floors/dungeon';
import { maybeRespawnFloor } from '../../src/sim/floors/respawn';
import { ALTERNATE_STAIRS, forkConfig, handBuilt, hero, MIDDLE, ofType, place, play, possess, start, takeStairs, USUAL_STAIRS, WARREN } from './forkSetup';

/** Sends member 0 down the staircase at `stairs` and hands them back to the AI. */
function descend(state: RunState, stairs: { x: number; y: number }): SimEvent[] {
  const lead = hero(state, 0);
  place(state, 0, 'd1', stairs);
  const events = takeStairs(state, lead, 'down');
  return [...events, ...step(state, [{ type: 'release', actor: lead.id }])];
}

describe('the choice while another member is busy', () => {
  it('leaves a member in a fight to finish it, then follow down the same branch', () => {
    const state = start(handBuilt());
    possess(state, 0);
    const other = place(state, 1, 'd1', { x: 8, y: 3 });
    const foe = spawnMonster(state, 'monster.tuskback_boar', 'd1', { x: 7, y: 3 });
    const strikes = (e: SimEvent) => e.type === 'attacked' && e.actor === other.id && e.target === foe.id;
    const events: SimEvent[] = [];
    // The possessed lead waits, so the others take their turns.
    const wait = { type: 'playerAction', actor: hero(state, 0).id, action: { id: 'wait' } } as const;
    for (let i = 0; i < 20 && !events.some(strikes); i++) events.push(...step(state, [wait]));
    expect(events.some(strikes)).toBe(true);
    const lead = hero(state, 0);
    place(state, 0, 'd1', ALTERNATE_STAIRS);
    events.push(...takeStairs(state, lead, 'down'));
    events.push(...step(state, [{ type: 'release', actor: lead.id }]));
    events.push(...play(state, (s) => hero(s, 1).floor === 'd2b'));
    const killed = events.findIndex((e) => e.type === 'killed' && e.victim === foe.id);
    const left = events.findIndex((e) => e.type === 'tookStairs' && e.actor === other.id);
    expect(killed).toBeGreaterThanOrEqual(0);
    // The fight was under way as the other stairs fell, and they finished it before going down.
    const collapsed = events.findIndex((e) => e.type === 'stairsCollapsed');
    expect(events.findIndex(strikes)).toBeLessThan(collapsed);
    expect(killed).toBeGreaterThan(collapsed);
    expect(left).toBeGreaterThan(killed);
    expect(events[left]).toMatchObject({ from: 'd1', to: 'd2b' });
    expect(state.floors.d2).toBeUndefined();
  });

  it('sends a member who is fleeing down the alternate, never to the rubble', () => {
    const state = start(handBuilt());
    possess(state, 0);
    // Between the rubble to be and the monster, a step from the staircase that will collapse.
    const other = place(state, 1, 'd1', { x: 8, y: 1 });
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 7, y: 1 });
    other.actor.hp = Math.ceil(other.actor.hp / 4);
    other.ai.memory.fleeing = { since: state.turn, lastSeen: state.turn, held: 0 };
    const events = descend(state, ALTERNATE_STAIRS);
    expect(other.ai.memory.fleeing).not.toBeNull();
    let onRubble = false;
    let last = { ...other.pos };
    events.push(
      ...play(state, (s) => {
        if (other.floor === 'd1') last = { ...other.pos };
        onRubble ||= other.floor === 'd1' && other.pos.x === USUAL_STAIRS.x && other.pos.y === USUAL_STAIRS.y;
        return hero(s, 1).floor === 'd2b';
      }),
    );
    expect(onRubble).toBe(false);
    expect(ofType(events, 'actionFailed').filter((e) => e.actor === other.id)).toEqual([]);
    expect(ofType(events, 'tookStairs').find((e) => e.actor === other.id)).toMatchObject({ from: 'd1', to: 'd2b' });
    expect(last).toEqual(ALTERNATE_STAIRS);
    expect(state.floors.d2).toBeUndefined();
    expect(Object.values(state.entities).some((e) => e.floor === 'd1' && e.def === FEATURE_COLLAPSED_STAIRS.id && e.pos.x === USUAL_STAIRS.x && e.pos.y === USUAL_STAIRS.y)).toBe(true);
  });
});

const monstersOn = (state: RunState, floor: FloorId) => Object.values(state.entities).filter((e) => e.floor === floor && e.monster !== undefined);

/** True when `monster` is one `stratum`'s ecology offers at any Danger. */
const belongsTo = (monster: Entity, stratum: string) => {
  const def = MONSTERS.get(monster.def);
  return monsterWeightAt(def, def.danger.peak ?? def.danger.min, STRATA.get(stratum).ecology) > 0;
};

describe('respawns on an alternate floor, on the way up', () => {
  /** Puts the first member on the relic until they have it, so the contract is done. */
  const takeRelic = (state: RunState) => {
    ensureFloor(state, 'd2b');
    ensureFloor(state, 'd3');
    // As if the party had walked down to it.
    state.domains.floors.deepest = 3;
    state.domains.floors.arrived.d2b = state.turn;
    state.domains.floors.arrived.d3 = state.turn;
    for (const m of monstersOn(state, 'd3')) removeEntity(state, m.id);
    const relic = Object.values(state.entities).find((e) => e.floor === 'd3' && e.item?.def === 'item.ember_reliquary');
    if (relic === undefined) throw new Error('expected the relic on d3');
    for (let i = 0; i < state.party.length; i++) place(state, i, 'd3', relic.pos);
    play(state, contractsComplete);
  };

  const climbOnto = (extra: Partial<RunConfig>, complete: boolean) => {
    const state = start(forkConfig({ monsters: true, routePreference: 'alternate', ...extra }), 3);
    state.dungeon.routes = { d1: 'alternate' };
    if (complete) takeRelic(state);
    ensureFloor(state, 'd2b');
    for (const m of monstersOn(state, 'd2b')) removeEntity(state, m.id);
    const down = stairsOn(state, 'd2b', 'down')?.pos;
    if (down === undefined) throw new Error('expected stairs down on d2b');
    const events: SimEvent[] = [];
    maybeRespawnFloor(state, 'd2b', down, true, false, (e) => events.push({ ...e, turn: state.turn } as SimEvent), 'up');
    return { state, events };
  };

  for (const [name, extra, complete] of [
    ['a plain respawn', { respawn: { continuous: true, min: 12, max: 12, stairsDistance: 1, depthShift: 0 } }, false],
    ['the return surge’s locals', { respawn: { min: 12, max: 12, stairsDistance: 1 } }, true],
  ] as const) {
    it(`fills ${name} from the alternate stratum`, () => {
      const { state, events } = climbOnto(extra, complete);
      expect(ofType(events, 'floorRespawned')).toEqual([expect.objectContaining({ floor: 'd2b', depth: 2, ...(complete ? { surged: true } : {}) })]);
      const arrived = monstersOn(state, 'd2b');
      expect(arrived.length).toBeGreaterThan(0);
      expect(arrived.filter((m) => !belongsTo(m, WARREN)).map((m) => m.def)).toEqual([]);
      expect(arrived.some((m) => !belongsTo(m, MIDDLE))).toBe(true);
    });
  }
});

describe('pursuers in a mid-depth surge', () => {
  const CISTERNS = 'stratum.drowned_cisterns';
  const underfold = (routePreference: 'usual' | 'alternate') =>
    start(forkConfig({ dungeonId: DUNGEON_UNDERFOLD.id, forks: { [CISTERNS]: MIDDLE }, routePreference, monsters: true, contracts: ['contract.recover_relic'] }), 2);

  it('are picked from the stratum of the branch taken', () => {
    for (const [route, stratum] of [
      ['usual', CISTERNS],
      ['alternate', MIDDLE],
    ] as const) {
      const state = underfold(route);
      const depth = state.dungeon.strata[1]?.from as number;
      // Nobody has read a sign yet, so only a settled route leads anywhere but the usual branch (ETH-298).
      state.dungeon.routes = { [`d${depth - 1}`]: route };
      expect(pickSurgeSource(state, [depth], Rng.seeded(1, 'pursuers'))?.ecology).toEqual(STRATA.get(stratum).ecology);
    }
  });

  it('come up the alternate branch behind a party that turned back on it', () => {
    const state = underfold('alternate');
    const { from, to } = state.dungeon.strata[1] as { from: number; to: number };
    state.dungeon.routes = { [`d${from - 1}`]: 'alternate' };
    const id = routeFloorId(state, from);
    ensureFloor(state, id);
    state.domains.floors.deepest = to;
    for (const m of monstersOn(state, id)) removeEntity(state, m.id);
    const down = stairsOn(state, id, 'down')?.pos as { x: number; y: number };
    moveEntity(state, state.party[0] as EntityId, id, down);
    for (let wave = 1; wave <= 4; wave++) surgeFloor(state, id, down, wave, { min: 12, max: 12, stairsDistance: 1 });
    const chased = monstersOn(state, id).filter((m) => m.monster?.overlay?.title !== 'the Roused');
    expect(chased.length).toBeGreaterThan(0);
    // Every one of them lives on a floor of the branch, and at its Danger.
    const offered = new Set<string>();
    for (let d = from; d <= to; d++) {
      for (const def of MONSTERS.all()) if (monsterWeightAt(def, floorDanger(state, d), floorEcology(state, `d${d}b`)) > 0) offered.add(def.id);
    }
    expect(chased.filter((m) => !offered.has(m.def)).map((m) => m.def)).toEqual([]);
  });
});

describe('where a staircase leads', () => {
  it('follows the route taken, down from the fork floor and up from the rejoin floor', () => {
    for (const [route, branch] of [
      ['usual', 'd2'],
      ['alternate', 'd2b'],
    ] as const) {
      const state = start(handBuilt({ routePreference: route }));
      expect([stairsTarget(state, 'd1', 'down'), stairsTarget(state, 'd3', 'up')]).toEqual([branch, branch]);
    }
  });
});
