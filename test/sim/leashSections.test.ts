/**
 * ETH-067: Short Leash on a floor with a bonus section. Opening it mid-visit lengthens the limit, and the warning, the
 * packs and the party's gate errand all follow the limit the clock shows.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  checkInvariants,
  getEntity,
  leashClock,
  LEASH_WARNING_TURNS,
  moveEntity,
  removeEntity,
  snapshot,
  step,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, AiActor, RunState, SimEvent } from '../../src/sim';
import { sectionPending } from '../../src/sim/floors/sectionVisit';
import { hideShippedSections } from '../onlyTestSections';
import { registerTestSection } from '../../tools/testSection';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { member, setup as sectionSetup } from './sectionVisitSetup';

withoutClassAbilities();

beforeAll(() => {
  hideShippedSections();
  registerTestSection();
});

const leash = (rank: number) => [{ id: 'omen.short_leash', rank }];

/** `v`, which the test needs to be there. */
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}

/** Steps with everyone waiting until `state.turn` reaches `turn`. */
function until(state: RunState, turn: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let steps = 0; state.turn < turn; steps++) {
    if (steps > 20_000) throw new Error(`stuck on turn ${state.turn}`);
    events.push(...step(state, [], { decide: waitDecide }));
  }
  return events;
}

describe('Short Leash: a bonus section opened mid-visit', () => {
  /** A run with a section gate on its first floor and the lead on the approach, everyone waiting until `turn`. */
  function openedAt(turn: number) {
    const state = sectionSetup({ extra: { omens: leash(1), monsters: true, floorTurnCap: 10_000 } });
    for (const e of Object.values(state.entities)) if (e.monster !== undefined) removeEntity(state, e.id);
    const hero = member(state, 0);
    const sturdy = () => {
      for (const id of state.party) {
        const m = getEntity(state, id) as ActorEntity;
        must(m.stats).base.hp = 1_000_000;
        m.actor.hp = 1_000_000;
      }
    };
    sturdy();
    const floor = hero.floor;
    const events = until(state, turn);
    const before = must(leashClock(state, floor)).limit;
    const section = must(state.floors[floor]?.section);
    moveEntity(state, hero.id, floor, section.approach);
    const dir = { x: section.gate.x - section.approach.x, y: section.gate.y - section.approach.y };
    events.push(...step(state, [{ type: 'possess', actor: hero.id }], { decide: waitDecide }));
    events.push(...step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'openGate', dir } }], { decide: waitDecide }));
    events.push(...step(state, [{ type: 'release', actor: hero.id }], { decide: waitDecide }));
    const after = must(leashClock(state, floor));
    expect(after.limit).toBeGreaterThan(before);
    return { state, floor, events, before, limit: after.limit, every: after.every };
  }
  const warnings = (events: SimEvent[]) => events.filter((e) => e.type === 'floorTimeLow');
  const packs = (events: SimEvent[]) => events.filter((e) => e.type === 'huntersArrived').map((e) => e.turn);

  it('after the warning, warns again ahead of the longer limit and sends nobody before it', () => {
    const { state, events, limit } = openedAt(460);
    events.push(...until(state, limit + 1));
    expect(warnings(events)).toMatchObject([{ turn: 450 }, { turn: limit - LEASH_WARNING_TURNS, left: LEASH_WARNING_TURNS }]);
    expect(packs(events)).toEqual([limit]);
  });

  it('after a pack, shows the longer limit and sends the next pack when it runs out', () => {
    const { state, events, limit, every } = openedAt(520);
    expect(packs(events)).toEqual([500]);
    expect(snapshot(state).domains.floors.leash?.left).toBe(limit - state.turn);
    events.push(...until(state, limit + every + 1));
    expect(warnings(events).at(-1)).toMatchObject({ turn: limit - LEASH_WARNING_TURNS });
    expect(packs(events)).toEqual([500, limit, limit + every]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('after the longer limit has passed too, keeps the packs coming at their own pace', () => {
    const { state, events, every } = openedAt(950);
    events.push(...until(state, 1000 + every + 1));
    expect(packs(events)).toEqual([500, 600, 700, 800, 900, 1000, 1000 + every]);
  });
});

describe('Short Leash: bonus sections and the floor cap', () => {
  it('stops a party setting off for, or waiting at, a gate once the leash is out', () => {
    const state = sectionSetup({ extra: { omens: leash(3), floorTurnCap: 10_000 } });
    const lead = member(state, 0) as AiActor;
    const pending = () => sectionPending({ state, actor: lead });
    until(state, 299);
    expect(pending()).toBe(true);
    until(state, 300);
    expect(pending()).toBe(false);
    (state.domains.floors.sectionVisits ??= {})[lead.floor] = 'gathering';
    for (let i = 0; i < 3; i++) step(state, []);
    expect(state.domains.floors.sectionVisits[lead.floor]).toBe('done');
  });
});
