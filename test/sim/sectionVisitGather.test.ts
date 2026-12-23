/** Gathering at an open gate (ETH-376): the player's own adventurers, a member who never comes, and a fight on the way. */
import { beforeAll, describe, expect, it } from 'vitest';
import { checkInvariants, moveEntity, spawnMonster, step, WAIT_STUCK_TURNS } from '../../src/sim';
import type { AiActor, Command, EntityId, RunState, SimEvent } from '../../src/sim';
import { registerTestSection } from '../../tools/testSection';
import { D1, inSection, livingParty, member, ofType, revealFloor, sectionOf, setup, stageOf, until } from './sectionVisitSetup';

beforeAll(() => registerTestSection());

const holdStill = (actor: EntityId): Command => ({ type: 'playerAction', actor, action: { id: 'wait' } });

/** Steps with `commands` each time until `done`. */
function drive(state: RunState, commands: () => Command[], done: (next: readonly SimEvent[]) => boolean, limit = 1500): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < limit; i++) {
    const next = step(state, commands());
    events.push(...next);
    if (done(next)) return events;
  }
  throw new Error(`not reached in ${limit} steps (stage ${stageOf(state)})`);
}

describe('possessed adventurers', () => {
  it('are not waited for', () => {
    const state = setup();
    const own = member(state, 2);
    step(state, [{ type: 'possess', actor: own.id }]);
    const start = { ...own.pos };
    drive(state, () => [holdStill(own.id)], () => stageOf(state) === 'inside');
    expect(own.pos).toEqual(start);
  });

  it('leading, set off for nothing: the others follow as they do anywhere', () => {
    const state = setup();
    const lead = member(state, 0);
    step(state, [{ type: 'possess', actor: lead.id }]);
    for (let i = 0; i < 30; i++) step(state, [holdStill(lead.id)]);
    expect(stageOf(state)).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it.each(['gathering', 'inside'])('take the lead while %s and hand it back: the visit carries on', (stage) => {
    const state = setup();
    until(state, () => stageOf(state) === stage);
    const lead = member(state, 0);
    step(state, [{ type: 'possess', actor: lead.id }]);
    const from = state.turn;
    const held = drive(state, () => [holdStill(lead.id)], () => state.turn >= from + 30);
    expect(stageOf(state)).toBe(stage);
    expect(ofType(held, 'sectionEntered')).toEqual([]);
    step(state, [{ type: 'release', actor: lead.id }]);
    const events = until(state, () => stageOf(state) === 'done');
    expect(ofType(events, 'sectionEntered')).toHaveLength(stage === 'gathering' ? 1 : 0);
    expect(ofType(events, 'sectionGivenUp')).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);
  });

  /** A run whose possessed lead opened the gate, walked in and is then let go. */
  function releasedInside(stance: string): RunState {
    const state = setup({ stance, reveal: false });
    const lead = member(state, 0);
    const { approach, gate, entrance } = sectionOf(state);
    moveEntity(state, lead.id, D1, approach);
    step(state, [{ type: 'possess', actor: lead.id }]);
    step(state, [{ type: 'playerAction', actor: lead.id, action: { id: 'bump', dir: { x: gate.x - approach.x, y: gate.y - approach.y } } }]);
    revealFloor(state);
    state.memory[D1]?.terrain.cells.forEach((_, i) => {
      const width = state.floors[D1]?.terrain.width as number;
      if (inSection(state, { pos: { x: i % width, y: Math.floor(i / width) }, floor: D1 })) (state.memory[D1] as RunState['memory'][string]).terrain.cells[i] = 0;
    });
    moveEntity(state, lead.id, D1, entrance);
    step(state, [{ type: 'release', actor: lead.id }]);
    return state;
  }

  it('released inside, leave the stance to decide: Steady carries on, Delve walks out', () => {
    const steady = releasedInside('tactic.steady');
    const events = until(steady, () => stageOf(steady) === 'done');
    expect(ofType(events, 'stuck')).toEqual([]);

    const delve = releasedInside('tactic.delve');
    until(delve, () => livingParty(delve).every((m) => !inSection(delve, m)));
    expect(delve.domains.floors.sectionVisits).toBeUndefined();
  });
});

describe('a member who never comes', () => {
  it('is waited for only so long, and the party gives the section up once', () => {
    const state = setup();
    member(state, 2).ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const events = until(state, () => state.turn > 4 * WAIT_STUCK_TURNS);
    expect(ofType(events, 'sectionGivenUp')).toEqual([expect.objectContaining({ reason: 'stuck', floor: D1 })]);
    expect(stageOf(state)).toBe('done');
    expect(ofType(events, 'sectionEntered')).toEqual([]);
  });
});

describe('a fight while gathering', () => {
  it('interrupts it, and the party gathers again afterwards', () => {
    const state = setup();
    step(state, []);
    expect(stageOf(state)).toBe('gathering');
    const lead = member(state, 0);
    const beside = [-1, 1].map((d) => ({ x: lead.pos.x + d, y: lead.pos.y })).find((p) => spawnable(state, p.x, p.y)) ?? { x: lead.pos.x, y: lead.pos.y + 1 };
    const foe = spawnMonster(state, 'monster.gloam_rat', D1, beside) as AiActor;
    foe.ai.rules = [];
    const events = until(state, () => stageOf(state) === 'inside');
    expect(ofType(events, 'died').some((e) => e.actor === foe.id) || state.entities[foe.id] === undefined).toBe(true);
    expect(ofType(events, 'stuck')).toEqual([]);
  });
});

function spawnable(state: RunState, x: number, y: number): boolean {
  const terrain = state.floors[D1]?.terrain;
  return terrain !== undefined && terrain.cells[y * terrain.width + x] === 1 && !livingParty(state).some((m) => m.pos.x === x && m.pos.y === y);
}
