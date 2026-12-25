/**
 * The Pale Orchard in play (ETH-416): hatching and what a hatched monster pays, the Dust veil, the other Duskwings,
 * the generated floors of both Underfold forks, their Lost Charts and an older save. Hand-built maps, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { CHART_BELL_LEDGER, CHART_LAST_PAGE, DUNGEON_UNDERFOLD, FEATURE_WILLOW_CURTAIN, MONSTERS, monsterLeavesCorpse, STRATA } from '../../src/content';
import {
  addEntity,
  applyStatus,
  checkInvariants,
  createRun,
  deserialize,
  ensureFloor,
  getEntity,
  getFloor,
  moveEntity,
  reduceTrackers,
  serialize,
  snapshot,
  STATE_VERSION,
  spawnMonster,
  statValue,
  step,
  strike,
} from '../../src/sim';
import type { ActorEntity, RunConfig, RunState, SimEvent, SimEventBody } from '../../src/sim';
import { castBlocker, runCast } from '../../src/sim/abilities/cast';
import { resolveAbility } from '../../src/sim/abilities/state';
import { killActor, reapDead } from '../../src/sim/combat/death';
import { floorIdAt } from '../../src/sim/floors/dungeon';
import { surgeFloor } from '../../src/sim/combat';
import { Terrain } from '../../src/sim/state';
import { ABILITIES } from '../../src/content';
import { Grid } from '../../src/core';
import { COMBAT_LOG_TEXT } from '../../src/ui/shell/logText/combat';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['################', '#..............#', '#..............#', '#@.............#', '#..............#', '#..............#', '################'];
const HATCH = ABILITIES.get('ability.m_hatch');

function still(actor: ActorEntity): void {
  if (actor.ai === undefined) return;
  actor.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
  delete actor.ai.tactics;
}

function setup(floorText: string[] = ROOM, depth = 1): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], floorText, depth }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  still(hero);
  return { state, hero };
}

const spawn = (state: RunState, def: string, x: number, y: number, groupId?: number): ActorEntity =>
  spawnMonster(state, def, 'd1', { x, y }, undefined, groupId === undefined ? undefined : { groupId }) as ActorEntity;
const statusIds = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);
const full = (state: RunState, e: ActorEntity) => statValue(state, e, 'hp');
const monsters = (state: RunState, def: string): ActorEntity[] =>
  getFloor(state, 'd1').entities.map((id) => state.entities[id]).filter((e): e is ActorEntity => e?.def === def);

function collect(state: RunState): { events: SimEvent[]; emit: (body: SimEventBody) => void } {
  const events: SimEvent[] = [];
  return { events, emit: (body) => events.push({ ...body, turn: state.turn } as SimEvent) };
}

/** Steps the run, keeping `mend` at full HP so a long fight goes on. */
function run(state: RunState, steps: number, ...mend: ActorEntity[]): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps && !state.domains.run.end; i++) {
    for (const m of mend) m.actor.hp = full(state, m);
    all.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return all;
}

const blocked = (state: RunState, nurse: ActorEntity) => castBlocker(nurse, HATCH, resolveAbility(state, nurse, HATCH), state);

/** Has `nurse` hatch now and returns the cloud and the events. */
function hatch(state: RunState, nurse: ActorEntity): { cloud: ActorEntity; events: SimEvent[] } {
  const before = new Set(monsters(state, 'monster.ashwing_cloud').map((c) => c.id));
  const { events, emit } = collect(state);
  runCast(state, nurse, HATCH, undefined, emit);
  const cloud = monsters(state, 'monster.ashwing_cloud').find((c) => !before.has(c.id)) as ActorEntity;
  return { cloud, events };
}

const nameOf = () => 'Mira';
const line = (e: SimEvent | undefined): string => {
  if (e?.type !== 'hatched') return '';
  const parts = COMBAT_LOG_TEXT.hatched.text(e, nameOf);
  return (Array.isArray(parts) ? parts : [parts]).map((p) => (typeof p === 'string' ? p : (p as { label: string }).label)).join('');
};
const hatched = (events: SimEvent[]) => events.find((e) => e.type === 'hatched') as Extract<SimEvent, { type: 'hatched' }> | undefined;

describe('hatching', () => {
  it('brings one cloud out beside her, in her group and alert, and draws nothing', () => {
    const { state, hero } = setup();
    const nurse = spawn(state, 'monster.husk_nurse', 8, 3);
    const rng = structuredClone(state.rng);
    const { cloud, events } = hatch(state, nurse);
    expect(Math.max(Math.abs(cloud.pos.x - nurse.pos.x), Math.abs(cloud.pos.y - nurse.pos.y))).toBe(1);
    expect(cloud.monster?.hatched).toBe(true);
    expect(cloud.monster?.groupId).toBe(nurse.monster?.groupId);
    expect(cloud.monster?.alert?.pos).toEqual(hero.pos);
    expect(cloud.monster?.overlay).toBeUndefined();
    expect(cloud.monster?.asleep).toBeUndefined();
    expect(nurse.monster?.hatches).toBe(1);
    expect(nurse.actor.mp).toBe(4);
    expect(state.rng).toEqual(rng);
    expect(line(hatched(events))).toBe('The Husk nurse hatches an Ashwing cloud.');
    // The ability's own line is left out, so only the line that knows what is in sight is read.
    const used = events.find((e) => e.type === 'abilityUsed') as Extract<SimEvent, { type: 'abilityUsed' }>;
    expect(COMBAT_LOG_TEXT.abilityUsed.quietWhen?.(used)).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is used by the nurse herself with an adventurer in sight, and never more than twice', () => {
    const { state, hero } = setup();
    const nurse = spawn(state, 'monster.husk_nurse', 8, 3);
    const events = run(state, 90, hero, nurse);
    expect(events.filter((e) => e.type === 'hatched')).toHaveLength(2);
    // MP back changes nothing: the limit is its own.
    nurse.actor.mp = statValue(state, nurse, 'mp');
    delete nurse.actor.cooldowns;
    expect(blocked(state, nurse)).toContain('nothing left');
    expect(run(state, 40, hero, nurse).filter((e) => e.type === 'hatched')).toEqual([]);
    expect(nurse.monster?.hatches).toBe(2);
  });

  it('holds her MP with no adventurer in sight', () => {
    const { state, hero } = setup(['#########', '#@..#...#', '#...#...#', '#...#...#', '#########']);
    const nurse = spawn(state, 'monster.husk_nurse', 6, 2);
    run(state, 30, hero);
    expect(monsters(state, 'monster.ashwing_cloud')).toEqual([]);
    expect(nurse.actor.mp).toBe(8);
  });

  it('is never more than twice for an elite nurse either', () => {
    const { state, hero } = setup();
    const nurse = spawnMonster(state, 'monster.husk_nurse', 'd1', { x: 8, y: 3 }, { templates: ['template.swift'] }) as ActorEntity;
    const events = run(state, 120, hero, nurse);
    expect(events.filter((e) => e.type === 'hatched')).toHaveLength(2);
    expect(monsters(state, 'monster.ashwing_cloud').every((c) => c.monster?.overlay === undefined)).toBe(true);
  });

  it('works in a corridor, and costs nothing when every tile beside her is taken', () => {
    const corridor = setup(['##########', '#@.......#', '##########']);
    const nurse = spawn(corridor.state, 'monster.husk_nurse', 5, 1);
    expect(hatch(corridor.state, nurse).cloud.pos).toEqual({ x: 6, y: 1 });

    const shut = setup(['##########', '#@.......#', '##########']);
    const stuck = spawn(shut.state, 'monster.husk_nurse', 5, 1);
    still(spawn(shut.state, 'monster.orchard_drover', 4, 1));
    still(spawn(shut.state, 'monster.orchard_drover', 6, 1));
    expect(blocked(shut.state, stuck)).toContain('free tile');
    run(shut.state, 12, shut.hero);
    expect(stuck.actor.mp).toBe(8);
    expect(stuck.actor.cooldowns).toBeUndefined();
    expect(stuck.monster?.hatches).toBeUndefined();
  });

  it('never uses stairs, water, a wall or a shelter', () => {
    const { state } = setup(['#######', '#@....#', '#....>#', '#.....#', '#######'], 2);
    const nurse = spawn(state, 'monster.husk_nurse', 4, 2);
    const terrain = Grid.wrap(getFloor(state, 'd1').terrain);
    // The stairs are to the east. Of her other neighbours only (3, 3) and (3, 1) are open floor, and (3, 3),
    // which `DIRS_8` reaches first, is a clearing behind a curtain.
    for (const [x, y] of [[4, 1], [5, 1], [3, 2], [4, 3], [5, 3]] as const) terrain.set(x, y, Terrain.DeepWater);
    addEntity(state, { def: FEATURE_WILLOW_CURTAIN.id, floor: 'd1', pos: { x: 2, y: 3 }, feature: { kind: 'curtain', inside: { x: 3, y: 3, w: 1, h: 1 } } });
    expect(hatch(state, nurse).cloud.pos).toEqual({ x: 3, y: 1 });
  });

  it('is stopped by Silence', () => {
    const { state } = setup();
    const nurse = spawn(state, 'monster.husk_nurse', 8, 3);
    applyStatus(state, nurse, 'status.silenced', 5, () => undefined);
    expect(blocked(state, nurse)).toContain('Silenced');
  });

  it('names only what the party can see', () => {
    // A wall between the hero and both: nothing is sent.
    const hidden = setup(['#########', '#@..#...#', '#...#...#', '#...#...#', '#########']);
    const unseen = spawn(hidden.state, 'monster.husk_nurse', 6, 2);
    const none = hatch(hidden.state, unseen).events;
    expect(hatched(none)).toBeUndefined();

    // The cloud's first tile (to the north) is in view round the wall's end; the nurse is not.
    const onlyCloud = setup(['#########', '#@......#', '#####...#', '#########']);
    const behind = spawn(onlyCloud.state, 'monster.husk_nurse', 6, 2);
    const seenCloud = hatched(hatch(onlyCloud.state, behind).events);
    expect(seenCloud).toMatchObject({ broodDef: 'monster.ashwing_cloud' });
    expect(seenCloud).not.toHaveProperty('actor');
    expect(seenCloud).not.toHaveProperty('actorDef');
    expect(line(seenCloud)).toBe('An Ashwing cloud hatches.');

    // The nurse is in view and the only free tile is not.
    const onlyNurse = setup(['#########', '#@......#', '#####.###', '#####.###', '#########']);
    const front = spawn(onlyNurse.state, 'monster.husk_nurse', 5, 1);
    spawn(onlyNurse.state, 'monster.orchard_drover', 6, 1);
    spawn(onlyNurse.state, 'monster.orchard_drover', 4, 1);
    const seenNurse = hatched(hatch(onlyNurse.state, front).events);
    expect(seenNurse).toMatchObject({ actor: front.id });
    for (const key of ['brood', 'broodDef', 'pos']) expect(seenNurse).not.toHaveProperty(key);
    expect(line(seenNurse)).toBe('The Husk nurse hatches something.');
  });
});

describe('a fight with a nurse', () => {
  it('ends: two clouds at most, and the party can put them all down and walk on', () => {
    const state = createRun({ party: [HERO], floorText: ['##########', '#@......>#', '#........#', '##########'], depth: 2 }, 1);
    const hero = getEntity(state, state.party[0] as number) as ActorEntity;
    spawn(state, 'monster.husk_nurse', 6, 2);
    const events: SimEvent[] = [];
    for (let i = 0; i < 600 && hero.floor === 'd1'; i++) {
      hero.actor.hp = full(state, hero);
      events.push(...step(state, []));
    }
    expect(events.filter((e) => e.type === 'hatched').length).toBeGreaterThan(0);
    expect(events.filter((e) => e.type === 'hatched').length).toBeLessThanOrEqual(2);
    expect(hero.floor).toBe('d2');
    const left = Object.values(state.entities).filter((e) => e.def === 'monster.ashwing_cloud' && e.floor === 'd1' && (e.actor?.hp ?? 0) > 0);
    expect(left).toEqual([]);
  });
});

describe('what a hatched monster pays', () => {
  /** Kills `victim` with the hero as killer (or none), and folds the events into the trackers. */
  function slay(state: RunState, victim: ActorEntity, killer: ActorEntity | null, status?: true): SimEvent[] {
    const { events, emit } = collect(state);
    victim.actor.hp = 0;
    killActor(state, victim, emit, { cause: status === true ? 'status.burning' : 'test', killer, ...(status === true ? { status } : {}) });
    reduceTrackers(state, events);
    return events;
  }
  const tracker = (state: RunState) => state.domains.run.trackers['track.kills'] as { kills: number; trophies: number; byMonster: Record<string, number> };
  const xp = (events: SimEvent[]) => events.filter((e) => e.type === 'xpGained');

  it('is no XP, Trophies or loot, though the kill is counted', () => {
    for (const status of [undefined, true] as const) {
      const { state, hero } = setup();
      const { cloud } = hatch(state, spawn(state, 'monster.husk_nurse', 8, 3));
      const events = slay(state, cloud, hero, status);
      expect(xp(events)).toEqual([]);
      expect(events.some((e) => e.type === 'died' && e.drops !== undefined)).toBe(false);
      expect(tracker(state)).toMatchObject({ kills: 1, trophies: 0, byMonster: { 'monster.ashwing_cloud': 1 } });
      expect(state.domains.run.rewards.atRisk.trophies ?? 0).toBe(0);
      expect(state.domains.combat.corpses).toBeUndefined();
    }
  });

  it('is what an ordinary cloud does pay', () => {
    const { state, hero } = setup();
    const events = slay(state, spawn(state, 'monster.ashwing_cloud', 2, 3), hero);
    expect(xp(events).length).toBeGreaterThan(0);
    expect(tracker(state).trophies).toBe(8);
  });

  it('is nothing when no one struck it, and nothing is left behind', () => {
    const { state } = setup();
    const { cloud } = hatch(state, spawn(state, 'monster.husk_nurse', 8, 3));
    cloud.actor.hp = 0;
    const { events, emit } = collect(state);
    reapDead(state, 'd1', emit);
    reduceTrackers(state, events);
    expect(state.entities[cloud.id]).toBeUndefined();
    expect(xp(events)).toEqual([]);
    expect(state.domains.run.rewards.atRisk.trophies ?? 0).toBe(0);
    expect(monsterLeavesCorpse(MONSTERS.get('monster.ashwing_cloud'))).toBe(false);
  });

  it('survives a save, and shows as hatched to the party', () => {
    const { state, hero } = setup();
    const nurse = spawn(state, 'monster.husk_nurse', 6, 3);
    const { cloud } = hatch(state, nurse);
    const loaded = deserialize(serialize(state));
    expect((loaded.entities[cloud.id] as ActorEntity).monster?.hatched).toBe(true);
    expect((loaded.entities[nurse.id] as ActorEntity).monster?.hatches).toBe(1);
    expect(xp(slay(loaded, loaded.entities[cloud.id] as ActorEntity, loaded.entities[hero.id] as ActorEntity))).toEqual([]);
    const shown = snapshot(state).floor.actors;
    expect(shown.find((a) => a.id === cloud.id)?.hatched).toBe(true);
    expect(shown.find((a) => a.id === nurse.id)).not.toHaveProperty('hatched');
  });
});

describe('the Dust veil', () => {
  const veiled = (e: ActorEntity) => statusIds(e).includes('status.veiled');
  function court() {
    const s = setup();
    const queen = spawn(s.state, 'monster.orchard_queen', 9, 3, 1);
    return { ...s, queen };
  }

  it('is +4 evasion while a cloud of her group lives, and fades within two turns of the last falling', () => {
    const { state, hero, queen } = court();
    const cloud = spawn(state, 'monster.ashwing_cloud', 9, 1, 1);
    const bare = statValue(state, queen, 'evasion');
    run(state, 6, hero, queen, cloud);
    expect(veiled(queen)).toBe(true);
    expect(statValue(state, queen, 'evasion')).toBe(bare + 4);
    cloud.actor.hp = 0;
    reapDead(state, 'd1', () => undefined);
    // Two of her turns, a step or two apart from the hero's.
    run(state, 8, hero, queen);
    expect(veiled(queen)).toBe(false);
    expect(statValue(state, queen, 'evasion')).toBe(bare);
  });

  it('comes from a cloud her nurse hatches', () => {
    const { state, hero, queen } = court();
    const nurse = spawn(state, 'monster.husk_nurse', 11, 3, 1);
    hatch(state, nurse);
    run(state, 6, hero, queen);
    expect(veiled(queen)).toBe(true);
  });

  it('never comes from a cloud of another group, or of none', () => {
    const { state, hero, queen } = court();
    spawn(state, 'monster.ashwing_cloud', 9, 1, 2);
    spawn(state, 'monster.ashwing_cloud', 9, 5);
    run(state, 6, hero, queen);
    expect(veiled(queen)).toBe(false);
  });
});

describe('the other Duskwings', () => {
  it('Ashwing cloud Dazzles on a hit, and more of it lasts longer', () => {
    const { state, hero } = setup();
    const cloud = spawn(state, 'monster.ashwing_cloud', 2, 3);
    const { events, emit } = collect(state);
    const dazzled = () => hero.stats?.statuses?.find((s) => s.status === 'status.dazzled')?.remaining ?? 0;
    const hits = () => events.filter((e) => e.type === 'attacked').length;
    const after: number[] = [];
    for (let i = 0; i < 40 && hits() < 3; i++) {
      const before = hits();
      hero.actor.hp = full(state, hero);
      strike(state, cloud, hero, emit, { accuracyPenalty: -40 });
      if (hits() > before) after.push(dazzled());
    }
    const one = after[0] ?? 0;
    expect(one).toBeGreaterThan(0);
    expect(after).toEqual([one, one * 2, one * 3]);
    expect(MONSTERS.get('monster.ashwing_cloud').bundle?.triggers?.[0]?.effects).toEqual([expect.objectContaining({ kind: 'applyStatus', status: 'status.dazzled', turns: 2 })]);
  });

  it('Silkbinder roots the nearest member, and leaves a Rooted or Sure-footed one be', () => {
    const snare = ABILITIES.get('ability.m_silk_snare');
    for (const status of [undefined, 'status.rooted', 'status.sure_footed'] as const) {
      const { state, hero } = setup();
      const binder = spawn(state, 'monster.silkbinder', 5, 3);
      if (status !== undefined) applyStatus(state, hero, status, 4, () => undefined);
      const events = run(state, 3, hero);
      const cast = events.some((e) => e.type === 'abilityUsed' && e.actor === binder.id && e.ability === snare.id);
      expect(cast, String(status)).toBe(status === undefined);
      if (status === undefined) expect(statusIds(hero)).toContain('status.rooted');
    }
  });

  it('Silk snare lands on a member standing on the stairs, one the player is driving, and one running away', () => {
    for (const how of ['stairs', 'possessed', 'fleeing'] as const) {
      const { state, hero } = setup(['########', '#@>....#', '########']);
      const binder = spawn(state, 'monster.silkbinder', 5, 1);
      if (how === 'stairs') moveEntity(state, hero.id, 'd1', { x: 2, y: 1 });
      if (how === 'possessed') step(state, [{ type: 'possess', actor: hero.id }]);
      if (how === 'fleeing') hero.actor.hp = 1;
      const { emit } = collect(state);
      const snare = ABILITIES.get('ability.m_silk_snare');
      expect(castBlocker(binder, snare, resolveAbility(state, binder, snare), state), how).toBeNull();
      runCast(state, binder, snare, hero, emit);
      expect(statusIds(hero), how).toContain('status.rooted');
      expect(checkInvariants(state)).toEqual([]);
    }
  });

  it('Orchard drover drives a fighting ally on, Hasted', () => {
    const { state, hero } = setup();
    const queen = spawn(state, 'monster.orchard_queen', 2, 3);
    const drover = spawn(state, 'monster.orchard_drover', 5, 3);
    const events = run(state, 6, hero, queen);
    expect(events.some((e) => e.type === 'abilityUsed' && e.actor === drover.id && e.ability === 'ability.m_drive_on')).toBe(true);
    expect(events.some((e) => e.type === 'statusApplied' && e.actor === queen.id && e.status === 'status.hasted')).toBe(true);
  });
});

/** The stratum span of `main` in this run. */
function spanOf(state: RunState, main: string): { from: number; to: number } {
  const span = state.dungeon.strata.find((s) => s.stratum === main);
  if (span === undefined) throw new Error(`no ${main}`);
  return span;
}
const defsOn = (state: RunState, floor: string): string[] => getFloor(state, floor).entities.map((id) => (state.entities[id] as ActorEntity).def);
const wardenOf = (stratum: string): string => STRATA.get(stratum).miniBoss?.monster ?? '';

/** A live Underfold run, both forks as the dungeon names them. */
const underfold = (seed: number, extra: Partial<RunConfig> = {}): RunState => createRun({ party: [HERO], dungeonId: DUNGEON_UNDERFOLD.id, ...extra }, seed);
const FORKS = ['stratum.ash_kilns', 'stratum.petrified_grove'] as const;
const BRANCHES = [
  ['stratum.ash_kilns', 'stratum.rime_larders'],
  ['stratum.petrified_grove', 'stratum.pale_orchard'],
] as const;

describe('the generated floors', () => {
  it('gives every run two forks', () => {
    for (const seed of [1, 2, 3]) {
      const state = underfold(seed, { monsters: false });
      const floors = FORKS.map((main) => spanOf(state, main)).reduce((n, s) => n + s.to - s.from + 1, 0);
      expect(Object.keys(state.dungeon.nodes).filter((id) => id.endsWith('b'))).toHaveLength(floors);
      expect(state.dungeon.strata.filter((s) => s.alternate !== undefined).map((s) => s.stratum)).toEqual([...FORKS]);
    }
  });

  it('builds both branches, each with its own monsters and mini-boss', () => {
    for (const seed of [1, 2, 3]) {
      const state = underfold(seed);
      for (const [main, alternate] of BRANCHES) {
        const span = spanOf(state, main);
        for (let d = span.from; d <= span.to; d++) {
          ensureFloor(state, floorIdAt(d));
          ensureFloor(state, `${floorIdAt(d)}b`);
        }
        for (const [stratum, floor] of [[main, floorIdAt(span.to)], [alternate, `${floorIdAt(span.to)}b`]] as const) {
          expect(defsOn(state, floor).filter((d) => d === wardenOf(stratum)), `seed ${seed} ${stratum}`).toHaveLength(1);
        }
      }
    }
  });

  it('draws the return surge from the branch', () => {
    const state = underfold(2);
    for (const [main, alternate] of BRANCHES) {
      const span = spanOf(state, main);
      const floor = `${floorIdAt(span.from)}b`;
      ensureFloor(state, floor);
      const before = new Set(Object.values(state.entities).map((e) => e.id));
      for (let wave = 1; wave <= 4; wave++) surgeFloor(state, floor, { x: 1, y: 1 }, wave);
      const drawn = Object.values(state.entities).filter((e) => !before.has(e.id) && MONSTERS.has(e.def));
      expect(drawn.length, alternate).toBeGreaterThan(0);
      const local = STRATA.get(alternate).ecology?.allowTags ?? [];
      expect(drawn.some((e) => local.includes(MONSTERS.get(e.def).family.replace('family.', ''))), alternate).toBe(true);
    }
  });
});

describe('the four routes', () => {
  for (const [first, second] of [
    ['usual', 'usual'],
    ['usual', 'alternate'],
    ['alternate', 'usual'],
    ['alternate', 'alternate'],
  ] as const) {
    it(`goes down by the ${first} then the ${second} way and climbs home with the relic`, () => {
      const state = underfold(5, { monsters: false, contracts: ['contract.recover_relic'], routePreference: first });
      const hero = getEntity(state, state.party[0] as number) as ActorEntity;
      const later = spanOf(state, FORKS[1]).from - 1;
      const walked = new Set<string>();
      for (let i = 0; i < 60000 && !state.domains.run.end; i++) {
        // One setting covers both forks, so it changes on the way down, before the second one.
        const depth = state.dungeon.nodes[hero.floor]?.depth ?? 0;
        (state.config as { routePreference?: string }).routePreference = depth > spanOf(state, FORKS[0]).to ? second : first;
        expect(depth).toBeLessThanOrEqual(later + 30);
        hero.actor.hp = full(state, hero);
        step(state, []);
        walked.add(hero.floor);
        if (i % 500 === 0) expect(checkInvariants(state)).toEqual([]);
      }
      expect(state.domains.run.end?.outcome).toBe('victory');
      for (const [main, way] of [[FORKS[0], first], [FORKS[1], second]] as const) {
        const span = spanOf(state, main);
        for (let d = span.from; d <= span.to; d++) {
          expect(walked.has(way === 'alternate' ? `${floorIdAt(d)}b` : floorIdAt(d)), `${main} floor ${d}`).toBe(true);
          expect(walked.has(way === 'alternate' ? floorIdAt(d) : `${floorIdAt(d)}b`), `${main} floor ${d}, the other way`).toBe(false);
        }
      }
    });
  }
});

describe('the Lost Charts', () => {
  const chartOf = (state: RunState, stratum: string): string[] => {
    const [main, alternate] = BRANCHES.find((pair) => (pair as readonly string[]).includes(stratum)) as readonly [string, string];
    const span = spanOf(state, main);
    const floor = stratum === alternate ? `${floorIdAt(span.to)}b` : floorIdAt(span.to);
    // The chart is the party's route's, so take the way this mini-boss stands on.
    state.dungeon.routes = { [floorIdAt(span.from - 1)]: stratum === alternate ? 'alternate' : 'usual' };
    ensureFloor(state, floor);
    const boss = getFloor(state, floor).entities.map((id) => state.entities[id] as ActorEntity).find((e) => e.def === wardenOf(stratum)) as ActorEntity;
    const { events, emit } = collect(state);
    boss.actor.hp = 0;
    killActor(state, boss, emit, { cause: 'test', killer: state.entities[state.party[0] as number] as ActorEntity });
    reduceTrackers(state, events);
    return events.flatMap((e) => (e.type === 'lostChartFound' ? [e.chart] : []));
  };

  for (const [pair, chart] of [
    [BRANCHES[0], CHART_BELL_LEDGER.id],
    [BRANCHES[1], CHART_LAST_PAGE.id],
  ] as const) {
    it(`drops ${chart} from either mini-boss of its pair, never twice and never one the guild owns`, () => {
      for (const stratum of pair) {
        let seed = 1;
        while (seed < 200 && chartOf(underfold(seed), stratum).length === 0) seed++;
        const state = underfold(seed);
        expect(chartOf(state, stratum), stratum).toEqual([chart]);
        expect(chartOf(state, pair.find((s) => s !== stratum) as string), 'the other one').toEqual([]);
        expect(chartOf(underfold(seed, { ownedLostCharts: [chart] }), stratum), 'owned').toEqual([]);
      }
    });
  }
});

describe('an older save', () => {
  it('in the middle of an Underfold run carries on without forks', () => {
    const state = underfold(3, { forks: {} });
    run(state, 20);
    const old = JSON.parse(serialize(state)) as { version: number };
    old.version = 64;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(loaded.dungeon.routes).toBeUndefined();
    expect(Object.keys(loaded.dungeon.nodes).some((id) => id.endsWith('b'))).toBe(false);
    run(loaded, 20);
    expect(loaded.turn).toBeGreaterThan(state.turn);
  });
});
