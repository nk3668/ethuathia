/**
 * Slay contracts (ETH-026): where the named foe stands, how its death counts, how the party goes
 * after it and what it does to a route fork, with fixed seeds and hand-built maps.
 */
import { describe, expect, it } from 'vitest';
import { ARTIFACTS, CONTRACTS, defineDungeon, DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, MONSTERS, NEUTRAL_PICKS } from '../../src/content';
import {
  applyStatus,
  checkInvariants,
  clampVitals,
  createRun,
  deserialize,
  ensureFloor,
  floorNetBudget,
  floorSpan,
  getEntity,
  getMemory,
  moveEntity,
  runResult,
  serialize,
  snapshot,
  spawnMonster,
  statValue,
  step,
} from '../../src/sim';
import type { ActorEntity, AiActor, AiCtx, Command, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { isQuestTarget } from '../../src/sim/combat/sleepRules';
import { isBossGroup } from '../../src/sim/combat/miniBoss';
import { leashClock } from '../../src/sim/floors/floorClock';
import { stairsOn } from '../../src/sim/floors/dungeon';
import { plannedBranch, plannedRoute } from '../../src/sim/floors/routeChoice';
import { shownSigns } from '../../src/sim/floors/forkSigns';
import { mapFloor } from '../../src/sim/floors/mapReveal';
import { foeDepth } from '../../src/sim/quests/foePlan';
import { COND_FOE_HELD, COND_FOE_SIGHTED, COND_FOE_WAITS, FOE_POST_WAIT_TURNS, foeHoldsFloor } from '../../src/sim/quests/foeRules';
import { COMBAT_LOG_TEXT, HIGHLIGHT_BOSS_SLAIN } from '../../src/ui/shell/logText/combat';
import { FLOORS_LOG_TEXT } from '../../src/ui/shell/logText/floors';
import { QUESTS_LOG_TEXT } from '../../src/ui/shell/logText/quests';
import { signLines } from '../../src/ui/map/scene';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { floorsWalked, handBuilt, MIDDLE, ofType, place, play, possess, start, takeStairs } from './forkSetup';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const SLAY = [
  { contract: 'contract.slay_morrowless', dungeon: DUNGEON_OLD_DELVE.id, stratum: 'stratum.lower_workings', foe: 'monster.captain_morrowless', guard: 'monster.crypt_sentinel', renown: 200 },
  { contract: 'contract.slay_tallowmere', dungeon: DUNGEON_OLD_DELVE.id, stratum: 'stratum.chandlery', foe: 'monster.nan_tallowmere', guard: 'monster.taper', renown: 150 },
  { contract: 'contract.slay_halite', dungeon: DUNGEON_UNDERFOLD.id, stratum: 'stratum.salt_catacombs', foe: 'monster.brother_halite', guard: 'monster.cured_husk', renown: 500 },
];
const MORROWLESS = 'monster.captain_morrowless';

/** Every floor of a run, built. */
function buildAll(dungeonId: string, seed: number, contracts: string[]): RunState {
  const state = createRun({ party: [HERO], dungeonId, contracts }, seed);
  for (const id of Object.keys(state.dungeon.nodes)) ensureFloor(state, id);
  return state;
}

const entities = (state: RunState, def: string) => Object.values(state.entities).filter((e) => e.def === def);
/** A floor without its entity ids, which shift with whatever was built before it. */
const contents = (state: RunState, floor: string, without: ReadonlySet<EntityId>) =>
  JSON.stringify([
    state.floors[floor]?.terrain,
    Object.values(state.entities)
      .filter((e) => e.floor === floor && !without.has(e.id))
      .map((e) => [e.def, e.pos]),
  ]);

describe.each(SLAY)('$contract', ({ contract, dungeon, stratum, foe, guard, renown }) => {
  it('names its foe and pays what the spec says', () => {
    const def = CONTRACTS.get(contract);
    expect(def.name).toBe(`Slay ${MONSTERS.get(foe).name}`);
    expect(def.foe).toEqual({ monster: foe, stratum, guards: [{ monster: guard, count: 2 }] });
    expect(def.reward).toEqual({ renown });
  });

  it('puts the foe and its guard on exactly one floor of its stratum, never the last, and only when taken', () => {
    const used = new Set<number>();
    const carried: { def: string; identified?: boolean; artifact?: string }[] = [];
    for (let seed = 1; seed <= 8; seed++) {
      const state = buildAll(dungeon, seed, ['contract.recover_relic', contract]);
      const plain = buildAll(dungeon, seed, ['contract.recover_relic']);
      expect(entities(plain, foe)).toEqual([]);
      const found = entities(state, foe);
      expect(found, `seed ${seed}`).toHaveLength(1);
      const boss = found[0] as AiActor;
      const span = floorSpan(state, boss.floor);
      expect(span?.stratum).toBe(stratum);
      const depth = state.dungeon.nodes[boss.floor]?.depth as number;
      expect(depth).toBeLessThan(span?.to as number);
      used.add(depth - (span?.from as number));
      expect(isBossGroup(Object.values(state.entities), boss.monster?.groupId)).toBe(true);
      expect(boss.monster?.post).toEqual(boss.pos);
      carried.push(...(boss.monster?.overlay?.carries ?? []));
      if ((boss.monster?.overlay?.carries?.length ?? 0) > 0) expect(boss.monster?.overlay?.lootTier).toBe(2);
      const guards = Object.values(state.entities).filter((e) => e.id !== boss.id && e.floor === boss.floor && e.monster?.groupId === boss.monster?.groupId);
      expect(guards.map((e) => e.def)).toEqual([guard, guard]);
      // No floor's terrain, stairs, items or other monsters differ.
      const extra = new Set([boss.id, ...guards.map((e) => e.id)]);
      for (const id of Object.keys(state.dungeon.nodes)) expect(contents(state, id, extra), `seed ${seed} ${id}`).toBe(contents(plain, id, new Set()));
      // Every floor is built by hand here, both branches of a fork among them; only that may be flagged.
      expect(checkInvariants(state).filter((p) => !p.includes('built before the party chose'))).toEqual([]);
    }
    // Its gear is elite loot of tier 2: unidentified, and never a dungeon's own artifact.
    expect(carried.length).toBeGreaterThan(0);
    for (const item of carried) {
      expect(item.identified, item.def).toBe(false);
      if (item.artifact !== undefined) expect(ARTIFACTS.get(item.artifact).dungeon).toBeUndefined();
    }
    // Where the stratum has more than one floor above its last, the seed picks among them.
    if (dungeon === DUNGEON_OLD_DELVE.id) expect(used.size).toBeGreaterThan(1);
  });
});

it('picks a floor among all but the last, and none for a one-floor stratum', () => {
  const picked = new Set(Array.from({ length: 60 }, (_, seed) => foeDepth(seed + 1, 'contract.slay_morrowless', { from: 7, to: 10 })));
  expect([...picked].sort()).toEqual([7, 8, 9]);
  expect(foeDepth(1, 'contract.slay_morrowless', { from: 7, to: 7 })).toBeNull();
});

/** Floors `d1` and `d2` of the Buried Vigil, so `d1` is a floor the captain could be on. */
const VIGIL = defineDungeon({ ...DUNGEON_OLD_DELVE, id: 'dungeon.test_vigil', depth: { min: 2, max: 2 }, strata: [{ stratum: 'stratum.lower_workings', length: { min: 2, max: 2 } }] }).id;

const W = 80;
const WALL = '#'.repeat(W);
const HALL = [WALL, `#<@${'.'.repeat(3)}>${'.'.repeat(W - 8)}#`, `#${'.'.repeat(W - 2)}#`, WALL];

/** A hall run holding the captain's contract, with its floor remembered up to column `seenX`. */
function hall(extra: Partial<RunConfig> = {}, seenX = 20): { state: RunState; hero: AiActor } {
  const config = { party: [HERO], dungeonId: VIGIL, floorText: HALL, depth: 2, monsters: false, contracts: ['contract.slay_morrowless'], ...extra };
  const state = createRun(config, 5);
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  const terrain = state.floors.d1?.terrain.cells ?? [];
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = i % W <= seenX ? (terrain[i] as number) + 1 : 0;
  return { state, hero };
}

/** The captain, standing still at `x` with its post at `postX`, seen or not. */
function captain(state: RunState, x: number, sighted: boolean, postX = x): AiActor {
  const foe = spawnMonster(state, MORROWLESS, 'd1', { x, y: 2 }) as AiActor;
  foe.ai.rules = [];
  if (foe.monster !== undefined) {
    foe.monster.post = { x: postX, y: 2 };
    if (sighted) foe.monster.sighted = true;
  }
  return foe;
}

type RuleFired = Extract<SimEvent, { type: 'ruleFired' }>;
function decide(state: RunState, hero: ActorEntity, commands: Command[] = []): RuleFired {
  for (let i = 0; i < 20; i++) {
    const found = ofType(step(state, i === 0 ? commands : []), 'ruleFired').find((e) => e.actor === hero.id);
    if (found !== undefined) return found;
  }
  throw new Error('the hero never decided');
}

const HUNT = 'act.hunt_contract_foe';
const REST = 'act.wait_before_foe';
const SECOND = { name: 'Sela', classId: 'class.vanguard', raceId: 'race.human' };

/** A short hall with a sealed cell at the far end, where a foe stands that nobody can see. */
const POCKET = ['#'.repeat(30), `#<@${'.'.repeat(3)}>${'.'.repeat(17)}###`, `#${'.'.repeat(24)}#.##`, '#'.repeat(30)].map((row) => row.padEnd(30, '#'));

function setHp(state: RunState, actor: AiActor, share: number): void {
  actor.actor.hp = Math.floor(statValue(state, actor, 'hp') * share);
}

/** Sets `foe` alight with its last hit point and steps until it is dead. */
function burn(state: RunState, foe: AiActor, by?: ActorEntity): SimEvent[] {
  foe.actor.hp = 1;
  applyStatus(state, foe, 'status.burning', 5, () => undefined, 1, false, by);
  const events: SimEvent[] = [];
  for (let i = 0; i < 20 && state.entities[foe.id] !== undefined; i++) events.push(...step(state, []));
  expect(state.entities[foe.id]).toBeUndefined();
  return events;
}

describe('going after the foe', () => {
  it('reads nothing about it until it has been seen', () => {
    // Both posts are on mapped ground, so only the rule's own restraint keeps the party from them.
    const near = hall({}, 60);
    const far = hall({}, 60);
    captain(near.state, 40, false);
    captain(far.state, 70, false, 30);
    const run = (s: typeof near) => Array.from({ length: 12 }, () => ofType(step(s.state, []), 'ruleFired').map((e) => `${e.action}:${e.detail}`));
    expect(run(near)).toEqual(run(far));
    expect(near.hero.pos).toEqual(far.hero.pos);
  });

  it('walks to its post once seen, not to where it now stands out of sight', () => {
    const { state, hero } = hall({}, 60);
    captain(state, 70, true, 40);
    const f = decide(state, hero);
    expect(f).toMatchObject({ rule: { set: 'baseline' }, action: HUNT });
    expect(f.detail).toMatch(/going for Captain Morrowless, \d+ turns? away/);
    expect(hero.ai.memory.intent?.goal).toEqual({ x: 40, y: 2 });
  });

  it('looks over the rest of the floor first, then waits at the post', () => {
    const unexplored = hall({}, 45);
    captain(unexplored.state, 70, true, 40);
    moveEntity(unexplored.state, unexplored.hero.id, 'd1', { x: 39, y: 2 });
    expect(decide(unexplored.state, unexplored.hero).action).toBe('act.explore');

    const { state, hero } = hall({}, 79);
    captain(state, 70, true, 40);
    moveEntity(state, hero.id, 'd1', { x: 39, y: 2 });
    expect(decide(state, hero)).toMatchObject({ action: HUNT, detail: expect.stringContaining('waiting at Captain Morrowless’s post for it to show') });
  });

  it('saves the wait at a post part-way, and keeps the post from the snapshot', () => {
    const { state, hero } = hall({ floorText: POCKET }, 39);
    const foe = captain(state, 26, true, 12);
    play(state, () => foe.monster?.hunt?.waitFrom !== undefined && state.turn >= (foe.monster.hunt.waitFrom as number) + 10, 200);
    const loaded = deserialize(serialize(state));
    for (let i = 0; i < 80; i++) expect(step(loaded, [])).toEqual(step(state, []));
    expect(loaded.entities[foe.id]?.monster?.hunt?.givenUp).toBe(true);
    expect(hero.floor).toBeDefined();

    const shown = hall({}, 60);
    captain(shown.state, shown.hero.pos.x + 3, true);
    const view = snapshot(shown.state).floor.actors.find((a) => a.def === MORROWLESS);
    expect(view).toBeDefined();
    expect(Object.keys(view ?? {})).not.toContain('post');
    expect(Object.keys(view ?? {})).not.toContain('hunt');
  });

  it('gives an empty post a short wait and then the floor, without ever being stuck', () => {
    const { state, hero } = hall({ floorText: POCKET, tactics: { stance: 'tactic.delve' } }, 39);
    captain(state, 26, true, 12);
    const events = play(state, () => hero.floor !== 'd1', 300);
    const given = ofType(events, 'contractFoeGivenUp');
    expect(given).toEqual([expect.objectContaining({ contract: 'contract.slay_morrowless', reason: 'post' })]);
    const waits = ofType(events, 'ruleFired').filter((e) => e.actor === hero.id && e.detail.includes('post for it to show'));
    expect(waits.length).toBeGreaterThan(0);
    expect((given[0]?.turn as number) - (waits[0]?.turn as number)).toBeGreaterThanOrEqual(FOE_POST_WAIT_TURNS);
    expect((given[0]?.turn as number) - (waits[0]?.turn as number)).toBeLessThanOrEqual(FOE_POST_WAIT_TURNS + 3);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(state.turn).toBeLessThan(150);
  });

  it('stops once the foe is dead, and when the party is heading out', () => {
    const dead = hall({}, 60);
    const foe = captain(dead.state, 40, true);
    foe.actor.hp = 0;
    expect(decide(dead.state, dead.hero).action).not.toBe(HUNT);

    const home = hall({}, 60);
    captain(home.state, 40, true);
    expect(decide(home.state, home.hero, [{ type: 'retreat' }]).action).not.toBe(HUNT);
  });

  it('yields to healing', () => {
    const hurt = hall({}, 60);
    captain(hurt.state, 40, true);
    hurt.hero.inventory = { items: [{ def: 'item.mending_draught', qty: 1 }] };
    clampVitals(hurt.state, hurt.hero);
    setHp(hurt.state, hurt.hero, 0.3);
    expect(decide(hurt.state, hurt.hero).action).toBe('act.quaff_healing');
  });

  it('rests on the floor when too hurt to hunt, then goes after it', () => {
    const { state, hero } = hall({}, 79);
    captain(state, 40, true);
    hero.inventory = { items: [] };
    setHp(state, hero, 0.45);
    const from = { ...hero.pos };
    expect(decide(state, hero)).toMatchObject({ action: REST, detail: expect.stringContaining('resting before going after Captain Morrowless') });
    const events = play(state, () => state.domains.run.end !== null || hero.ai.memory.intent?.action === HUNT, 600);
    const rested = ofType(events, 'ruleFired').filter((e) => e.actor === hero.id && e.action !== HUNT);
    expect(new Set(rested.map((e) => e.action))).toEqual(new Set([REST]));
    expect(hero.floor).toBe('d1');
    expect(Math.abs(hero.pos.x - from.x)).toBeLessThanOrEqual(1);
    expect(hero.actor.hp / statValue(state, hero, 'hp')).toBeGreaterThanOrEqual(0.5);
    play(state, () => state.domains.run.end !== null);
    expect(state.domains.quests.contracts[0]?.complete).toBe(true);
  });

  it('keeps a party together while one of them recovers, and they fight it together', () => {
    const { state, hero } = hall({ party: [HERO, SECOND] }, 79);
    const other = getEntity(state, state.party[1] as EntityId) as AiActor;
    const foe = captain(state, 40, true);
    const max = statValue(state, foe, 'hp');
    hero.inventory = { items: [] };
    other.inventory = { items: [] };
    for (const member of [hero, other]) clampVitals(state, member);
    setHp(state, other, 0.45);
    let recovered = false;
    const events = play(
      state,
      () => {
        recovered ||= other.actor.hp / statValue(state, other, 'hp') >= 0.5;
        if (!recovered) {
          expect(foe.actor.hp).toBe(max);
          expect(Math.abs(hero.pos.x - other.pos.x)).toBeLessThanOrEqual(8);
        }
        expect([hero.floor, other.floor]).toEqual(['d1', 'd1']);
        return state.domains.quests.contracts[0]?.complete === true;
      },
      800,
    );
    expect(recovered).toBe(true);
    const fired = ofType(events, 'ruleFired');
    expect(fired.some((e) => e.actor === hero.id && e.action === REST && e.detail.includes('waiting for Sela to recover'))).toBe(true);
    for (const id of [hero.id, other.id]) expect(fired.some((e) => e.actor === id && e.action === 'act.attack_adjacent')).toBe(true);
    expect(ofType(events, 'stuck')).toEqual([]);
  });

  it.each(['tactic.spread_out', 'tactic.stick_together'])('walks back to a hurt member before the hunt with %s', (formation) => {
    const { state, hero } = hall({ party: [HERO, SECOND], tactics: { formation } }, 79);
    const other = getEntity(state, state.party[1] as EntityId) as AiActor;
    captain(state, 60, true);
    other.inventory = { items: [] };
    moveEntity(state, hero.id, 'd1', { x: 30, y: 1 });
    setHp(state, other, 0.45);
    const fired = decide(state, hero);
    expect(fired.action).not.toBe(HUNT);
    play(state, () => Math.abs(hero.pos.x - other.pos.x) <= 3, 60);
  });

  it.each([
    ['starts', 0.45],
    ['drops', 1],
  ])('goes in to help when one of them %s too hurt with the fight under way', (_, share) => {
    const party = ['Ana', 'Ben', 'Cal'].map((name) => ({ ...HERO, name, tactics: NEUTRAL_PICKS }));
    const { state } = hall({ party }, 79);
    const members = state.party.map((id) => getEntity(state, id) as AiActor);
    const [front, second, third] = members as [AiActor, AiActor, AiActor];
    const foe = captain(state, 41, true);
    members.forEach((m, i) => {
      m.inventory = { items: [] };
      clampVitals(state, m);
      moveEntity(state, m.id, 'd1', { x: [40, 34, 33][i] as number, y: 2 });
    });
    setHp(state, front, share);
    const early = share === 1 ? step(state, []) : [];
    setHp(state, front, 0.45);
    const events = [...early, ...Array.from({ length: 40 }, () => step(state, [])).flat()];
    const fired = ofType(events, 'ruleFired');
    for (const helper of [second, third]) expect(fired.filter((e) => e.actor === helper.id && e.action === REST)).toEqual([]);
    expect(fired.some((e) => e.actor === second.id && e.action === 'act.attack_adjacent')).toBe(true);
    expect(state.entities[foe.id]).toBeUndefined();
  });

  it('starts the wait at an empty post when exploring has been set aside as stuck', () => {
    const { state, hero } = hall({ floorText: POCKET }, 15);
    const foe = captain(state, 26, true, 12);
    moveEntity(state, hero.id, 'd1', { x: 11, y: 2 });
    const probe = hall({}, 15);
    const rule = { ...decide(probe.state, probe.hero).rule };
    hero.ai.memory.dropped = { rule, action: 'act.explore', floor: 'd1', pos: { ...hero.pos }, since: state.turn, until: state.turn + 20, backedOff: true };
    decide(state, hero);
    const from = foe.monster?.hunt?.waitFrom;
    expect(from).toBeDefined();
    const events = play(state, (_, now) => now.some((e) => e.type === 'contractFoeGivenUp'), 200);
    expect(ofType(events, 'contractFoeGivenUp')).toEqual([expect.objectContaining({ reason: 'post' })]);
    expect(state.turn - (from as number)).toBeLessThanOrEqual(FOE_POST_WAIT_TURNS + 3);
  });

  it('takes a given-up foe up again when it shows, but only once', () => {
    const { state, hero } = hall({}, 79);
    const foe = captain(state, hero.pos.x + 4, true, 60);
    if (foe.monster !== undefined) foe.monster.hunt = { givenUp: true };
    expect(decide(state, hero).action).toBe(HUNT);
    expect(foe.monster?.hunt).toEqual({ retried: true });

    const spent = hall({}, 79);
    const again = captain(spent.state, spent.hero.pos.x + 4, true, 60);
    if (again.monster !== undefined) again.monster.hunt = { givenUp: true, retried: true };
    expect(decide(spent.state, spent.hero).action).not.toBe(HUNT);
    expect(again.monster?.hunt).toEqual({ givenUp: true, retried: true });
  });

  it('never takes it up again once the floor’s turns are spent', () => {
    const { state, hero } = hall({}, 79);
    const foe = captain(state, hero.pos.x + 4, true, 60);
    if (foe.monster !== undefined) foe.monster.hunt = { givenUp: true };
    state.turn += floorNetBudget(state, hero);
    expect(decide(state, hero).action).not.toBe(HUNT);
    expect(foe.monster?.hunt).toEqual({ givenUp: true });
  });

  it('says once that there is no way to a seen foe, but not while ground is still unseen', () => {
    const unseen = hall({ floorText: POCKET }, 8);
    captain(unseen.state, 26, true);
    expect(ofType(step(unseen.state, []), 'contractFoeGivenUp')).toEqual([]);

    const { state } = hall({ floorText: POCKET }, 39);
    captain(state, 26, true);
    const events = Array.from({ length: 30 }, () => step(state, [])).flat();
    const given = ofType(events, 'contractFoeGivenUp');
    expect(given).toEqual([expect.objectContaining({ reason: 'unreachable' })]);
    expect(JSON.stringify(QUESTS_LOG_TEXT.contractFoeGivenUp.text(given[0] as never, () => 'Mira'))).toContain('there is no way to reach it');
  });

  /** A member the fleeing has shut out of the ground around column `x`: its own exploring finds nothing. */
  const shutOut = (hero: AiActor, x: number) => {
    hero.ai.memory.fleeCycle = { episodes: 8, last: 0, pos: { x: x - 3, y: 2 }, blocked: { x, y: 2 }, rests: 2 };
  };

  it('doesn\u2019t call a foe unreachable while another member has ground left', () => {
    const { state, hero } = hall({ party: [HERO, SECOND] }, 45);
    captain(state, 75, true, 60);
    hero.inventory = { items: [] };
    setHp(state, hero, 0.45);
    shutOut(hero, 43);
    const events = Array.from({ length: 30 }, () => step(state, [])).flat();
    expect(ofType(events, 'contractFoeGivenUp')).toEqual([]);
  });

  it('lets a lone member who is shut out rest, then explore on and hunt', () => {
    const { state, hero } = hall({}, 45);
    captain(state, 70, true, 60);
    moveEntity(state, hero.id, 'd1', { x: 20, y: 2 });
    hero.inventory = { items: [] };
    setHp(state, hero, 0.45);
    shutOut(hero, 45);
    expect(decide(state, hero).action).toBe(REST);
    const events = play(state, () => state.domains.quests.contracts[0]?.complete === true, 1500);
    expect(ofType(events, 'contractFoeGivenUp')).toEqual([]);
    expect(ofType(events, 'ruleFired').some((e) => e.action === HUNT)).toBe(true);
  });

  it('still ends a shut-out member\u2019s hunt at the floor\u2019s turn budget', () => {
    const { state, hero } = hall({}, 45);
    captain(state, 70, true, 60);
    moveEntity(state, hero.id, 'd1', { x: 20, y: 2 });
    hero.inventory = { items: [] };
    setHp(state, hero, 0.45);
    shutOut(hero, 45);
    const low = hero.actor.hp;
    decide(state, hero);
    state.turn += floorNetBudget(state, hero) - 20;
    const events = play(state, () => ((hero.actor.hp = low), hero.floor !== 'd1'), 200);
    expect(ofType(events, 'contractFoeGivenUp')).toEqual([expect.objectContaining({ reason: 'budget' })]);
  });

  it('doesn\u2019t start the wait at a post on a shut-out member\u2019s word', () => {
    const { state, hero } = hall({}, 45);
    const foe = captain(state, 70, true, 40);
    moveEntity(state, hero.id, 'd1', { x: 39, y: 2 });
    hero.inventory = { items: [] };
    shutOut(hero, 45);
    setHp(state, hero, 0.45);
    decide(state, hero);
    expect(foe.monster?.hunt).toEqual({ missed: true });
  });

  it('doesn\u2019t count a wait begun on an earlier visit', () => {
    const { state, hero } = hall({ floorText: POCKET }, 39);
    const foe = captain(state, 26, true, 12);
    ensureFloor(state, 'd2');
    play(state, () => foe.monster?.hunt?.waitFrom !== undefined, 100);
    const down = stairsOn(state, 'd2', 'up');
    moveEntity(state, hero.id, 'd2', { ...(down?.pos ?? { x: 0, y: 0 }) });
    state.turn += FOE_POST_WAIT_TURNS * 2;
    possess(state, 0);
    takeStairs(state, hero, 'up');
    step(state, [{ type: 'release', actor: hero.id }]);
    expect(hero.floor).toBe('d1');
    expect(foe.monster?.hunt?.waitFrom).toBeUndefined();
    const events = Array.from({ length: 3 }, () => step(state, [])).flat();
    expect(ofType(events, 'contractFoeGivenUp')).toEqual([]);
  });

  it('flags a hunt record that can’t be right', () => {
    const { state } = hall();
    const foe = captain(state, 10, true);
    for (const [hunt, bad] of [
      [{ missed: true, waitFrom: 0 }, false],
      [{ waitFrom: state.turn + 1 }, true],
      [{ waitFrom: 0.5 }, true],
      [{ givenUp: false }, true],
    ] as const) {
      if (foe.monster !== undefined) foe.monster.hunt = hunt as unknown as { givenUp?: true };
      expect(checkInvariants(state).some((p) => p.includes('invalid hunt')), JSON.stringify(hunt)).toBe(bad);
    }
  });

  it('gives up at the floor’s turn budget when it cannot recover, saying so once', () => {
    const { state, hero } = hall({}, 79);
    captain(state, 40, true);
    hero.inventory = { items: [] };
    setHp(state, hero, 0.45);
    const low = hero.actor.hp;
    decide(state, hero);
    state.turn += floorNetBudget(state, hero) - 150;
    const events = play(state, () => ((hero.actor.hp = low), hero.floor !== 'd1'), 200);
    const given = ofType(events, 'contractFoeGivenUp');
    expect(given).toEqual([expect.objectContaining({ reason: 'budget' })]);
    // A rest this long is a plain wait, never a stuck rule.
    expect(ofType(events, 'stuck')).toEqual([]);
    const line = QUESTS_LOG_TEXT.contractFoeGivenUp.text(given[0] as never, () => 'Mira');
    expect(JSON.stringify(line)).toContain('it has spent too long here');
  });

  describe('under Short Leash', () => {
    const omens = [{ id: 'omen.short_leash', rank: 3 }];
    const limit = (state: RunState) => leashClock(state, 'd1')?.limit as number;

    it('hunts until the limit, then gives up with the log line and heads down', () => {
      const { state, hero } = hall({ omens }, 79);
      captain(state, 40, true);
      hero.inventory = { items: [] };
      setHp(state, hero, 0.45);
      const low = hero.actor.hp;
      const events = play(state, () => ((hero.actor.hp = low), hero.floor !== 'd1'), 600);
      const given = ofType(events, 'contractFoeGivenUp');
      expect(given).toEqual([expect.objectContaining({ reason: 'budget' })]);
      expect(given[0]?.turn as number).toBeGreaterThanOrEqual(limit(state));
      expect(given[0]?.turn as number).toBeLessThanOrEqual(limit(state) + 15);
      expect(JSON.stringify(QUESTS_LOG_TEXT.contractFoeGivenUp.text(given[0] as never, () => 'Mira'))).toContain('it has spent too long here');
    });

    it('counts the limit from this visit, not from the first arrival', () => {
      const { state, hero } = hall({ omens }, 79);
      captain(state, 40, true);
      decide(state, hero);
      state.turn += limit(state);
      state.domains.floors.leash = { d1: { visit: 2, since: state.turn, packs: 0 } };
      const events: SimEvent[] = [];
      for (let i = 0; i < 3; i++) events.push(...step(state, []));
      expect(ofType(events, 'contractFoeGivenUp')).toEqual([]);
      expect(foeHoldsFloor({ state, actor: hero } as unknown as AiCtx)).toBe(true);
      expect(hero.ai.memory.intent?.action).toBe(HUNT);
    });

    it('doesn\u2019t take a hunting pack for the foe\u2019s guard', () => {
      const { state } = hall({ omens, party: [HERO, SECOND] }, 79);
      const [hero, other] = state.party.map((id) => getEntity(state, id) as AiActor) as [AiActor, AiActor];
      const foe = captain(state, 40, true);
      other.inventory = { items: [] };
      setHp(state, other, 0.45);
      const at = { x: hero.pos.x, y: hero.pos.y === 1 ? 2 : 1 };
      const pack = spawnMonster(state, 'monster.pit_badger', 'd1', at, undefined, { groupId: (foe.monster?.groupId ?? 0) + 1, hunter: true });
      expect(Math.max(Math.abs(pack.pos.x - hero.pos.x), Math.abs(pack.pos.y - hero.pos.y))).toBe(1);
      expect(COND_FOE_WAITS.evaluate({ state, actor: hero } as unknown as AiCtx, undefined).ok).toBe(true);
    });

    it.each([1, 2, 3, 4, 5])('ends a hurt party\u2019s hunt by a fight or by the limit, with packs arriving (seed %i)', (seed) => {
      const { state, hero } = hall({ omens, party: [HERO, SECOND], monsters: true, dungeonId: DUNGEON_OLD_DELVE.id }, 79);
      const other = getEntity(state, state.party[1] as EntityId) as AiActor;
      state.seed = seed;
      const foe = captain(state, 40, true);
      setHp(state, other, 0.45);
      const low = other.actor.hp;
      let hunters = 0;
      const events = play(
        state,
        () => {
          hunters = Math.max(hunters, Object.values(state.entities).filter((e) => e.monster?.hunter === true).length);
          if (other.floor === 'd1' && other.actor.hp > low) other.actor.hp = low;
          return state.domains.run.end !== null || state.entities[foe.id] === undefined || (hero.floor !== 'd1' && other.floor !== 'd1');
        },
        1500,
      );
      expect(hunters).toBeGreaterThan(0);
      expect(state.turn).toBeLessThanOrEqual(limit(state) * 2);
      expect(ofType(events, 'stuck').filter((e) => e.action === REST || e.action === 'act.hold_for_contract_foe')).toEqual([]);
    });
  });

  it('yields to fighting', () => {
    const { state, hero } = hall({}, 60);
    captain(state, 40, true);
    const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: hero.pos.x, y: 2 }) as AiActor;
    badger.ai.rules = [];
    expect(decide(state, hero).action).toBe('act.attack_adjacent');
  });

  it('stays on the floor rather than go down while the hunt itself is set aside', () => {
    const { state, hero } = hall({}, 79);
    captain(state, 40, true);
    const hunt = decide(state, hero);
    expect(hunt.action).toBe(HUNT);
    const at = { rule: { ...hunt.rule }, action: HUNT, floor: 'd1', pos: { ...hero.pos }, since: state.turn };
    hero.ai.memory.dropped = { ...at, until: state.turn + 20, backedOff: true };
    expect(decide(state, hero)).toMatchObject({ action: 'act.hold_for_contract_foe', detail: expect.stringContaining('staying on this floor for Captain Morrowless') });
  });

  it('never takes the floor from the player’s orders', () => {
    const { state } = hall({ party: [HERO, SECOND] }, 79);
    captain(state, 40, true);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    const other = getEntity(state, state.party[1] as EntityId) as AiActor;
    other.inventory = { items: [] };
    setHp(state, other, 0.45);
    const ctx = () => ({ state, actor: hero }) as unknown as AiCtx;
    const rows = [COND_FOE_WAITS, COND_FOE_SIGHTED, COND_FOE_HELD];
    expect(rows.map((c) => c.evaluate(ctx(), undefined).ok)).toEqual([true, true, true]);
    possess(state, 0);
    const follower = () => ({ state, actor: other }) as unknown as AiCtx;
    expect(rows.map((c) => c.evaluate(follower(), undefined).ok)).toEqual([false, false, false]);
  });

  it('gives up once the floor’s turns are spent, and lets Delve move on', () => {
    const { state, hero } = hall({}, 60);
    captain(state, 40, true);
    const ctx = () => ({ state, actor: hero }) as unknown as AiCtx;
    expect(COND_FOE_SIGHTED.evaluate(ctx(), undefined).ok).toBe(true);
    expect(foeHoldsFloor(ctx())).toBe(true);
    state.turn += floorNetBudget(state, hero);
    expect(COND_FOE_SIGHTED.evaluate(ctx(), undefined).ok).toBe(false);
    expect(foeHoldsFloor(ctx())).toBe(false);
  });

  it('gets there, and the party walks no flee or backtrack loop on the way', () => {
    const { state, hero } = hall({}, 60);
    captain(state, 40, true);
    const events = play(state, () => Math.abs(hero.pos.x - 40) <= 2, 200);
    expect(ofType(events, 'ruleFired').filter((e) => e.actor === hero.id && e.action !== HUNT && hero.pos.x < 30)).toEqual([]);
  });
});

describe('Delve with a slay contract', () => {
  const delve = { tactics: { stance: 'tactic.delve' } };

  it('explores a floor the foe could be on instead of heading down early', () => {
    const relic = hall({ ...delve, contracts: ['contract.recover_relic'] }, 40);
    expect(decide(relic.state, relic.hero).action).toBe('act.descend');
    const slay = hall(delve, 40);
    expect(decide(slay.state, slay.hero).action).toBe('act.explore');
  });

  it('goes for a foe it has seen there, exploring its way if the map doesn’t lead to the post yet', () => {
    const seen = hall(delve, 70);
    captain(seen.state, 60, true);
    expect(decide(seen.state, seen.hero).action).toBe(HUNT);
    const unmapped = hall(delve, 40);
    captain(unmapped.state, 60, true);
    expect(decide(unmapped.state, unmapped.hero).action).toBe('act.explore');
  });

  it('heads down early again once the foe is dead', () => {
    const { state, hero } = hall({ ...delve, contracts: ['contract.recover_relic', 'contract.slay_morrowless'] }, 40);
    const foe = captain(state, 60, true);
    burn(state, foe);
    expect(decide(state, hero).action).toBe('act.descend');
  });

  it.each(['tactic.delve', 'tactic.reckless'])('%s stays on the floor the foe is on, seen or not', (stance) => {
    for (const sighted of [false, true]) {
      const relic = hall({ tactics: { stance }, contracts: ['contract.recover_relic'] }, 70);
      expect(decide(relic.state, relic.hero).action, stance).toBe('act.descend');
      const slay = hall({ tactics: { stance } }, 70);
      captain(slay.state, 60, sighted);
      expect(decide(slay.state, slay.hero).action, `${stance} ${sighted}`).not.toBe('act.descend');
    }
  });
});

describe('the kill', () => {
  it('is a quest target for as long as the contract is open, so its sleep is fair game', () => {
    expect(isQuestTarget(hall().state, MORROWLESS)).toBe(true);
    expect(isQuestTarget(hall({ contracts: ['contract.recover_relic'] }).state, MORROWLESS)).toBe(false);
  });

  it.each(['nobody', 'the party'])('completes the contract once for a burn that %s set, with the log line', (who) => {
    const { state, hero } = hall();
    const foe = captain(state, 40, true);
    const events = burn(state, foe, who === 'nobody' ? undefined : hero);
    expect(ofType(events, 'killed')).toHaveLength(who === 'nobody' ? 0 : 1);
    expect(ofType(events, 'contractCompleted')).toHaveLength(1);
    expect(state.domains.quests.contracts[0]?.complete).toBe(true);
    expect(snapshot(state).domains.quests.contracts[0]?.complete).toBe(true);
    expect(ofType(play(state, () => state.domains.run.end !== null), 'contractCompleted')).toEqual([]);
    expect(state.domains.run.end?.outcome).toBe('victory');
    expect(runResult(state).extras['track.contracts']).toContainEqual(expect.objectContaining({ contract: 'contract.slay_morrowless', complete: true }));
    const died = ofType(events, 'died').find((e) => e.def === MORROWLESS);
    const line = JSON.stringify(COMBAT_LOG_TEXT.died.text(died as never, () => 'Mira'));
    expect(line).toContain('a contract’s foe');
    expect(line).not.toContain('mini-boss');
  });

  it('counts when the party fells it in play, and is told as a contract’s foe', () => {
    const { state, hero } = hall();
    const foe = captain(state, hero.pos.x + 1, true);
    foe.pos = { x: hero.pos.x, y: 2 };
    foe.actor.hp = 1;
    const events = play(state, (s) => s.domains.run.end !== null);
    expect(ofType(events, 'contractCompleted')).toHaveLength(1);
    // Every contract done, so the party walks out to a victory, and the run summary lists the kill.
    expect(state.domains.run.end?.outcome).toBe('victory');
    expect(runResult(state).extras['track.contracts']).toEqual([expect.objectContaining({ contract: 'contract.slay_morrowless', complete: true })]);
    expect(JSON.stringify(runResult(state))).not.toContain('mini-boss');
    expect(HIGHLIGHT_BOSS_SLAIN.description).toContain('slay contract');
  });
});

describe('the fork to the Chandlery', () => {
  const forks = { [MIDDLE]: 'stratum.chandlery' };
  const tallow = (extra: Partial<RunConfig> = {}): RunConfig => handBuilt({ forks, contracts: ['contract.slay_tallowmere'], ...extra });
  const order = (route: 'usual' | 'alternate'): Command => ({ type: 'orderRoute', floor: 'd1', route });
  const words = (parts: unknown): string => (Array.isArray(parts) ? parts : [parts]).map((p) => (typeof p === 'string' ? p : (p as { label?: string }).label ?? CONTRACTS.get((p as { ref: string }).ref).name)).join('');
  const logged = (table: object, event: SimEvent): string => words((table as Record<string, { text: (e: SimEvent, n: () => string) => unknown }>)[event.type]?.text(event, () => 'Mira'));
  const HIDDEN_FORK = ['############', '#<@@..#..>.#', '#.....+....#', '#.....#..>.#', '############'];

  it('makes her staircase the default, over the preference and the stance', () => {
    for (const routePreference of ['stance', 'usual'] as const) {
      const state = start(tallow({ routePreference, tactics: { stance: 'tactic.plunder' } }));
      expect(plannedRoute(state, 'd1')).toEqual({ route: 'alternate', reason: 'Contract: Slay Nan Tallowmere' });
    }
    expect(plannedRoute(start(tallow({ contracts: ['contract.recover_relic'] })), 'd1').route).toBe('usual');
  });

  it('gives way to the player’s order, which is warned in the log', () => {
    const state = start(tallow());
    const events = step(state, [order('usual')]);
    expect(plannedRoute(state, 'd1')).toEqual({ route: 'usual', reason: 'Your order', ordered: true });
    const ordered = ofType(events, 'routeOrdered')[0] as SimEvent;
    expect(logged(FLOORS_LOG_TEXT, ordered)).toContain('That way fails your contract: Slay Nan Tallowmere.');
    const back = ofType(step(state, [order('alternate')]), 'routeOrdered')[0] as SimEvent;
    expect(logged(FLOORS_LOG_TEXT, back)).not.toContain('fails');
  });

  it('warns on the other staircase only', () => {
    const state = start(tallow());
    const signs = shownSigns(state, 'd1');
    expect(signs?.map((s) => s.fails)).toEqual([['contract.slay_tallowmere'], undefined]);
    expect(signLines('Stairs down', signs?.[0] as never).at(-1)).toBe('Going down here fails your contract: Slay Nan Tallowmere.');
    expect(signLines('Stairs down', signs?.[1] as never).join(' ')).not.toContain('contract');
  });

  it('takes the party down to her on its own', () => {
    const state = start(tallow());
    const events = play(state, () => state.dungeon.routes?.d1 !== undefined);
    expect(state.dungeon.routes?.d1).toBe('alternate');
    expect(ofType(events, 'contractImpossible')).toEqual([]);
    expect(snapshot(state).domains.quests.contracts[0]?.impossible).toBeUndefined();
  });

  it('never leads the party down the usual stairs while the signs are unread, even with them mapped', () => {
    const state = start(tallow({ floorTexts: [HIDDEN_FORK, ...(handBuilt().floorTexts ?? []).slice(1)] }));
    mapFloor(state, 'd1');
    expect(plannedBranch(state, 'd1')).toBe('usual');
    const events = play(state, (s) => getEntity(s, s.party[0] as EntityId).floor !== 'd1');
    expect(state.dungeon.routes?.d1).toBe('alternate');
    expect(floorsWalked(events, state.party[0] as EntityId)[0]).toBe('d2b');
  });

  it('reports the contract as one that can’t be completed once the other way is taken', () => {
    const state = start(tallow());
    step(state, [order('usual')]);
    const events = play(state, () => state.dungeon.routes?.d1 !== undefined);
    expect(state.dungeon.routes?.d1).toBe('usual');
    const lost = ofType(events, 'contractImpossible');
    expect(lost.map((e) => e.contract)).toEqual(['contract.slay_tallowmere']);
    expect(logged(QUESTS_LOG_TEXT, lost[0] as SimEvent)).toBe('Slay Nan Tallowmere can’t be completed this run: the stairs to the Chandlery have collapsed.');
    expect(snapshot(state).domains.quests.contracts[0]).toMatchObject({ impossible: true, complete: false });
    expect(state.domains.run.end).toBeNull();
  });

  it('lets a possessed leader choose', () => {
    const state = start(tallow());
    possess(state, 0);
    takeStairs(state, place(state, 0, 'd1', { x: 9, y: 1 }), 'down');
    expect(state.dungeon.routes?.d1).toBe('usual');
  });
});
