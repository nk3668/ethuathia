/** Setting off for an open bonus section (ETH-376): every stance on the same seed, the bottom floor, Cautious and what is known. */
import { beforeAll, describe, expect, it } from 'vitest';
import { BONUS_SECTIONS } from '../../src/content';
import { checkInvariants, runOver, statValue, step, validateAction } from '../../src/sim';
import type { RunState, SimEvent } from '../../src/sim';
import { partyHpShare } from '../../src/sim/combat/rules';
import { registerTestSection, TEST_SECTION_ID } from '../../tools/testSection';
import { D1, fired, inSection, livingParty, member, ofType, sectionOf, setup, stageOf, until } from './sectionVisitSetup';
import type { SetupOptions } from './sectionVisitSetup';

beforeAll(() => registerTestSection());

/** Runs until the party leaves floor `d1`, by the stairs or out of the dungeon. */
function play(options: SetupOptions): { state: RunState; events: SimEvent[]; entered: number[] } {
  const state = setup(options);
  const entered = new Set<number>();
  const events = until(state, (next) => {
    for (const m of livingParty(state)) if (inSection(state, m)) entered.add(m.id);
    expect(checkInvariants(state)).toEqual([]);
    return runOver(state) || ofType(next, 'floorEntered').length > 0;
  });
  return { state, events, entered: [...entered].sort() };
}

const details = (events: readonly SimEvent[]): string[] => fired(events).map((e) => e.detail);
const setHp = (state: RunState, i: number, percent: number): void => {
  const m = member(state, i);
  m.actor.hp = Math.round((statValue(state, m, 'hp') * percent) / 100);
};

it('gathers and visits the section with the default Spread out spacing', () => {
  const { state, events, entered } = play({ extra: { tactics: { stance: 'tactic.steady' } } });
  expect(entered).toEqual([...state.party].sort());
  expect(ofType(events, 'sectionEntered')).toHaveLength(1);
  expect(ofType(events, 'sectionGivenUp')).toEqual([]);
  expect(ofType(events, 'stuck')).toEqual([]);
});

describe.each([
  { floor: 'a floor with stairs down', depth: 2 },
  { floor: 'the bottom floor', depth: 1 },
])('the stance decides, on $floor', ({ depth }) => {
  it.each([
    { stance: 'tactic.steady', name: 'Steady', reason: 'Steady always goes in' },
    { stance: 'tactic.plunder', name: 'Plunder', reason: 'Plunder always goes in' },
    { stance: 'tactic.reckless', name: 'Reckless', reason: 'Reckless always goes in' },
    { stance: 'tactic.cautious', name: 'Cautious', reason: 'Cautious goes in at 70% HP or more' },
  ])('$name gathers, goes in together and explores', ({ stance, reason }) => {
    const { state, events, entered } = play({ stance, depth });
    expect(entered).toEqual([...state.party].sort());
    expect(ofType(events, 'gateOpened')).toHaveLength(1);
    expect(ofType(events, 'sectionEntered')).toEqual([expect.objectContaining({ section: TEST_SECTION_ID, floor: D1 })]);
    expect(ofType(events, 'sectionGivenUp')).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(stageOf(state)).toBe('done');
    const text = details(events);
    expect(text).toContainEqual(expect.stringContaining(`opening the test gate (${reason})`));
    expect(text).toContainEqual(expect.stringMatching(/^Reach: exploring the Test Hall, \d+ turns? away/));
    // Nobody sets out to leave the floor before the section is done with.
    const open = events.findIndex((e) => e.type === 'sectionEntered');
    expect(details(events.slice(0, open)).filter((d) => /stairs/.test(d))).toEqual([]);
  });

  it.each([
    { stance: 'tactic.delve', reason: 'Delve never goes in' },
    { stance: 'tactic.fall_back', reason: 'Fall back never goes in' },
  ])('passes it under $stance, and the trace says so', ({ stance, reason }) => {
    const { state, events, entered } = play({ stance, depth });
    expect(entered).toEqual([]);
    expect(ofType(events, 'gateOpened')).toEqual([]);
    expect(state.domains.floors.sectionVisits).toBeUndefined();
    expect(details(events)).toContainEqual(expect.stringMatching(new RegExp(`(Heading down|Turning back), so passing the Test Hall \\(${reason}\\)`)));
  });
});

describe('Cautious and HP', () => {
  const choose = (hp: number[]): RunState => {
    const state = setup({ stance: 'tactic.cautious' });
    hp.forEach((percent, i) => setHp(state, i, percent));
    step(state, []);
    return state;
  };

  it('goes in at 70% combined HP or more, and passes below it', () => {
    expect(stageOf(choose([75, 75, 75]))).toBe('gathering');
    const worn = choose([60, 60, 60]);
    expect(stageOf(worn)).toBeUndefined();
    const events = until(worn, (next) => ofType(next, 'floorEntered').length > 0 || runOver(worn));
    expect(ofType(events, 'sectionEntered')).toEqual([]);
    expect(details(events)).toContainEqual(expect.stringMatching(/so passing the Test Hall \(Cautious goes in at 70% HP or more, and the party has \d+%\)/));
  });

  it('does not round 69.6% up to the line', () => {
    const state = setup({ stance: 'tactic.cautious' });
    for (let i = 0; i < 3; i++) {
      const m = member(state, i);
      // A part point of HP, so the share can sit just under the line whatever the maximums are.
      m.actor.hp = statValue(state, m, 'hp') * 0.696;
    }
    expect(partyHpShare(state)).toBe(70);
    step(state, []);
    expect(stageOf(state)).toBeUndefined();
  });

  it('goes to a healing section only while someone is below 70%', () => {
    const def = BONUS_SECTIONS.get(TEST_SECTION_ID) as { heals?: boolean };
    def.heals = true;
    try {
      expect(stageOf(choose([100, 100, 100]))).toBeUndefined();
      expect(stageOf(choose([100, 100, 60]))).toBe('gathering');
    } finally {
      delete def.heals;
    }
  });

  it('does not look at HP again once it has set off', () => {
    const state = choose([75, 75, 75]);
    for (const i of [0, 1, 2]) setHp(state, i, 55);
    until(state, () => stageOf(state) === 'inside');
  });
});

describe('what the party knows', () => {
  it('does not set off without the chart', () => {
    const state = setup({ extra: { openSections: [] } });
    const events = until(state, (next) => ofType(next, 'floorEntered').length > 0);
    expect(state.domains.floors.sectionVisits).toBeUndefined();
    expect(ofType(events, 'gateOpened')).toEqual([]);
    expect(details(events).filter((d) => d.includes('Test Hall'))).toEqual([]);
  });

  it('waits for the stairs down to be known', () => {
    const state = setup({ reveal: false });
    step(state, []);
    expect(stageOf(state)).toBeUndefined();
  });

  it('leaves an unfound gate alone, however much else it knows', () => {
    const state = setup();
    const { gate } = sectionOf(state);
    const width = state.floors[D1]?.terrain.width as number;
    delete state.memory[D1]?.features[gate.y * width + gate.x];
    // Nothing remembers a gate, so nothing is weighed up until someone sees it again.
    const events = step(state, []);
    expect(stageOf(state)).toBeUndefined();
    expect(details(events).filter((d) => /Test Hall|gate/.test(d))).toEqual([]);
  });

  it('lets only a gathered party member open the gate', () => {
    const state = setup();
    const lead = member(state, 0);
    const { approach, gate } = sectionOf(state);
    const open = { id: 'openGate', dir: { x: gate.x - approach.x, y: gate.y - approach.y } } as const;
    lead.pos = { ...approach };
    expect(validateAction(state, lead, open)).toBe('Only an adventurer you control, or a party gathered to go in, opens gates');
    (state.domains.floors.sectionVisits ??= {})[D1] = 'gathering';
    // The others are still on their way.
    expect(validateAction(state, lead, open)).toBe('Only an adventurer you control, or a party gathered to go in, opens gates');
    for (const [i, x] of [1, 2].entries()) member(state, x).pos = { x: approach.x, y: approach.y + (i === 0 ? 1 : -1) };
    expect(validateAction(state, lead, open)).toBeNull();
    const stranger = { ...lead, id: 9999 };
    expect(validateAction(state, stranger, open)).toBe('Only an adventurer you control, or a party gathered to go in, opens gates');
  });
});
