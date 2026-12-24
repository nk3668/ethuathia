/** Following a possessed leader into an opened bonus section on a floor with nothing left to explore (ETH-303). */
import { beforeAll, describe, expect, it } from 'vitest';
import { checkInvariants, createRun, floorIdAt, getEntity, moveEntity, runOver, step } from '../../src/sim';
import type { ActorEntity, BonusSection, EntityId, Floor, RunConfig, RunState, SimEvent } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { registerTestSection, TEST_SECTION_ID } from '../../tools/testSection';
import { hideShippedSections } from '../onlyTestSections';

const D1 = floorIdAt(1);

beforeAll(() => {
  hideShippedSections();
  registerTestSection();
});

const floorOf = (state: RunState): Floor => state.floors[D1] as Floor;
const sectionOf = (state: RunState): BonusSection => floorOf(state).section as BonusSection;
const member = (state: RunState, id: EntityId): ActorEntity => getEntity(state, id) as ActorEntity;

function inside(state: RunState, e: ActorEntity): boolean {
  const { area } = sectionOf(state);
  const { x, y } = e.pos;
  return e.floor === D1 && x >= area.x && y >= area.y && x < area.x + area.w && y < area.y + area.h;
}

/** Writes the whole floor, stairs and doors included, into the party's memory. */
function revealFloor(state: RunState): void {
  const memory = state.memory[D1] as RunState['memory'][string];
  const { terrain } = floorOf(state);
  terrain.cells.forEach((cell, i) => (memory.terrain.cells[i] = cell + 1));
  for (const e of Object.values(state.entities)) {
    if (e.floor === D1 && e.feature !== undefined) memory.features[e.pos.y * terrain.width + e.pos.x] = { def: e.def, feature: structuredClone(e.feature) };
  }
}

/** A run whose lead is possessed, has opened the gate and stands deep in the section, on an explored floor. */
function leadInside(extra: Partial<RunConfig>): { state: RunState; lead: ActorEntity } {
  const cfg: RunConfig = { ...buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' }), openSections: [TEST_SECTION_ID], monsters: false, contracts: [], ...extra };
  let state = createRun(cfg, 1);
  for (let seed = 2; state.floors[D1]?.section === undefined; seed++) state = createRun(cfg, seed);
  const lead = member(state, state.party[0] as EntityId);
  const { approach, gate, entrance, area } = sectionOf(state);
  moveEntity(state, lead.id, D1, approach);
  step(state, [{ type: 'possess', actor: lead.id }]);
  step(state, [{ type: 'playerAction', actor: lead.id, action: { id: 'bump', dir: { x: gate.x - approach.x, y: gate.y - approach.y } } }]);
  revealFloor(state);
  const { width, cells } = floorOf(state).terrain;
  // The open tile of the section farthest from its entrance.
  let deep = entrance;
  const far = (x: number, y: number) => Math.abs(x - entrance.x) + Math.abs(y - entrance.y);
  for (let y = area.y; y < area.y + area.h; y++) {
    for (let x = area.x; x < area.x + area.w; x++) {
      const free = cells[y * width + x] === cells[entrance.y * width + entrance.x] && !Object.values(state.entities).some((e) => e.floor === D1 && e.pos.x === x && e.pos.y === y);
      if (free && far(x, y) > far(deep.x, deep.y)) deep = { x, y };
    }
  }
  moveEntity(state, lead.id, D1, deep);
  return { state, lead };
}

describe('a possessed lead in an opened section of an explored floor', () => {
  it.each([
    { name: 'with stairs down known', extra: { depth: 2 } },
    { name: 'past the floor’s turn limit and net', extra: { depth: 2, floorTurnCap: 20 } },
    { name: 'on the bottom floor', extra: { depth: 1 } },
  ])('is followed in $name, and everyone walks out once released', ({ extra }) => {
    const { state, lead } = leadInside(extra);
    const followers = state.party.filter((id) => id !== lead.id);
    expect(followers.length).toBeGreaterThan(0);
    const came = new Set<EntityId>();
    const events: SimEvent[] = [];
    for (let i = 0; i < 300; i++) {
      events.push(...step(state, [{ type: 'playerAction', actor: lead.id, action: { id: 'wait' } }]));
      for (const id of followers) if (inside(state, member(state, id))) came.add(id);
    }
    expect([...came].sort()).toEqual([...followers].sort());
    expect(followers.filter((id) => !inside(state, member(state, id)))).toEqual([]);
    expect(events.filter((e) => e.type === 'turnedBack' || e.type === 'floorEntered' || e.type === 'stuck')).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);

    const after: SimEvent[] = [...step(state, [{ type: 'release', actor: lead.id }])];
    const done = () => (extra.depth === 1 ? runOver(state) : state.party.every((id) => member(state, id).floor !== D1));
    for (let i = 0; i < 1500 && !done(); i++) after.push(...step(state, []));
    expect(done()).toBe(true);
    expect(after.filter((e) => e.type === 'stuck')).toEqual([]);
    if (extra.depth === 2) expect(runOver(state)).toBe(false);
  });
});
