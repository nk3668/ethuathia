/** Leaving an open bonus section (ETH-376): fleeing, the turn limit, orders, return visits and reloading. */
import { beforeAll, describe, expect, it } from 'vitest';
import { checkInvariants, createGroundZone, deserialize, moveEntity, runOver, serialize, spawnMonster, stateHash, statValue, step } from '../../src/sim';
import type { AiActor, Command, RunState, SimEvent } from '../../src/sim';
import { registerTestSection } from '../../tools/testSection';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { D1, fired, floorOf, inSection, livingParty, member, ofType, sectionOf, setup, stageOf, until } from './sectionVisitSetup';

beforeAll(() => registerTestSection());
// So a hurt member runs rather than heals itself.
withoutClassAbilities();

/** A run whose whole party is inside the section, exploring it. */
function inside(options: Parameters<typeof setup>[0] = {}): RunState {
  const state = setup(options);
  until(state, () => stageOf(state) === 'inside' && livingParty(state).every((m) => inSection(state, m)));
  return state;
}

const order = (state: RunState, stance: string): SimEvent[] => step(state, [{ type: 'setTactics', stance } as Command]);
const gone = (state: RunState) => livingParty(state).every((m) => !inSection(state, m));

/** Puts `m` at the section's entrance, badly hurt, with a foe that stands still two tiles further in. */
function frighten(state: RunState, m: AiActor): void {
  const { entrance, side } = sectionOf(state);
  const blocker = livingParty(state).find((o) => o.id !== m.id && o.pos.x === entrance.x && o.pos.y === entrance.y);
  if (blocker !== undefined) moveEntity(state, blocker.id, D1, { ...m.pos });
  moveEntity(state, m.id, D1, entrance);
  const at = side === 'below' ? { x: entrance.x, y: entrance.y + 2 } : { x: entrance.x + 2, y: entrance.y };
  const foe = spawnMonster(state, 'monster.plinth_colossus', D1, at) as AiActor;
  foe.ai.rules = [];
  m.actor.hp = Math.max(1, Math.round(statValue(state, m, 'hp') * 0.1));
}

describe('fleeing', () => {
  it('gives the section up for the run once a fleeing member gets out', () => {
    const state = inside();
    const m = member(state, 1);
    frighten(state, m);
    const events = until(state, () => stageOf(state) === 'fled', 100);
    expect(ofType(events, 'sectionGivenUp')).toEqual([expect.objectContaining({ actor: m.id, reason: 'fled', floor: D1 })]);
    expect(inSection(state, m)).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
    const rest = until(state, (next) => ofType(next, 'floorEntered').length > 0 || runOver(state));
    expect(ofType(rest, 'sectionEntered')).toEqual([]);
    expect(ofType(rest, 'sectionGivenUp')).toEqual([]);
    expect(stageOf(state)).toBe('fled');
  });

  it('changes nothing when the member recovers inside', () => {
    const state = inside();
    const m = member(state, 1);
    m.ai.memory.fleeing = { since: state.turn, lastSeen: state.turn, held: 0 };
    m.actor.hp = 1;
    until(state, () => m.ai.memory.sectionFlight === D1, 20);
    m.actor.hp = statValue(state, m, 'hp');
    until(state, () => m.ai.memory.sectionFlight === undefined, 20);
    expect(m.ai.memory.fleeing).toBeNull();
    const events = until(state, () => stageOf(state) === 'done');
    expect(ofType(events, 'sectionGivenUp')).toEqual([]);
  });
});

describe('the other ways out', () => {
  it('leaves when the floor’s turn limit runs out, and goes down', () => {
    const state = inside({ extra: { floorTurnCap: 20 } });
    const events = until(state, (next) => ofType(next, 'floorEntered').length > 0);
    expect(stageOf(state)).toBe('done');
    expect(ofType(events, 'stuck')).toEqual([]);
  });

  it('leaves on the player’s retreat order given inside, and walks out', () => {
    const state = inside();
    const events = step(state, [{ type: 'retreat' }]);
    events.push(...until(state, () => runOver(state)));
    expect(stageOf(state)).toBe('done');
    expect(ofType(events, 'sectionEntered')).toEqual([]);
    expect(ofType(events, 'sectionGivenUp')).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(fired(events).map((e) => e.action)).toContain('act.retreat_run');
  });

  it('never sets off past the turn limit', () => {
    const state = setup({ extra: { floorTurnCap: 5 } });
    for (let i = 0; i < 6; i++) step(state, []);
    delete state.domains.floors.sectionVisits;
    step(state, []);
    expect(stageOf(state)).toBeUndefined();
  });

  it.each(['tactic.fall_back', 'tactic.delve'])('leaves when the stance changes to %s inside', (stance) => {
    const state = inside();
    const events = order(state, stance);
    events.push(...until(state, () => gone(state)));
    expect(stageOf(state)).toBe('done');
    events.push(...until(state, (next) => ofType(next, 'floorEntered').length > 0 || runOver(state)));
    expect(ofType(events, 'sectionEntered')).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it.each(['tactic.steady', 'tactic.delve'])('leaves when the stance changes from %s after “Go in”', (from) => {
    const to = from === 'tactic.delve' ? 'tactic.fall_back' : 'tactic.delve';
    const state = setup({ stance: from, extra: { prompts: true } });
    step(state, []);
    step(state, [{ type: 'answerPrompt', prompt: 'reach:d1', choice: 'go' }]);
    until(state, () => stageOf(state) === 'inside' && livingParty(state).every((m) => inSection(state, m)));
    // The stance already held changes nothing.
    order(state, from);
    expect(stageOf(state)).toBe('inside');
    order(state, to);
    // Called off on that very step, as before prompts.
    expect(stageOf(state)).toBe('done');
    until(state, () => gone(state));
    expect(stageOf(state)).toBe('done');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps “Go in” through a change of lead', () => {
    for (const change of ['death', 'possession'] as const) {
      const state = setup({ stance: 'tactic.delve', extra: { prompts: true } });
      step(state, []);
      step(state, [{ type: 'answerPrompt', prompt: 'reach:d1', choice: 'go' }]);
      until(state, () => stageOf(state) === 'inside' && livingParty(state).every((m) => inSection(state, m)));
      const lead = member(state, 0);
      if (change === 'death') lead.actor.hp = 0;
      else step(state, [{ type: 'possess', actor: member(state, 1).id }]);
      step(state, []);
      expect(state.domains.prompts.moments?.['reach:d1']?.answer, change).toBe('go');
      expect(stageOf(state), change).toBe('inside');
    }
  });

  it('takes the visit up again when the order is taken back before anyone went in', () => {
    const state = setup();
    step(state, []);
    expect(stageOf(state)).toBe('gathering');
    order(state, 'tactic.delve');
    expect(stageOf(state)).toBeUndefined();
    order(state, 'tactic.steady');
    until(state, () => stageOf(state) === 'inside');
  });

  it('never sets off while heading out, whatever the stance says later', () => {
    const state = setup({ stance: 'tactic.delve' });
    until(state, (next) => ofType(next, 'floorEntered').length > 0);
    order(state, 'tactic.fall_back');
    until(state, () => state.domains.run.leaving !== null);
    order(state, 'tactic.steady');
    const events = until(state, () => runOver(state));
    expect(state.domains.floors.sectionVisits).toBeUndefined();
    expect(ofType(events, 'gateOpened')).toEqual([]);
  });

  it('does not go back in on the way home', () => {
    const state = setup();
    until(state, () => livingParty(state).every((m) => m.floor !== D1));
    expect(stageOf(state)).toBe('done');
    order(state, 'tactic.fall_back');
    const events = until(state, () => runOver(state));
    expect(ofType(events, 'sectionEntered')).toEqual([]);
    expect(ofType(events, 'floorEntered').map((e) => e.floor)).toContain(D1);
    expect(events.filter((e) => e.type === 'ruleFired' && e.action === 'act.visit_section')).toEqual([]);
    expect(stageOf(state)).toBe('done');
  });
});

/** A free floor tile of the main floor, as far from the lead as there is. */
function farTile(state: RunState): { x: number; y: number } {
  const { terrain } = floorOf(state);
  const from = member(state, 0).pos;
  const away = (t: { x: number; y: number }) => Math.max(Math.abs(t.x - from.x), Math.abs(t.y - from.y));
  const taken = Object.values(state.entities).filter((e) => e.floor === D1).map((e) => `${e.pos.x},${e.pos.y}`);
  const tiles = [...terrain.cells.keys()]
    .filter((i) => terrain.cells[i] === 1)
    .map((i) => ({ x: i % terrain.width, y: Math.floor(i / terrain.width) }))
    .filter((t) => !inSection(state, { pos: t, floor: D1 }) && !taken.includes(`${t.x},${t.y}`));
  return tiles.sort((a, b) => away(b) - away(a))[0] as { x: number; y: number };
}

describe('a damaging zone at the entrance', () => {
  it('is waited out without giving the visit up', () => {
    const state = setup();
    until(state, () => stageOf(state) === 'inside');
    const { entrance } = sectionOf(state);
    const owner = spawnMonster(state, 'monster.gloam_rat', D1, farTile(state)) as AiActor;
    owner.ai.rules = [];
    createGroundZone(
      state,
      { floor: D1, pos: entrance, radius: 1, turns: 30, name: 'Thornseed patch', source: 'ability.test_thornseed', faction: 'monster', owner: owner.id, affects: 'foes', effects: [{ kind: 'damage', amount: 1 }] },
      () => undefined,
    );
    const events = until(state, () => stageOf(state) === 'done');
    expect(fired(events).filter((e) => e.action === 'act.visit_section' && /waiting for the Thornseed patch to fade/.test(e.detail)).length).toBeGreaterThan(0);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'sectionGivenUp')).toEqual([]);
  });
});

describe('reloading', () => {
  it.each(['gathering', 'inside', 'done'])('plays on the same from a save made while %s', (stage) => {
    const state = setup();
    until(state, () => stageOf(state) === stage);
    const loaded = deserialize(serialize(state));
    expect(checkInvariants(loaded)).toEqual([]);
    for (let i = 0; i < 150 && !runOver(state); i++) expect(step(loaded, [])).toEqual(step(state, []));
    expect(stateHash(loaded)).toBe(stateHash(state));
  });

  it('remembers a flight under way', () => {
    const state = inside();
    frighten(state, member(state, 1));
    until(state, () => member(state, 1).ai.memory.sectionFlight === D1, 50);
    const loaded = deserialize(serialize(state));
    for (let i = 0; i < 40; i++) expect(step(loaded, [])).toEqual(step(state, []));
    expect(stageOf(loaded)).toBe('fled');
  });
});
