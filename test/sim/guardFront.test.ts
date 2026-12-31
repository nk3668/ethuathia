/**
 * Places where Guard the front and another rule walked a Tank to and fro (ETH-466, ETH-467, ETH-468), on hand-built
 * maps with a fixed seed. The rest of the rule is in `guardHold.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { NEUTRAL_REAVER } from '../setup/neutralClass';
import {
  applyStatus,
  chooseRule,
  createGroundZone,
  createRun,
  deserialize,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  perceive,
  removeEntity,
  RULE_ACTIONS,
  serialize,
  spawnMonster,
  step,
} from '../../src/sim';
import { enemyKind } from '../../src/sim/combat/focus';
import { visibleThreats } from '../../src/sim/combat/threat';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';

const GNAWER = 'monster.bone_gnawer';
// A room with a doorway in its north wall, onto a passage. The bend at the end of the south shaft has never been seen.
const DOORWAY = [
  '############',
  '#######.####',
  '#######.####',
  '#######.####',
  '#######.####',
  '#@.........#',
  '#..........#',
  '#..........#',
  '##########.#',
  '##########.#',
  '##########.#',
  '#######....#',
  '############',
];
// A one-tile corridor on row 1.
const CORRIDOR = ['##############', '#@...........#', '###.##########', '###.##########', '##############'];
// The same corridor with a shut door that hides what is past it.
const DOOR = ['##############', '#@....+......#', '###.##########', '###.##########', '##############'];
// The corridor of ETH-468, with a shaft under its west end that has never been seen.
const LONG_CORRIDOR = ['################', '#@.............#', '#.##############', '#.##############', '################'];

/** Two Tanks, "Rear" and "Ann", on `map`, everything known but the tiles of `unseen`; `extra` adds more behind them. */
function party(map: string[], unseen: readonly (readonly [number, number])[], extra: readonly string[] = []): { state: RunState; hero: AiActor; ann: AiActor; others: AiActor[] } {
  const member = (name: string) => ({ name, classId: NEUTRAL_REAVER, raceId: 'race.human', tactics: { role: 'tactic.tank' } });
  const state = createRun({ party: [member('Rear'), member('Ann'), ...extra.map(member)], floorText: map, depth: 1, monsters: false }, 1);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  for (const [x, y] of unseen) memory[y * (map[0] as string).length + x] = 0;
  const [hero, ann, ...others] = state.party.map((id) => getEntity(state, id as EntityId) as AiActor) as [AiActor, AiActor, ...AiActor[]];
  return { state, hero, ann, others };
}

const at = (state: RunState, who: ActorEntity, x: number, y = 1) => moveEntity(state, who.id, 'd1', { x, y });

/** A monster too tough to die during a test. */
function foe(state: RunState, x: number, y = 1, def = GNAWER): ActorEntity {
  const m = spawnMonster(state, def, 'd1', { x, y }) as AiActor;
  m.actor.hp = 100_000;
  return m;
}

/** A foe that neither moves nor gets a turn that matters. */
function pinned(state: RunState, x: number, y = 1, def = GNAWER): ActorEntity {
  const m = foe(state, x, y, def);
  applyStatus(state, m, 'status.rooted', 1000, () => undefined, 1, false);
  return m;
}

/** Steps the run, calling `before` each time, and returns where `who` stood after each step and every event. */
function watch(state: RunState, who: ActorEntity, steps: number, before: () => void): { seen: string[]; events: SimEvent[] } {
  const seen: string[] = [];
  const events: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    before();
    events.push(...step(state, []));
    seen.push(`${who.pos.x},${who.pos.y}`);
  }
  return { seen, events };
}

const fired = (events: SimEvent[], who: ActorEntity) => events.flatMap((e) => (e.type === 'ruleFired' && e.actor === who.id ? [e] : []));
const stuckOf = (events: SimEvent[], who: ActorEntity) => events.filter((e) => e.type === 'stuck' && e.actor === who.id);
const healthy = (...actors: ActorEntity[]) => {
  const full = actors.map((a) => a.actor.hp);
  return () => actors.forEach((a, i) => (a.actor.hp = full[i] as number));
};

describe('walking on to where the foe was last seen (ETH-466)', () => {
  /** The foe is seen through the doorway from the Tank's row, not from the row in front of the wall beside it. */
  function doorway() {
    const built = party(DOORWAY, [[7, 11], [8, 11]], ['Mid']);
    const { state, hero, ann, others } = built;
    const mid = others[0] as AiActor;
    at(state, hero, 9, 7);
    at(state, ann, 7, 4);
    // Mid stands on the diagonal, so the walk toward the foe starts straight north, out of its sight.
    at(state, mid, 8, 6);
    mid.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const rat = pinned(state, 7, 3);
    perceive(state, hero.id);
    return { ...built, mid, rat, keep: healthy(hero, ann, mid, rat) };
  }

  /** `doorway` one step on: the Tank has set off and can no longer see the foe. */
  function blind() {
    const built = doorway();
    const { state, hero, keep } = built;
    keep();
    step(state, []);
    expect([hero.pos.x, hero.pos.y]).toEqual([9, 6]);
    expect(visibleThreats(state, hero)).toEqual([]);
    expect(hero.ai.memory.intent).toMatchObject({ action: 'act.guard_front', goal: { x: 7, y: 3 } });
    return built;
  }

  const guard = (state: RunState, actor: AiActor) => RULE_ACTIONS.get('act.guard_front').resolve({ state, actor }, undefined);
  /** Whether Guard the front is still walking to the tile the rat was last seen on. */
  const walkingOn = (state: RunState, actor: AiActor) => {
    const resolved = guard(state, actor);
    return resolved !== null && 'goal' in resolved && resolved.goal?.x === 7 && resolved.goal.y === 3;
  };

  /** A monster that casts from afar and never gets a turn that matters. */
  function caster(state: RunState, x: number, y: number): AiActor {
    const shade = pinned(state, x, y, 'monster.weeping_shade') as AiActor;
    shade.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    expect(enemyKind(shade).caster).toBe(true);
    return shade;
  }
  const fire = (state: RunState, x: number, y: number, owner: ActorEntity) =>
    createGroundZone(
      state,
      { floor: 'd1', pos: { x, y }, radius: 0, turns: 100, name: 'Pyre Fire', source: 'ability.test_fire', faction: 'monster', owner: owner.id, affects: 'foes', effects: [{ kind: 'damage', amount: 2 }] },
      () => undefined,
    );

  it('walks on past the blind step instead of exploring back', () => {
    const { state, hero, keep } = doorway();
    const { seen, events } = watch(state, hero, 30, keep);
    const actions = fired(events, hero).map((e) => e.action);
    expect(actions.slice(0, 2)).toEqual(['act.guard_front', 'act.guard_front']);
    expect(fired(events, hero)[1]?.detail).toBe('Tank: walking on to where I last saw the enemy (it has gone out of sight)');
    expect(actions).not.toContain('act.explore');
    expect(seen.slice(0, 2)).toEqual(['9,6', '8,5']);
    expect(stuckOf(events, hero)).toEqual([]);
  });

  // The shape of Old Delve seed 6: the step loses the foe and brings a caster into view.
  it('walks on past a caster that comes into view, instead of going back', () => {
    const { state, hero, keep } = doorway();
    const shade = caster(state, 4, 6);
    const still = () => {
      keep();
      shade.actor.hp = 100_000;
    };
    const { events } = watch(state, hero, 1, still);
    expect(visibleThreats(state, hero).map((e) => e.id)).toEqual([shade.id]);
    const next = watch(state, hero, 1, still);
    expect(next.seen).toEqual(['8,5']);
    expect(fired([...events, ...next.events], hero).map((e) => e.action)).toEqual(['act.guard_front', 'act.guard_front']);
    expect(fired(next.events, hero)[0]?.detail).toBe('Tank: walking on to where I last saw the enemy (it has gone out of sight)');
  });

  it('leaves the caster to Rush the caster once the walk has ended', () => {
    const { state, hero, keep } = doorway();
    const shade = caster(state, 4, 6);
    const { events } = watch(state, hero, 12, () => {
      keep();
      shade.actor.hp = 100_000;
    });
    const actions = fired(events, hero).map((e) => e.action);
    const rush = actions.indexOf('act.rush_caster');
    expect(rush).toBeGreaterThan(1);
    expect(actions.slice(0, rush)).toEqual(Array(rush).fill('act.guard_front'));
    expect(actions.slice(rush)).not.toContain('act.guard_front');
  });

  it.each([
    ['a foe that is no caster comes into view', [], [[4, 6]]],
    ['such a foe stands behind a nearer caster', [[7, 6]], [[3, 6]]],
    ['a caster stands next to it', [[10, 6]], []],
  ])('ends when %s', (_, shades, gnawers) => {
    const { state, hero } = blind();
    expect(walkingOn(state, hero)).toBe(true);
    for (const [x, y] of shades as [number, number][]) caster(state, x, y);
    for (const [x, y] of gnawers as [number, number][]) pinned(state, x, y);
    perceive(state, hero.id);
    expect(visibleThreats(state, hero)).toHaveLength(shades.length + gnawers.length);
    expect(walkingOn(state, hero)).toBe(false);
  });

  it('does not start, or take up again, for a caster in view', () => {
    const { state, hero } = blind();
    caster(state, 4, 6);
    perceive(state, hero.id);
    expect(walkingOn(state, hero)).toBe(true);
    hero.ai.memory.intent = { ...(hero.ai.memory.intent as NonNullable<typeof hero.ai.memory.intent>), action: 'act.rush_caster' };
    expect(guard(state, hero)).toBeNull();
  });

  it.each([
    ['moved', false, (state: RunState, rat: ActorEntity) => at(state, rat, 7, 1)],
    ['removed', false, (state: RunState, rat: ActorEntity) => removeEntity(state, rat.id)],
    ['moved, with a caster in view', true, (state: RunState, rat: ActorEntity) => at(state, rat, 7, 1)],
    ['removed, with a caster in view', true, (state: RunState, rat: ActorEntity) => removeEntity(state, rat.id)],
  ])('decides the same with the unseen foe %s (§11.6)', (_, shaded, change) => {
    const { state, hero, rat } = blind();
    if (shaded) {
      caster(state, 4, 6);
      perceive(state, hero.id);
    }
    const before = chooseRule({ state, actor: hero });
    change(state, rat);
    expect(visibleThreats(state, hero).map((e) => e.id)).not.toContain(rat.id);
    expect(chooseRule({ state, actor: hero })).toEqual(before);
    expect(before).toMatchObject({ action: 'act.guard_front', goal: { x: 7, y: 3 } });
  });

  it('ends on arrival next to that tile, and leads to no other', () => {
    const { state, hero, rat } = blind();
    removeEntity(state, rat.id);
    for (const [x, y] of [[7, 4], [7, 2], [8, 3]] as const) {
      const copy = structuredClone(state);
      const walker = getEntity(copy, hero.id) as AiActor;
      removeEntity(copy, copy.party[1] as EntityId);
      at(copy, walker, x, y);
      expect(guard(copy, walker)).toBeNull();
    }
    expect(guard(state, hero)).toMatchObject({ goal: { x: 7, y: 3 } });
  });

  it('ends next to a foe, when fleeing, and when the tile cannot be reached', () => {
    const near = blind();
    spawnMonster(near.state, GNAWER, 'd1', { x: 10, y: 6 });
    perceive(near.state, near.hero.id);
    expect(guard(near.state, near.hero)).toBeNull();

    const fleeing = blind();
    fleeing.hero.actor.hp = 2;
    expect(guard(fleeing.state, fleeing.hero)).toBeNull();

    const shut = blind();
    const memory = getMemory(shut.state, 'd1');
    // As the party knows it, the passage is walled off.
    memory.terrain.cells[4 * memory.terrain.width + 7] = (getFloor(shut.state, 'd1').terrain.cells[0] as number) + 1;
    expect(guard(shut.state, shut.hero)).toBeNull();
  });

  it('starts only from a Guard the front walk', () => {
    const { state, hero } = blind();
    hero.ai.memory.intent = { ...(hero.ai.memory.intent as NonNullable<typeof hero.ai.memory.intent>), action: 'act.explore' };
    expect(guard(state, hero)).toBeNull();
  });

  /** A walk toward a spot past a shut door, a fire on the way and an ally fighting behind the Tank. */
  function behindDoor() {
    const built = party(DOOR, []);
    const { state, hero, ann } = built;
    at(state, hero, 4);
    at(state, ann, 3);
    fire(state, 5, 1, ann);
    hero.ai.memory.intent = { rule: { set: 'baseline', index: 0 }, action: 'act.guard_front', detail: '', goal: { x: 8, y: 1 } };
    perceive(state, hero.id);
    return built;
  }

  it('waits short of a damaging zone while an ally in sight fights, and gives up otherwise', () => {
    const { state, hero, ann } = behindDoor();
    expect(guard(state, hero)).toBeNull();
    ann.ai.memory.intent = { rule: { set: 'baseline', index: 0 }, action: 'act.attack_adjacent', detail: '' };
    expect(guard(state, hero)).toMatchObject({ request: { id: 'wait' }, detail: 'holding short of Pyre Fire', waitingFor: ann.id, goal: { x: 8, y: 1 } });
  });

  it('ends once the spot is in view with the foe gone from it', () => {
    const { state, hero } = blind();
    expect(guard(state, hero)).not.toBeNull();
    hero.ai.memory.intent = { rule: { set: 'baseline', index: 0 }, action: 'act.guard_front', detail: '', goal: { x: 3, y: 6 } };
    expect(guard(state, hero)).toBeNull();
  });

  it('keeps the walk through a save and load', () => {
    const { state, hero } = blind();
    const loaded = deserialize(serialize(state));
    const walker = getEntity(loaded, hero.id) as AiActor;
    expect(walker.ai.memory.intent?.goal).toEqual({ x: 7, y: 3 });
    expect(chooseRule({ state: loaded, actor: walker })).toEqual(chooseRule({ state, actor: hero }));
    expect(chooseRule({ state: loaded, actor: walker })).toMatchObject({ action: 'act.guard_front', goal: { x: 7, y: 3 } });
    step(state, []);
    step(loaded, []);
    expect(walker.pos).toEqual(hero.pos);
  });
});

describe('a zone that helps, behind an ally facing a support (ETH-467)', () => {
  const zone = (state: RunState, x: number, owner: ActorEntity, effect: { kind: 'heal'; amount: number } | { kind: 'applyStatus'; status: string; turns: number }) =>
    createGroundZone(
      state,
      { floor: 'd1', pos: { x, y: 1 }, radius: 0, turns: 100, name: 'Wellspring', source: 'ability.test_boon', faction: 'party', owner: owner.id, affects: 'allies', effects: [effect] },
      () => undefined,
    );
  const RALLY = { kind: 'applyStatus', status: 'status.emboldened', turns: 3 } as const;

  // Ground never seen under the west end of the corridor: something to explore behind the Tank.
  const SHAFT = [[2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3]] as const;

  /** The Tank right behind Ann at half HP, a thurifer past her. */
  function behindThurifer(unseen: readonly (readonly [number, number])[] = []) {
    const built = party(CORRIDOR, unseen);
    const { state, hero, ann } = built;
    at(state, hero, 7);
    at(state, ann, 8);
    const censer = pinned(state, 9, 1, 'monster.thurifer');
    // No smoke from the censer: the zones here are the test's own.
    (censer as AiActor).ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const max = hero.actor.hp;
    const full = ann.actor.hp;
    const keep = () => {
      hero.actor.hp = Math.ceil(max * 0.5);
      ann.actor.hp = full;
      censer.actor.hp = 100_000;
      at(state, censer, 9);
    };
    keep();
    return { ...built, censer, keep };
  }

  it.each([
    ['', []],
    [', with ground left to explore behind', SHAFT],
  ])('settles behind the ally instead of walking to the zone and back%s', (_, unseen) => {
    const { state, hero, ann, keep } = behindThurifer(unseen);
    zone(state, 5, ann, RALLY);
    const { seen, events } = watch(state, hero, 80, keep);
    // The first turn may go by before Ann has struck a blow.
    expect(seen.slice(1)).toEqual(Array(79).fill('7,1'));
    expect(fired(events, hero).some((e) => e.action === 'act.seek_helpful_zone' || e.action === 'act.hold_front')).toBe(false);
    expect(stuckOf(events, hero)).toEqual([]);
  });

  it('waits on the fighting ally, saying why, and not through act.hold_front', () => {
    const { state, hero, ann, keep } = behindThurifer(SHAFT);
    watch(state, hero, 10, keep);
    expect(RULE_ACTIONS.get('act.hold_front').resolve({ state, actor: hero }, undefined)).toBeNull();
    expect(chooseRule({ state, actor: hero })).toMatchObject({
      action: 'act.explore',
      request: { id: 'wait' },
      waitingFor: ann.id,
      detail: 'Tank: no room to pass Ann: waiting while they fight',
    });
  });

  it('moves on once the ally ahead stops fighting', () => {
    const { state, hero, ann, keep } = behindThurifer(SHAFT);
    watch(state, hero, 10, keep);
    ann.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const { seen } = watch(state, hero, 5, keep);
    expect(seen).toContain('6,1');
  });

  it('does not queue behind an ally near a support nobody is fighting', () => {
    const { state, hero, ann, censer, keep } = behindThurifer(SHAFT);
    ann.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const { seen, events } = watch(state, hero, 5, () => {
      keep();
      at(state, censer, 10);
    });
    expect(fired(events, hero)[0]).toMatchObject({ action: 'act.explore' });
    expect(seen[0]).toBe('6,1');
  });

  it('still goes to a healing zone', () => {
    const { state, hero, ann, keep } = behindThurifer();
    zone(state, 5, ann, { kind: 'heal', amount: 1 });
    keep();
    const { seen } = watch(state, hero, 20, keep);
    expect(seen.slice(-10)).toEqual(Array(10).fill(seen.at(-1)));
    expect(Number((seen.at(-1) as string).split(',')[0])).toBeLessThanOrEqual(5);
  });

  it('still goes to a zone that helps with nobody in the way', () => {
    const { state, hero, ann, keep } = behindThurifer();
    at(state, ann, 3, 3);
    zone(state, 5, ann, RALLY);
    keep();
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.seek_helpful_zone');
  });
});

describe('a damaging zone with the fight ahead beyond GUARD_HOLD_REACH (ETH-468)', () => {
  /** Ann fights a second rat three tiles past the rooted one, and a fire lies between the Tank and both. */
  function farFight() {
    const built = party(LONG_CORRIDOR, [[1, 3]]);
    const { state, hero, ann } = built;
    at(state, hero, 4);
    at(state, ann, 10);
    const rat = pinned(state, 7);
    const second = pinned(state, 11);
    createGroundZone(
      state,
      { floor: 'd1', pos: { x: 5, y: 1 }, radius: 0, turns: 100, name: 'Pyre Fire', source: 'ability.test_fire', faction: 'monster', owner: rat.id, affects: 'foes', effects: [{ kind: 'damage', amount: 2 }] },
      () => undefined,
    );
    return { ...built, rat, second };
  }

  it('waits short of the zone rather than walk off and come back', () => {
    const { state, hero, ann, rat, second } = farFight();
    const keep = healthy(hero, ann, rat, second);
    const { seen, events } = watch(state, hero, 40, () => {
      keep();
      at(state, ann, 10);
      at(state, second, 11);
    });
    expect(seen).toEqual(Array(40).fill('4,1'));
    expect(fired(events, hero).at(-1)).toMatchObject({ action: 'act.hold_front', detail: 'Tank: holding short of Pyre Fire' });
    expect(stuckOf(events, hero)).toEqual([]);
  });

  it('counts the wait toward stuck when the ally ahead is not fighting', () => {
    const { state, hero, ann, rat, second } = farFight();
    const keep = healthy(hero, ann, rat, second);
    ann.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const { events } = watch(state, hero, 60, () => {
      keep();
      at(state, ann, 10);
      at(state, second, 11);
    });
    expect(stuckOf(events, hero).map((e) => (e.type === 'stuck' ? e.action : ''))).toContain('act.hold_front');
  });
});
