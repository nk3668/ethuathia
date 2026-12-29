/**
 * ETH-046's review fixes: a trap that blocks nothing is never disarmed, nobody waits under fire, a shove into a trap is
 * the shover's kill, queues behind a waiting member hold still, and the placement and secrecy rules.
 */
import { describe, expect, it } from 'vitest';
import { STATUSES, TRAPS, trapDamagePercent } from '../../src/content';
import { Grid } from '../../src/core';
import { applyStatus, chooseRule, createGroundZone, createRun, deserialize, ensureFloor, getFloor, getMemory, moveEntity, serialize, snapshot, spawnMonster, STATE_VERSION, step, Terrain } from '../../src/sim';
import type { AiActor, RunState, SimEvent } from '../../src/sim';
import { killActor, reapDead } from '../../src/sim/combat/death';
import { ventExit } from '../../src/sim/combat/ventAi';
import { visibleThreats } from '../../src/sim/combat/threat';
import { planFloor } from '../../src/sim/floors/dungeon';
import { partyVisible } from '../../src/sim/perception';
import { runEffect } from '../../src/sim/stats/effects';
import { statValue } from '../../src/sim/stats/getStat';
import { TRAP_CLEARANCE, trapCandidates } from '../../src/sim/traps/place';
import { trapOverride } from '../../src/sim/traps/rules';
import { springOnShove, springTrapAt } from '../../src/sim/traps/spring';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { describe as describeEvent, logLines } from '../../src/ui/shell/text';
import { armed, DART, hide, know, of, run, seeFloor, setup, SNARE } from './trapsSetup';

withoutClassAbilities();

const PARTY = [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }];
const WAIT = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];

const bestDisarmer = (state: RunState, party: readonly AiActor[]): AiActor =>
  [...party].sort((a, b) => statValue(state, b, 'disarm') - statValue(state, a, 'disarm'))[0] as AiActor;

/** Harmful embers on the tile `at`, seen by the party. */
function embers(state: RunState, at: { x: number; y: number }): void {
  createGroundZone(
    state,
    { floor: 'd1', pos: at, radius: 0, turns: 8, name: 'Test embers', source: 'test', faction: 'monster', owner: 0, affects: 'foes', effects: [{ kind: 'damage', amount: 1 }] },
    () => undefined,
    false,
  );
}

describe('a trap that blocks nothing', () => {
  it('is left alone by someone leaving a hazard', () => {
    const { state, party } = setup(['#######', '#.....#', '#..@..#', '#.....#', '#######']);
    const hero = party[0];
    seeFloor(state);
    // The tile the step would otherwise pick: the first of the equals.
    know(state, hero.pos.x - 1, hero.pos.y - 1);
    embers(state, hero.pos);
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.leave_zone');
    expect(choice?.request).not.toEqual({ id: 'move', dir: { x: -1, y: -1 } });
  });

  it('is left alone by someone backing away from where it got stuck', () => {
    const { state, party } = setup(['###########', '#.@.......#', '###########']);
    const hero = party[0];
    seeFloor(state);
    know(state, hero.pos.x + 1, 1);
    hero.ai.memory.dropped = { rule: { set: 'baseline', index: 0 }, action: 'act.explore', since: state.turn, until: state.turn + 20, floor: 'd1', pos: { x: 1, y: 1 } };
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.wait_at_trap');
  });

  it('is stepped round when getting off a fire vent', () => {
    const { state, party } = setup(['#######', '#.....#', '#..@..#', '#.....#', '#######']);
    const hero = party[0];
    getFloor(state, 'd1').terrain.cells[hero.pos.y * 7 + hero.pos.x] = Terrain.FireVent;
    seeFloor(state);
    const first = ventExit({ state, actor: hero })?.to as { x: number; y: number };
    know(state, first.x, first.y);
    expect(ventExit({ state, actor: hero })?.to).not.toEqual(first);
  });
});

describe('nobody waits for a disarm in danger', () => {
  /** The override for the front member of a two-adventurer corridor, about to step onto a known trap. */
  function held(floor: string[], arrange: (state: RunState, front: AiActor) => void): string | undefined {
    const { state, party } = setup(floor, 2);
    let front = party[0].pos.x > party[1].pos.x ? party[0] : party[1];
    const back = party.find((m) => m !== front) as AiActor;
    // The one behind is the better disarmer, so the front one would wait for it.
    if (bestDisarmer(state, party) === front) {
      [front.pos, back.pos] = [back.pos, front.pos];
      front = back;
    }
    seeFloor(state);
    know(state, front.pos.x + 1, 1);
    arrange(state, front);
    return trapOverride({ state, actor: front, cache: { floor: 'd1' } }, { id: 'move', dir: { x: 1, y: 0 } }, 'act.explore', 'cond.always')?.request.id;
  }
  const CORRIDOR = ['##############', '#@@..........#', '##############'];

  it('waits when all is quiet', () => {
    expect(held(CORRIDOR, () => undefined)).toBe('wait');
  });

  it('tries at once on harmful ground', () => {
    expect(held(CORRIDOR, (state, front) => embers(state, front.pos))).toBe('disarm');
  });

  it('tries at once with a threat in sight', () => {
    expect(held(CORRIDOR, (state) => void spawnMonster(state, 'monster.pit_badger', 'd1', { x: 9, y: 1 }))).toBe('disarm');
  });

  it('tries at once within reach of a bolt only an ally sees', () => {
    const floor = ['########', '#@.....#', '#####..#', '#@.....#', '########'];
    const { state, party } = setup(floor, 2);
    const front = bestDisarmer(state, party) === party[0] ? party[1] : party[0];
    const scout = party.find((m) => m !== front) as AiActor;
    moveEntity(state, front.id, 'd1', { x: 2, y: 3 });
    moveEntity(state, scout.id, 'd1', { x: 1, y: 1 });
    seeFloor(state);
    know(state, 3, 3);
    spawnMonster(state, 'monster.mire_toad', 'd1', { x: 5, y: 1 });
    expect(visibleThreats(state, front)).toEqual([]);
    expect(visibleThreats(state, scout)).toHaveLength(1);
    const choice = trapOverride({ state, actor: front, cache: { floor: 'd1' } }, { id: 'move', dir: { x: 1, y: 0 } }, 'act.explore', 'cond.always');
    expect(choice?.request.id).toBe('disarm');
  });
});

describe('a snare and the retreat', () => {
  it('holds back only the bottom floor’s nothing-left retreat', () => {
    const { state, party } = setup(['##############', '#<@..........#', '##############'], 1, 1, { depth: 1 });
    const hero = party[0];
    hide(state, hero.pos.x + 1, 1, SNARE);
    springTrapAt(state, 'd1', { x: hero.pos.x + 1, y: 1 }, hero, () => undefined);
    const retreat = (condition: string) => trapOverride({ state, actor: hero, cache: { floor: 'd1' } }, { id: 'move', dir: { x: -1, y: 0 } }, 'act.retreat_run', condition);
    expect(retreat('cond.bottom_floor')?.request.id).toBe('wait');
    for (const condition of ['cond.party_worn', 'cond.fall_back_ready', 'cond.contracts_complete', 'cond.heading_out']) expect(retreat(condition)).toBeNull();
  });
});

describe('a queue at a trap', () => {
  it('holds still instead of trading places', () => {
    const { state, party } = setup(['##############', '#@@@.......>.#', '##############'], 3);
    seeFloor(state);
    const best = bestDisarmer(state, party);
    const others = party.filter((m) => m !== best);
    [best, ...others].forEach((m, i) => (m.pos = { x: i + 1, y: 1 }));
    best.ai.rules = [...WAIT];
    know(state, 4, 1);
    run(state, 5);
    const places = () => others.map((m) => m.pos.x);
    const settled = places();
    for (let turn = 0; turn < 8; turn++) {
      run(state, 1);
      expect(places()).toEqual(settled);
    }
    run(state, 60, () => !armed(state, 4, 1));
    expect(armed(state, 4, 1)).toBe(false);
  });
});

describe('a disarmer who will not come', () => {
  const CORRIDOR = ['##########', '#@@....>.#', '##########'];

  function parts(arrange: (state: RunState, best: AiActor) => void): { state: RunState; blocked: AiActor; best: AiActor } {
    const { state, party } = setup(CORRIDOR, 2);
    const best = bestDisarmer(state, party);
    const blocked = party.find((m) => m !== best) as AiActor;
    [best.pos, blocked.pos] = [{ x: 1, y: 1 }, { x: 2, y: 1 }];
    seeFloor(state);
    know(state, 3, 1);
    arrange(state, best);
    return { state, blocked, best };
  }
  const override = (state: RunState, actor: AiActor) =>
    trapOverride({ state, actor, cache: { floor: 'd1' } }, { id: 'move', dir: { x: 1, y: 0 } }, 'act.explore', 'cond.always')?.request.id;

  it('is passed over at once when the player controls them or they left the floor', () => {
    const possessed = parts((_, best) => (best.ai.possessed = true));
    expect(override(possessed.state, possessed.blocked)).toBe('disarm');
    const gone = parts((state, best) => {
      ensureFloor(state, 'd2');
      moveEntity(state, best.id, 'd2', { ...best.pos });
    });
    expect(override(gone.state, gone.blocked)).toBe('disarm');
  });

  it('is waited for no longer than the patience while they flee', () => {
    const { state, blocked, best } = parts((s, m) => (m.ai.memory.fleeing = { since: s.turn, lastSeen: s.turn, held: 0 }));
    best.ai.rules = [...WAIT];
    const events = run(state, 40, () => !armed(state, 3, 1));
    expect([...of(events, 'trapDisarmed'), ...of(events, 'trapSprung')].map((e) => e.actor)).toEqual([blocked.id]);
  });
});

describe('a shove into a trap', () => {
  const HALL = ['############', '#@.........#', '############'];

  function shoved(def: string, hp: number, by: 'hero' | 'monster') {
    const { state, party } = setup(HALL);
    const hero = party[0];
    const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 4, y: 1 }) as AiActor;
    const other = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 3, y: 1 }) as AiActor;
    if (by === 'hero') moveEntity(state, other.id, 'd1', { x: 9, y: 1 });
    badger.actor.hp = hp;
    hide(state, 5, 1, def);
    const events: SimEvent[] = [];
    const emit = (e: Parameters<Parameters<typeof springTrapAt>[4]>[0]) => void events.push({ ...e, turn: state.turn });
    runEffect({ state, emit, self: by === 'hero' ? hero.id : other.id, other: badger.id, source: 'test', potency: 1 }, { kind: 'pushBack', tiles: 1, to: 'other' });
    reapDead(state, 'd1', emit);
    return { state, hero, badger, events };
  }

  it('is the shover’s kill, once, with the trap as the cause', () => {
    const { state, hero, badger, events } = shoved(DART, 1, 'hero');
    expect(of(events, 'killed')).toMatchObject([{ killer: hero.id, byParty: true, victim: badger.id }]);
    expect(of(events, 'died')).toMatchObject([{ actor: badger.id, cause: DART, killer: hero.id }]);
    expect(of(events, 'xpGained').length).toBeGreaterThan(0);
    expect(state.entities[badger.id]).toBeUndefined();
  });

  it('counts for a firepot’s burning too', () => {
    const { state, hero, badger, events } = shoved('trap.firepot', 2, 'hero');
    hero.ai.rules = [...WAIT];
    events.push(...run(state, 10, () => state.entities[badger.id] === undefined));
    expect(of(events, 'killed').filter((e) => e.victim === badger.id)).toMatchObject([{ killer: hero.id, byParty: true }]);
    expect(of(events, 'died').filter((e) => e.actor === badger.id)).toMatchObject([{ cause: 'trap.firepot' }]);
  });

  it('earns a shoving monster nothing', () => {
    const { events } = shoved(DART, 1, 'monster');
    expect(of(events, 'killed')).toEqual([]);
    expect(of(events, 'died')).toMatchObject([{ killer: null }]);
  });

  it('out of sight leaves memory and search spots alone', () => {
    const { state } = setup(['##############', '#@.....#.....#', '##############']);
    const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 10, y: 1 }) as AiActor;
    hide(state, 10, 1);
    const memory = JSON.stringify(getMemory(state, 'd1'));
    const events: SimEvent[] = [];
    springOnShove(state, badger, (e) => void events.push({ ...e, turn: 0 }));
    expect(of(events, 'trapSprung')).toMatchObject([{ visible: false }]);
    expect(JSON.stringify(getMemory(state, 'd1'))).toBe(memory);
    expect(getFloor(state, 'd1').trapWork?.spots ?? []).toEqual([]);
  });
});

describe('a shove onto a trap, in the log', () => {
  const R = 40;
  const HALL = ['#'.repeat(R), `#@${'.'.repeat(R - 3)}#`, '#'.repeat(R)];

  /** Riptide's push: two tiles from the hero, onto a trap. The badger stands in sight; the trap is in or out of it. */
  function shoveTwo(def: string, trapSeen: boolean, hp = 20) {
    const { state, party } = setup(HALL);
    const hero = party[0];
    const sight = partyVisible(state, 'd1');
    let edge = hero.pos.x;
    while (sight.get(edge + 1, 1) === 1) edge++;
    expect(edge + 3).toBeLessThan(R);
    const at = trapSeen ? edge - 2 : edge;
    const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: at, y: 1 }) as AiActor;
    badger.actor.hp = hp;
    hide(state, at + 2, 1, def);
    expect(partyVisible(state, 'd1').get(at, 1)).toBe(1);
    expect(partyVisible(state, 'd1').get(at + 2, 1)).toBe(trapSeen ? 1 : 0);
    const events: SimEvent[] = [];
    const emit = (e: Parameters<Parameters<typeof springTrapAt>[4]>[0]) => void events.push({ ...e, turn: state.turn });
    runEffect({ state, emit, self: hero.id, other: badger.id, source: 'ability.riptide', potency: 1 }, { kind: 'pushBack', tiles: 2, to: 'other' });
    reapDead(state, 'd1', emit);
    expect(of(events, 'trapSprung')).toHaveLength(1);
    const names = (id: number) => (id === hero.id ? 'Mira' : 'Badger');
    const lines = logLines(events.map((event, seq) => ({ seq, event })), names).map((l) => l.text);
    return { hero, badger, events, lines };
  }

  const TELLS = /dart|snare|firepot|needle|clatter|trap|springs|loses|rooted|burning|hobbled|absorbs|shrugs/i;

  it('names the dart slit when the tile is in sight', () => {
    const { badger, events, lines } = shoveTwo(DART, true);
    expect(badger.actor.hp).toBeGreaterThan(0);
    expect(lines).toContain('The pit badger springs a dart slit.');
    expect(lines.some((l) => /^The pit badger loses \d+ HP \(Dart slit\)\.$/.test(l))).toBe(true);
    expect(of(events, 'damaged')[0]).not.toHaveProperty('visible');
  });

  for (const trap of TRAPS.all()) {
    it(`says nothing of an unseen ${trap.name.toLowerCase()}`, () => {
      const { badger, lines } = shoveTwo(trap.id, false);
      expect(badger.actor.hp).toBeGreaterThan(0);
      expect(lines.filter((l) => TELLS.test(l))).toEqual([]);
    });
  }

  it('still counts the kill and names the trap on the death line when the blow is out of sight', () => {
    const { hero, badger, events, lines } = shoveTwo(DART, false, 1);
    expect(of(events, 'damaged')).toMatchObject([{ actor: badger.id, lethal: true, visible: false }]);
    expect(of(events, 'killed')).toMatchObject([{ killer: hero.id, byParty: true, victim: badger.id }]);
    expect(of(events, 'died')).toMatchObject([{ actor: badger.id, cause: DART, killer: hero.id }]);
    const died = describeEvent(of(events, 'died')[0] as SimEvent, () => 'Badger').text;
    expect(died).toMatch(/dart slit/i);
    expect(lines.filter((l) => /dart slit/i.test(l))).toHaveLength(1);
    expect(lines.filter((l) => /loses|springs/.test(l))).toEqual([]);
  });

  it('keeps a shield’s absorbing out of the log too', () => {
    const { state, party } = setup(HALL);
    const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 30, y: 1 }) as AiActor;
    applyStatus(state, badger, 'status.warded', 9, () => undefined, 1, false, party[0], 50);
    hide(state, 30, 1);
    const events: SimEvent[] = [];
    springOnShove(state, badger, (e) => void events.push({ ...e, turn: 0 }));
    expect(of(events, 'shieldAbsorbed')).toMatchObject([{ visible: false }]);
    expect(logLines(events.map((event, seq) => ({ seq, event })), () => 'Badger')).toEqual([]);
  });

  it('keeps a shrugged-off status out of the log too', () => {
    const { state } = setup(HALL);
    const events: SimEvent[] = [];
    const emit = (e: Parameters<Parameters<typeof springTrapAt>[4]>[0]) => void events.push({ ...e, turn: 0 });
    const blocked = STATUSES.all().find((s) => (s.blockedBy?.length ?? 0) > 0);
    const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 30, y: 1 }) as AiActor;
    applyStatus(state, badger, blocked?.blockedBy?.[0] as string, 5, () => undefined, 1, false);
    applyStatus(state, badger, blocked?.id as string, 2, emit, 1, true, undefined, undefined, false, true);
    expect(of(events, 'statusResisted')).toMatchObject([{ visible: false }]);
    expect(logLines(events.map((event, seq) => ({ seq, event })), () => 'Badger')).toEqual([]);
  });
});

describe('a party member dragged onto a killing trap', () => {
  const HOOK = 'ability.m_meat_hook';
  const HALL = ['############', '#@@........#', '############'];

  function hooked() {
    const { state, party } = setup(HALL, 2);
    const [hero, other] = party;
    moveEntity(state, other.id, 'd1', { x: 1, y: 1 });
    moveEntity(state, hero.id, 'd1', { x: 3, y: 1 });
    for (const member of [hero, other]) member.ai.rules = [...WAIT];
    const hook = spawnMonster(state, 'monster.hookhand', 'd1', { x: 7, y: 1 }) as AiActor;
    hook.actor.queued = { id: 'cast', ability: HOOK, target: hero.id } as never;
    hero.actor.hp = 1;
    hide(state, 4, 1, DART);
    const events = run(state, 5, () => hero.actor.hp <= 0);
    return { state, hero, hook, events };
  }

  it('falls to the trap, not to a bolt from whoever hooked them', () => {
    const { hero, events } = hooked();
    expect(of(events, 'abilityUsed').map((e) => e.ability)).toContain(HOOK);
    expect(of(events, 'fell')).toMatchObject([{ actor: hero.id, killer: { kind: 'trap', def: DART, name: 'Dart slit' } }]);
    expect(of(events, 'fell')[0]?.killer?.ranged).toBeUndefined();
    expect(of(events, 'killed')).toEqual([]);
    expect(describeEvent(of(events, 'fell')[0] as SimEvent, () => 'Mira').text).toBe('Mira is killed by a dart slit on floor 1.');
  });

  it('keeps no record of the trap for a later death', () => {
    const { state, hero, hook } = hooked();
    expect(hero.actor.trapKill).toBeUndefined();
    const events: SimEvent[] = [];
    killActor(state, hero, (e) => void events.push({ ...e, turn: state.turn }), { cause: hook.def, killer: hook });
    expect(of(events, 'killed')).toMatchObject([{ killer: hook.id, victim: hero.id }]);
  });
});

describe('a clatter line', () => {
  it('wakes with its own cause, and draws only the monsters within reach', () => {
    const { state, party } = setup(['####################', '#@.................#', '####################']);
    const near = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 10, y: 1 }) as AiActor;
    const far = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 17, y: 1 }) as AiActor;
    for (const m of [near, far]) Object.assign(m.monster as object, { asleep: true, sighted: true, groupId: 7 });
    hide(state, 2, 1, 'trap.clatter_line');
    const events: SimEvent[] = [];
    springTrapAt(state, 'd1', { x: 2, y: 1 }, party[0], (e) => void events.push({ ...e, turn: 0 }));
    expect(of(events, 'monsterWoke')).toMatchObject([{ cause: 'clatter', kin: 1 }]);
    expect(near.monster?.alert).toBeDefined();
    expect(far.monster?.alert).toBeUndefined();
  });
});

describe('secrecy', () => {
  it('moving or swapping unfound traps changes nothing until one is found or sprung', () => {
    const floor = ['#'.repeat(60), `#@@@${'.'.repeat(55)}#`, `#${'.'.repeat(58)}#`, '#'.repeat(60)];
    const make = (traps: [number, number, string][]) => {
      const { state } = setup(floor, 3, 4);
      spawnMonster(state, 'monster.pit_badger', 'd1', { x: 54, y: 2 });
      for (const [x, y, def] of traps) hide(state, x, y, def);
      return state;
    };
    const a = make([[57, 1, DART], [50, 2, SNARE]]);
    const b = make([[52, 1, SNARE], [57, 2, DART]]);
    const view = (state: RunState, events: SimEvent[]) =>
      JSON.stringify([events, snapshot(state), state.party.map((id) => state.entities[id]?.ai?.memory.intent), getMemory(state, 'd1').features]);
    let turns = 0;
    for (; turns < 300; turns++) {
      const left = step(a, []);
      const right = step(b, []);
      if ([...left, ...right].some((e) => e.type === 'trapFound' || e.type === 'trapSprung')) break;
      expect(view(a, left)).toBe(view(b, right));
    }
    expect(turns).toBeGreaterThan(15);
  });
});

describe('placement weights and figures', () => {
  it('keeps clear of a sealed gate', () => {
    const state = createRun({ party: PARTY, depth: 4, traps: true }, 3);
    const plan = planFloor(state, 'd2');
    const gate = trapCandidates(plan)[40]?.pos as { x: number; y: number };
    const near = (p: { x: number; y: number }) => Math.max(Math.abs(p.x - gate.x), Math.abs(p.y - gate.y)) <= TRAP_CLEARANCE;
    const gated = trapCandidates({ ...plan, section: { ...(plan.section as NonNullable<typeof plan.section>), gate } });
    expect(gated.length).toBeGreaterThan(0);
    expect(gated.filter((c) => near(c.pos))).toEqual([]);
  });

  it('favours corridors and the approach to a cache', () => {
    const { state } = setup(['############', '#...########', '#.@.......C#', '#...########', '############'].map((r) => r.replace('C', '.')));
    const terrain = Grid.wrap(getFloor(state, 'd1').terrain);
    const cache = { def: 'x', pos: { x: 10, y: 2 }, feature: { kind: 'cache', room: { x: 10, y: 2, w: 1, h: 1 } } };
    const weights = new Map(trapCandidates({ terrain, features: [cache] } as never).map((c) => [`${c.pos.x},${c.pos.y}`, c.weight]));
    expect([weights.get('1,1'), weights.get('5,2'), weights.get('8,2')]).toEqual([1, 3, 6]);
  });

  it('raises a dart slit’s share from 10% to 15% at Danger 12', () => {
    const effect = TRAPS.get(DART).effect as Extract<ReturnType<typeof TRAPS.get>['effect'], { kind: 'damage' }>;
    expect([2, 7, 12, 30].map((danger) => trapDamagePercent(effect, danger))).toEqual([10, 12.5, 15, 15]);
  });
});

describe('a run saved before traps', () => {
  it('builds its later floors without them', () => {
    const state = createRun({ party: PARTY, depth: 4 }, 3);
    const saved = JSON.parse(serialize(state)) as { version: number };
    saved.version = 69;
    const loaded = deserialize(JSON.stringify(saved));
    expect(loaded.version).toBe(STATE_VERSION);
    for (const floorId of ['d2', 'd3', 'd4']) {
      expect(planFloor(loaded, floorId).traps).toBeUndefined();
      ensureFloor(loaded, floorId);
      expect(getFloor(loaded, floorId).traps).toBeUndefined();
    }
  });
});

describe('the disarm hand-off under the wide default formation', () => {
  const HALL = ['#'.repeat(50), `#@@${'.'.repeat(44)}>.#`, '#'.repeat(50)];

  it.each([
    ['near enough to get there', 8, 'best'],
    ['too far to get there', 32, 'blocked'],
  ])('a disarmer %s', (_, apart, who) => {
    const { state, party } = setup(HALL, 2);
    const best = bestDisarmer(state, party);
    const blocked = party.find((m) => m !== best) as AiActor;
    [best.pos, blocked.pos] = [{ x: 44 - apart, y: 1 }, { x: 44, y: 1 }];
    seeFloor(state);
    know(state, 45, 1);
    const start = state.turn;
    const events = run(state, 80, () => !armed(state, 45, 1));
    expect([...of(events, 'trapDisarmed'), ...of(events, 'trapSprung')].map((e) => e.actor)).toEqual([who === 'best' ? best.id : blocked.id]);
    expect(state.turn - start).toBeLessThanOrEqual(26);
    expect(of(events, 'stuck')).toEqual([]);
    expect(of(events, 'turnedBack')).toEqual([]);
  });
});
