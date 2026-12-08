/**
 * Steering around a guarded cache (ETH-045) on a hand-built map with a fixed seed: Cautious and
 * Delve skirt the cache's room while any other ground is left to explore, go through when it is the
 * only way on, and name the stance in the trace and the hit count. Steady and Plunder pay it no mind.
 * The AI reads only the visible marker and room, never the artifact.
 */
import { describe, expect, it } from 'vitest';
import { ARTIFACT_EMBERBRAND, FEATURE_CACHE, FEATURE_STAIRS_DOWN, STANCE_CAUTIOUS, STANCE_DELVE, STANCE_PLUNDER } from '../../src/content';
import { addEntity, createRun, getEntity, getMemory, makeArtifact, moveEntity, perceiveParty, placeItem, RULE_ACTIONS, step, tallyOptionHits } from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = { x: 2, y: 3, w: 7, h: 3 };

/**
 * A hall (row 1) with a gap at (5,2) down into a lit-by-sight side room holding the cache. The hall
 * runs on east past the hero when `open`, and is walled off at x=9 otherwise.
 */
function map(open: boolean): string[] {
  const rows: string[] = [];
  const W = 30;
  const wall = '#'.repeat(W);
  const hall = (end: number) => '#' + Array.from({ length: W - 2 }, (_, i) => (i + 1 <= end ? '.' : '#')).join('') + '#';
  rows.push(wall);
  const row1 = hall(open ? W - 2 : 8).split('');
  row1[5] = '@';
  rows.push(row1.join(''));
  const gap = wall.split('');
  gap[5] = '.';
  rows.push(gap.join(''));
  for (let y = 3; y < 6; y++) rows.push(Array.from({ length: W }, (_, x) => (x >= 2 && x <= 8 ? '.' : '#')).join(''));
  rows.push(wall);
  return rows;
}

function setup(stance: string | undefined, open: boolean): RunState {
  const config = { party: [HERO], floorText: map(open), depth: 2, monsters: false, ...(stance === undefined ? {} : { tactics: { stance } }) };
  const state = createRun(config, 5);
  addEntity(state, { def: FEATURE_CACHE.id, floor: 'd1', pos: { x: 5, y: 4 }, feature: { kind: 'cache', open: false, room: ROOM } });
  perceiveParty(state);
  return state;
}

type RuleFired = Extract<SimEvent, { type: 'ruleFired' }>;

/** The hero's first exploring decision, and every event up to it. */
function firstExplore(state: RunState): { fired: RuleFired; events: SimEvent[] } {
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  const events: SimEvent[] = [];
  for (let i = 0; i < 30; i++) {
    const out = step(state, []);
    events.push(...out);
    const f = out.find((e): e is RuleFired => e.type === 'ruleFired' && e.actor === hero.id && e.action === 'act.explore');
    if (f !== undefined) return { fired: f, events };
  }
  throw new Error('the hero never explored');
}

const heroPos = (state: RunState) => (getEntity(state, state.party[0] as EntityId) as AiActor).pos;

describe('a guarded cache seen by the party', () => {
  it('Steady and Plunder treat the cache room as any other ground: no avoidance in the trace', () => {
    for (const stance of [undefined, STANCE_PLUNDER.id]) {
      const state = setup(stance, true);
      const { fired } = firstExplore(state);
      expect(fired.detail).not.toContain('avoiding');
      expect(fired.rule.option).toBeUndefined();
    }
  });

  it.each([
    ['Cautious', STANCE_CAUTIOUS.id],
    ['Delve', STANCE_DELVE.id],
  ])('%s steers around the room when the hall goes on, naming itself in the trace and its hit count', (name, stance) => {
    const state = setup(stance, true);
    const { fired, events } = firstExplore(state);
    expect(fired.detail).toContain(`${name}: avoiding the guarded cache`);
    expect(fired.rule.option).toBe(stance);
    expect(tallyOptionHits({}, events)[stance]).toBeGreaterThan(0);
    for (let i = 0; i < 12; i++) step(state, []);
    // Never into the room: the hall is row 1, the room is rows 3 to 5.
    expect(heroPos(state).y).toBeLessThanOrEqual(2);
    expect(heroPos(state).x).toBeGreaterThan(5);
  });

  it.each([STANCE_CAUTIOUS.id, STANCE_DELVE.id])('%s goes through the room when it is the only way on', (stance) => {
    const state = setup(stance, false);
    const { fired } = firstExplore(state);
    expect(fired.detail).not.toContain('avoiding');
    for (let i = 0; i < 10; i++) step(state, []);
    expect(heroPos(state).y).toBeGreaterThanOrEqual(3);
  });

  it('is the same whatever the cache holds, since the AI reads only the marker', () => {
    const a = setup(STANCE_CAUTIOUS.id, true);
    const b = setup(STANCE_CAUTIOUS.id, true);
    // One cache holds the artifact, the other a plain item of the same kind.
    placeItem(a, 'd1', { x: 5, y: 4 }, makeArtifact(ARTIFACT_EMBERBRAND));
    placeItem(b, 'd1', { x: 5, y: 4 }, { def: 'item.iron_hatchet', qty: 1, identified: false });
    const drawn = (s: RunState) => Array.from({ length: 12 }, () => step(s, []).filter((e) => e.type === 'ruleFired').map((e) => (e as RuleFired).detail));
    expect(drawn(a)).toEqual(drawn(b));
  });

  it.each([STANCE_CAUTIOUS.id, STANCE_DELVE.id])('%s still goes into the room when the only known stairs down are revealed but cut off', (stance) => {
    const rows = map(false);
    // A sealed pocket east of the wall at x=9, holding stairs down the party can't reach.
    const row = rows[1] as string;
    rows[1] = row.slice(0, 10) + '....>' + row.slice(15);
    const state = createRun({ party: [HERO], floorText: rows, depth: 2, monsters: false, tactics: { stance } }, 5);
    addEntity(state, { def: FEATURE_CACHE.id, floor: 'd1', pos: { x: 5, y: 4 }, feature: { kind: 'cache', open: false, room: ROOM } });
    perceiveParty(state);
    const memory = getMemory(state, 'd1');
    const i = (rows[0] as string).length + 14;
    memory.terrain.cells[i] = 2;
    memory.features[i] = { def: FEATURE_STAIRS_DOWN.id, feature: { kind: 'stairs', dir: 'down' } };
    for (let n = 0; n < 15; n++) step(state, []);
    expect(heroPos(state).y).toBeGreaterThanOrEqual(3);
  });
});

describe('regrouping while exploring is held back by a cache', () => {
  it('does not regroup (and does not throw) when explore only has a skip note to give', () => {
    const rows = map(false);
    const row = rows[1] as string;
    rows[1] = row.slice(0, 7) + '>' + row.slice(8);
    const state = createRun({ party: [HERO, { ...HERO, name: 'Mira' }], floorText: rows, depth: 2, monsters: false, tactics: { stance: STANCE_CAUTIOUS.id } }, 5);
    addEntity(state, { def: FEATURE_CACHE.id, floor: 'd1', pos: { x: 5, y: 4 }, feature: { kind: 'cache', open: false, room: ROOM } });
    const follower = getEntity(state, state.party[1] as EntityId) as AiActor;
    moveEntity(state, follower.id, 'd1', { x: 8, y: 1 });
    perceiveParty(state);
    for (let n = 0; n < 4; n++) perceiveParty(state);
    const explore = RULE_ACTIONS.get('act.explore').resolve({ state, actor: follower }, undefined);
    expect(explore !== null && !('request' in explore)).toBe(true);
    expect(RULE_ACTIONS.get('act.regroup').resolve({ state, actor: follower }, undefined)).toBeNull();
  });
});
