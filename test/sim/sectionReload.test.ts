/**
 * A reload in the middle of a visit (ETH-296): a run saved with a section joined and a member
 * inside goes on exactly as one that was never saved, in both dungeons.
 */
import { describe, expect, it } from 'vitest';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD } from '../../src/content';
import { checkInvariants, createRun, deserialize, runOver, serialize, stateHash, step } from '../../src/sim';
import type { RunState } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';

/** Is a living member standing in the joined part of their floor? */
function partyInSection(state: RunState): boolean {
  return state.party.some((id) => {
    const e = state.entities[id];
    const section = e === undefined ? undefined : state.floors[e.floor]?.section;
    if (e?.actor === undefined || e.actor.hp <= 0 || section === undefined || section.stored !== undefined) return false;
    const { x, y, w, h } = section.area;
    return e.pos.x >= x && e.pos.y >= y && e.pos.x < x + w && e.pos.y < y + h;
  });
}

describe.each([
  { dungeon: DUNGEON_OLD_DELVE.id, seed: 4 },
  { dungeon: DUNGEON_UNDERFOLD.id, seed: 1 },
])('a reload inside a bonus section of $dungeon', ({ dungeon, seed }) => {
  it('goes on as the run that was never saved', () => {
    const state = createRun(buildHeadlessConfig({ preset: 'progressed', dungeon, bonusSections: 'all', openSections: true }), seed);
    for (let i = 0; i < 2000 && !partyInSection(state) && !runOver(state); i++) step(state, []);
    expect(partyInSection(state), 'the party never went in').toBe(true);

    const saved = serialize(state);
    const reloaded = deserialize(saved);
    expect(serialize(reloaded)).toBe(saved);
    // Long enough to finish the visit and leave the section.
    for (let i = 0; i < 300 && !runOver(state); i++) {
      expect(step(reloaded, []), `step ${i}`).toEqual(step(state, []));
    }
    expect(partyInSection(state), 'the party is still inside').toBe(false);
    expect(state.party.some((id) => (state.entities[id]?.actor?.hp ?? 0) > 0)).toBe(true);
    expect(stateHash(reloaded)).toBe(stateHash(state));
    expect(checkInvariants(reloaded)).toEqual([]);
  });
});
