/**
 * Fountains (ETH-072): the gen step, the Dry Wells cap, `interact` and its draughts, the
 * baseline's drinking rule, and the invariants.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core';
import { DRAUGHTS, FLOOR_HALLS } from '../../src/content';
import {
  BASELINE_RULES,
  carriesHealingPotion,
  checkInvariants,
  createRun,
  deserialize,
  discoveriesOf,
  ensureFloor,
  floorIdAt,
  floorRngState,
  generateFloor,
  getEntity,
  getFloor,
  isFountainKnownHarmful,
  isHarmfulDraught,
  observedFountainDraught,
  performAction,
  planFloor,
  serialize,
  statValue,
  step,
  TEXT_FOUNTAIN_DRAUGHTS,
  Terrain,
  validateAction,
} from '../../src/sim';
import type { ActorEntity, Entity, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };

/** A small room: the hero at the west end, a fountain at the east end. */
const ROOM = ['#########', '#@.....{#', '#.......#', '#########'];

function setup(floorText: string[] = ROOM, extra: Partial<RunConfig> = {}): { state: RunState; hero: ActorEntity; fountain: Entity } {
  const state = createRun({ party: [HERO], floorText, depth: 1, ...extra }, 7);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  const fountain = Object.values(state.entities).find((e) => e.feature?.kind === 'encounter') as Entity;
  return { state, hero, fountain };
}

function draughtsOf(e: Entity): string[] {
  if (e.feature?.kind !== 'encounter') throw new Error(`entity ${e.id} is not a fountain`);
  return e.feature.rolled;
}

/** Fills a fountain with exactly these draughts. */
function setDraughts(e: Entity, ...draughts: string[]): void {
  if (e.feature?.kind !== 'encounter') throw new Error(`entity ${e.id} is not a fountain`);
  e.feature.rolled = draughts;
  e.feature.usesLeft = draughts.length;
}

/** Puts the hero on the fountain and drinks once, returning the events. */
function drink(state: RunState, hero: ActorEntity, fountain: Entity): SimEvent[] {
  hero.pos = { x: fountain.pos.x, y: fountain.pos.y };
  const events: SimEvent[] = [];
  expect(validateAction(state, hero, { id: 'interact' })).toBeNull();
  performAction(state, hero, { id: 'interact' }, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
  return events;
}

const fountainsOf = (plan: ReturnType<typeof planFloor>) => plan.features.filter((f) => f.feature.kind === 'encounter');

describe('gen.fountains', () => {
  it('places 0 to 2 fountains per floor on free floor tiles, each with 2 to 4 known draughts', () => {
    const counts = new Set<number>();
    for (let seed = 1; seed <= 100; seed++) {
      const plan = generateFloor(FLOOR_HALLS, new Rng(floorRngState(seed, 'd1')));
      const fountains = fountainsOf(plan);
      counts.add(fountains.length);
      expect(fountains.length).toBeLessThanOrEqual(2);
      for (const f of fountains) {
        expect(plan.terrain.get(f.pos.x, f.pos.y)).toBe(Terrain.Floor);
        expect(plan.features.filter((o) => o.pos.x === f.pos.x && o.pos.y === f.pos.y)).toHaveLength(1);
        if (f.feature.kind !== 'encounter') throw new Error('not a fountain');
        expect(f.feature.rolled.length).toBeGreaterThanOrEqual(2);
        expect(f.feature.rolled.length).toBeLessThanOrEqual(4);
        for (const id of f.feature.rolled) expect(DRAUGHTS.has(id)).toBe(true);
      }
    }
    expect([...counts].sort()).toEqual([0, 1, 2]);
  });

  it('rolls the same fountains for the same seed and floor', () => {
    const a = generateFloor(FLOOR_HALLS, new Rng(floorRngState(5, 'd3')));
    const b = generateFloor(FLOOR_HALLS, new Rng(floorRngState(5, 'd3')));
    expect(fountainsOf(a)).toEqual(fountainsOf(b));
  });

  it('draws every draught from the weighted table', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      for (const f of fountainsOf(generateFloor(FLOOR_HALLS, new Rng(floorRngState(seed, 'd1'))))) {
        if (f.feature.kind === 'encounter') for (const d of f.feature.rolled) seen.add(d);
      }
    }
    expect([...seen].sort()).toEqual(DRAUGHTS.all().map((d) => d.id).sort());
  });
});

describe('maxFountains (the Dry Wells seam)', () => {
  /** A seed whose first floor has two fountains. */
  const seed = Array.from({ length: 50 }, (_, i) => i + 1).find(
    (s) => fountainsOf(generateFloor(FLOOR_HALLS, new Rng(floorRngState(s, 'd1')))).length === 2,
  ) as number;

  it('keeps today’s fountains when left out, and caps them otherwise without changing the rest of the floor', () => {
    const full = createRun({ party: [HERO] }, seed);
    const dry = createRun({ party: [HERO], maxFountains: 0 }, seed);
    const one = createRun({ party: [HERO], maxFountains: 1 }, seed);
    const planned = (s: RunState) => planFloor(s, floorIdAt(1));
    expect(fountainsOf(planned(full))).toHaveLength(2);
    expect(fountainsOf(planned(dry))).toHaveLength(0);
    expect(fountainsOf(planned(one))).toEqual(fountainsOf(planned(full)).slice(0, 1));
    const others = (s: RunState) => planned(s).features.filter((f) => f.feature.kind !== 'encounter');
    expect(others(dry)).toEqual(others(full));
    expect(planned(dry).terrain.toBuffer()).toEqual(planned(full).terrain.toBuffer());
    for (const s of [full, dry, one]) expect(checkInvariants(s)).toEqual([]);
  });

  it('applies to floors built later and to hand-built floors', () => {
    const state = createRun({ party: [HERO], maxFountains: 0, depth: 3 }, seed);
    ensureFloor(state, floorIdAt(2));
    ensureFloor(state, floorIdAt(3));
    expect(Object.values(state.entities).some((e) => e.feature?.kind === 'encounter')).toBe(false);
    expect(setup(ROOM, { maxFountains: 0 }).fountain).toBeUndefined();
  });

  it('rejects a cap that is not a whole number of 0 or more', () => {
    expect(() => createRun({ party: [HERO], maxFountains: -1 }, 1)).toThrow(/maxFountains/);
  });

  it('is checked by an invariant', () => {
    const { state } = setup(ROOM, { maxFountains: 1 });
    state.config.maxFountains = 0;
    expect(checkInvariants(state).join('\n')).toMatch(/floors\.fountains.*1 fountains, the config allows 0/);
  });
});

describe('drinking with interact', () => {
  it('drinks the next draught, applies its effects and runs the fountain dry', () => {
    const { state, hero, fountain } = setup();
    expect(draughtsOf(fountain)).toEqual(TEXT_FOUNTAIN_DRAUGHTS);
    hero.actor.hp = 1;

    const first = drink(state, hero, fountain);
    expect(first.map((e) => e.type)).toEqual(['encounterUsed', 'healed']);
    expect(first[0]).toMatchObject({ actor: hero.id, feature: fountain.id, outcomeId: 'draught.mending', left: 2, floor: 'd1', pos: fountain.pos });
    expect(first[1]).toMatchObject({ amount: 8, source: 'draught.mending' });
    expect(hero.actor.hp).toBe(Math.min(9, statValue(state, hero, 'hp')));

    drink(state, hero, fountain);
    const last = drink(state, hero, fountain);
    expect(last.at(-1)).toMatchObject({ type: 'encounterSpent', feature: fountain.id, floor: 'd1' });
    expect(draughtsOf(fountain)).toEqual([]);
    expect(validateAction(state, hero, { id: 'interact' })).toBe('The fountain is dry');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('needs a fountain underfoot', () => {
    const { state, hero } = setup();
    expect(validateAction(state, hero, { id: 'interact' })).toBe('There is nothing here to use');
  });

  it('gives a short buff, a mild debuff or nothing for the other draughts', () => {
    const { state, hero, fountain } = setup();
    setDraughts(fountain, 'draught.bright', 'draught.brackish', 'draught.still');
    const sight = statValue(state, hero, 'sight');
    const speed = statValue(state, hero, 'speed');

    expect(drink(state, hero, fountain)[1]).toMatchObject({ type: 'statusApplied', status: 'status.keen_eyed', turns: 40 });
    expect(statValue(state, hero, 'sight')).toBe(sight + 2);
    expect(drink(state, hero, fountain)[1]).toMatchObject({ type: 'statusApplied', status: 'status.queasy', turns: 14, resisted: 6 }); // Grit 14: 28% of 20 shrugged off
    expect(statValue(state, hero, 'speed')).toBeLessThan(speed);
    expect(drink(state, hero, fountain).map((e) => e.type)).toEqual(['encounterUsed', 'encounterSpent']);
  });

  it('discovers the fountain and the draught for the Codex', () => {
    const { state, hero, fountain } = setup();
    const drank = drink(state, hero, fountain)[0] as SimEvent;
    expect(discoveriesOf(drank)).toEqual([
      { id: 'feature.fountain', mark: 'used' },
      { id: 'draught.mending', mark: 'seen' },
    ]);
  });

  it('survives a save and load mid-fountain', () => {
    const { state, hero, fountain } = setup();
    drink(state, hero, fountain);
    const copy = deserialize(serialize(state));
    expect(draughtsOf(getEntity(copy, fountain.id))).toEqual(draughtsOf(fountain));
  });
});

describe('baseline drinking', () => {
  it('walks to a known fountain and drinks when below half HP with no healing potion', () => {
    const { state, hero, fountain } = setup();
    expect(carriesHealingPotion(state, hero)).toBe(false);
    hero.actor.hp = 1;
    const events: SimEvent[] = [];
    for (let i = 0; i < 12 && !events.some((e) => e.type === 'encounterUsed'); i++) events.push(...step(state, []));
    const fired = events.filter((e): e is Extract<SimEvent, { type: 'ruleFired' }> => e.type === 'ruleFired');
    expect(fired[0]).toMatchObject({
      rule: { set: 'baseline', index: BASELINE_RULES.findIndex((r) => r.action.id === 'act.use_encounter') },
      condition: 'cond.hurt_no_healing',
      action: 'act.use_encounter',
    });
    expect(fired[0]?.detail).toMatch(/heading for a fountain, 6 turns away \(HP 1\/\d+, below 50%, and no healing potion\)/);
    expect(events.find((e) => e.type === 'encounterUsed')).toMatchObject({ actor: hero.id, feature: fountain.id });
    expect(hero.pos).toEqual(fountain.pos);
  });

  it('leaves the fountain alone while carrying a healing potion, and drinks the potion at low HP (ETH-061)', () => {
    const { state, hero, fountain } = setup();
    hero.inventory = { items: [{ def: 'item.mending_draught', qty: 1 }] };
    expect(carriesHealingPotion(state, hero)).toBe(true);
    // Below half but above the potion's 35%: neither the fountain nor the potion.
    const max = statValue(state, hero, 'hp');
    hero.actor.hp = Math.floor(max * 0.45);
    let events: SimEvent[] = [];
    for (let i = 0; i < 12; i++) events.push(...step(state, []));
    expect(events.some((e) => e.type === 'encounterUsed')).toBe(false);
    expect(events.some((e) => e.type === 'ruleFired' && e.action === 'act.use_encounter')).toBe(false);
    expect(draughtsOf(fountain)).toHaveLength(3);
    // Lower still: the potion, not the fountain.
    hero.actor.hp = 1;
    events = step(state, []);
    expect(events.filter((e) => e.type === 'used').map((e) => e.type === 'used' && e.item)).toEqual(['item.mending_draught']);
    expect(events.some((e) => e.type === 'encounterUsed')).toBe(false);
  });

  it('stops drinking once healthy, and leaves fountains alone when not hurt', () => {
    const { state, hero, fountain } = setup();
    const events: SimEvent[] = [];
    for (let i = 0; i < 20; i++) events.push(...step(state, []));
    expect(events.some((e) => e.type === 'encounterUsed')).toBe(false);
    expect(draughtsOf(fountain)).toHaveLength(3);
    expect(hero.actor.hp).toBe(statValue(state, hero, 'hp'));
  });

  it('ignores a fountain it remembers as dry', () => {
    const { state, hero, fountain } = setup();
    setDraughts(fountain);
    hero.actor.hp = 1;
    const events: SimEvent[] = [];
    for (let i = 0; i < 10; i++) events.push(...step(state, []));
    expect(events.some((e) => e.type === 'ruleFired' && e.action === 'act.use_encounter')).toBe(false);
  });

  it('does not count a fountain on another floor', () => {
    const { state, hero } = setup(['#####', '#@..#', '#####']);
    hero.actor.hp = 1;
    expect(getFloor(state, 'd1').entities.some((id) => getEntity(state, id).feature?.kind === 'encounter')).toBe(false);
    const events = step(state, []);
    expect(events.some((e) => e.type === 'ruleFired' && e.action === 'act.use_encounter')).toBe(false);
  });
});

describe('avoiding fountains observed as harmful (ETH-094)', () => {
  it('drinks from an untouched harmful fountain once, remembers it, and skips further drinks with a trace', () => {
    const { state, hero, fountain } = setup();
    setDraughts(fountain, 'draught.brackish', 'draught.brackish');
    hero.actor.hp = 1;
    expect(isHarmfulDraught('draught.brackish')).toBe(true);
    expect(observedFountainDraught(state, fountain.id)).toBeUndefined();
    expect(isFountainKnownHarmful(state, fountain.id)).toBe(false);

    // Walks over and drinks from the untouched fountain without peeking at draughts[0].
    const events: SimEvent[] = [];
    for (let i = 0; i < 12 && !events.some((e) => e.type === 'encounterUsed'); i++) events.push(...step(state, []));
    expect(events.filter((e) => e.type === 'encounterUsed')).toHaveLength(1);
    expect(observedFountainDraught(state, fountain.id)).toBe('draught.brackish');
    expect(isFountainKnownHarmful(state, fountain.id)).toBe(true);
    expect(draughtsOf(fountain)).toEqual(['draught.brackish']);

    // Still hurt and standing right on the fountain, the second drink is skipped and the trace says why.
    const after = step(state, []);
    expect(after.some((e) => e.type === 'encounterUsed')).toBe(false);
    expect(after.some((e) => e.type === 'ruleFired' && e.action === 'act.use_encounter')).toBe(false);
    const trace = after.find((e): e is Extract<SimEvent, { type: 'ruleFired' }> => e.type === 'ruleFired');
    expect(trace?.detail).toContain('skipped fountain (brackish water is harmful)');
    expect(hero.ai?.memory.intent?.detail).toContain('skipped fountain (brackish water is harmful)');
    expect(draughtsOf(fountain)).toEqual(['draught.brackish']);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('does not peek at an untouched fountain with a hidden harmful draught[0], even after tasting brackish water elsewhere', () => {
    const TWO_FOUNTAINS = ['###########', '#@.{....{.#', '#.........#', '###########'];
    const state = createRun({ party: [HERO], floorText: TWO_FOUNTAINS, depth: 1 }, 7);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const fountains = Object.values(state.entities)
      .filter((e) => e.feature?.kind === 'encounter')
      .sort((a, b) => a.pos.x - b.pos.x);
    const near = fountains[0] as Entity;
    const far = fountains[1] as Entity;
    setDraughts(near, 'draught.brackish', 'draught.brackish');
    setDraughts(far, 'draught.brackish', 'draught.mending');

    // Taste brackish water at the near fountain; the far fountain is still untouched.
    drink(state, hero, near);
    hero.pos = { x: 1, y: 1 };
    hero.actor.hp = 1;
    expect(isFountainKnownHarmful(state, near.id)).toBe(true);
    expect(observedFountainDraught(state, far.id)).toBeUndefined();
    expect(isFountainKnownHarmful(state, far.id)).toBe(false);

    // Skips near, but does NOT peek at far's hidden brackish draught[0]: walks to far and drinks it.
    const events: SimEvent[] = [];
    for (let i = 0; i < 15 && !events.some((e) => e.type === 'encounterUsed'); i++) events.push(...step(state, []));
    expect(events.find((e) => e.type === 'encounterUsed')).toMatchObject({ feature: far.id, outcomeId: 'draught.brackish' });
    expect(hero.pos).toEqual(far.pos);
    expect(isFountainKnownHarmful(state, far.id)).toBe(true);
    expect(draughtsOf(near)).toEqual(['draught.brackish']);
    expect(draughtsOf(far)).toEqual(['draught.mending']);

    // Now both fountains are observed as harmful, so the hero stops drinking (doesn't peek at far's mending water).
    const after = step(state, []);
    expect(after.some((e) => e.type === 'encounterUsed')).toBe(false);
    expect(after.find((e) => e.type === 'ruleFired')?.detail).toContain('skipped fountain (brackish water is harmful)');
  });

  it('skips a distant fountain whose last observed draught was harmful and explains the skip in the trace', () => {
    const { state, hero, fountain } = setup(ROOM);
    setDraughts(fountain, 'draught.brackish', 'draught.mending');
    drink(state, hero, fountain);
    hero.pos = { x: 1, y: 1 };
    hero.actor.hp = 1;

    const events: SimEvent[] = [];
    for (let i = 0; i < 10; i++) events.push(...step(state, []));
    expect(events.some((e) => e.type === 'encounterUsed')).toBe(false);
    expect(events.some((e) => e.type === 'ruleFired' && e.action === 'act.use_encounter')).toBe(false);
    const trace = events.find((e): e is Extract<SimEvent, { type: 'ruleFired' }> => e.type === 'ruleFired');
    expect(trace?.detail).toContain('skipped fountain (brackish water is harmful)');
    expect(hero.pos).toEqual({ x: 1, y: 1 });
  });

  it('bypasses a closer fountain observed as harmful to drink from a farther untouched fountain, noting the skip', () => {
    const TWO_FOUNTAINS = ['###########', '#@.{....{.#', '#.........#', '###########'];
    const state = createRun({ party: [HERO], floorText: TWO_FOUNTAINS, depth: 1 }, 7);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const fountains = Object.values(state.entities)
      .filter((e) => e.feature?.kind === 'encounter')
      .sort((a, b) => a.pos.x - b.pos.x);
    const near = fountains[0] as Entity;
    const far = fountains[1] as Entity;
    setDraughts(near, 'draught.brackish', 'draught.brackish');
    setDraughts(far, 'draught.mending');
    drink(state, hero, near);
    hero.pos = { x: 1, y: 1 };
    hero.actor.hp = 1;

    const first = step(state, []);
    const trace = first.find((e): e is Extract<SimEvent, { type: 'ruleFired' }> => e.type === 'ruleFired');
    expect(trace).toMatchObject({ action: 'act.use_encounter', condition: 'cond.hurt_no_healing' });
    expect(trace?.detail).toContain('skipped fountain (brackish water is harmful)');

    const events: SimEvent[] = [...first];
    for (let i = 0; i < 12 && !events.some((e) => e.type === 'encounterUsed'); i++) events.push(...step(state, []));
    expect(events.find((e) => e.type === 'encounterUsed')).toMatchObject({ feature: far.id, outcomeId: 'draught.mending' });
    expect(hero.pos).toEqual(far.pos);
    expect(draughtsOf(near)).toEqual(['draught.brackish']);
  });

  it('keeps drinking through safe/plain draughts without peeking ahead, and stops once a harmful draught is observed', () => {
    const { state, hero, fountain } = setup(ROOM);
    setDraughts(fountain, 'draught.still', 'draught.bright', 'draught.brackish', 'draught.mending');
    hero.actor.hp = 1;

    const events: SimEvent[] = [];
    for (let i = 0; i < 15; i++) events.push(...step(state, []));
    const drinks = events.filter((e): e is Extract<SimEvent, { type: 'encounterUsed' }> => e.type === 'encounterUsed');
    expect(drinks.map((d) => d.outcomeId)).toEqual(['draught.still', 'draught.bright', 'draught.brackish']);
    expect(draughtsOf(fountain)).toEqual(['draught.mending']);
    expect(observedFountainDraught(state, fountain.id)).toBe('draught.brackish');
    expect(hero.ai?.memory.intent?.detail).toContain('skipped fountain (brackish water is harmful)');
  });

  it('resumes using a fountain if a later drink observes a non-harmful draught', () => {
    const { state, hero, fountain } = setup(ROOM);
    setDraughts(fountain, 'draught.brackish', 'draught.still', 'draught.mending');
    drink(state, hero, fountain);
    expect(isFountainKnownHarmful(state, fountain.id)).toBe(true);

    // A later drink (e.g. player-ordered) observes still water, clearing the harmful impression.
    drink(state, hero, fountain);
    expect(observedFountainDraught(state, fountain.id)).toBe('draught.still');
    expect(isFountainKnownHarmful(state, fountain.id)).toBe(false);

    hero.actor.hp = 1;
    const events = step(state, []);
    expect(events.find((e) => e.type === 'encounterUsed')).toMatchObject({ feature: fountain.id, outcomeId: 'draught.mending' });
  });

  it('does not add a skip note when healthy or carrying a healing potion', () => {
    const { state, hero, fountain } = setup(ROOM);
    setDraughts(fountain, 'draught.brackish', 'draught.brackish');
    drink(state, hero, fountain);
    hero.pos = { x: 1, y: 1 };

    const healthy = step(state, []).find((e): e is Extract<SimEvent, { type: 'ruleFired' }> => e.type === 'ruleFired');
    expect(healthy?.detail).not.toContain('skipped fountain');

    hero.actor.hp = 1;
    hero.inventory = { items: [{ def: 'item.mending_draught', qty: 1 }] };
    const withPotion = step(state, []).find((e): e is Extract<SimEvent, { type: 'ruleFired' }> => e.type === 'ruleFired');
    expect(withPotion?.detail).not.toContain('skipped fountain');
  });

  it('persists observedFountains across save/load and enforces the invariant', () => {
    const { state, hero, fountain } = setup();
    setDraughts(fountain, 'draught.brackish', 'draught.mending');
    drink(state, hero, fountain);
    const copy = deserialize(serialize(state));
    expect(copy.domains.floors.observedFountains).toEqual({ [fountain.id]: 'draught.brackish' });
    expect(checkInvariants(copy)).toEqual([]);

    copy.domains.floors.observedFountains[9999] = 'draught.brackish';
    expect(checkInvariants(copy).join('\n')).toMatch(/not a fountain/);
    Reflect.deleteProperty(copy.domains.floors.observedFountains, 9999);
    copy.domains.floors.observedFountains[fountain.id] = 'draught.unknown';
    expect(checkInvariants(copy).join('\n')).toMatch(/unknown draught "draught\.unknown"/);
  });
});
