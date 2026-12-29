/**
 * The Rime Larders in play (ETH-415): the pull, the Hanging side holding still, the Provisioner taking what is
 * owed, the other Larderkin and the generated floors. Hand-built maps, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, MONSTERS, STRATA } from '../../src/content';
import { applyStatus, checkInvariants, createRun, ensureFloor, getEntity, getFloor, moveEntity, spawnMonster, statValue, step, strike } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent, SimEventBody } from '../../src/sim';
import { pickTarget, candidatesOf } from '../../src/sim/abilities/candidates';
import { runCast } from '../../src/sim/abilities/cast';
import { runEffect } from '../../src/sim/stats/effects';
import { Terrain } from '../../src/sim/state';
import { Grid } from '../../src/core';
import { COMBAT_LOG_TEXT } from '../../src/ui/shell/logText/combat';
import { STATS_LOG_TEXT } from '../../src/ui/shell/logText/stats';
import { logLines } from '../../src/ui/shell/text';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const OREN = { name: 'Oren', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['################', '#..............#', '#..............#', '#@.............#', '#..............#', '#..............#', '################'];

function still(actor: ActorEntity): void {
  if (actor.ai === undefined) return;
  actor.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
  delete actor.ai.tactics;
}

/** A room with one adventurer who only waits. */
function setup(floorText: string[] = ROOM, party = [HERO]): { state: RunState; hero: ActorEntity; members: ActorEntity[] } {
  const state = createRun({ party, floorText, depth: 1 }, 1);
  const members = state.party.map((id) => getEntity(state, id) as ActorEntity);
  members.forEach(still);
  return { state, hero: members[0] as ActorEntity, members };
}

const spawn = (state: RunState, def: string, x: number, y: number): ActorEntity => spawnMonster(state, def, 'd1', { x, y }) as ActorEntity;
const at = (e: ActorEntity) => [e.pos.x, e.pos.y];
const statusIds = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);
const full = (state: RunState, e: ActorEntity) => statValue(state, e, 'hp');

/** Steps the run, keeping `mend` at full HP so a long fight goes on. A monster first acts on the third step. */
function run(state: RunState, steps: number, ...mend: ActorEntity[]): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps && !state.domains.run.end; i++) {
    for (const m of mend) m.actor.hp = full(state, m);
    all.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return all;
}

const used = (events: SimEvent[], who: ActorEntity, ability: string) =>
  events.flatMap((e) => (e.type === 'abilityUsed' && e.actor === who.id && e.ability === ability ? [e] : []));
const wording = (part: unknown): string => (typeof part === 'string' ? part : ((part as { label?: string }).label ?? ''));

/** Drags `target` 3 tiles toward `puller`, as Meat-hook does. */
function drag(state: RunState, puller: ActorEntity, target: ActorEntity): Extract<SimEvent, { type: 'pulled' }> | undefined {
  const events: SimEvent[] = [];
  const emit = (body: SimEventBody) => events.push({ ...body, turn: state.turn } as SimEvent);
  runEffect({ state, emit, self: puller.id, other: target.id, source: 'ability.m_meat_hook', potency: 1 }, { kind: 'pull', tiles: 3, to: 'other' });
  expect(checkInvariants(state)).toEqual([]);
  return events.find((e) => e.type === 'pulled') as Extract<SimEvent, { type: 'pulled' }> | undefined;
}

describe('the pull', () => {
  function pair(floorText: string[], hx: number, hy: number, mx: number, my: number) {
    const { state, hero, members } = setup(floorText, [HERO, OREN]);
    moveEntity(state, (members[1] as ActorEntity).id, 'd1', { x: 1, y: 1 });
    moveEntity(state, hero.id, 'd1', { x: hx, y: hy });
    return { state, hero, other: members[1] as ActorEntity, hook: spawn(state, 'monster.hookhand', mx, my) };
  }

  it('drags up to 3 tiles toward the puller and stops beside them', () => {
    const far = pair(ROOM, 2, 3, 9, 3);
    expect(drag(far.state, far.hook, far.hero)).toMatchObject({ tiles: 3, from: { x: 2, y: 3 }, to: { x: 5, y: 3 }, by: far.hook.id });
    const near = pair(ROOM, 6, 3, 8, 3);
    expect(drag(near.state, near.hook, near.hero)?.tiles).toBe(1);
    expect(at(near.hero)).toEqual([7, 3]);
  });

  it('aims again at every step, so it never runs past the puller', () => {
    const { state, hero, hook } = pair(ROOM, 2, 1, 7, 3);
    drag(state, hook, hero);
    expect(at(hero)).toEqual([5, 3]);
  });

  it('stops at a wall around a corner, a closed door, and a doorway taken diagonally', () => {
    const corner = pair(['########', '#@..#..#', '#...#..#', '#......#', '########'], 3, 1, 5, 2);
    expect(drag(corner.state, corner.hook, corner.hero)?.tiles).toBe(0);
    expect(at(corner.hero)).toEqual([3, 1]);

    const shut = pair(['#########', '#@..#...#', '#...+...#', '#...#...#', '#########'], 3, 2, 6, 2);
    expect(drag(shut.state, shut.hook, shut.hero)?.tiles).toBe(0);

    // An open door: straight through it, never diagonally into or out of it.
    const open = ['#########', '#@..#...#', "#...'...#", '#...#...#', '#########'];
    const straight = pair(open, 2, 2, 7, 2);
    expect(drag(straight.state, straight.hook, straight.hero)?.tiles).toBe(3);
    const slanted = pair(open, 3, 1, 6, 3);
    expect(drag(slanted.state, slanted.hook, slanted.hero)?.tiles).toBe(0);
  });

  it('never moves onto or past an ally', () => {
    const { state, hero, other, hook } = pair(ROOM, 2, 3, 9, 3);
    moveEntity(state, other.id, 'd1', { x: 4, y: 3 });
    expect(drag(state, hook, hero)?.tiles).toBe(1);
    expect(at(hero)).toEqual([3, 3]);
    expect(at(other)).toEqual([4, 3]);
  });

  it('can drag onto stairs and across a vent, which scorches', () => {
    const stairs = pair(['##########', '#@.......#', '#...>....#', '#........#', '##########'], 3, 2, 8, 2);
    const floor = stairs.hero.floor;
    drag(stairs.state, stairs.hook, stairs.hero);
    expect(at(stairs.hero)).toEqual([6, 2]);
    expect(stairs.hero.floor).toBe(floor);

    const vent = pair(ROOM, 2, 3, 9, 3);
    Grid.wrap(getFloor(vent.state, 'd1').terrain).set(3, 3, Terrain.FireVent);
    drag(vent.state, vent.hook, vent.hero);
    expect(at(vent.hero)).toEqual([5, 3]);
    expect(statusIds(vent.hero)).toContain('status.burning');
  });

  it('wakes a foe it drags, when the pull is all the ability does', () => {
    const { state, hero } = setup();
    const hound = spawn(state, 'monster.curing_hound', 7, 3);
    const hook = ABILITIES.get('ability.m_meat_hook');
    runCast(state, hero, { ...hook, effects: [{ effect: { kind: 'pull', tiles: 3, to: 'other' } }] }, hound, () => undefined);
    expect(at(hound)).toEqual([4, 3]);
    expect(hound.monster?.alert).toMatchObject({ pos: { x: hero.pos.x, y: hero.pos.y } });
  });

  it('leaves a rooted member where they are', () => {
    const { state, hero, hook } = pair(ROOM, 2, 3, 7, 3);
    applyStatus(state, hero, 'status.rooted', 3, () => undefined);
    expect(drag(state, hook, hero)).toBeUndefined();
    expect(at(hero)).toEqual([2, 3]);
  });

  it('says who dragged whom', () => {
    const { state, hero, hook } = pair(ROOM, 2, 3, 7, 3);
    const event = drag(state, hook, hero) as Extract<SimEvent, { type: 'pulled' }>;
    const text = [COMBAT_LOG_TEXT.pulled.text(event, (id) => (id === hero.id ? 'Mira' : '?'))].flat().map(wording).join('');
    expect(text).toBe('Mira is dragged 3 tiles toward the hookhand.');
    const held = [COMBAT_LOG_TEXT.pulled.text({ ...event, tiles: 0 }, (id) => (id === hero.id ? 'Mira' : '?'))].flat().map(wording).join('');
    expect(held).toBe('The hookhand can’t pull Mira.');
  });

  it('hides an unseen Hookhand pulling a Snuffed hero, including its elite name and Codex link (ETH-441)', () => {
    const { state, hero, other, hook } = pair(ROOM, 2, 3, 7, 3);
    if (hook.monster === undefined) throw new Error('Expected Hookhand monster state');
    hook.monster = { ...hook.monster, overlay: { name: 'Vell the Unbowed', title: 'the Hooked' } };
    applyStatus(state, hero, 'status.snuffed', 5, () => undefined);
    applyStatus(state, other, 'status.snuffed', 5, () => undefined);
    const event = drag(state, hook, hero) as Extract<SimEvent, { type: 'pulled' }>;
    expect(event.byDef).toBeUndefined();
    expect(event.visible).toBeUndefined();
    expect(event.names?.[hook.id]).toBeUndefined();
    const rendered = logLines([{ seq: 1, event }], (id) => (id === hero.id ? 'Mira' : 'Unknown'));
    expect(rendered).toHaveLength(1);
    expect(rendered[0]?.text).toBe('Mira is dragged 3 tiles toward something in the dark.');
    expect(rendered[0]?.parts.filter((p) => typeof p !== 'string' && 'ref' in p)).toEqual([]);
    expect(JSON.stringify(rendered[0])).not.toMatch(/hookhand|Vell|Unbowed|Hooked/i);

    const blocked = pair(['#########', '#@..#...#', '#...+...#', '#...#...#', '#########'], 3, 2, 6, 2);
    applyStatus(blocked.state, blocked.hero, 'status.snuffed', 5, () => undefined);
    applyStatus(blocked.state, blocked.other, 'status.snuffed', 5, () => undefined);
    const zeroEvent = drag(blocked.state, blocked.hook, blocked.hero) as Extract<SimEvent, { type: 'pulled' }>;
    expect(zeroEvent.tiles).toBe(0);
    expect(zeroEvent.byDef).toBeUndefined();
    const zeroRendered = logLines([{ seq: 2, event: zeroEvent }], (id) => (id === blocked.hero.id ? 'Mira' : 'Unknown'));
    expect(zeroRendered[0]?.text).toBe('Something in the dark can’t pull Mira.');
    expect(zeroRendered[0]?.parts.filter((p) => typeof p !== 'string' && 'ref' in p)).toEqual([]);
  });

  it('marks pulls between out-of-sight non-party actors as hidden so they do not log (ETH-441)', () => {
    const wall = [
      '################',
      '#@.#...........#',
      '#..#...........#',
      '#..#...........#',
      '################',
    ];
    const { state, hero } = setup(wall, [HERO]);
    const puller = spawn(state, 'monster.hookhand', 12, 2);
    if (puller.monster === undefined) throw new Error('Expected puller monster state');
    puller.monster = { ...puller.monster, overlay: { name: 'Vell' } };
    const victim = spawn(state, 'monster.gloam_rat', 7, 2);
    if (victim.monster === undefined) throw new Error('Expected victim monster state');
    victim.monster = { ...victim.monster, overlay: { name: 'Squeak' } };
    const event = drag(state, puller, victim) as Extract<SimEvent, { type: 'pulled' }>;
    expect(event.visible).toBe(false);
    expect(event.byDef).toBeUndefined();
    expect(event.names).toBeUndefined();
    expect(logLines([{ seq: 1, event }], (id) => (id === hero.id ? 'Mira' : '?'))).toEqual([]);
  });
});

describe('the Hookhand', () => {
  it('hooks the farthest member in sight, past the one beside it, and leaves them Hobbled', () => {
    const { state, members } = setup(ROOM, [HERO, OREN]);
    const [front, back] = members as [ActorEntity, ActorEntity];
    moveEntity(state, front.id, 'd1', { x: 7, y: 3 });
    moveEntity(state, back.id, 'd1', { x: 3, y: 3 });
    const hook = spawn(state, 'monster.hookhand', 8, 3);
    const events = run(state, 3, front, back);
    expect(used(events, hook, 'ability.m_meat_hook')).toHaveLength(1);
    expect(events.find((e) => e.type === 'pulled')).toMatchObject({ actor: back.id, tiles: 3 });
    expect(at(back)).toEqual([6, 3]);
    expect(events.flatMap((e) => (e.type === 'statusApplied' && e.status === 'status.hobbled' ? [e.actor] : []))).toEqual([back.id]);
    expect(hook.actor.mp).toBe(4);
  });

  it('takes the farthest of two in reach, and none beyond 5 tiles', () => {
    const { state, members } = setup(ROOM, [HERO, OREN]);
    const [near, far] = members as [ActorEntity, ActorEntity];
    moveEntity(state, near.id, 'd1', { x: 6, y: 1 });
    moveEntity(state, far.id, 'd1', { x: 4, y: 3 });
    const hook = spawn(state, 'monster.hookhand', 8, 3);
    const ctx = { state, actor: hook as never };
    const pick = () => pickTarget(ctx, ABILITIES.get('ability.m_meat_hook'), candidatesOf(ctx, 'control'))?.primary?.id;
    expect(pick()).toBe(far.id);
    moveEntity(state, far.id, 'd1', { x: 2, y: 3 });
    expect(pick()).toBe(near.id);
  });

  it('is never used on someone already beside it', () => {
    const { state, hero } = setup();
    moveEntity(state, hero.id, 'd1', { x: 7, y: 3 });
    const hook = spawn(state, 'monster.hookhand', 8, 3);
    expect(used(run(state, 30, hero), hook, 'ability.m_meat_hook')).toEqual([]);
  });

  it('two of them on one member never stack them onto a taken tile', () => {
    const { state, hero } = setup();
    moveEntity(state, hero.id, 'd1', { x: 5, y: 3 });
    const hooks = [spawn(state, 'monster.hookhand', 10, 2), spawn(state, 'monster.hookhand', 10, 4)];
    const events = run(state, 4, hero);
    for (const h of hooks) expect(used(events, h, 'ability.m_meat_hook')).toHaveLength(1);
    for (const h of hooks) expect(at(hero)).not.toEqual(at(h));
  });
});

describe('the Hanging side', () => {
  function hung(x: number, floorText: string[] = ROOM) {
    const { state, hero } = setup(floorText);
    return { state, hero, side: spawn(state, 'monster.hanging_side', x, 3) };
  }
  const home = (side: ActorEntity, x: number) => expect(at(side)).toEqual([x, 3]);

  it('hangs while a member it sees stands 3 tiles off', () => {
    const { state, hero, side } = hung(4);
    const events = run(state, 12, hero);
    home(side, 4);
    expect(side.ai?.memory.intent?.action).toBe('act.hold_still');
    expect(events.some((e) => e.type === 'attacked')).toBe(false);
  });

  it('comes down on a member it sees 2 tiles off', () => {
    const { state, hero, side } = hung(3);
    const events = run(state, 12, hero);
    expect(at(side)).toEqual([2, 3]);
    expect(events.some((e) => e.type === 'attacked' && e.actor === side.id)).toBe(true);
  });

  it('stays hung with a member 2 tiles off behind a wall', () => {
    const walled = ['################', '#..............#', '#..............#', '#@#............#', '#..............#', '#..............#', '################'];
    const { state, hero } = setup(walled);
    moveEntity(state, hero.id, 'd1', { x: 1, y: 3 });
    const side = spawn(state, 'monster.hanging_side', 3, 3);
    run(state, 12, hero);
    home(side, 3);
  });

  it('comes down when hurt from out of sight, and follows the blow as any brute does', () => {
    const walled = ['################', '#......#.......#', '#......#.......#', '#@.....#.......#', '#......#.......#', '#..............#', '################'];
    const { state, hero } = setup(walled);
    const side = spawnMonster(state, 'monster.hanging_side', 'd1', { x: 10, y: 3 }, undefined, { groupId: 1 }) as ActorEntity;
    run(state, 6, hero);
    home(side, 10);
    const events: SimEvent[] = [];
    // A shot from the far side of the wall.
    strike(state, hero, side, (e) => events.push({ ...e, turn: state.turn } as SimEvent), { ranged: true, accuracyPenalty: -20 });
    expect(side.actor.hp).toBeLessThan(full(state, side));
    const after = run(state, 6, hero);
    expect(after.some((e) => e.type === 'moved' && e.actor === side.id)).toBe(true);
    expect(at(side)).not.toEqual([10, 3]);
  });

  it('hangs again, where it is, once healed to full with nobody close', () => {
    const { state, hero, side } = hung(9);
    side.actor.hp = full(state, side) - 1;
    run(state, 6, hero);
    expect(at(side)).not.toEqual([9, 3]);
    const where = at(side);
    side.actor.hp = full(state, side);
    run(state, 6, hero);
    expect(at(side)).toEqual(where);
  });

  it('keeps hanging when its group is alerted', () => {
    const { state, hero } = setup();
    const side = spawnMonster(state, 'monster.hanging_side', 'd1', { x: 8, y: 3 }, undefined, { groupId: 1 }) as ActorEntity;
    (side.monster as { alert?: unknown }).alert = { pos: { x: 2, y: 2 }, untilTurn: state.turn + 50 };
    run(state, 12, hero);
    home(side, 8);
  });

  it('sleeps when it starts asleep, and hangs once woken unhurt', () => {
    const { state, hero } = setup();
    const side = spawnMonster(state, 'monster.hanging_side', 'd1', { x: 10, y: 3 }, undefined, { asleep: true }) as ActorEntity;
    run(state, 6, hero);
    home(side, 10);
    delete (side.monster as { asleep?: true }).asleep;
    side.ai?.rules.shift();
    run(state, 6, hero);
    home(side, 10);
  });

  // Visible, hostile and standing still: nothing the party does may wait on it forever.
  const CORRIDOR = ['#############', '#@..........#', '######.######', '#####...#####', '######>######', '#############'];
  const BLOCKED = ['##############', '#@@..........#', '##############'];
  const stances = [undefined, 'tactic.cautious', 'tactic.reckless', 'tactic.delve', 'tactic.plunder', 'tactic.fall_back'];
  const formations = [undefined, 'tactic.stick_together', 'tactic.loose', 'tactic.spread_out', 'tactic.rally'];

  it.each(stances.flatMap((s) => formations.map((f) => [s ?? 'no stance', f ?? 'no formation', s, f] as const)))(
    'is passed or brought down in a dead-end corridor (%s, %s)',
    (_s, _f, stance, formation) => {
      const state = createRun(
        { party: [HERO, OREN], floorText: BLOCKED, depth: 2, monsters: false, contracts: [], tactics: { ...(stance === undefined ? {} : { stance }), ...(formation === undefined ? {} : { formation }) } },
        3,
      );
      // It hangs between the party and the only ground left to see.
      const side = spawn(state, 'monster.hanging_side', 7, 1);
      const members = state.party.map((id) => getEntity(state, id) as ActorEntity);
      let turns = 0;
      while (turns < 200 && state.entities[side.id] !== undefined && !state.domains.run.end) {
        for (const m of members) if (m.actor.hp > 0) m.actor.hp = full(state, m);
        step(state, []);
        turns++;
      }
      expect(state.entities[side.id] === undefined || state.domains.run.end !== undefined, `still hanging after ${turns} steps`).toBe(true);
    },
  );

  it('does not stop the party taking the stairs past it', () => {
    const state = createRun({ party: [HERO], floorText: CORRIDOR, depth: 2, monsters: false, contracts: [] }, 3);
    spawn(state, 'monster.hanging_side', 11, 1);
    const hero = getEntity(state, state.party[0] as number) as ActorEntity;
    run(state, 120, hero);
    expect(hero.floor).not.toBe('d1');
  });
});

describe('the Provisioner takes what is owed', () => {
  function arena() {
    const { state, hero } = setup();
    moveEntity(state, hero.id, 'd1', { x: 2, y: 3 });
    const boss = spawn(state, 'monster.provisioner', 3, 3);
    boss.actor.hp = 40;
    return { state, hero, boss };
  }
  /** One blow that all but always lands (`hit`) or never does. */
  function blow(state: RunState, boss: ActorEntity, hero: ActorEntity, hit = true): SimEvent[] {
    const events: SimEvent[] = [];
    hero.actor.hp = full(state, hero);
    for (let i = 0; i < 40; i++) {
      const before = events.length;
      strike(state, boss, hero, (e) => events.push({ ...e, turn: state.turn } as SimEvent), { accuracyPenalty: hit ? -40 : 40 });
      if (events.slice(before).some((e) => e.type === (hit ? 'attacked' : 'missed'))) return events;
      events.length = 0;
    }
    throw new Error('no such blow');
  }
  const chill = (state: RunState, hero: ActorEntity) => applyStatus(state, hero, 'status.chilled', 4, () => undefined);

  it('heals 6 from a blow on a Chilled adventurer, and says so', () => {
    const { state, hero, boss } = arena();
    chill(state, hero);
    const events = blow(state, boss, hero);
    expect(boss.actor.hp).toBe(46);
    const healed = events.find((e) => e.type === 'healed') as Extract<SimEvent, { type: 'healed' }>;
    const text = [STATS_LOG_TEXT.healed.text(healed, (id) => (id === hero.id ? 'Mira' : `#${id}`))].flat().map(wording).join('');
    expect(text).toBe('The Provisioner takes what is owed from Mira.');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('gets nothing from one who isn’t Chilled, from a miss, or once the chill is cleansed', () => {
    const { state, hero, boss } = arena();
    blow(state, boss, hero);
    chill(state, hero);
    blow(state, boss, hero, false);
    runEffect({ state, emit: () => undefined, self: hero.id, source: 'test', potency: 1 }, { kind: 'removeStatus', which: 'harmful' });
    blow(state, boss, hero);
    expect(boss.actor.hp).toBe(40);
  });

  it('gets nothing from a blow a ward takes whole', () => {
    const { state, hero, boss } = arena();
    chill(state, hero);
    runEffect({ state, emit: () => undefined, self: hero.id, source: 'test', potency: 1 }, { kind: 'ward', amount: 99, turns: 8 });
    blow(state, boss, hero);
    expect(boss.actor.hp).toBe(40);
  });

  it('says nothing is taken when the heal lands on someone other than the trigger’s holder', () => {
    const { state, hero } = setup();
    const boss = spawn(state, 'monster.provisioner', 3, 3);
    hero.actor.hp = 1;
    const events: SimEvent[] = [];
    const emit = (body: SimEventBody) => events.push({ ...body, turn: state.turn } as SimEvent);
    runEffect({ state, emit, self: boss.id, other: hero.id, source: 'x', potency: 1, owedBy: hero.id }, { kind: 'heal', amount: 3, to: 'other' });
    const healed = events.find((e) => e.type === 'healed');
    expect(healed).toMatchObject({ actor: hero.id, amount: 3 });
    expect(healed).not.toHaveProperty('collected');
  });

  it('never heals past full, and is paid by the blow that drops them', () => {
    const { state, hero, boss } = arena();
    chill(state, hero);
    boss.actor.hp = full(state, boss);
    expect(blow(state, boss, hero).some((e) => e.type === 'healed')).toBe(false);
    boss.actor.hp = 40;
    hero.actor.hp = 1;
    for (let i = 0; i < 40 && hero.actor.hp > 0; i++) strike(state, boss, hero, () => undefined, { accuracyPenalty: -40 });
    expect(hero.actor.hp).toBeLessThanOrEqual(0);
    expect(boss.actor.hp).toBe(46);
  });
});

describe('the Curing hound and the Brinewife', () => {
  it('the hound’s bite leaves its target Chilled', () => {
    const { state, hero } = setup();
    const hound = spawn(state, 'monster.curing_hound', 2, 3);
    const events = run(state, 20, hero);
    expect(events.some((e) => e.type === 'statusApplied' && e.actor === hero.id && e.status === 'status.chilled')).toBe(true);
    expect(state.entities[hound.id]).toBeDefined();
  });

  it('she mends before she chills', () => {
    const { state, hero } = setup();
    const hand = spawn(state, 'monster.hookhand', 8, 2);
    const wife = spawn(state, 'monster.brinewife', 6, 3);
    hand.actor.hp = 10;
    const events = run(state, 12, hero);
    const cast = events.flatMap((e) => (e.type === 'abilityUsed' && e.actor === wife.id ? [e.ability] : []));
    expect(cast[0]).toBe('ability.m_brine_mend');
    expect(events.find((e) => e.type === 'healed' && e.actor === hand.id)).toMatchObject({ amount: 8 });
  });

  it('she chills the nearest, and runs dry', () => {
    const { state, hero } = setup();
    const wife = spawn(state, 'monster.brinewife', 5, 3);
    const events = run(state, 300, hero);
    expect(used(events, wife, 'ability.m_cold_brine')).toHaveLength(5);
    expect(wife.actor.mp).toBe(0);
    expect(events.find((e) => e.type === 'statusApplied' && e.status === 'status.chilled')).toMatchObject({ actor: hero.id });
    expect(ABILITIES.get('ability.m_cold_brine').effects[0]?.effect).toMatchObject({ status: 'status.chilled', turns: 4 });
  });
});

describe('the generated floors', () => {
  const LARDERS = STRATA.get('stratum.rime_larders');
  const config = { party: [HERO], dungeonId: 'dungeon.underfold', forks: { 'stratum.ash_kilns': LARDERS.id }, forkRoute: 'alternate' as const };
  const larderkin = (state: RunState, floor: string) =>
    Object.values(state.entities).filter((e) => e.floor === floor && MONSTERS.has(e.def) && MONSTERS.get(e.def).family === 'family.larderkin');

  it('put the Provisioner and his guard on the last Larder floor, and no Larderkin elsewhere', () => {
    for (const seed of [1, 2, 3, 4]) {
      const state = createRun(config, seed);
      for (const id of Object.keys(state.dungeon.nodes)) ensureFloor(state, id);
      const branch = Object.keys(state.dungeon.nodes).filter((id) => larderkin(state, id).length > 0);
      const bossFloors = branch.filter((id) => larderkin(state, id).some((e) => e.def === 'monster.provisioner'));
      expect(bossFloors, `seed ${seed}`).toHaveLength(1);
      const defs = larderkin(state, bossFloors[0] as string).map((e) => e.def);
      expect(defs.filter((d) => d === 'monster.provisioner')).toHaveLength(1);
      expect(defs.filter((d) => d === 'monster.hookhand').length).toBeGreaterThanOrEqual(2);
      expect(defs).toContain('monster.brinewife');
      expect(branch.every((id) => id.endsWith('b')), branch.join()).toBe(true);
    }
  });
});
