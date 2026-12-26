/** The Collapsed Survey (ETH-307): its content, its layout and its ambush. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BONUS_SECTIONS, ENCOUNTERS, MONSTERS } from '../../src/content';
import { DIRS_8, Grid } from '../../src/core';
import { chooseSectionFloors, checkInvariants, deserialize, floorIdAt, joinSection, moveEntity, reachableFrom, serialize, snapshot, stateHash, step, Terrain } from '../../src/sim';
import { scaledToDanger } from '../../src/sim';
import { floorDanger } from '../../src/sim';
import type { RunState, SectionSide } from '../../src/sim';
import { act, BURROWER, buildDraft, burrowers, config, D1, floorOf, member, notesOf, ofType, onlyTypes, possess, sectionOf, SIZES, SURVEY, surveyRun } from './collapsedSurveySetup';

beforeEach(() => onlyTypes(SURVEY));
afterEach(() => vi.restoreAllMocks());

describe('the survey’s content', () => {
  it('pays the most Fragments of any section’s reward and needs a floor below', () => {
    const def = BONUS_SECTIONS.get(SURVEY);
    expect(def.needsNextFloor).toBe(true);
    const fragments = (id: string): number => {
      const outcome = ENCOUNTERS.get(id).outcome;
      const parts = outcome?.kind === 'all' ? outcome.outcomes : [outcome];
      return parts.reduce((n, p) => n + (p?.kind === 'fragments' ? p.amount : 0), 0);
    };
    expect(fragments(def.reward)).toBe(12);
    for (const other of BONUS_SECTIONS.all()) if (other.id !== SURVEY) expect(fragments(other.reward), other.id).toBeLessThan(12);
    expect(MONSTERS.get(BURROWER)).toMatchObject({ handPlaced: true, section: SURVEY });
  });

  it('is never put on the last floor', () => {
    const types = [BONUS_SECTIONS.get(SURVEY)];
    for (let depth = 1; depth <= 6; depth++) {
      const floors = Array.from({ length: depth }, (_, i) => ({ id: floorIdAt(i + 1), depth: i + 1, boss: false, last: i === depth - 1 }));
      for (let seed = 0; seed < 50; seed++) {
        const chosen = [...chooseSectionFloors(seed, floors, types, 'all').keys()];
        expect(chosen).not.toContain(floorIdAt(depth));
        expect(chosen).toHaveLength(depth === 1 ? 0 : 1);
      }
    }
  });
});

describe('the layout', () => {
  const cases = SIZES.flatMap((size) => (['right', 'below'] as SectionSide[]).map((side) => ({ size, side })));

  it.each(cases)('keeps every open tile reachable and the ambush against the camp’s walls: $size.w x $size.h $side', ({ size, side }) => {
    for (let seed = 1; seed <= 20; seed++) {
      const offset = 1 + (seed % ((side === 'right' ? size.h : size.w) - 2));
      const draft = buildDraft({ size, side, offset: Math.min(offset, (side === 'right' ? size.h : size.w) - 2), seed });
      const { terrain, area, entrance, ambush, features } = draft;
      const reach = reachableFrom(terrain, entrance);
      for (let y = 0; y < terrain.height; y++) {
        for (let x = 0; x < terrain.width; x++) {
          if (terrain.get(x, y) === Terrain.Wall) continue;
          expect(x > area.x && y > area.y && x < area.x + area.w - 1 && y < area.y + area.h - 1, `seed ${seed} (${x}, ${y}) inside`).toBe(true);
          expect(reach.get(x, y), `seed ${seed} (${x}, ${y}) reachable`).toBe(1);
        }
      }
      const camp = ambush?.area as { x: number; y: number; w: number; h: number };
      const inCamp = (p: { x: number; y: number }) => p.x >= camp.x && p.y >= camp.y && p.x < camp.x + camp.w && p.y < camp.y + camp.h;
      expect(inCamp(entrance), `seed ${seed}: the entrance is outside the camp`).toBe(false);
      // The notes are in the camp, out of reach from outside it.
      const notes = features[0]?.pos as { x: number; y: number };
      for (const d of DIRS_8) expect(inCamp({ x: notes.x + d.x, y: notes.y + d.y })).toBe(true);
      expect(ambush?.places).toHaveLength(Math.round(4 * draft.scale * 1.25));
      expect(new Set(ambush?.places.map((p) => `${p.x},${p.y}`)).size).toBe(ambush?.places.length);
      const wallX = entrance.x < camp.x ? camp.x - 1 : camp.x + camp.w;
      const opening = Array.from({ length: camp.h }, (_, i) => ({ x: wallX, y: camp.y + i }))
        .filter(({ x, y }) => terrain.get(x, y) === Terrain.Floor);
      expect(opening).toHaveLength(2);
      for (const p of ambush?.places ?? []) {
        expect(inCamp(p) && terrain.get(p.x, p.y) === Terrain.Floor).toBe(true);
        expect(DIRS_8.some((d) => terrain.get(p.x + d.x, p.y + d.y) === Terrain.Wall)).toBe(true);
        for (const o of opening) expect(Math.max(Math.abs(p.x - o.x), Math.abs(p.y - o.y))).toBeGreaterThan(3);
      }
    }
  });
});

const ambushOf = (state: RunState) => sectionOf(state).ambush as NonNullable<ReturnType<typeof sectionOf>['ambush']>;

/** The survey joined, and a tile of the camp's edge with a tile outside it, straight across the opening. */
function atTheOpening(state: RunState) {
  joinSection(state, D1);
  const { area } = ambushOf(state);
  const floor = Grid.wrap(floorOf(state).terrain);
  for (let y = area.y; y < area.y + area.h; y++) {
    for (const [x, outX] of [[area.x, area.x - 1], [area.x + area.w - 1, area.x + area.w]] as const) {
      if (floor.get(outX, y) === Terrain.Floor) return { inside: { x, y }, outside: { x: outX, y }, dir: { x: x - outX, y: 0 } };
    }
  }
  throw new Error('no opening');
}

const withMonsters = () => surveyRun(config({ extra: { monsters: true } }));

describe('the ambush', () => {
  it('springs when a possessed member walks in, once, with burrowers scaled to the floor', () => {
    const state = withMonsters();
    const { outside, dir } = atTheOpening(state);
    const count = ambushOf(state).places.length;
    const places = ambushOf(state).places.map((p) => ({ ...p }));
    const lead = possess(state);
    moveEntity(state, lead.id, D1, outside);
    expect(burrowers(state)).toEqual([]);
    const events = act(state, lead, { id: 'move', dir });
    expect(ofType(events, 'ambushSprung')).toEqual([expect.objectContaining({ actor: lead.id, section: SURVEY, count })]);
    expect(burrowers(state)).toHaveLength(count);
    expect(sectionOf(state).ambush).toBeUndefined();
    const overlay = scaledToDanger(MONSTERS.get(BURROWER), floorDanger(state, 1));
    for (const b of burrowers(state)) expect(b.monster?.overlay).toEqual(overlay);
    // Out of the walls, near their places (they may have had a turn since).
    expect(places).toHaveLength(count);
    expect(checkInvariants(state)).toEqual([]);

    // Fleeing and coming back brings nothing more.
    moveEntity(state, lead.id, D1, outside);
    const fled = act(state, lead, { id: 'wait' });
    moveEntity(state, lead.id, D1, sectionOf(state).entrance);
    fled.push(...act(state, lead, { id: 'wait' }));
    expect(ofType(fled, 'ambushSprung')).toEqual([]);
    expect(burrowers(state).length).toBeLessThanOrEqual(count);
  });

  it('springs on a move that is not a walk, at the end of that turn', () => {
    const state = withMonsters();
    const { inside, outside } = atTheOpening(state);
    const lead = possess(state);
    moveEntity(state, lead.id, D1, outside);
    // As a push or a blink would leave it: moved without a step of its own.
    moveEntity(state, member(state, 1).id, D1, inside);
    const events = act(state, lead, { id: 'wait' });
    expect(ofType(events, 'ambushSprung')).toHaveLength(1);
  });

  it('takes the nearest free tile for a taken place', () => {
    const state = withMonsters();
    atTheOpening(state);
    const { places } = ambushOf(state);
    const taken = places[0] as { x: number; y: number };
    const lead = possess(state);
    moveEntity(state, lead.id, D1, taken);
    act(state, lead, { id: 'wait' });
    expect(burrowers(state)).toHaveLength(places.length);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is secret until sprung: no snapshot, event or monster tells of it, and no creature waits', () => {
    const state = withMonsters();
    const { outside } = atTheOpening(state);
    const lead = possess(state);
    moveEntity(state, lead.id, D1, outside);
    const events = act(state, lead, { id: 'wait' });
    expect(burrowers(state)).toEqual([]);
    const shown = JSON.stringify([snapshot(state), events]);
    expect(shown).not.toContain('burrower');
    expect(shown).not.toContain('places');
    expect(shown).not.toContain('ambush');
  });

  it('survives a reload, before and after', () => {
    const state = withMonsters();
    const { inside, outside } = atTheOpening(state);
    const lead = possess(state);
    moveEntity(state, lead.id, D1, outside);
    const copy = deserialize(serialize(state));
    expect(copy.floors[D1]?.section?.ambush).toEqual(sectionOf(state).ambush);
    for (const s of [state, copy]) {
      moveEntity(s, lead.id, D1, inside);
      act(s, lead, { id: 'wait' });
    }
    expect(stateHash(copy)).toBe(stateHash(state));
    const after = deserialize(serialize(state));
    expect(ofType(act(after, lead, { id: 'wait' }), 'ambushSprung')).toEqual([]);
    expect(burrowers(after).length).toBe(burrowers(state).length);
  });

  it('brings nothing with monsters switched off', () => {
    const state = surveyRun();
    joinSection(state, D1);
    expect(sectionOf(state).ambush).toBeUndefined();
    const notes = notesOf(state);
    moveEntity(state, member(state, 0).id, D1, { x: notes.pos.x - 1, y: notes.pos.y });
    expect(ofType(step(state, []), 'ambushSprung')).toEqual([]);
    expect(burrowers(state)).toEqual([]);
  });
});
