/**
 * An enemy in sight on the explored bottom floor (ETH-376): the party goes after it together rather
 * than set off past it or go home past the gate, and every other rule still wins.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { BONUS_SECTIONS, defineDungeon, DUNGEON_OLD_DELVE, ITEM_EMBER_RELIQUARY, STICK_TOGETHER_LEASH } from '../../src/content';
import { addToInventory, checkInvariants, createRun, deserialize, moveEntity, newItem, runOver, serialize, spawnMonster, stateHash, statValue, step, visibleThreats } from '../../src/sim';
import type { AiActor, Command, RunState, SimEvent } from '../../src/sim';
import { partyHpShare } from '../../src/sim/combat/rules';
import { AI_PATH_PENALTIES } from '../../src/sim/registries';
import { registerTestSection, TEST_SECTION_ID } from '../../tools/testSection';
import { config, D1, fired, livingParty, member, ofType, sectionOf, setup, stageOf, until } from './sectionVisitSetup';
import type { SetupOptions } from './sectionVisitSetup';

beforeAll(() => registerTestSection());

const HUNTING = /^Reach: .*going after .* before visiting the Test Hall/;
const WAITING = /^Reach: an enemy is in sight, waiting to visit the Test Hall/;
const hunts = (events: readonly SimEvent[]) => fired(events).filter((e) => HUNTING.test(e.detail));
const waits = (events: readonly SimEvent[]) => fired(events).filter((e) => WAITING.test(e.detail));
const leaving = (state: RunState): boolean => state.domains.run.leaving !== null;
const apart = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

const tiles = (state: RunState): { x: number; y: number }[] => {
  const terrain = state.floors[D1]?.terrain as NonNullable<RunState['floors'][string]>['terrain'];
  return [...terrain.cells.keys()].filter((i) => terrain.cells[i] === 1).map((i) => ({ x: i % terrain.width, y: Math.floor(i / terrain.width) }));
};

/** A bottom floor with a foe that stands still a few tiles off, in sight, before anyone has decided anything. */
function foeInSight(options: SetupOptions = {}): { state: RunState; foe: AiActor } {
  const state = setup({ depth: 1, ...options });
  const lead = member(state, 0);
  const foe = spawnMonster(state, 'monster.plinth_colossus', D1, sectionOf(state).approach) as AiActor;
  foe.ai.rules = [];
  for (const at of tiles(state)) {
    if (apart(at, lead.pos) < 5 || apart(at, lead.pos) > 7 || livingParty(state).some((m) => apart(m.pos, at) === 0)) continue;
    moveEntity(state, foe.id, D1, at);
    if (visibleThreats(state, lead).length > 0) break;
  }
  expect(visibleThreats(state, lead)).toHaveLength(1);
  return { state, foe };
}

/** The same, a few decisions into the chase. */
function chasing(options: SetupOptions = {}): { state: RunState; foe: AiActor } {
  const run = foeInSight(options);
  until(run.state, (next) => hunts(next).length > 0, 20);
  expect(stageOf(run.state)).toBeUndefined();
  expect(leaving(run.state)).toBe(false);
  return run;
}

/** Puts `m` on the free tile farthest from the lead, well out of `foe`'s way. */
function sendAway(state: RunState, m: AiActor, foe: AiActor): void {
  const lead = member(state, 0).pos;
  const far = tiles(state)
    .filter((t) => apart(t, foe.pos) > STICK_TOGETHER_LEASH && Object.values(state.entities).every((e) => e.floor !== D1 || apart(e.pos, t) > 0))
    .sort((a, b) => apart(b, lead) - apart(a, lead))[0] as { x: number; y: number };
  moveEntity(state, m.id, D1, far);
}

/** Moves the foe to the tile it is seen from that is farthest from everyone, as a kiter no one can catch would. */
function kite(state: RunState, foe: AiActor): void {
  const party = livingParty(state);
  const gap = (t: { x: number; y: number }) => Math.min(...party.map((m) => apart(m.pos, t)));
  const home = { ...foe.pos };
  for (const at of tiles(state).filter((t) => gap(t) > 1 && gap(t) <= 8).sort((a, b) => gap(b) - gap(a))) {
    if (Object.values(state.entities).some((e) => e.floor === D1 && e.actor !== undefined && apart(e.pos, at) === 0)) continue;
    moveEntity(state, foe.id, D1, at);
    if (party.some((m) => visibleThreats(state, m).length > 0)) return;
  }
  moveEntity(state, foe.id, D1, home);
}

/** Steps with the foe kiting until `done`. */
function chaseKiter(state: RunState, foe: AiActor, done: () => boolean, limit = 1500): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < limit && !done(); i++) {
    foe.actor.hp = statValue(state, foe, 'hp');
    for (const m of livingParty(state)) m.actor.hp = statValue(state, m, 'hp');
    events.push(...step(state, []));
    kite(state, foe);
  }
  expect(done()).toBe(true);
  return events;
}

function remove(state: RunState, foe: AiActor): void {
  Reflect.deleteProperty(state.entities, foe.id);
  const floor = state.floors[D1] as NonNullable<RunState['floors'][string]>;
  floor.entities = floor.entities.filter((id) => id !== foe.id);
}

function hurt(state: RunState, share: number): void {
  for (const m of livingParty(state)) m.actor.hp = Math.round(statValue(state, m, 'hp') * share);
}

/** Steps a few times, or until the party has turned back. */
function turnsBack(state: RunState, commands: Command[] = []): SimEvent[] {
  const events = step(state, commands);
  for (let i = 0; i < 10 && !leaving(state); i++) events.push(...step(state, []));
  expect(leaving(state)).toBe(true);
  return events;
}

describe('an enemy in sight on the bottom floor', () => {
  it('is gone after together and killed, and the party then goes in', () => {
    const { state, foe } = foeInSight();
    foe.actor.hp = 40;
    let spread = 0;
    const events = until(state, () => {
      const lead = member(state, 0);
      if (state.entities[foe.id] !== undefined) spread = Math.max(spread, ...livingParty(state).map((m) => apart(m.pos, lead.pos)));
      return stageOf(state) === 'done';
    });
    expect(hunts(events).length).toBeGreaterThan(0);
    expect(new Set(hunts(events).map((e) => e.actor)).size).toBe(3);
    expect(spread).toBeLessThanOrEqual(STICK_TOGETHER_LEASH + 1);
    expect(ofType(events, 'died').map((e) => e.actor)).toContain(foe.id);
    expect(ofType(events, 'sectionEntered')).toHaveLength(1);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is left alone by a possessed member, who is not waited for however far off', () => {
    const { state, foe } = foeInSight();
    foe.actor.hp = 40;
    const own = member(state, 2);
    const hold: Command = { type: 'playerAction', actor: own.id, action: { id: 'wait' } };
    step(state, [{ type: 'possess', actor: own.id }]);
    sendAway(state, own, foe);
    const start = { ...own.pos };
    const events: SimEvent[] = [];
    for (let i = 0; i < 300 && stageOf(state) !== 'inside'; i++) events.push(...step(state, [hold]));
    expect(own.pos).toEqual(start);
    expect(fired(events).filter((e) => /waiting for/.test(e.detail) && HUNTING.test(e.detail))).toEqual([]);
    expect(stageOf(state)).toBe('inside');
    expect(ofType(events, 'stuck')).toEqual([]);
  });

  it('that can’t be caught is chased no longer than the floor’s turn limit, then the party goes home for good', () => {
    const { state, foe } = chasing({ extra: { floorTurnCap: 8 } });
    const events = chaseKiter(state, foe, () => leaving(state));
    expect(state.turn).toBeGreaterThanOrEqual(8);
    expect(state.turn).toBeLessThan(16);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'sectionEntered')).toEqual([]);
    const after = chaseKiter(state, foe, () => runOver(state));
    expect(hunts(after)).toEqual([]);
    expect(waits(after)).toEqual([]);
    expect(stageOf(state)).toBeUndefined();
  });

  // The turn limit is far off here: the party walks to and fro after it, and stuck detection ends that first.
  it('that leads the party round in circles is given up once, and the party goes home', () => {
    const { state, foe } = chasing();
    const events = chaseKiter(state, foe, () => leaving(state), 400);
    expect(ofType(events, 'sectionGivenUp')).toEqual([expect.objectContaining({ reason: 'stuck', floor: D1 })]);
    expect(stageOf(state)).toBe('done');
    const after = chaseKiter(state, foe, () => runOver(state));
    expect(hunts(after)).toEqual([]);
    expect(waits(after)).toEqual([]);
  });

  it('that there is no way to is waited for, then given up once', () => {
    const { state, foe } = foeInSight();
    const block = (...[, paths]: Parameters<(typeof AI_PATH_PENALTIES)[number]>): void => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) paths.cost[(foe.pos.y + dy) * paths.width + foe.pos.x + dx] = 0;
    };
    AI_PATH_PENALTIES.push(block);
    try {
      const events = until(state, () => leaving(state), 300);
      expect(waits(events).length).toBeGreaterThan(0);
      expect(hunts(events)).toEqual([]);
      expect(ofType(events, 'sectionGivenUp')).toEqual([expect.objectContaining({ reason: 'stuck', floor: D1 })]);
      expect(waits(until(state, () => runOver(state)))).toEqual([]);
    } finally {
      AI_PATH_PENALTIES.splice(AI_PATH_PENALTIES.indexOf(block), 1);
    }
  });

  it('that is out of sight once is not gone back to: gathering goes on when it returns', () => {
    const { state, foe } = chasing();
    const seen = { ...foe.pos };
    remove(state, foe);
    until(state, () => stageOf(state) === 'gathering', 10);
    const back = spawnMonster(state, 'monster.plinth_colossus', D1, seen) as AiActor;
    back.ai.rules = [];
    const events: SimEvent[] = [];
    for (let i = 0; i < 100 && stageOf(state) === 'gathering'; i++) events.push(...step(state, []));
    expect(hunts(events)).toEqual([]);
    expect(stageOf(state)).not.toBeUndefined();
  });

  it('plays on the same from a save made mid-chase', () => {
    const { state } = chasing();
    const loaded = deserialize(serialize(state));
    for (let i = 0; i < 80; i++) {
      step(state, []);
      step(loaded, []);
    }
    expect(stateHash(loaded)).toBe(stateHash(state));
  });

  it('is fled, not gone after, by a badly hurt party', () => {
    const { state } = chasing();
    hurt(state, 0.2);
    const events: SimEvent[] = [];
    for (let i = 0; i < 6; i++) events.push(...step(state, []));
    expect(fired(events).map((e) => e.action)).toContain('act.flee');
    expect(hunts(events)).toEqual([]);
  });

  it('gives way to the player’s retreat order at once', () => {
    const { state } = chasing();
    expect(hunts(turnsBack(state, [{ type: 'retreat' }]))).toEqual([]);
  });

  it('gives way to Fall back at once', () => {
    const { state } = chasing();
    turnsBack(state, [{ type: 'setTactics', stance: 'tactic.fall_back' } as Command]);
  });

  it('gives way to a completed contract at once', () => {
    const { state } = chasing({ extra: { contracts: ['contract.recover_relic'] } });
    addToInventory(member(state, 0), newItem(ITEM_EMBER_RELIQUARY.id, 1));
    turnsBack(state);
  });

  // With the foe in sight a hurt party flees first, and the 40% rule wants nothing in sight.
  it('gives way to Cautious turning home hurt, once nothing is in sight', () => {
    const { state, foe } = chasing({ stance: 'tactic.cautious' });
    remove(state, foe);
    hurt(state, 0.3);
    const events = turnsBack(state);
    expect(fired(events).map((e) => e.detail)).toContainEqual(expect.stringMatching(/down to \d+% of its HP/));
    expect(ofType(events, 'sectionEntered')).toEqual([]);
  });

  it('is not gone after by a Cautious party too hurt to go in', () => {
    const { state } = chasing({ stance: 'tactic.cautious' });
    hurt(state, 0.65);
    expect(hunts(turnsBack(state))).toEqual([]);
    expect(stageOf(state)).toBeUndefined();
  });
});

describe('a party spread out when the chase starts', () => {
  it('goes to a member fighting beyond the leash, the lead included', () => {
    const { state, foe } = foeInSight();
    const lone = member(state, 1);
    sendAway(state, lone, foe);
    const beside = tiles(state).find((t) => apart(t, lone.pos) === 1) as { x: number; y: number };
    const brawler = spawnMonster(state, 'monster.plinth_colossus', D1, beside) as AiActor;
    brawler.ai.rules = [];
    brawler.actor.hp = 2000;
    const lead = member(state, 0).id;
    const events = until(state, (next) => ofType(next, 'attacked').some((e) => e.actor === lead && e.target === brawler.id), 300);
    const attacked = new Set(ofType(events, 'attacked').filter((e) => e.target === brawler.id).map((e) => e.actor));
    expect(attacked).toContain(lead);
    expect(fired(events).filter((e) => /waiting for .*going after/.test(e.detail))).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
  });

  it('waits for a straggler more than ten turns without losing the section', () => {
    const { state, foe } = foeInSight();
    foe.actor.hp = 40;
    sendAway(state, member(state, 2), foe);
    const events = until(state, () => stageOf(state) === 'done');
    const waited = fired(events).filter((e) => e.actor === member(state, 0).id && /waiting for .*going after/.test(e.detail));
    expect(waited.length).toBeGreaterThan(10);
    expect(ofType(events, 'sectionEntered')).toHaveLength(1);
    expect(ofType(events, 'sectionGivenUp')).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
  });

  it('gives the section up once when the straggler never comes', () => {
    const { state, foe } = foeInSight();
    sendAway(state, member(state, 2), foe);
    member(state, 2).ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const events = until(state, () => leaving(state), 600);
    expect(ofType(events, 'sectionGivenUp')).toEqual([expect.objectContaining({ reason: 'stuck', floor: D1 })]);
    expect(stageOf(state)).toBe('done');
    expect(ofType(events, 'sectionEntered')).toEqual([]);
  });

  it('goes home from a healing section when Cautious is at 33% with the foe in sight', () => {
    const def = BONUS_SECTIONS.get(TEST_SECTION_ID) as { heals?: boolean };
    def.heals = true;
    try {
      const { state } = foeInSight({ stance: 'tactic.cautious' });
      // The lead is fresh, so it is not fleeing; the other two bring the party to 33%.
      for (const i of [1, 2]) member(state, i).actor.hp = 1;
      const lead = member(state, 0);
      const max = (i: number): number => statValue(state, member(state, i), 'hp');
      lead.actor.hp = Math.round(0.33 * (max(0) + max(1) + max(2))) - 2;
      expect(partyHpShare(state)).toBe(33);
      const events: SimEvent[] = [];
      for (let i = 0; i < 60 && !leaving(state); i++) events.push(...step(state, []));
      expect(leaving(state)).toBe(true);
      expect(hunts(events)).toEqual([]);
      expect(waits(events)).toEqual([]);
    } finally {
      delete def.heals;
    }
  });
});

describe('generated bottom floors with monsters', () => {
  const dungeon = defineDungeon({
    ...DUNGEON_OLD_DELVE,
    id: 'dungeon.test_section_visit_wait',
    encounters: { ...DUNGEON_OLD_DELVE.encounters, budgetMul: 1.4 },
  });
  // Each ended in a retreat past the gate while the party stood watching an enemy that hung back. Seed 1 no
  // longer needs a chase: since a Tank holds its place behind the front (ETH-421), the run goes differently.
  it.each([[1, false], [5, true], [9, true], [11, true], [12, true]])('seed %i: the enemy is gone after and the section visited', (seed, hunted) => {
    const state = createRun(config({ depth: 1, extra: { dungeonId: dungeon.id, monsters: true } }), seed);
    const events = until(state, () => runOver(state), 3000);
    expect(hunts(events).length > 0).toBe(hunted);
    expect(ofType(events, 'sectionEntered')).toHaveLength(1);
    expect(ofType(events, 'stuck')).toEqual([]);
  });
});
