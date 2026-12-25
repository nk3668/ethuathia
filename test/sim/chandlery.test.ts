/**
 * The Chandlery in play (ETH-414): the Tallowman's burning tallow and the two engine additions, The Last
 * Chandler burning down, the Snuffer and the Dipper, and the generated floors. Hand-built maps, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { MONSTERS, STRATA } from '../../src/content';
import {
  applyStatus,
  checkInvariants,
  createGroundZone,
  createRun,
  deathPredicate,
  deserialize,
  ensureFloor,
  getEntity,
  killActor,
  moveEntity,
  serialize,
  spawnMonster,
  stateHash,
  statValue,
  step,
  surgeFloor,
} from '../../src/sim';
import type { ActorEntity, RunState, SimEvent, SimEventBody } from '../../src/sim';
import { STATS_LOG_TEXT } from '../../src/ui/shell/logText/stats';
import { RUN_DOMAIN_LOG_TEXT } from '../../src/ui/shell/logText/run';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const OTHER = { name: 'Oren', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['################', '#..............#', '#..............#', '#@.............#', '#..............#', '#..............#', '################'];
const TALLOW = 'Burning tallow';

/** A room with one adventurer who only waits, unless `active`. */
function setup(active = false, floorText: string[] = ROOM): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], floorText, depth: 1 }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  if (!active) still(hero);
  return { state, hero };
}

function still(actor: ActorEntity): void {
  if (actor.ai === undefined) return;
  actor.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
  delete actor.ai.tactics;
}

const spawn = (state: RunState, def: string, x: number, y: number): ActorEntity => spawnMonster(state, def, 'd1', { x, y }) as ActorEntity;

/** Steps the run, keeping `mend` at full HP so a long fight goes on. A monster first acts on the third step. */
function run(state: RunState, steps: number, mend?: ActorEntity): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps && !state.domains.run.end; i++) {
    if (mend !== undefined) mend.actor.hp = statValue(state, mend, 'hp');
    all.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return all;
}

const wording = (part: unknown): string => (typeof part === 'string' ? part : ((part as { label?: string }).label ?? ''));
const statusIds = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);
const zones = (state: RunState) => state.domains.combat.zones ?? [];

/** Kills `victim` outright, as a blow or a bolt of `killer` would, or with no one to credit. */
function fell(state: RunState, victim: ActorEntity, killer: ActorEntity | null, extra: { ranged?: true; status?: true; cause?: string } = {}): SimEvent[] {
  const events: SimEvent[] = [];
  victim.actor.hp = 0;
  killActor(state, victim, (e) => events.push({ ...e, turn: state.turn } as SimEvent), { cause: killer?.def ?? 'combat.unknown', killer, ...extra });
  return events;
}

describe('burning tallow', () => {
  const cases: [string, (state: RunState, hero: ActorEntity, victim: ActorEntity) => SimEvent[]][] = [
    ['a blow', (s, h, v) => fell(s, v, h)],
    ['a bolt', (s, h, v) => fell(s, v, h, { ranged: true })],
    ['a status', (s, h, v) => fell(s, v, h, { status: true, cause: 'status.poisoned' })],
    ['nothing anyone did', (s, _h, v) => fell(s, v, null)],
  ];

  it.each(cases)('is left where a Tallowman falls to %s, and draws nothing', (_name, kill) => {
    const { state, hero } = setup();
    const tallowman = spawn(state, 'monster.tallowman', 2, 3);
    const rng = JSON.stringify(state.rng);
    const events = kill(state, hero, tallowman);
    expect(zones(state)).toEqual([expect.objectContaining({ name: TALLOW, radius: 1, turnsLeft: 4, affects: 'foes', faction: 'monster', pos: { x: 2, y: 3 } })]);
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['died', 'zoneCreated', 'statusApplied']));
    expect(statusIds(hero)).toContain('status.burning');
    expect(JSON.stringify(state.rng)).toBe(rng);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is left by a death to another zone', () => {
    const { state, hero } = setup();
    const tallowman = spawn(state, 'monster.tallowman', 8, 3);
    tallowman.actor.hp = 1;
    createGroundZone(
      state,
      { floor: 'd1', pos: { x: 8, y: 3 }, radius: 0, turns: 3, name: 'Trap smoke', source: 'ability.m_sow_thornseed', faction: 'party', owner: hero.id, affects: 'foes', effects: [{ kind: 'damage', amount: 5 }] },
      () => undefined,
    );
    expect(state.entities[tallowman.id]).toBeUndefined();
    expect(zones(state).map((z) => z.name).sort()).toEqual([TALLOW, 'Trap smoke']);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('leaves every kill of one pulse its killer when the first to fall leaves ground of its own', () => {
    const { state, hero } = setup();
    const victims = [spawn(state, 'monster.tallowman', 8, 3), spawn(state, 'monster.tallowman', 9, 3), spawn(state, 'monster.taper', 8, 4)];
    for (const v of victims) v.actor.hp = 1;
    const events: SimEvent[] = [];
    createGroundZone(
      state,
      { floor: 'd1', pos: { x: 8, y: 3 }, radius: 1, turns: 3, name: 'Thornseed patch', source: 'ability.m_sow_thornseed', faction: 'party', owner: hero.id, affects: 'foes', effects: [{ kind: 'damage', amount: 5 }] },
      (e) => events.push({ ...e, turn: state.turn } as SimEvent),
    );
    expect(events.filter((e) => e.type === 'killed').map((e) => e.type === 'killed' && e.killer)).toEqual([hero.id, hero.id, hero.id]);
    expect(events.filter((e) => e.type === 'died')).toHaveLength(3);
    expect(zones(state).filter((z) => z.name === TALLOW)).toHaveLength(2);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('never burns other monsters', () => {
    const { state, hero } = setup();
    const near = spawn(state, 'monster.taper', 9, 3);
    fell(state, spawn(state, 'monster.tallowman', 8, 3), hero);
    expect(statusIds(near)).toEqual([]);
  });

  const places: [string, string[]][] = [
    ['in a doorway', ['#######', '#..#..#', '#@.\'..#', '#..#..#', '#######']],
    ['beside a wall', ['#######', '#.....#', '#@.#..#', '#.....#', '#######']],
    ['on stairs', ['#######', '#.....#', '#@.>..#', '#.....#', '#######']],
  ];

  it.each(places)('is left %s', (_name, floorText) => {
    const { state, hero } = setup(false, floorText);
    const x = 3;
    const spot = floorText[2]?.[x] === '#' ? { x: 2, y: 1 } : { x, y: 2 };
    fell(state, spawn(state, 'monster.tallowman', spot.x, spot.y), hero);
    expect(zones(state)).toEqual([expect.objectContaining({ name: TALLOW, pos: spot })]);
    run(state, 3);
  });

  it('burns for 2 HP a turn and goes out after its 4 turns', () => {
    const { state, hero } = setup();
    // No killer: a level-up from the kill would change their HP.
    fell(state, spawn(state, 'monster.tallowman', 2, 3), null);
    const lost: number[] = [];
    let expired: number | undefined;
    for (let turn = 1; turn <= 8; turn++) {
      const before = hero.actor.hp;
      if (run(state, 1).some((e) => e.type === 'zoneExpired' && e.name === TALLOW)) expired = turn;
      lost.push(before - hero.actor.hp);
    }
    expect(lost).toEqual([2, 2, 2, 2, 0, 0, 0, 0]);
    expect(expired).toBe(4);
    expect(zones(state)).toEqual([]);
  });

  it('applies once to a member under two puddles', () => {
    const { state, hero } = setup();
    fell(state, spawn(state, 'monster.tallowman', 2, 2), null);
    const second = fell(state, spawn(state, 'monster.tallowman', 2, 4), null);
    expect(zones(state)).toHaveLength(2);
    expect(second.filter((e) => e.type === 'statusApplied')).toHaveLength(1);
    const events = run(state, 1);
    expect(events.filter((e) => e.type === 'statusApplied' && e.actor === hero.id && e.status === 'status.burning').length).toBeLessThanOrEqual(1);
    expect(statusIds(hero).filter((s) => s === 'status.burning')).toHaveLength(1);
  });

  it('is what killed a member who burns to death in it, with nobody to hunt', () => {
    const state = createRun({ party: [HERO, OTHER], floorText: ROOM, depth: 1 }, 1);
    const [hero, mate] = state.party.map((id) => getEntity(state, id) as ActorEntity) as [ActorEntity, ActorEntity];
    still(hero);
    still(mate);
    moveEntity(state, mate.id, 'd1', { x: 12, y: 5 });
    hero.actor.hp = 2;
    // No killer: a level-up from the kill would heal them.
    fell(state, spawn(state, 'monster.tallowman', hero.pos.x + 1, hero.pos.y), null);
    expect(mate.actor.hp).toBeGreaterThan(0);
    const saved = deserialize(serialize(state));
    expect(stateHash(saved)).toBe(stateHash(state));
    const events = run(state, 5);
    expect(run(saved, 5)).toEqual(events);
    const fallen = events.find((e) => e.type === 'fell' && e.actor === hero.id);
    expect(fallen).toBeDefined();
    if (fallen?.type !== 'fell') return;
    expect(fallen.killer).toEqual({ kind: 'other', id: null, def: 'monster.tallowman', name: TALLOW });
    expect(deathPredicate(fallen.killer)).toBe('was killed by burning tallow');
    expect([RUN_DOMAIN_LOG_TEXT.fell.text(fallen, () => 'x')].flat().map(wording).join('')).toBe('Mira is killed by burning tallow on floor 1.');
    expect(events.some((e) => e.type === 'killed' && e.victim === hero.id)).toBe(false);
  });

  it('is named for itself when it hurts directly too', () => {
    const { state, hero } = setup();
    // The first pulse, as it is placed, leaves them 1 HP; the next one kills.
    hero.actor.hp = 6;
    createGroundZone(
      state,
      { floor: 'd1', pos: hero.pos, radius: 0, turns: 3, name: TALLOW, source: 'monster.tallowman', faction: 'monster', owner: 999, affects: 'foes', effects: [{ kind: 'damage', amount: 5 }] },
      () => undefined,
    );
    const fallen = run(state, 2).find((e) => e.type === 'fell');
    expect(fallen?.type === 'fell' && deathPredicate(fallen.killer)).toBe('was killed by burning tallow');
  });

  it('is stepped out of by a member who is free to move', () => {
    const { state, hero } = setup(true);
    fell(state, spawn(state, 'monster.tallowman', 2, 3), null);
    const events = run(state, 2);
    expect(events.some((e) => e.type === 'ruleFired' && e.action === 'act.leave_zone')).toBe(true);
    expect(Math.max(Math.abs(hero.pos.x - 2), Math.abs(hero.pos.y - 3))).toBeGreaterThan(1);
  });
});

describe('The Last Chandler burns down', () => {
  // As the log panel names things: it knows the party, and nothing else.
  const partyOnly = (id: number) => `#${id}`;
  const read = (e: Extract<SimEvent, { type: 'statusApplied' }>) => [STATS_LOG_TEXT.statusApplied.text(e, partyOnly)].flat().map(wording).join('');
  const lines = (events: SimEvent[], boss: ActorEntity) =>
    events.flatMap((e) => (e.type === 'statusApplied' && e.actor === boss.id && e.status === 'status.guttering' && e.visible !== false ? [read(e)] : []));

  it('names a holder that isn’t unique in the middle of a sentence', () => {
    const e = { type: 'statusApplied', turn: 1, actor: 7, status: 'status.guttering', turns: 2, potency: 1, mode: 'new', actorDef: 'monster.taper' } as const;
    expect(read(e)).toBe('The wax runs off the taper, and the flame climbs.');
  });

  it('names no holder out of the party’s sight, whatever lands on it', () => {
    const { state } = setup(false, ['##########', '#@..#....#', '#...#....#', '##########']);
    const hidden = spawn(state, 'monster.last_chandler', 7, 1);
    const events: SimEvent[] = [];
    const emit = (body: SimEventBody) => events.push({ ...body, turn: 0 } as SimEvent);
    applyStatus(state, hidden, 'status.guttering', 2, emit);
    applyStatus(state, hidden, 'status.burning', 2, emit);
    const applied = events.filter((e) => e.type === 'statusApplied');
    expect(applied).toHaveLength(2);
    for (const e of applied) {
      expect(e).not.toHaveProperty('actorDef');
      expect(e).not.toHaveProperty('names');
    }
  });

  function arena(): { state: RunState; hero: ActorEntity; boss: ActorEntity } {
    const { state, hero } = setup();
    return { state, hero, boss: spawn(state, 'monster.last_chandler', 3, 3) };
  }

  it('gutters below half HP, says so once for each crossing, and fades within two turns of being healed above', () => {
    const { state, hero, boss } = arena();
    boss.actor.hp = 22;
    run(state, 4, hero);
    expect(statusIds(boss)).not.toContain('status.guttering');

    boss.actor.hp = 21;
    const events = run(state, 8, hero);
    expect(statusIds(boss)).toContain('status.guttering');
    expect([statValue(state, boss, 'armor'), statValue(state, boss, 'damage'), statValue(state, boss, 'speed')]).toEqual([1, 7, 113]);
    expect(lines(events, boss)).toEqual(['The wax runs off The Last Chandler, and the flame climbs.']);

    boss.actor.hp = 30;
    const after = run(state, 4, hero);
    expect(statusIds(boss)).not.toContain('status.guttering');
    expect(after.some((e) => e.type === 'statusExpired' && e.actor === boss.id && e.status === 'status.guttering')).toBe(true);
    expect(statValue(state, boss, 'armor')).toBe(5);

    // The second drop is true again, so it is said again, and only once.
    boss.actor.hp = 10;
    const again = run(state, 8, hero);
    expect(statusIds(boss)).toContain('status.guttering');
    expect(lines(again, boss)).toEqual(['The wax runs off The Last Chandler, and the flame climbs.']);
  });

  it('never gutters when it dies in one blow from above half', () => {
    const { state, hero, boss } = arena();
    const events = [...fell(state, boss, hero), ...run(state, 4)];
    expect(events.some((e) => e.type === 'statusApplied' && e.status === 'status.guttering')).toBe(false);
    expect(zones(state)).toEqual([]);
  });
});

describe('the Snuffer and the Dipper', () => {
  const used = (events: SimEvent[], who: ActorEntity, ability: string) =>
    events.flatMap((e) => (e.type === 'abilityUsed' && e.actor === who.id && e.ability === ability ? [e] : []));

  it('the Snuffer pinches out the light: 5 tiles less sight', () => {
    const { state, hero } = setup();
    const sight = statValue(state, hero, 'sight');
    const snuffer = spawn(state, 'monster.snuffer', 5, 3);
    const events = run(state, 3);
    expect(used(events, snuffer, 'ability.m_pinch_wick')).toHaveLength(1);
    expect(statusIds(hero)).toContain('status.snuffed');
    expect(statValue(state, hero, 'sight')).toBe(Math.max(1, sight - 5));
  });

  it('the Dipper coats only another, and has three coats in the pot', () => {
    const { state, hero } = setup();
    const tallowman = spawn(state, 'monster.tallowman', 2, 3);
    const dipper = spawn(state, 'monster.dipper', 4, 3);
    const events: SimEvent[] = [];
    for (let i = 0; i < 300; i++) {
      tallowman.actor.hp = 18;
      if (tallowman.stats !== undefined) tallowman.stats.statuses = tallowman.stats.statuses.filter((s) => s.status !== 'status.warded');
      events.push(...run(state, 1, hero));
    }
    const casts = used(events, dipper, 'ability.m_wax_coat');
    expect(casts).toHaveLength(3);
    expect(events.some((e) => e.type === 'statusApplied' && e.actor === dipper.id && e.status === 'status.warded')).toBe(false);
    expect(dipper.actor.mp).toBe(0);
  });

  it('a Dipper with no one beside it coats nothing', () => {
    const { state } = setup();
    const dipper = spawn(state, 'monster.dipper', 4, 3);
    expect(used(run(state, 30), dipper, 'ability.m_wax_coat')).toEqual([]);
  });
});

describe('the generated floors', () => {
  const CHANDLERY = STRATA.get('stratum.chandlery');
  const config = { party: [HERO], forks: { 'stratum.middle_workings': CHANDLERY.id }, routePreference: 'alternate' as const };
  const wax = (state: RunState, floor: string) =>
    Object.values(state.entities).filter((e) => e.floor === floor && MONSTERS.has(e.def) && MONSTERS.get(e.def).family === 'family.wickfolk');

  function floorsOfRun(state: RunState): string[] {
    return Object.keys(state.dungeon.nodes).filter((id) => id.endsWith('b'));
  }

  it('puts The Last Chandler and its guard on the last Chandlery floor, and no Wickfolk on the usual route', () => {
    for (const seed of [1, 2, 3, 4]) {
      const state = createRun(config, seed);
      const branch = floorsOfRun(state);
      expect(branch.length).toBeGreaterThanOrEqual(3);
      // Both branches are built to compare them, which a run never does, so no invariant check here.
      for (const id of Object.keys(state.dungeon.nodes)) ensureFloor(state, id);
      const last = branch.at(-1) as string;
      const defs = wax(state, last).map((e) => e.def);
      expect(defs.filter((d) => d === 'monster.last_chandler'), `seed ${seed}`).toHaveLength(1);
      expect(defs.filter((d) => d === 'monster.taper').length).toBeGreaterThanOrEqual(3);
      expect(defs).toContain('monster.snuffer');
      for (const id of Object.keys(state.dungeon.nodes).filter((n) => !n.endsWith('b'))) expect(wax(state, id), id).toEqual([]);
    }
  });

  it('draws the return surge from the Chandlery on its floors', () => {
    const state = createRun({ ...config, depth: 12 }, 3);
    const branch = floorsOfRun(state);
    const floor = branch.at(-1) as string;
    ensureFloor(state, floor);
    const before = new Set(Object.values(state.entities).map((e) => e.id));
    for (let wave = 1; wave <= 6; wave++) surgeFloor(state, floor, { x: 1, y: 1 }, wave);
    const drawn = Object.values(state.entities).filter((e) => !before.has(e.id) && MONSTERS.has(e.def));
    expect(drawn.length).toBeGreaterThan(0);
    const allowed = ['family.wickfolk', 'family.vermin', 'family.tunnel_beasts'];
    for (const e of drawn) expect(allowed, e.def).toContain(MONSTERS.get(e.def).family);
    expect(drawn.some((e) => MONSTERS.get(e.def).family === 'family.wickfolk')).toBe(true);
  });
});
