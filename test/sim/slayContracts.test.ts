/**
 * Slay contracts (ETH-026): where the named foe stands, how its death counts, how the party goes
 * after it and what it does to a route fork, with fixed seeds and hand-built maps.
 */
import { describe, expect, it } from 'vitest';
import { ARTIFACTS, CONTRACTS, defineDungeon, DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, MONSTERS } from '../../src/content';
import {
  checkInvariants,
  clampVitals,
  createRun,
  ensureFloor,
  floorNetBudget,
  floorSpan,
  getEntity,
  getMemory,
  moveEntity,
  runResult,
  snapshot,
  spawnMonster,
  statValue,
  step,
} from '../../src/sim';
import type { ActorEntity, AiActor, AiCtx, Command, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { isBossGroup } from '../../src/sim/combat/miniBoss';
import { plannedBranch, plannedRoute } from '../../src/sim/floors/routeChoice';
import { shownSigns } from '../../src/sim/floors/forkSigns';
import { mapFloor } from '../../src/sim/floors/mapReveal';
import { syncContracts } from '../../src/sim/quests/contracts';
import { foeDepth } from '../../src/sim/quests/foePlan';
import { COND_FOE_SIGHTED, foeHoldsFloor } from '../../src/sim/quests/foeRules';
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

  it('waits at the post while it is nowhere in sight', () => {
    const { state, hero } = hall({}, 60);
    captain(state, 70, true, 40);
    moveEntity(state, hero.id, 'd1', { x: 39, y: 2 });
    expect(decide(state, hero)).toMatchObject({ action: HUNT, detail: expect.stringContaining('waiting at Captain Morrowless’s post for it to show') });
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

  it('yields to healing, and to being too hurt to go back', () => {
    const hurt = hall({}, 60);
    captain(hurt.state, 40, true);
    hurt.hero.inventory = { items: [{ def: 'item.mending_draught', qty: 1 }] };
    clampVitals(hurt.state, hurt.hero);
    hurt.hero.actor.hp = Math.round(statValue(hurt.state, hurt.hero, 'hp') * 0.3);
    expect(decide(hurt.state, hurt.hero).action).toBe('act.quaff_healing');

    const worn = hall({}, 60);
    captain(worn.state, 40, true);
    worn.hero.actor.hp = Math.round(statValue(worn.state, worn.hero, 'hp') * 0.4);
    expect(decide(worn.state, worn.hero).action).not.toBe(HUNT);
  });

  it('yields to fighting', () => {
    const { state, hero } = hall({}, 60);
    captain(state, 40, true);
    const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: hero.pos.x, y: 2 }) as AiActor;
    badger.ai.rules = [];
    expect(decide(state, hero).action).toBe('act.attack_adjacent');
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
    foe.actor.hp = 0;
    syncContracts(state, () => undefined, [{ type: 'killed', actor: foe.id, victimDef: MORROWLESS, killer: null, byParty: false, floor: 'd1', pos: foe.pos, turn: state.turn } as unknown as SimEvent]);
    expect(decide(state, hero).action).toBe('act.descend');
  });
});

describe('the kill', () => {
  it('completes the contract for good whoever deals it, with the log line', () => {
    for (const byParty of [true, false]) {
      const { state, hero } = hall();
      const foe = captain(state, 40, true);
      const events: SimEvent[] = [];
      const killed = { type: 'killed', actor: foe.id, victimDef: MORROWLESS, killer: byParty ? hero.id : null, byParty, floor: 'd1', pos: foe.pos, turn: state.turn };
      syncContracts(state, (e) => void events.push({ ...e, turn: state.turn }), [killed as unknown as SimEvent]);
      expect(events.map((e) => e.type)).toContain('contractCompleted');
      expect(state.domains.quests.contracts[0]?.complete).toBe(true);
      expect(snapshot(state).domains.quests.contracts[0]?.complete).toBe(true);
    }
    expect(QUESTS_LOG_TEXT.contractCompleted).toBeDefined();
  });

  it('counts when the party fells it in play', () => {
    const { state, hero } = hall();
    const foe = captain(state, hero.pos.x + 1, true);
    foe.pos = { x: hero.pos.x, y: 2 };
    foe.actor.hp = 1;
    const events = play(state, (s) => s.domains.run.end !== null);
    expect(ofType(events, 'contractCompleted')).toHaveLength(1);
    // Every contract done, so the party walks out to a victory, and the run summary lists the kill.
    expect(state.domains.run.end?.outcome).toBe('victory');
    expect(runResult(state).extras['track.contracts']).toEqual([expect.objectContaining({ contract: 'contract.slay_morrowless', complete: true })]);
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
