/**
 * Delve and a known fountain near the way down (ETH-473): a threat coming in and out of view used to flip a hurt
 * Delve adventurer (below half HP with no healing potion) back and forth between the baseline fountain rule and
 * Delve's stairs row until stuck detection fired. Delve now visits a known usable fountain within
 * `DELVE_FOUNTAIN_DETOUR` (12) steps before heading down, leaves farther fountains for the stairs, and leaves
 * Reckless unchanged (Option B + R1). A fountain walk stuck detection has dropped, the baseline's or Delve's own,
 * holds back the other one too, so the two can't flip during the cooldown.
 */
import { describe, expect, it } from 'vitest';
import { DELVE_FOUNTAIN_DETOUR, STANCE_DELVE, STANCE_RECKLESS } from '../../src/content';
import {
  BASELINE_RULES,
  checkInvariants,
  clampVitals,
  createRun,
  deserialize,
  DROP_TURNS,
  fountainAt,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  perceiveParty,
  serialize,
  spawnMonster,
  statValue,
  STATE_VERSION,
  step,
} from '../../src/sim';
import type { AiActor, EntityId, Rule, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const W = 40;
const wall = '#'.repeat(W);
const water = `#${'~'.repeat(W - 2)}#`;
const open = (cells: string): string => `#${cells}${'.'.repeat(W - 2 - cells.length)}#`;
const STAIRS_X = 3;
const START_X = 14;
// South of the hall, across deep water: an unreachable island for a flickering threat or unreachable fountain,
// plus a sealed cell that hides the monster when it flickers out of sight.
const ISLAND = { x: 10, y: 4 };
const CELL = { x: 1, y: 7 };

function makeFloor(fountainX: number | null, sealedFountain = false): string[] {
  let row1 = `<.>${'.'.repeat(START_X - 4)}@`;
  if (fountainX !== null && fountainX > START_X) {
    row1 += `${'.'.repeat(fountainX - START_X - 1)}{`;
  }
  const cellTile = sealedFountain ? '{' : '.';
  return [
    wall,
    open(row1),
    open(''),
    water,
    `#${'~'.repeat(ISLAND.x - 1)}.${'~'.repeat(W - ISLAND.x - 2)}#`,
    water,
    wall,
    `#${cellTile}${'#'.repeat(W - 2)}`,
    wall,
  ];
}

const BELOW = ['#####', '#<..#', '#####'];

interface Setup {
  state: RunState;
  hero: AiActor;
  fountainPos: { x: number; y: number } | null;
}

/**
 * Sets up a hurt adventurer (< 50% HP, no healing potion) on a fully known floor with stairs west at `STAIRS_X`
 * and an optional flowing fountain filled with mending water.
 */
function setup(stance: string, fountainX: number | null, opts: { sealedFountain?: boolean; draught?: string; uses?: number } = {}): Setup {
  const floor = makeFloor(fountainX, opts.sealedFountain);
  const state = createRun({ party: [HERO], tactics: { stance }, depth: 2, floorTexts: [floor, BELOW], monsters: false }, 11);
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  Reflect.deleteProperty(hero, 'inventory');
  clampVitals(state, hero);
  // Reveal the floor terrain and let the party observe both stairs and fountain.
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const start = { ...hero.pos };
  const fountainPos = opts.sealedFountain === true ? { ...CELL } : fountainX === null ? null : { x: fountainX, y: 1 };
  const fountain = fountainPos === null ? undefined : fountainAt(state, 'd1', fountainPos);
  if (fountain !== undefined) {
    const uses = opts.uses ?? 2;
    const draught = opts.draught ?? 'draught.mending';
    fountain.feature.usesLeft = uses;
    fountain.feature.rolled = Array.from({ length: uses }, () => draught);
  }
  const peekAt = [
    { x: STAIRS_X + 2, y: 1 },
    ...(opts.sealedFountain === true ? [{ ...CELL }] : fountainX !== null ? [{ x: Math.min(W - 3, fountainX - 2), y: 1 }] : []),
  ];
  for (const pos of peekAt) {
    moveEntity(state, hero.id, 'd1', pos);
    perceiveParty(state);
  }
  moveEntity(state, hero.id, 'd1', start);
  hero.actor.hp = Math.floor(statValue(state, hero, 'hp') * 0.4);
  return { state, hero, fountainPos };
}

interface Trip {
  events: SimEvent[];
  xs: number[];
}

function descend(state: RunState, hero: AiActor, each?: () => void, limit = 100): Trip {
  const events: SimEvent[] = [];
  const xs = [hero.pos.x];
  for (let i = 0; i < limit && hero.floor === 'd1'; i++) {
    each?.();
    events.push(...step(state, []));
    if (hero.floor === 'd1') xs.push(hero.pos.x);
    expect(checkInvariants(state)).toEqual([]);
  }
  return { events, xs };
}

const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const actions = (events: SimEvent[]): string[] => ofType(events, 'ruleFired').map((e) => e.action);

/** How many times the walk changed horizontal direction. */
function turnsBack(xs: number[]): number {
  const moves = xs.slice(1).map((x, i) => Math.sign(x - (xs[i] as number))).filter((d) => d !== 0);
  return moves.filter((d, i) => i > 0 && d !== moves[i - 1]).length;
}

describe('Delve and a known fountain near the way down (ETH-473)', () => {
  it('heads straight down past a distant fountain (> 12 steps) when a threat flickers in and out of sight', () => {
    const farX = START_X + DELVE_FOUNTAIN_DETOUR + 6;
    const { state, hero } = setup(STANCE_DELVE.id, farX);
    const threat = spawnMonster(state, 'monster.pit_badger', 'd1', CELL) as AiActor;
    threat.ai.rules = [];
    // Threat appears whenever the hero steps west toward the stairs, and hides on the start tile.
    const flicker = (): void => {
      const to = hero.pos.x < START_X ? ISLAND : CELL;
      if (threat.pos.x !== to.x || threat.pos.y !== to.y) moveEntity(state, threat.id, 'd1', to);
    };

    const { events, xs } = descend(state, hero, flicker);

    expect(hero.floor).toBe('d2');
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'encounterUsed')).toEqual([]);
    expect(turnsBack(xs)).toBe(0);
    expect(actions(events)[0]).toBe('act.descend');
  });

  it('drinks from a nearby fountain (<= 12 steps) and then goes down, with a threat flickering in and out of view', () => {
    const nearX = START_X + 6;
    const { state, hero } = setup(STANCE_DELVE.id, nearX);
    const threat = spawnMonster(state, 'monster.pit_badger', 'd1', CELL) as AiActor;
    threat.ai.rules = [];
    const flicker = (): void => {
      const to = hero.pos.x >= START_X && hero.pos.x % 2 === 1 ? ISLAND : CELL;
      if (threat.pos.x !== to.x || threat.pos.y !== to.y) moveEntity(state, threat.id, 'd1', to);
    };

    const { events, xs } = descend(state, hero, flicker);

    expect(hero.floor).toBe('d2');
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'encounterUsed').length).toBeGreaterThanOrEqual(1);
    // East to the fountain, then west to the stairs: at most one reversal.
    expect(turnsBack(xs)).toBeLessThanOrEqual(1);
    expect(actions(events)[0]).toBe('act.use_encounter');
  });

  it('drinks immediately when standing on a fountain even with a threat in sight', () => {
    const onX = START_X + 1;
    const { state, hero, fountainPos } = setup(STANCE_DELVE.id, onX);
    if (fountainPos === null) throw new Error('expected fountain');
    moveEntity(state, hero.id, 'd1', fountainPos);
    const threat = spawnMonster(state, 'monster.pit_badger', 'd1', ISLAND) as AiActor;
    threat.ai.rules = [];

    const events = step(state, []);

    expect(ofType(events, 'encounterUsed')).toHaveLength(1);
    expect(actions(events)[0]).toBe('act.use_encounter');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is not held by a fountain that is unreachable, dry, or known to be harmful', () => {
    // Unreachable inside a sealed room
    const unreach = setup(STANCE_DELVE.id, null, { sealedFountain: true });
    const t1 = descend(unreach.state, unreach.hero);
    expect(unreach.hero.floor).toBe('d2');
    expect(ofType(t1.events, 'stuck')).toEqual([]);
    expect(actions(t1.events)[0]).toBe('act.descend');

    // Dry (0 uses left)
    const dry = setup(STANCE_DELVE.id, START_X + 5, { uses: 0 });
    const t2 = descend(dry.state, dry.hero);
    expect(dry.hero.floor).toBe('d2');
    expect(ofType(t2.events, 'stuck')).toEqual([]);
    expect(actions(t2.events)[0]).toBe('act.descend');

    // Known harmful (last observed draught is brackish water, outcome === 'bane')
    const harmful = setup(STANCE_DELVE.id, START_X + 5, { draught: 'draught.brackish' });
    const f = harmful.fountainPos === null ? undefined : fountainAt(harmful.state, 'd1', harmful.fountainPos);
    if (f === undefined) throw new Error('expected fountain');
    harmful.state.domains.floors.observedFountains[f.id] = 'draught.brackish';
    const t3 = descend(harmful.state, harmful.hero);
    expect(harmful.hero.floor).toBe('d2');
    expect(ofType(t3.events, 'stuck')).toEqual([]);
    expect(ofType(t3.events, 'encounterUsed')).toEqual([]);
    expect(actions(t3.events)[0]).toBe('act.descend');
  });

  it('heads down once stuck detection has dropped the fountain walk, even with a threat in sight', () => {
    const nearX = START_X + 6;
    const { state, hero } = setup(STANCE_DELVE.id, nearX);
    const threat = spawnMonster(state, 'monster.pit_badger', 'd1', ISLAND) as AiActor;
    threat.ai.rules = [];
    hero.ai.memory.dropped = {
      rule: { set: 'own', index: 1, option: STANCE_DELVE.id },
      action: 'act.use_encounter',
      floor: 'd1',
      pos: { ...hero.pos },
      since: state.turn,
      until: state.turn + DROP_TURNS,
      backedOff: true,
    };

    const { events, xs } = descend(state, hero);

    expect(hero.floor).toBe('d2');
    expect(ofType(events, 'encounterUsed')).toEqual([]);
    expect(actions(events)[0]).toBe('act.descend');
    expect(turnsBack(xs)).toBe(0);
  });

  it('leaves Reckless unchanged: walks past a nearby fountain when calm (Option R1)', () => {
    const nearX = START_X + 6;
    const { state, hero } = setup(STANCE_RECKLESS.id, nearX);

    const { events, xs } = descend(state, hero);

    expect(hero.floor).toBe('d2');
    expect(ofType(events, 'encounterUsed')).toEqual([]);
    expect(actions(events)[0]).toBe('act.descend');
    expect(turnsBack(xs)).toBe(0);
  });

  /** The row stuck detection drops: the baseline's hurt fountain walk, or Delve's own, as the engine refers to it. */
  function dropRow(state: RunState, hero: AiActor, set: 'baseline' | 'own', turns = DROP_TURNS): void {
    const rules = set === 'own' ? hero.ai.rules : BASELINE_RULES;
    const condition = set === 'own' ? 'cond.delve_fountain' : 'cond.hurt_no_healing';
    const index = rules.findIndex((r) => r.condition.id === condition && r.action.id === 'act.use_encounter');
    expect(index).toBeGreaterThanOrEqual(0);
    hero.ai.memory.dropped = {
      rule: set === 'own' ? { set, index, option: STANCE_DELVE.id } : { set, index },
      action: 'act.use_encounter',
      floor: 'd1',
      pos: { ...hero.pos },
      since: state.turn,
      until: state.turn + turns,
      backedOff: true,
    };
  }

  /** A threat in sight once the adventurer is east of the start tile, and out of sight from there west. */
  function flickerEastOfStart(state: RunState, hero: AiActor): () => void {
    const threat = spawnMonster(state, 'monster.pit_badger', 'd1', CELL) as AiActor;
    threat.ai.rules = [];
    return () => {
      const to = hero.pos.x > START_X ? ISLAND : CELL;
      if (threat.pos.x !== to.x || threat.pos.y !== to.y) moveEntity(state, threat.id, 'd1', to);
    };
  }

  it.each([
    ['baseline', START_X + 6],
    ['baseline', START_X + DELVE_FOUNTAIN_DETOUR],
    ['own', START_X + 6],
    ['own', START_X + DELVE_FOUNTAIN_DETOUR],
  ] as const)('goes straight to the stairs while the %s walk is dropped, with a flickering threat and a fountain at x=%i', (set, fountainX) => {
    const { state, hero } = setup(STANCE_DELVE.id, fountainX);
    const flicker = flickerEastOfStart(state, hero);
    dropRow(state, hero, set);

    const { events, xs } = descend(state, hero, flicker);

    expect(hero.floor).toBe('d2');
    expect(turnsBack(xs)).toBe(0);
    expect(new Set(actions(events))).toEqual(new Set(['act.descend']));
    expect(ofType(events, 'encounterUsed')).toEqual([]);
    if (set === 'baseline') {
      expect(ofType(events, 'ruleFired')[0]?.skipped).toContain(`${STANCE_DELVE.name}: gave up on the fountain, heading for the stairs`);
    }
  });

  it.each(['baseline', 'own'] as const)('still drinks a fountain in reach while the %s walk is dropped', (set) => {
    const { state, hero, fountainPos } = setup(STANCE_DELVE.id, START_X + 1);
    if (fountainPos === null) throw new Error('expected fountain');
    moveEntity(state, hero.id, 'd1', fountainPos);
    dropRow(state, hero, set);
    // The row that is not dropped drinks: Delve's own when calm, the baseline's with a threat in sight.
    if (set === 'own') (spawnMonster(state, 'monster.pit_badger', 'd1', ISLAND) as AiActor).ai.rules = [];

    const events = step(state, []);

    expect(ofType(events, 'encounterUsed')).toHaveLength(1);
    expect(actions(events)[0]).toBe('act.use_encounter');
  });

  it('walks to the fountain again once the dropped walk comes back', () => {
    const { state, hero } = setup(STANCE_DELVE.id, START_X + 6);
    dropRow(state, hero, 'baseline', 3);

    const { events, xs } = descend(state, hero);

    expect(actions(events).slice(0, 3)).toEqual(['act.descend', 'act.descend', 'act.use_encounter']);
    expect(ofType(events, 'encounterUsed').length).toBeGreaterThanOrEqual(1);
    // West while it is dropped, east to the fountain, then west to the stairs.
    expect(turnsBack(xs)).toBe(2);
    expect(hero.floor).toBe('d2');
  });

  const delveRows = (rules: Rule[]): Rule[] => rules.filter((r) => r.option === STANCE_DELVE.id);

  /** `state` as version 79 saved it: Delve had `act.pick_up`, `act.descend`, `act.gather` (no fountain row). */
  function asVersion79(state: RunState, hero: AiActor): RunState {
    const old = deserialize(serialize(state));
    old.version = 79;
    const ai = (old.entities[hero.id] as AiActor).ai;
    ai.rules = ai.rules.filter((r) => r.option !== STANCE_DELVE.id || r.action.id !== 'act.use_encounter');
    return old;
  }

  it('migrates a version 79 Delve save to version 80, adding the fountain row and shifting later own rule indices', () => {
    const nearX = START_X + 6;
    const { state, hero } = setup(STANCE_DELVE.id, nearX);
    const old = asVersion79(state, hero);
    const saved = (old.entities[hero.id] as AiActor).ai;
    // Index 0 is `act.pick_up` (must stay 0); index 1 is `act.descend` (must shift to 2).
    saved.memory.intent = { rule: { set: 'own', index: 0, option: STANCE_DELVE.id }, action: 'act.pick_up', detail: 'Delve: loot' };
    saved.memory.dropped = {
      rule: { set: 'own', index: 1, option: STANCE_DELVE.id },
      action: 'act.descend',
      floor: 'd1',
      pos: { ...hero.pos },
      since: state.turn,
      until: state.turn + DROP_TURNS,
    };
    expect(delveRows(saved.rules).map((r) => r.action.id)).toEqual(['act.pick_up', 'act.descend', 'act.gather']);

    const loaded = deserialize(serialize(old));
    const again = getEntity(loaded, hero.id) as AiActor;

    expect(loaded.version).toBe(STATE_VERSION);
    expect(JSON.stringify(again.ai.rules)).toBe(JSON.stringify(hero.ai.rules));
    expect(again.ai.memory.intent?.rule.index).toBe(0);
    expect(again.ai.memory.dropped?.rule.index).toBe(2);
    expect(again.ai.rules[2]?.action.id).toBe('act.descend');
    expect(checkInvariants(loaded)).toEqual([]);

    // Idempotent & leaves Reckless untouched.
    const twice = deserialize(serialize({ ...state, version: 79 }));
    expect((getEntity(twice, hero.id) as AiActor).ai.rules).toEqual(hero.ai.rules);

    const reckless = setup(STANCE_RECKLESS.id, nearX);
    const loadedReckless = deserialize(serialize({ ...reckless.state, version: 79 }));
    expect((getEntity(loadedReckless, reckless.hero.id) as AiActor).ai.rules).toEqual(reckless.hero.ai.rules);
    expect(checkInvariants(loadedReckless)).toEqual([]);
  });
});
