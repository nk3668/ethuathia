/** ETH-331: a fresh melee Vanguard can close on the retreating Thurifer with the ordinary AI. */
import { describe, expect, it } from 'vitest';
import { applyStatus, checkInvariants, chooseRule, createGroundZone, createRun, deserialize, getEntity, moveEntity, newItem, perceiveParty, RULE_ACTIONS, serialize, spawnMonster, stateHash, step, ZONE_HUNT_TURNS } from '../../src/sim';
import type { AdventurerConfig, AiActor, RunState, SimEvent } from '../../src/sim';

const HERO = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const TAR = 'item.hobbling_tar';
const TONIC = 'item.quickstep_tonic';
const WALL = '#'.repeat(100);
const CORRIDOR = [WALL, '#@' + '.'.repeat(97) + '#', WALL];

function setupPursuer(adventurer: AdventurerConfig, supplies: string[] = []) {
  const state = createRun({ party: [adventurer], depth: 1, floorTexts: [CORRIDOR], monsters: false, startStock: supplies.map((item) => ({ item, qty: 1 })) }, 11);
  const hero = getEntity(state, state.party[0] as number) as AiActor;
  const owner = spawnMonster(state, 'monster.thurifer', hero.floor, { x: 5, y: 1 }) as AiActor;
  perceiveParty(state);
  hero.ai.memory.zoneDodge = { floor: hero.floor, leaves: 0, since: state.turn, tolerate: { until: state.turn + 40 } };
  createGroundZone(state, { floor: hero.floor, pos: hero.pos, radius: 1, turns: 5, name: 'Censer smoke', source: 'ability.m_smothering_censer', faction: 'monster', owner: owner.id, affects: 'foes', effects: [{ kind: 'applyStatus', status: 'status.queasy', turns: 3 }] }, () => undefined);
  return { state, hero, owner };
}

function setup(supplies: string[] = []) {
  // Bulwark uses tar through its own control tactic. Tank exercises the baseline pursuit.
  const adventurer = supplies.includes(TAR) ? { ...HERO, tactics: { role: 'tactic.tank' } } : HERO;
  return setupPursuer(adventurer, supplies);
}

function huntEvents(state: RunState, hero: AiActor, owner: AiActor): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < 80; i++) {
    events.push(...step(state, []));
    if (events.some((e) => e.type === 'attacked' && e.actor === hero.id && e.target === owner.id)) break;
  }
  return events;
}

describe('speed supplies on the zone-owner chase', () => {
  it.each([TAR, TONIC, undefined])('catches a real retreating Thurifer with supply %s', (supply) => {
    const supplies = supply === undefined ? [] : [supply];
    const { state, hero, owner } = setup(supplies);
    const events = huntEvents(state, hero, owner);
    const attack = events.find((e) => e.type === 'attacked' && e.actor === hero.id && e.target === owner.id);
    if (attack === undefined) throw new Error('Vanguard never landed a melee blow');
    if (supply === undefined) {
      const selfSlow = events.findIndex((e) => e.type === 'statusApplied' && e.actor === owner.id && e.selfApplied === true && e.status === 'status.hobbled' && e.visible !== false);
      expect(selfSlow).toBeGreaterThanOrEqual(0);
      expect(selfSlow).toBeLessThan(events.indexOf(attack));
    }
    expect(events.some((e) => e.type === 'moved' && e.actor === owner.id && e.to.x > e.from.x)).toBe(true);
    if (supply === TAR) {
      expect(events.some((e) => e.type === 'thrown' && e.actor === hero.id && e.target === owner.id)).toBe(true);
      expect(events.some((e) => e.type === 'ruleFired' && e.actor === hero.id && e.action === 'act.hunt_zone_owner' && e.detail.includes('slowing'))).toBe(true);
    }
    if (supply === TONIC) expect(events.some((e) => e.type === 'ruleFired' && e.actor === hero.id && e.action === 'act.hunt_zone_owner' && e.detail.includes('speeding up'))).toBe(true);
    expect(owner.pos.x).toBeLessThan(90);
    expect(events.filter((e) => e.type === 'ruleFired' && e.actor === hero.id && e.action === 'act.hunt_zone_owner').length).toBeLessThan(ZONE_HUNT_TURNS);
    expect(events.some((e) => e.type === 'stuck' && e.action === 'act.hunt_zone_owner')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('hunts with the real Lorekeeper kit when Tank and Front line are selected', () => {
    const { state, hero, owner } = setupPursuer({
      ...HERO,
      classId: 'class.lorekeeper',
      tactics: { role: 'tactic.tank', range: 'tactic.front_line' },
    });
    expect(hero.inventory?.equipped?.mainHand?.def).toBe('item.ashwood_staff');
    expect(hero.inventory?.items.filter((item) => item.def === 'item.thunderpod' || item.def === TAR)).toMatchObject([
      { def: 'item.thunderpod', qty: 1, kit: true },
      { def: TAR, qty: 1, kit: true },
    ]);
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.hunt_zone_owner');
    expect(choice?.request).toMatchObject({ id: 'throw', target: owner.id });
    const events = huntEvents(state, hero, owner);
    expect(events.some((event) => event.type === 'thrown' && event.actor === hero.id && event.target === owner.id && event.item === TAR)).toBe(true);
    expect(events.some((event) => event.type === 'statusApplied' && event.actor === owner.id && event.status === 'status.hobbled' && event.selfApplied !== true)).toBe(true);
    expect(events.some((event) => event.type === 'attacked' && event.actor === hero.id && event.target === owner.id && event.ranged !== true)).toBe(true);
    expect(hero.inventory?.items.some((item) => item.def === 'item.thunderpod')).toBe(true);
    expect(owner.pos.x).toBeLessThan(90);
    expect(events.some((event) => event.type === 'stuck' && event.action === 'act.hunt_zone_owner')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('prefers tar and saves the tonic while the owner is impaired', () => {
    const { state, hero, owner } = setup([TONIC, TAR]);
    const request = () => chooseRule({ state, actor: hero })?.request;
    expect(request()).toEqual({ id: 'throw', index: 1, target: owner.id });
    applyStatus(state, owner, 'status.hobbled', 3, () => undefined);
    expect(request()?.id).toBe('move');
    for (const status of ['status.stunned', 'status.rooted', 'status.chilled']) {
      if (owner.stats === undefined) throw new Error('owner has no stats');
      owner.stats.statuses = [];
      applyStatus(state, owner, status, 3, () => undefined);
      expect(request()?.id).toBe('move');
    }
    applyStatus(state, hero, 'status.hasted', 5, () => undefined);
    expect(request()?.id).toBe('move');
  });

  it('walks at distance two, and uses haste when the owner is outside throwing range', () => {
    const { state, hero, owner } = setup([TAR, TONIC]);
    moveEntity(state, owner.id, hero.floor, { x: 3, y: 1 });
    expect(chooseRule({ state, actor: hero })?.request.id).toBe('move');
    moveEntity(state, owner.id, hero.floor, { x: 7, y: 1 });
    expect(chooseRule({ state, actor: hero })?.request).toEqual({ id: 'use', index: 1 });
    moveEntity(state, owner.id, hero.floor, { x: 30, y: 1 });
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.hunt_zone_owner');
  });

  it('ignores unknown item types and makes the same decision regardless of hidden properties (section 11.6)', () => {
    const decide = (def: string, typeKnown: boolean, blessing?: 'blessed' | 'cursed') => {
      const { state, hero } = setup();
      if (typeKnown) state.domains.items.identifiedTypes.push(def);
      if (hero.inventory === undefined) throw new Error('hero has no inventory');
      hero.inventory.items = [{ def, qty: 1, identified: false, ...(blessing === undefined ? {} : { blessing }) }];
      return chooseRule({ state, actor: hero });
    };
    const unknown = decide(TONIC, false);
    expect(unknown?.request.id).toBe('move');
    expect(decide('item.mending_draught', false)).toEqual(unknown);
    const known = decide(TONIC, true);
    expect(known?.request).toEqual({ id: 'use', index: 0 });
    expect(decide(TONIC, true, 'blessed')).toEqual(known);
    expect(decide(TONIC, true, 'cursed')).toEqual(known);
  });

  it('still leaves a damaging zone and handles urgent healing before pursuing', () => {
    const { state, hero, owner } = setup([TAR, TONIC]);
    state.domains.combat.zones = undefined;
    createGroundZone(state, { floor: hero.floor, pos: hero.pos, radius: 1, turns: 5, name: 'Burning ground', source: 'ability.test', faction: 'monster', owner: owner.id, affects: 'foes', effects: [{ kind: 'damage', amount: 3 }] }, () => undefined);
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.leave_zone');
    hero.actor.hp = 1;
    hero.inventory?.items.push(newItem('item.mending_draught', 1));
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.hunt_zone_owner');
  });

  it('never hunts with a ranged weapon or a rooted pursuer, even with speed supplies', () => {
    const { state, hero } = setup([TAR, TONIC]);
    const hunt = () => RULE_ACTIONS.get('act.hunt_zone_owner').resolve({ state, actor: hero }, {});
    const equipped = hero.inventory?.equipped;
    if (equipped?.mainHand === undefined) throw new Error('Vanguard has no weapon');
    const weapon = equipped.mainHand;
    equipped.mainHand = newItem('item.shortbow', 1);
    expect(hunt()).toBeNull();
    equipped.mainHand = weapon;
    applyStatus(state, hero, 'status.rooted', 3, () => undefined);
    expect(hunt()).toBeNull();
  });

  it('replays the same chase after a save with the self-slow and hunt active', () => {
    const { state, hero, owner } = setup([TONIC]);
    step(state, []);
    expect(hero.ai.memory.zoneDodge?.hunt).toBeGreaterThan(0);
    for (let i = 0; i < 4 && !owner.stats?.statuses.some((s) => s.status === 'status.hobbled'); i++) step(state, []);
    expect(owner.stats?.statuses.some((s) => s.status === 'status.hobbled')).toBe(true);
    const copy = deserialize(serialize(state));
    expect(huntEvents(copy, getEntity(copy, hero.id) as AiActor, getEntity(copy, owner.id) as AiActor)).toEqual(huntEvents(state, hero, owner));
    expect(stateHash(copy)).toEqual(stateHash(state));
  });
});
