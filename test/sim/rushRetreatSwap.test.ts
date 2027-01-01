/**
 * Heading out vs Rush the caster (ETH-472): on a doorway/corner where one tile sees a caster and
 * the adjacent step toward it does not, baseline `act.rush_caster` gives way to the retreat when
 * blocked by an ally walking out or when stepping would drop known sight/reach of the caster.
 */
import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  chooseRule,
  createRun,
  deserialize,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  perceiveParty,
  serialize,
  spawnMonster,
  step,
} from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO_A = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const HERO_B = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const HERO_C = { name: 'Oren', classId: 'class.vanguard', raceId: 'race.human' };

/**
 * Exact doorway/corner geometry from Old Delve seed 14 (d6, turns 4093-4103):
 * - Caster sits at (6,2) in the NW room.
 * - Doorway tile (10,5) has line of sight and distance 4 to (6,2).
 * - Adjacent tile (9,4), the first step toward (6,2), is occluded by wall (8,3).
 * - Stairs up '<' sit to the south at (10,8).
 */
const DOORWAY_CORNER = [
  '################',
  '##......##.....#',
  '##......##.....#',
  '##......##.#####',
  '##.......@.....#',
  '##########@#####',
  '##########.#####',
  '#######........#',
  '#######...<....#',
  '################',
];

const DOORWAY_SOLO = [
  '################',
  '##......##.....#',
  '##......##.....#',
  '##......##.#####',
  '##.............#',
  '##########@#####',
  '##########.#####',
  '#######........#',
  '#######...<....#',
  '################',
];

/** Marks the whole floor seen so the party knows the stairs up on the return trip. */
function revealFloor(state: RunState): void {
  const floor = getFloor(state, 'd1');
  const mem = getMemory(state, 'd1');
  for (let i = 0; i < floor.terrain.cells.length; i++) mem.terrain.cells[i] = (floor.terrain.cells[i] as number) + 1;
  for (const id of floor.entities) {
    const e = state.entities[id];
    if (e?.feature !== undefined) {
      mem.features[e.pos.y * floor.terrain.width + e.pos.x] = { def: e.def, feature: structuredClone(e.feature) };
    }
  }
}

function startHeadingOut(state: RunState): void {
  state.domains.run.leaving = { turn: state.turn, reason: 'ordered', by: null, announced: true };
  revealFloor(state);
  perceiveParty(state);
}

function setupDoorway(party: readonly { name: string; classId: string; raceId: string }[], floorText: string[]): {
  state: RunState;
  members: AiActor[];
  caster: AiActor;
} {
  const state = createRun({ party: [...party], floorText, depth: 1, monsters: false }, 472);
  const members = state.party.map((id) => getEntity(state, id as EntityId) as AiActor);
  for (const m of members) {
    m.ai.rules = [];
    delete m.ai.tactics;
  }
  const caster = spawnMonster(state, 'monster.mire_toad', 'd1', { x: 6, y: 2 }) as AiActor;
  // Pin the caster in place so the geometry stays deterministic across turns.
  caster.ai.rules = [];
  startHeadingOut(state);
  return { state, members, caster };
}

const ofType = <K extends SimEvent['type']>(events: SimEvent[], type: K) =>
  events.filter((e): e is Extract<SimEvent, { type: K }> => e.type === type);

describe('Rush the caster yielding while heading out (ETH-472)', () => {
  it('stops a doorway member rushing a caster and a retreating ally from swapping places', () => {
    const { state, members } = setupDoorway([HERO_B, HERO_A], DOORWAY_CORNER);
    const [brannoc, mira] = members as [AiActor, AiActor];
    // Brannoc starts at (9,4) out of caster sight; Mira starts at (10,5) in caster sight/range.
    expect(brannoc.pos).toEqual({ x: 9, y: 4 });
    expect(mira.pos).toEqual({ x: 10, y: 5 });

    const events: SimEvent[] = [];
    for (let i = 0; i < 30 && state.domains.run.end === null; i++) {
      events.push(...step(state, []));
      expect(checkInvariants(state)).toEqual([]);
    }

    expect(ofType(events, 'stuck')).toEqual([]);
    // At most the initial turn-1 pass while the doorway member still had no intent; never a swap loop.
    expect(ofType(events, 'swapped').length).toBeLessThanOrEqual(1);
    expect(state.domains.run.end?.outcome).toBe('retreat');
    const details = ofType(events, 'ruleFired').map((e) => e.detail);
    expect(details.some((d) => d.includes('giving way to') && d.includes('heading out'))).toBe(true);
  });

  it('stops a lone or last adventurer bouncing back and forth across a corner tile while heading out', () => {
    const { state, members } = setupDoorway([HERO_A], DOORWAY_SOLO);
    const [mira] = members as [AiActor];
    expect(mira.pos).toEqual({ x: 10, y: 5 });

    const events: SimEvent[] = [];
    for (let i = 0; i < 20 && state.domains.run.end === null; i++) {
      events.push(...step(state, []));
      expect(checkInvariants(state)).toEqual([]);
    }

    expect(ofType(events, 'stuck')).toEqual([]);
    expect(state.domains.run.end?.outcome).toBe('retreat');
    const details = ofType(events, 'ruleFired').map((e) => e.detail);
    expect(details.some((d) => d.includes('rushing around this corner would lose sight of the caster'))).toBe(true);
  });

  it('says the step goes farther from the caster when it keeps sight but leads away first', () => {
    // Fire vents round the adventurer leave one dry way out, to the west. The caster to the east stays in sight over them.
    const cup = ['##############', '#............#', '#.^^^^.......#', '#<..@^.......#', '#.^^^^.......#', '#............#', '##############'];
    const state = createRun({ party: [HERO_A], floorText: cup, depth: 1, monsters: false }, 472);
    const mira = getEntity(state, state.party[0] as EntityId) as AiActor;
    mira.ai.rules = [];
    delete mira.ai.tactics;
    const caster = spawnMonster(state, 'monster.mire_toad', 'd1', { x: 8, y: 3 }) as AiActor;
    caster.ai.rules = [];
    startHeadingOut(state);

    const choice = chooseRule({ state, actor: mira });
    expect(choice?.action).toBe('act.retreat_run');
    expect(choice?.skipped).toContain('heading out: rushing that way would first go farther from the caster');
    expect(choice?.detail).not.toContain('lose sight');
  });

  it.each(['monster.mire_toad', 'monster.thornsower'])('still rushes %s on open ground while heading out', (defId) => {
    const lane = ['###########', '#<..@....##', '###########'];
    const state = createRun({ party: [HERO_A], floorText: lane, depth: 1, monsters: false }, 472);
    const mira = getEntity(state, state.party[0] as EntityId) as AiActor;
    mira.ai.rules = [];
    delete mira.ai.tactics;
    const caster = spawnMonster(state, defId, 'd1', { x: 8, y: 1 }) as AiActor;
    caster.ai.rules = [];
    startHeadingOut(state);

    const choice = chooseRule({ state, actor: mira });
    expect(choice?.action).toBe('act.rush_caster');
    expect(choice?.request).toEqual({ id: 'move', dir: { x: 1, y: 0 } });
  });

  it('keeps ETH-420 fleeing rush intact when a hurt adventurer is fleeing while heading out', () => {
    const { state, members } = setupDoorway([HERO_A], DOORWAY_SOLO);
    const [mira] = members as [AiActor];
    mira.ai.memory.fleeing = { since: 0, lastSeen: 0, held: 0 };
    // Even with a corner step that drops sight, fleeing keeps baseline act.rush_caster in place (ETH-420).
    // Give Mira no escape step by walling (10,6) via a direct choice check after placing a neutral blocker, or checking choice.
    const blocker = spawnMonster(state, 'monster.mossling', 'd1', { x: 10, y: 6 }) as AiActor;
    blocker.actor.faction = 'neutral';
    const choice = chooseRule({ state, actor: mira });
    expect(choice?.action).toBe('act.rush_caster');
  });

  it('does not let an idle ally gathering at the stairs block rushing a caster there', () => {
    const hall = [
      '###############',
      '#<@@....#.....#',
      '#########.#####',
      '#########...@.#',
      '###############',
    ];
    const state = createRun({ party: [HERO_A, HERO_B, HERO_C], floorText: hall, depth: 1, monsters: false }, 472);
    const [mira, brannoc] = state.party.map((id) => getEntity(state, id as EntityId) as AiActor) as [AiActor, AiActor, AiActor];
    for (const id of state.party) {
      const m = getEntity(state, id as EntityId) as AiActor;
      m.ai.rules = [];
      delete m.ai.tactics;
    }
    const caster = spawnMonster(state, 'monster.mire_toad', 'd1', { x: 5, y: 1 }) as AiActor;
    caster.ai.rules = [];
    startHeadingOut(state);
    // Brannoc stands at (2,1) gathering at the stairs; Mira stands at (1,1) on the stairs under fire.
    brannoc.ai.memory.intent = { rule: { set: 'baseline', index: 32 }, action: 'act.gather', detail: 'waiting', idle: true };
    moveEntity(state, mira.id, 'd1', { x: 1, y: 1 });
    moveEntity(state, brannoc.id, 'd1', { x: 2, y: 1 });
    perceiveParty(state);

    const choice = chooseRule({ state, actor: mira });
    expect(choice?.action).toBe('act.rush_caster');
    expect(choice?.request).toEqual({ id: 'swap', dir: { x: 1, y: 0 } });
  });

  it('leaves a player-owned Rush the caster rule untouched while heading out', () => {
    const { state, members } = setupDoorway([HERO_A], DOORWAY_SOLO);
    const [mira] = members as [AiActor];
    mira.ai.rules = [{ condition: { id: 'cond.in_bolt_range' }, action: { id: 'act.rush_caster' }, enabled: true }];
    const choice = chooseRule({ state, actor: mira });
    expect(choice?.rule.set).toBe('own');
    expect(choice?.action).toBe('act.rush_caster');
    expect(choice?.request).toEqual({ id: 'move', dir: { x: -1, y: -1 } });
  });

  it('gives way to an ally walking out via floor_net or escort as well as retreat_run', () => {
    for (const action of ['act.floor_net', 'act.escort_ally', 'act.head_out_escorted'] as const) {
      const { state, members } = setupDoorway([HERO_B, HERO_A], DOORWAY_CORNER);
      const [brannoc, mira] = members as [AiActor, AiActor];
      brannoc.ai.memory.intent = { rule: { set: 'baseline', index: 31 }, action, detail: 'walking out' };
      brannoc.ai.memory.waitingFor = mira.id;
      const choice = chooseRule({ state, actor: mira });
      expect(choice?.action).toBe('act.retreat_run');
      expect(choice?.detail).toContain('giving way to Brannoc, who is heading out');
    }
  });

  it('carries on identically after a save and load mid-retreat', () => {
    const { state } = setupDoorway([HERO_B, HERO_A], DOORWAY_CORNER);
    step(state, []);
    const copy = deserialize(serialize(state));
    const eventsA: SimEvent[] = [];
    const eventsB: SimEvent[] = [];
    for (let i = 0; i < 20; i++) {
      eventsA.push(...step(state, []));
      eventsB.push(...step(copy, []));
    }
    expect(eventsB).toEqual(eventsA);
    expect(serialize(copy)).toBe(serialize(state));
  });
});
