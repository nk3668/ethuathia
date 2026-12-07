/**
 * ETH-198: The Mistcaller (`class.mistcaller`) — class content, issued-only kit/trinket items,
 * starting abilities (Spring Rain & Ember Bolt), Tideweaver class-only role, and headless harness.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  ABILITY_EMBER_BOLT,
  ABILITY_SPRING_RAIN,
  CLASS_MISTCALLER,
  CLASSES,
  ITEMS,
  ROLE_TIDEWEAVER,
  checkContent,
  expectedGrowth,
  proficiencyProblems,
  smithyKitProblems,
} from '../../src/content';
import {
  checkGame,
  checkInvariants,
  chooseRule,
  createRun,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  spawnMonster,
  statValue,
  step,
} from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState } from '../../src/sim';
import { buildHeadlessConfig, headlessParty, parseSimArgs } from '../../tools/headless';
import { reachabilityProblems } from '../../tools/content-reachability';

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const RAT = 'monster.gloam_rat';

const member = (name: string, classId: string, tactics: AdventurerConfig['tactics'] = {}): AdventurerConfig => ({
  name,
  classId,
  raceId: 'race.human',
  tactics,
});

function party(seed: number, ...members: AdventurerConfig[]): { state: RunState; heroes: AiActor[] } {
  const state = createRun({ party: members, floorText: HALL, depth: 1, monsters: false }, seed);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const heroes = state.party.map((id, i) => {
    const h = getEntity(state, id as EntityId) as AiActor;
    h.pos = { x: 1 + i, y: 1 };
    return h;
  });
  return { state, heroes };
}

const foe = (state: RunState, x: number, y = 1, def = RAT): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const maxHp = (state: RunState, e: ActorEntity) => statValue(state, e, 'hp');

describe('Mistcaller content & kit (ETH-198)', () => {
  it('passes checkContent, checkGame, reachabilityProblems, smithyKitProblems, and proficiencyProblems', () => {
    const anything = (kind: string) => ({ kind, has: () => true });
    expect(checkContent(['generation step', 'stat', 'trigger', 'rule condition', 'rule action'].map(anything))).toEqual([]);
    expect(checkGame()).toEqual([]);
    expect(reachabilityProblems()).toEqual([]);
    expect(smithyKitProblems(CLASS_MISTCALLER)).toEqual([]);
    expect(proficiencyProblems(CLASS_MISTCALLER)).toEqual([]);
  });

  it('has the expected attributes, growth budget (3.25), kit, upgrades, trinket, stamp, and no loot on issued items', () => {
    const def = CLASSES.get('class.mistcaller');
    expect(def.attributes).toEqual({ brawn: 5, finesse: 9, wits: 12, grit: 8 });
    const avgGrowth = Object.values(def.growth).reduce((sum, g) => sum + (g === undefined ? 0 : expectedGrowth(g)), 0);
    expect(avgGrowth).toBeCloseTo(3.25, 5);
    expect(def.proficiencies).toEqual(['staff', 'sling', 'light']);
    expect(def.kit).toEqual(['item.sling', 'item.ashwood_staff', 'item.quilted_jerkin']);
    expect(def.kitUpgrade).toEqual({
      weapon: 'item.steambound_staff',
      ranged: 'item.stitched_sling',
      defense: 'item.mistweave_coat',
    });
    expect(def.trinket).toBe('item.sea_glass_pendant');
    expect(def.stamp).toBe('nimble');
    expect(def.abilities).toEqual([ABILITY_SPRING_RAIN.id, ABILITY_EMBER_BOLT.id]);

    for (const id of ['item.steambound_staff', 'item.mistweave_coat', 'item.sea_glass_pendant']) {
      expect(ITEMS.get(id).loot).toBeUndefined();
    }
  });
});

describe('Spring Rain (ETH-198)', () => {
  it('casts on an ally below 80% HP without Renewing and heals 2 HP per turn for 6 turns (12 total)', () => {
    const { state, heroes } = party(1, member('Mis', 'class.mistcaller'), member('Van', 'class.vanguard'));
    const [mis, van] = heroes as [AiActor, AiActor];
    const vanMax = maxHp(state, van);
    van.actor.hp = Math.floor(vanMax * 0.7);
    const startHp = van.actor.hp;

    const decision = chooseRule({ state, actor: mis });
    expect(decision?.request).toEqual({ id: 'cast', ability: ABILITY_SPRING_RAIN.id, target: van.id });

    step(state, [], {
      decide: ({ actor }) => (actor.id === mis.id ? { id: 'cast', ability: ABILITY_SPRING_RAIN.id, target: van.id } : { id: 'wait' }),
    });
    // Mis casts Spring Rain (6 turns, potency 2), then Van takes its own wait turn on the same step (1st tick heals 2 HP).
    expect(van.stats?.statuses.find((s) => s.status === 'status.renewing')).toMatchObject({ remaining: 5, potency: 2 });
    expect(mis.actor.cooldowns?.[ABILITY_SPRING_RAIN.id]).toBe(6);
    expect(mis.actor.mp).toBe(statValue(state, mis, 'mp') - 3);

    // Not recast on an ally already Renewing, even while still below 80% HP.
    mis.actor.cooldowns = {};
    const after = chooseRule({ state, actor: mis });
    expect(after?.request).not.toMatchObject({ id: 'cast', ability: ABILITY_SPRING_RAIN.id });

    // Remaining 5 turns of Renewing complete the full 12 HP total (capped by maxHp).
    for (let t = 0; t < 5; t++) {
      step(state, [], { decide: () => ({ id: 'wait' }) });
    }
    expect(van.actor.hp).toBe(Math.min(vanMax, startHp + 12));
    expect(van.stats?.statuses.some((s) => s.status === 'status.renewing')).toBe(false);
  });

  it('prefers an engaged ally over an unengaged ally when both are below 80% HP', () => {
    const { state, heroes } = party(
      1,
      member('Mis', 'class.mistcaller', { role: 'tactic.damage' }),
      member('Uneng', 'class.vanguard'),
      member('Eng', 'class.reaver'),
    );
    const [mis, uneng, eng] = heroes as [AiActor, AiActor, AiActor];
    moveEntity(state, uneng.id, 'd1', { x: 2, y: 1 });
    moveEntity(state, eng.id, 'd1', { x: 4, y: 1 });
    foe(state, 5, 1);

    // Even with slightly more HP than Uneng, Eng is adjacent to a foe so Spring Rain's prefer: ['engaged', 'lowestHp'] picks Eng first.
    uneng.actor.hp = Math.floor(maxHp(state, uneng) * 0.65);
    eng.actor.hp = Math.floor(maxHp(state, eng) * 0.7);

    const decision = chooseRule({ state, actor: mis });
    expect(decision?.request).toEqual({ id: 'cast', ability: ABILITY_SPRING_RAIN.id, target: eng.id });
  });
});

describe('Ember Bolt (ETH-198)', () => {
  it('deals 2–4 + floor(wits * 0.25) armor-ignoring spell damage up to range 6 and respects the 3 MP reserve', () => {
    const { state, heroes } = party(1, member('Mis', 'class.mistcaller'));
    const [mis] = heroes as [AiActor];
    // At Human Wits 13: floor(13 * 0.25) = 3, so damage is 5..7 regardless of target armor.
    const rat = foe(state, 6, 1);
    rat.actor.hp = 100;
    const beforeHp = rat.actor.hp;

    // With 4 MP (4 - 2 = 2 < 3), Ember Bolt holds back to preserve 3 MP for Spring Rain.
    mis.actor.mp = 4;
    const lowMp = chooseRule({ state, actor: mis });
    expect(lowMp?.request).not.toMatchObject({ id: 'cast', ability: ABILITY_EMBER_BOLT.id });

    // With 5 MP (5 - 2 = 3 >= 3), Ember Bolt fires.
    mis.actor.mp = 5;
    const ready = chooseRule({ state, actor: mis });
    expect(ready?.request).toEqual({ id: 'cast', ability: ABILITY_EMBER_BOLT.id, target: rat.id });

    step(state, [], {
      decide: ({ actor }) => (actor.id === mis.id ? { id: 'cast', ability: ABILITY_EMBER_BOLT.id, target: rat.id } : { id: 'wait' }),
    });
    const dealt = beforeHp - rat.actor.hp;
    expect(dealt).toBeGreaterThanOrEqual(5);
    expect(dealt).toBeLessThanOrEqual(7);
    expect(mis.actor.mp).toBe(3);
    expect(mis.actor.cooldowns?.[ABILITY_EMBER_BOLT.id]).toBe(2);
    expect(ABILITIES.get(ABILITY_EMBER_BOLT.id).range).toBe(6);
  });
});

describe('ROLE_TIDEWEAVER & headless harness (ETH-198)', () => {
  it('tends an ally at 70% HP before casting Ember Bolt, and casts/shoots when no ally needs healing', () => {
    const { state, heroes } = party(1, member('Mis', 'class.mistcaller'), member('Van', 'class.vanguard'));
    const [mis, van] = heroes as [AiActor, AiActor];
    moveEntity(state, van.id, 'd1', { x: 4, y: 1 });
    const rat = foe(state, 5, 1);

    // At 70% HP (between Healer's 60% and Tideweaver's 80%), Tideweaver tends Van with Spring Rain first.
    van.actor.hp = Math.floor(maxHp(state, van) * 0.7);
    const tend = chooseRule({ state, actor: mis });
    expect(tend?.action).toBe('act.tend_ally');
    expect(tend?.rule).toMatchObject({ option: ROLE_TIDEWEAVER.id });
    expect(tend?.request).toEqual({ id: 'cast', ability: ABILITY_SPRING_RAIN.id, target: van.id });

    // Once Van is Renewing (or healthy), Tideweaver yields through hang_back so Ember Bolt fires.
    van.stats?.statuses.push({ status: 'status.renewing', remaining: 4, potency: 2 });
    const bolt = chooseRule({ state, actor: mis });
    expect(bolt?.request).toEqual({ id: 'cast', ability: ABILITY_EMBER_BOLT.id, target: rat.id });

    // With MP below the Ember Bolt reserve, Tideweaver falls through to shoot with its sling.
    mis.actor.mp = 3;
    const shoot = chooseRule({ state, actor: mis });
    expect(shoot?.request).toEqual({ id: 'shoot', target: rat.id });
    expect(checkInvariants(state)).toEqual([]);
  });

  it('fields Mistcaller cleanly via the headless harness --class mistcaller flag', () => {
    const args = parseSimArgs(['--class', 'mistcaller']);
    expect(args.classId).toBe('class.mistcaller');
    const cfg = buildHeadlessConfig({ party: headlessParty(args.party, args.classId ?? undefined) });
    expect(cfg.party[0]?.classId).toBe('class.mistcaller');
    const state = createRun(cfg, 1);
    for (let i = 0; i < 20; i++) step(state, []);
    expect(checkInvariants(state)).toEqual([]);
  });
});
