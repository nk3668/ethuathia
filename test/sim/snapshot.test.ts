import { describe, expect, it } from 'vitest';
import { findNonPlain } from '../../src/core';
import { ABILITIES } from '../../src/content';
import { addEntity, applyStatus, createRun, getEntity, InlineHost, newStatsPart, snapshot, step, Terrain } from '../../src/sim';
import type { ActorEntity, ActorPart, EntityId, RunConfig, RunState, Snapshot } from '../../src/sim';
import { castProblem } from '../../src/sim/abilities/cast';
import { startCooldown } from '../../src/sim/abilities/state';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };

// Two rooms joined by a closed door. The party starts in the west room and can't see past it.
const TWO_ROOMS = [
  '###########',
  '#@...+....#',
  '#....#....#',
  '#<...#..>.#',
  '###########',
];
const CONFIG: RunConfig = { party: [HERO], floorText: TWO_ROOMS };

/** A monster that never acts (speed 0), so it stays where the test puts it. */
const STATUE: ActorPart = { energy: 0, hp: 5, mp: 0, faction: 'monster' };

function addStatue(state: RunState, x: number, y: number): EntityId {
  return addEntity(state, { def: 'monster.test', floor: 'd1', pos: { x, y }, actor: { ...STATUE }, stats: newStatsPart({ hp: 5 }) }).id;
}

/** The tile at (x, y) of a snapshot layer. */
function at(snap: Snapshot, layer: 'terrain' | 'visible', x: number, y: number): number {
  return snap.floor[layer][y * snap.floor.width + x] as number;
}

/** Every object, array, typed array and array buffer reachable from `value`. */
function objectsIn(value: unknown, into = new Set<object>()): Set<object> {
  if (typeof value !== 'object' || value === null || into.has(value)) return into;
  into.add(value);
  if (ArrayBuffer.isView(value)) {
    into.add(value.buffer);
    return into;
  }
  for (const child of Object.values(value)) objectsIn(child, into);
  return into;
}

describe('snapshot', () => {
  it('shows only what the party has seen', () => {
    const state = createRun(CONFIG, 1);
    const seen = addStatue(state, 3, 2);
    addStatue(state, 8, 2); // behind the closed door
    const snap = snapshot(state);

    expect(snap.floor).toMatchObject({ id: 'd1', depth: 1, width: 11, height: 5 });
    // The west room and its walls are known; the door is seen; the east room is not.
    expect(at(snap, 'terrain', 2, 2)).toBe(1 + Terrain.Floor);
    expect(at(snap, 'terrain', 0, 0)).toBe(1 + Terrain.Wall);
    expect(at(snap, 'terrain', 5, 1)).toBe(1 + Terrain.Floor);
    expect(at(snap, 'terrain', 7, 2)).toBe(0);
    expect(at(snap, 'visible', 2, 2)).toBe(1);
    expect(at(snap, 'visible', 7, 2)).toBe(0);
    // The west room's 12 floor tiles and the door, of 25 floor tiles in all.
    expect(snap.floor.explored).toEqual({ seen: 13, total: 25, fraction: 13 / 25 });

    expect(snap.floor.features).toEqual([
      { pos: { x: 5, y: 1 }, def: 'feature.door', feature: { kind: 'door', open: false } },
      { pos: { x: 1, y: 3 }, def: 'feature.stairs_up', feature: { kind: 'stairs', dir: 'up' } },
    ]);
    const hero = state.party[0] as EntityId;
    expect(snap.floor.actors).toEqual([
      { id: hero, def: 'actor.adventurer', pos: { x: 1, y: 1 }, faction: 'party', name: 'Brannoc', hp: 33, maxHp: 33 },
      { id: seen, def: 'monster.test', pos: { x: 3, y: 2 }, faction: 'monster', name: 'monster.test', hp: 5, maxHp: 5 },
    ]);
  });

  it('describes each party member', () => {
    const state = createRun(CONFIG, 1);
    const hero = state.party[0] as EntityId;
    expect(snapshot(state).party).toEqual([
      {
        id: hero,
        name: 'Brannoc',
        classId: 'class.vanguard',
        raceId: 'race.human',
        floor: 'd1',
        pos: { x: 1, y: 1 },
        alive: true,
        hp: 33,
        maxHp: 33,
        mp: 5,
        maxMp: 5,
        intent: null,
        tactics: {
          stance: 'tactic.steady',
          formation: 'tactic.stick_together',
          role: 'tactic.bulwark',
          range: 'tactic.front_line',
          focus: 'tactic.protect_allies',
          habits: [],
        },
        abilities: [
          { id: 'ability.second_wind', cooldown: 0, mp: 0, range: 0, radius: 0, maxCooldown: 30, triggered: false },
          { id: 'ability.shield_bash', cooldown: 0, mp: 0, range: 1, radius: 0, maxCooldown: 12, triggered: false },
        ],
        talents: {},
        possessed: false,
        awaitingInput: false,
      },
    ]);
    step(state, []);
    const snap = snapshot(state);
    expect(snap.party[0]?.intent).toMatchObject({ rule: { set: 'baseline' }, action: 'act.explore', goal: { x: 5, y: 1 } });
  });

  it('gives each ability the reason the sim would refuse a cast, and nothing when it can be cast (ETH-206)', () => {
    const state = createRun(CONFIG, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const blockers = () => Object.fromEntries(snapshot(state).party[0]?.abilities.map((a) => [a.id, a.blocker]) ?? []);
    expect(blockers()).toEqual({ 'ability.second_wind': undefined, 'ability.shield_bash': undefined });
    startCooldown(hero, ABILITIES.get('ability.shield_bash'), 3);
    expect(blockers()['ability.shield_bash']).toBe('Shield Bash is recovering: 3 turns');
    applyStatus(state, hero, 'status.silenced', 3, () => undefined);
    expect(blockers()['ability.second_wind']).toContain('cannot use abilities');
    // The snapshot's reason is the one castProblem gives, word for word.
    expect(castProblem(state, hero, { id: 'cast', ability: 'ability.second_wind' })).toBe(blockers()['ability.second_wind']);
  });

  it('shows the tactics picks and the habit slots of the run (ETH-196)', () => {
    const state = createRun({ ...CONFIG, habitSlots: 2 }, 1);
    const hero = state.party[0] as EntityId;
    expect(snapshot(state).habitSlots).toBe(2);
    step(state, [{ type: 'setTactics', actor: hero, role: 'tactic.healer' }]);
    const snap = snapshot(state);
    expect(snap.party[0]?.tactics?.role).toBe('tactic.healer');
    // The snapshot's picks are a copy: changing them never changes the run.
    (snap.party[0]?.tactics?.habits as string[]).push('tactic.curious');
    expect(getEntity(state, hero).ai?.tactics?.habits).toEqual([]);
    expect(snapshot(createRun(CONFIG, 1)).habitSlots).toBe(3);
  });

  it('keeps remembered tiles but takes them out of view once the party leaves', () => {
    const host = new InlineHost();
    const snaps: Snapshot[] = [];
    host.onSnapshot((s) => snaps.push(s));
    host.start(CONFIG, 1);
    // Long enough to explore both rooms, not to reach the stairs down and leave the floor.
    host.run(7);
    const snap = snaps.at(-1) as Snapshot;
    expect(snap.party[0]?.floor).toBe('d1');

    // The hero has opened the door and explored the east room, so the stairs down are known.
    expect(snap.floor.features).toContainEqual({ pos: { x: 5, y: 1 }, def: 'feature.door', feature: { kind: 'door', open: true } });
    expect(snap.floor.features).toContainEqual({ pos: { x: 8, y: 3 }, def: 'feature.stairs_down', feature: { kind: 'stairs', dir: 'down' } });
    expect(snap.floor.terrain.every((code) => code !== 0)).toBe(true);
    expect(snap.floor.explored.fraction).toBe(1);
    // From the east room, parts of the west room are remembered but out of view.
    expect(snap.party[0]?.pos.x).toBeGreaterThan(5);
    const outOfView = snap.floor.terrain.filter((code, i) => code === 1 + Terrain.Floor && snap.floor.visible[i] === 0);
    expect(outOfView.length).toBeGreaterThan(0);
  });

  it('is plain data that shares nothing with the run state', () => {
    const state = createRun({ party: [HERO, { ...HERO, name: 'Ysolde' }] }, 7);
    for (let i = 0; i < 20; i++) step(state, []);
    const snap = snapshot(state);
    expect(findNonPlain(snap)).toBeNull();

    const inState = objectsIn(state);
    const shared = [...objectsIn(snap)].filter((o) => inState.has(o));
    expect(shared).toEqual([]);

    // Later steps don't reach into an earlier snapshot.
    const copy = structuredClone(snap);
    for (let i = 0; i < 20; i++) step(state, []);
    getEntity(state, state.party[0] as EntityId).pos = { x: 0, y: 0 };
    expect(snap).toEqual(copy);
  });

  it('shows the floor asked for', () => {
    const state = createRun(CONFIG, 1);
    expect(snapshot(state, { floor: 'd1' }).floor.id).toBe('d1');
    expect(() => snapshot(state, { floor: 'd9' })).toThrow();
  });
});
