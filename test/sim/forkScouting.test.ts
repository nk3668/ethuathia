/**
 * The Cartographer's fork scouting in a run (ETH-417): when a fork's signs are read early, what the party then plans,
 * what each surface says before, on and after the fork floor, and what never leaves the sim. Hand-built maps, with
 * test dungeons whose stratum above each fork is two floors long, so "before the fork floor" exists.
 */
import { describe, expect, it } from 'vitest';
import { defineDungeon, DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, DUNGEONS, STRATA, stratumFamilyKeys } from '../../src/content';
import { checkInvariants, createRun, deserialize, mapNextFloor, routeFloorId, moveEntity, serialize, snapshot, STATE_VERSION, stateHash, step } from '../../src/sim';
import type { RunConfig, RunState, SimEvent } from '../../src/sim';
import { FLOORS_DOMAIN } from '../../src/sim/floors';
import { plannedBranch } from '../../src/sim/floors/routeChoice';
import { EFFECT_REVEAL_STAIRS } from '../../src/sim/floors/revealStairs';
import { knownStairs } from '../../src/sim/floors/rules';
import { getMemory, perceive } from '../../src/sim/perception';
import { FLOORS_LOG_TEXT } from '../../src/ui/shell/logText/floors';
import {
  ALTERNATE_STAIRS,
  BOTTOM_MAP,
  CISTERNS,
  ended,
  FORK_MAP,
  forkConfig,
  hero,
  LOWER,
  MIDDLE,
  ofType,
  place,
  play,
  possess,
  start,
  takeStairs,
  UPPER,
  USUAL_STAIRS,
  WARREN,
} from './forkSetup';

const TYPES: [string, string] = ['route.quiet', 'route.laden'];
const KILNS = 'stratum.ash_kilns';
const CATACOMBS = 'stratum.salt_catacombs';
/** A fork floor whose stairs are behind a shut door, out of sight of the arrival stairs. */
const HIDDEN_FORK = ['############', '#<@@..#..>.#', '#.....+....#', '#.....#..>.#', '############'];
const ENTRY = ['############', '#<@@.....>.#', '#..........#', '#..........#', '############'];
/** One way down, its stairs behind a shut door too. */
const HIDDEN_PLAIN = ['############', '#<@@..#..>.#', '#.....+....#', '#.....#....#', '############'];
/** An arrival floor: nobody starts here. */
const WAY = ['############', '#<.......>.#', '#..........#', '#..........#', '############'];
const DOWN_STAIRS = { x: 9, y: 1 };

function testDungeon(id: string, strata: readonly (readonly [string, number])[]): string {
  if (!DUNGEONS.has(id)) {
    const floors = strata.reduce((sum, [, length]) => sum + length, 0);
    defineDungeon({
      ...DUNGEON_OLD_DELVE,
      id,
      depth: { min: floors, max: floors },
      strata: strata.map(([stratum, length]) => ({ stratum, length: { min: length, max: length } })),
    });
  }
  return id;
}

/** `d1`, `d2` (forked), `d3`/`d3b`, `d4`. */
const LONG = testDungeon('dungeon.test_scout', [[UPPER, 2], [MIDDLE, 1], [LOWER, 1]]);
/** Forks on `d2` and `d5`, two strata apart. */
const LONG_TWICE = testDungeon('dungeon.test_scout_twice', [[UPPER, 2], [MIDDLE, 1], [LOWER, 2], [KILNS, 1], [CATACOMBS, 1]]);

const config = (extra: Partial<RunConfig> = {}): RunConfig =>
  forkConfig({ dungeonId: LONG, forkRouteTypes: TYPES, floorTexts: [ENTRY, HIDDEN_FORK, WAY, BOTTOM_MAP], floorTextsById: { d3b: WAY }, ...extra });
const twice = (extra: Partial<RunConfig> = {}): RunConfig =>
  forkConfig({
    dungeonId: LONG_TWICE,
    forks: { [MIDDLE]: WARREN, [KILNS]: CISTERNS },
    forkRouteTypes: TYPES,
    floorTexts: [ENTRY, FORK_MAP, WAY, WAY, FORK_MAP, WAY, BOTTOM_MAP],
    floorTextsById: { d3b: WAY, d6b: WAY },
    ...extra,
  });

const logLine = (event: SimEvent): string => {
  const text = (FLOORS_LOG_TEXT as Record<string, { text: (e: SimEvent, n: () => string) => unknown }>)[event.type];
  const said = text?.text(event, () => 'Mira');
  return (Array.isArray(said) ? said : [said]).map((part) => (typeof part === 'string' ? part : (part as { label: string }).label)).join('');
};

const SIGNS = [
  { stratum: MIDDLE, routeType: 'route.quiet' },
  { stratum: WARREN, routeType: 'route.laden' },
];
const FULL = SIGNS.map((sign) => ({ ...sign, lives: stratumFamilyKeys(STRATA.get(sign.stratum)), guard: STRATA.get(sign.stratum).miniBoss?.monster }));

/** Both members take the stairs down from the floor they are on, by the staircase at `pos`. */
function descend(state: RunState, floor: string, pos = DOWN_STAIRS): SimEvent[] {
  return [0, 1].flatMap((i) => {
    const actor = possess(state, i);
    place(state, i, floor, pos);
    return takeStairs(state, actor, 'down');
  });
}

describe('entering the stratum above a fork', () => {
  it('reads both signs at once with the Rubbings, and says so without naming a floor', () => {
    for (const forkScouting of [1, 2] as const) {
      const state = start(config({ forkScouting }));
      const events = step(state, []);
      const said = ofType(events, 'forkScouted');
      expect(said).toHaveLength(1);
      expect(said[0]).toEqual({ type: 'forkScouted', turn: expect.any(Number), usual: SIGNS[0], alternate: SIGNS[1] });
      expect(logLine(said[0] as SimEvent)).toBe(
        'Your survey of the way ahead: below this stratum the stairs part, to the Lampless Galleries, by the Quiet Way, and the Mycelial Warren, by the Laden Way.',
      );
      expect(ofType(step(state, []), 'forkScouted')).toEqual([]);
    }
  });

  it('says nothing without a node', () => {
    const state = start(config());
    const events = step(state, []);
    expect(ofType(events, 'forkScouted')).toEqual([]);
    expect(snapshot(state).domains.floors).not.toHaveProperty('forkAhead');
  });

  it('says it on the Old Delve’s first floor', () => {
    const state = createRun({ party: config().party, forkScouting: 1, forkRouteTypes: TYPES }, 3);
    const said = ofType(step(state, []), 'forkScouted');
    expect(said.map(logLine)).toEqual([
      'Your survey of the way ahead: below this stratum the stairs part, to the Lampless Galleries, by the Quiet Way, and the Chandlery, by the Laden Way.',
    ]);
  });

  it('says each of two forks only from the stratum above it', () => {
    const state = start(twice({ forkScouting: 1 }));
    const first = ofType(step(state, []), 'forkScouted');
    expect(first.map((e) => e.usual.stratum)).toEqual([MIDDLE]);
    expect(snapshot(state).domains.floors.forkAhead?.map((s) => s.stratum)).toEqual([MIDDLE, WARREN]);

    expect(ofType(descend(state, 'd1'), 'forkScouted')).toEqual([]);
    const branch = descend(state, 'd2');
    // On the branch, between the two forks: the first is settled and the second is not yet ahead.
    expect(ofType(branch, 'forkScouted')).toEqual([]);
    expect(snapshot(state).domains.floors).not.toHaveProperty('forkAhead');
    const lower = descend(state, 'd3');
    const second = ofType(lower, 'forkScouted');
    expect(second.map((e) => [e.usual.stratum, e.alternate.stratum])).toEqual([[KILNS, CISTERNS]]);
    expect(snapshot(state).domains.floors.forkAhead?.map((s) => s.stratum)).toEqual([KILNS, CISTERNS]);
  });

  it('says nothing when the run’s depth leaves the fork out, or the forks are off', () => {
    for (const extra of [{ depth: 2, floorTexts: [ENTRY, BOTTOM_MAP] }, { forks: {} }]) {
      const state = start(config({ forkScouting: 2, ...extra }));
      expect(ofType(step(state, []), 'forkScouted')).toEqual([]);
      expect(snapshot(state).domains.floors).not.toHaveProperty('forkAhead');
    }
  });

  it('discovers the two route types a sign names, and nothing about who lives there', () => {
    const state = start(config({ forkScouting: 2 }));
    const [said] = ofType(step(state, []), 'forkScouted');
    const rules = FLOORS_DOMAIN.discoveries as unknown as Record<string, (e: SimEvent) => { id: string }[]>;
    expect(rules.forkScouted?.(said as SimEvent).map((f) => f.id)).toEqual(TYPES);
  });
});

describe('what the party plans', () => {
  it('plans the route from the signs before reaching the fork floor, and not without the node', () => {
    for (const [forkScouting, route, floor] of [[undefined, 'usual', 'd3'], [1, 'alternate', 'd3b'], [2, 'alternate', 'd3b']] as const) {
      const state = start(config({ routePreference: 'alternate', ...(forkScouting === undefined ? {} : { forkScouting }) }));
      expect(plannedBranch(state, 'd2')).toBe(route);
      expect(routeFloorId(state, 3)).toBe(floor);
    }
  });

  it('goes down the wanted staircase once it knows where it is', () => {
    const state = start(config({ forkScouting: 1, routePreference: 'alternate' }));
    play(state, (s) => s.dungeon.routes !== undefined);
    expect(state.dungeon.routes).toEqual({ d2: 'alternate' });
  });

  it('heads for the wanted staircase on a survey’s map of the fork floor', () => {
    for (const [forkScouting, stairs] of [[undefined, USUAL_STAIRS], [1, ALTERNATE_STAIRS]] as const) {
      const state = start(config({ routePreference: 'alternate', ...(forkScouting === undefined ? {} : { forkScouting }) }));
      mapNextFloor(state, 'd1', state.party[0] as number, () => undefined);
      descend(state, 'd1');
      expect(getMemory(state, 'd2').mapped).toBeDefined();
      expect(knownStairs(state, 'd2', 'down')).toEqual(stairs);
      const signs = snapshot(state).floor.features.filter((f) => f.feature.kind === 'stairs' && f.sign !== undefined);
      expect(signs.map((f) => f.sign === null)).toEqual([forkScouting === undefined, forkScouting === undefined]);
    }
  });

  it('marks the planned staircase first for a talent, and reads no sign twice', () => {
    for (const [forkScouting, pos, reads] of [[undefined, USUAL_STAIRS, 1], [1, ALTERNATE_STAIRS, 0]] as const) {
      const state = start(config({ routePreference: 'alternate', ...(forkScouting === undefined ? {} : { forkScouting }) }));
      step(state, []);
      descend(state, 'd1');
      const events: SimEvent[] = [];
      EFFECT_REVEAL_STAIRS.run({ state, emit: (e: SimEvent) => events.push(e), source: 'talent.test' } as never, hero(state, 0) as never, {} as never);
      expect(ofType(events, 'stairsRevealed').map((e) => e.pos)).toEqual([pos]);
      expect(ofType(events, 'forkSignsRead')).toHaveLength(reads);
    }
  });
});

describe('before, on and after the fork floor', () => {
  it.each([undefined, 1, 2] as const)('with scouting %s', (forkScouting) => {
    const state = start(config(forkScouting === undefined ? {} : { forkScouting }));
    step(state, []);
    const signs = forkScouting === undefined ? undefined : forkScouting === 2 ? FULL : SIGNS;

    const before = snapshot(state);
    expect(before.domains.floors.forkAhead).toEqual(signs);
    expect(before.floor).not.toHaveProperty('fork');
    // No order until the party stands on the fork floor, answered like a floor with no fork.
    const refusals = ['d2', 'd3'].map((floor) => ofType(step(state, [{ type: 'orderRoute', floor, route: 'alternate' }]), 'commandRejected').map((e) => e.reason));
    expect(refusals).toEqual([['Nobody has reached that floor'], ['Nobody has reached that floor']]);

    descend(state, 'd1');
    const on = snapshot(state);
    expect(on.domains.floors.forkAhead).toEqual(signs);
    // Nobody has seen a staircase, so nothing shows that this floor forks, scouting or not.
    expect(on.floor.features.filter((f) => f.sign !== undefined)).toEqual([]);
    expect(on.floor).not.toHaveProperty('fork');

    const actor = hero(state, 0);
    moveEntity(state, actor.id, 'd2', { x: 8, y: 2 });
    const seen: SimEvent[] = [];
    perceive(state, actor.id, (e) => seen.push(e as SimEvent));
    expect(ofType(seen, 'forkSignsRead')).toHaveLength(forkScouting === undefined ? 1 : 0);
    expect(snapshot(state).floor.fork).toEqual({ branches: signs ?? SIGNS, order: null });

    descend(state, 'd2', USUAL_STAIRS);
    const after = snapshot(state);
    expect(after.domains.floors).not.toHaveProperty('forkAhead');
    expect(after.floor).not.toHaveProperty('fork');
  });

  const NOT_FOUND = 'Nobody has found the stairs down on that floor yet';
  const refusal = (state: RunState, floor: string): string[] => ofType(step(state, [{ type: 'orderRoute', floor, route: 'alternate' }]), 'commandRejected').map((e) => e.reason);

  it.each([undefined, 2] as const)('gives a forked and an unforked floor with no stairs found the same answer, with scouting %s', (forkScouting) => {
    // Both floors hide their stairs behind a shut door. `d1` has one way down and `d2` two.
    const floorTexts = [HIDDEN_PLAIN, HIDDEN_FORK, WAY, BOTTOM_MAP];
    const state = start(config({ floorTexts, ...(forkScouting === undefined ? {} : { forkScouting }) }));
    step(state, []);
    const unforked = snapshot(state);
    const first = refusal(state, 'd1');
    descend(state, 'd1');
    const forked = snapshot(state);
    expect(refusal(state, 'd2')).toEqual(first);
    expect(first).toEqual([NOT_FOUND]);

    expect([unforked.floor.id, forked.floor.id]).toEqual(['d1', 'd2']);
    expect(Object.keys(forked.floor).sort()).toEqual(Object.keys(unforked.floor).sort());
    expect(forked.floor.features).toEqual(unforked.floor.features);
    expect(forked.domains.floors.forkAhead).toEqual(unforked.domains.floors.forkAhead);
    expect(Object.keys(forked.domains.floors).sort()).toEqual(Object.keys(unforked.domains.floors).sort());
  });

  it('offers and takes an order once a staircase is seen', () => {
    const state = start(config({ forkScouting: 1 }));
    descend(state, 'd1');
    expect(snapshot(state).floor).not.toHaveProperty('fork');
    expect(refusal(state, 'd2')).toEqual([NOT_FOUND]);

    moveEntity(state, hero(state, 0).id, 'd2', { x: 8, y: 2 });
    perceive(state, hero(state, 0).id);
    expect(snapshot(state).floor.fork).toEqual({ branches: SIGNS, order: null });
    expect(refusal(state, 'd2')).toEqual([]);
    expect(state.dungeon.routeOrders).toEqual({ d2: 'alternate' });
    expect(snapshot(state).floor.features.filter((f) => f.ordered)).toHaveLength(1);
  });

  it('offers and takes an order once a staircase is only mapped', () => {
    const state = start(config({ forkScouting: 1 }));
    mapNextFloor(state, 'd1', state.party[0] as number, () => undefined);
    descend(state, 'd1');
    expect(snapshot(state).floor.fork).toEqual({ branches: SIGNS, order: null });
    expect(refusal(state, 'd2')).toEqual([]);
    expect(snapshot(state).floor.features.filter((f) => f.ordered && f.mapped)).toHaveLength(1);
  });

  it('does not read signs from a map without scouting', () => {
    const state = start(config());
    mapNextFloor(state, 'd1', state.party[0] as number, () => undefined);
    descend(state, 'd1');
    expect(snapshot(state).floor).not.toHaveProperty('fork');
    expect(refusal(state, 'd2')).toEqual(['Nobody has read the signs at this fork yet']);
  });
});

describe('a sign once the route is settled', () => {
  it('keeps who lives there and drops who guards the end', () => {
    const state = start(config({ forkScouting: 2 }));
    descend(state, 'd1');
    moveEntity(state, hero(state, 0).id, 'd2', { x: 8, y: 2 });
    perceive(state, hero(state, 0).id);
    const signs = () => snapshot(state, { floor: 'd2' }).floor.features.flatMap((f) => (f.sign === undefined || f.sign === null ? [] : [f.sign]));
    expect(signs().map((s) => s.guard)).toEqual(FULL.map((s) => s.guard));

    descend(state, 'd2', USUAL_STAIRS);
    expect(signs()).toEqual([{ stratum: MIDDLE, routeType: 'route.quiet', lives: FULL[0]?.lives }]);
  });
});

describe('a party split or turned back', () => {
  it('goes by the stratum of the floor shown, the one the top bar names', () => {
    const state = start(twice({ forkScouting: 1 }));
    descend(state, 'd1');
    descend(state, 'd2');
    descend(state, 'd3');
    // One stays in the stratum above the second fork, one climbs back to the branch.
    place(state, 1, 'd3', { x: 3, y: 2 });
    const ahead = (floor: string) => snapshot(state, { floor }).domains.floors.forkAhead?.map((s) => s.stratum);
    expect(ahead('d4')).toEqual([KILNS, CISTERNS]);
    expect(ahead('d3')).toBeUndefined();
    // And the first fork, settled, says nothing from the stratum above it.
    expect(ahead('d1')).toBeUndefined();
  });

  it('keeps the signs through a retreat while the party is still in that stratum, and says nothing twice', () => {
    const state = start(config({ forkScouting: 1 }));
    step(state, []);
    step(state, [{ type: 'retreat' }]);
    expect(snapshot(state).domains.floors.forkAhead).toEqual(SIGNS);
    expect(ofType(play(state, ended), 'forkScouted')).toEqual([]);
  });
});

describe('what never leaves the sim', () => {
  it('adds only the signs to the snapshot, with no floor, length or depth', () => {
    const plain = start(config());
    const scouted = start(config({ forkScouting: 2 }));
    step(plain, []);
    step(scouted, []);
    const { forkAhead, ...rest } = snapshot(scouted).domains.floors;
    expect(rest).toEqual(snapshot(plain).domains.floors);
    expect(forkAhead?.map((s) => Object.keys(s).sort())).toEqual([
      ['guard', 'lives', 'routeType', 'stratum'],
      ['guard', 'lives', 'routeType', 'stratum'],
    ]);
    expect(JSON.stringify(snapshot(scouted))).not.toMatch(/"d[2-4]b?"/);
  });

  it('changes nothing else about a run, its traces included', () => {
    for (const routePreference of ['usual', 'alternate'] as const) {
      const run = (forkScouting?: 2) => {
        const state = start(config({ routePreference, ...(forkScouting === undefined ? {} : { forkScouting }) }), 5);
        const events = play(state, ended).filter((e) => e.type !== 'forkScouted' && e.type !== 'forkSignsRead');
        return { turn: state.turn, events, rng: state.rng };
      };
      const scouted = run(2);
      // Every trace says what it would without the nodes, so none gives a floor number, length or depth that scouting knows.
      expect(ofType(scouted.events, 'ruleFired').length).toBeGreaterThan(0);
      expect(scouted).toEqual(run());
    }
  });

  it('gives every family each live fork stratum allows, and no monster let in by its own key', () => {
    const forked = [DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD].flatMap((d) => d.strata ?? []).filter((r) => r.alternate !== undefined);
    expect(Object.fromEntries(forked.flatMap((r) => [r.stratum, r.alternate as string]).map((id) => [id, stratumFamilyKeys(STRATA.get(id))]))).toEqual({
      [MIDDLE]: ['delvers', 'constructs', 'tunnel_beasts', 'bogkin'],
      'stratum.chandlery': ['wickfolk', 'vermin', 'tunnel_beasts'],
      [KILNS]: ['delvers', 'constructs', 'giants'],
      'stratum.rime_larders': ['larderkin', 'saltbound', 'giants'],
      'stratum.petrified_grove': ['rootkin', 'sapfeeders', 'deepkin'],
      'stratum.pale_orchard': ['duskwings', 'sapfeeders', 'deepkin'],
    });
  });
});

describe('in a save', () => {
  it('carries the scouting, and loads a version 66 run without it', () => {
    const state = start(config({ forkScouting: 2 }), 4);
    step(state, []);
    const loaded = deserialize(serialize(state));
    expect(loaded.config.forkScouting).toBe(2);
    expect(stateHash(loaded)).toBe(stateHash(state));

    const older = start(config(), 4);
    step(older, []);
    const saved = JSON.parse(serialize(older)) as { version: number };
    saved.version = 66;
    const migrated = deserialize(JSON.stringify(saved));
    expect(migrated.version).toBe(STATE_VERSION);
    // The pre-ETH-141 relic still pays its legacy price. Nothing else changes.
    Object.assign(older.domains.run.trackers['track.contracts'] as object, { legacyRewards: true });
    expect(stateHash(migrated)).toBe(stateHash(older));
    expect(checkInvariants(migrated)).toEqual([]);
  });

  it('refuses a scouting level there is none of', () => {
    for (const forkScouting of [0, 3, true]) expect(() => createRun(config({ forkScouting: forkScouting as never }), 1)).toThrow(/forkScouting must be 1 or 2/);
  });
});

