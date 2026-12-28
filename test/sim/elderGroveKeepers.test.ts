import { describe, expect, it } from 'vitest';
import { ABILITIES, ABILITY_VANGUARD_LAST_BASTION, FEATURE_GROVE_KEEPERS } from '../../src/content';
import type { Pos } from '../../src/core';
import {
  addEntity, createRun, deserialize, encounterPart, getFloor, moveEntity, newAiPart, newStatsPart,
  performAction, perceiveParty, removeEntity, runEffect, serialize, snapshot, spawnMonster, stateHash, step, validateAction,
} from '../../src/sim';
import type { ActorEntity, AiActor, Decide, RunState, SimEventBody } from '../../src/sim';
import { isValidTarget } from '../../src/sim/abilities/targets';
import { defaultPicks, resolveTactics } from '../../src/sim/ai/tactics';
import { chooseTarget } from '../../src/sim/combat/focus';
import { isHostile } from '../../src/sim/combat/rules';
import { strike } from '../../src/sim/combat/strike';
import { createGroundZone, tickGroundZones } from '../../src/sim/combat/zones';
import { bountyViews } from '../../src/sim/quests/bounties';
import { runKills } from '../../src/sim/run/trackers';
import { describeTile } from '../../src/ui/map/scene';
import { enemyInThrowSight } from '../../src/ui/input/targetSight';

const D1 = 'd1';
const RAT = 'monster.gloam_rat';
const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const ALLY = { ...HERO, name: 'Tam' };
const wait: Decide = () => ({ id: 'wait' });

function setup(abilities?: string[]) {
  const state = createRun({
    party: [abilities === undefined ? HERO : { ...HERO, abilities }, ALLY],
    monsters: false,
    bounties: ['bounty.delve_gloam_rats'],
    floorText: [
      '##############################',
      '#@...........................#',
      '#@...........................#',
      '#............................#',
      '#............................#',
      '#............................#',
      '##############################',
    ],
  }, 7);
  const floor = getFloor(state, D1);
  floor.section = {
    type: 'section.elder_grove', side: 'right',
    gate: { x: 1, y: 1 }, approach: { x: 1, y: 2 }, entrance: { x: 2, y: 1 },
    tunnel: [], area: { x: 1, y: 1, w: 28, h: 5 },
    grove: { offer: encounterPart('encounter.grove_keepers', 1), patrol: [] },
  };
  const [hero, ally] = state.party.map((id) => state.entities[id]) as [AiActor, AiActor];
  return { state, floor, hero, ally };
}

function keeper(state: RunState, pos: Pos): ActorEntity {
  return addEntity(state, {
    def: FEATURE_GROVE_KEEPERS.id, floor: D1, pos,
    groveKeeper: { home: pos, patrolAt: 0 },
    actor: { faction: 'party', hp: 20, mp: 0, energy: 100 },
    stats: newStatsPart({ hp: 20, speed: 100, damage: 50, accuracy: 50 }),
    ai: newAiPart(),
  }) as ActorEntity;
}

function rat(state: RunState, pos: Pos): ActorEntity {
  return spawnMonster(state, RAT, D1, pos) as ActorEntity;
}

describe('Grove keepers in combat', () => {
  it('offers hostile aggro, friendly swaps and ordinary ally support, with no party damage', () => {
    const { state, hero } = setup();
    moveEntity(state, hero.id, D1, { x: 2, y: 1 });
    const friend = keeper(state, { x: 3, y: 1 });
    const foe = rat(state, { x: 4, y: 1 });
    const neutral = addEntity(state, {
      def: 'actor.neutral', floor: D1, pos: { x: 5, y: 1 }, actor: { faction: 'neutral', hp: 10, mp: 0, energy: 0 },
    });
    expect(isHostile(foe, friend)).toBe(true);
    expect(isHostile(friend, hero)).toBe(false);
    expect(isHostile(friend, neutral)).toBe(false);
    expect(validateAction(state, hero, { id: 'attack', dir: { x: 1, y: 0 } })).toContain('no enemy');
    expect(validateAction(state, hero, { id: 'swap', dir: { x: 1, y: 0 } })).toBeNull();
    expect(validateAction(state, foe, { id: 'attack', dir: { x: -1, y: 0 } })).toBeNull();
    const heal = ABILITIES.all().find((e) => e.target === 'ally' && e.abilityTags.includes('heal'));
    if (heal === undefined) throw new Error('No ally-healing ability');
    expect(isValidTarget(state, hero, heal, { range: 2 } as never, friend)).toBe(true);

    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);
    const context = { state, self: hero.id, other: friend.id, source: 'test', potency: 1, emit };
    strike(state, hero, friend, emit);
    runEffect(context, { kind: 'damage', amount: 3, to: 'other' });
    runEffect(context, { kind: 'applyStatus', status: 'status.burning', turns: 2, to: 'other' });
    runEffect(context, { kind: 'pushBack', tiles: 2, to: 'other' });
    expect(friend.actor.hp).toBe(20);
    expect(events).toEqual([]);

    // A delayed both-sides zone retains party ownership even when no owner entity is available.
    createGroundZone(state, {
      floor: D1, pos: { ...friend.pos }, radius: 1, turns: 3, name: 'Test fire', source: 'test',
      faction: 'party', owner: 999, affects: 'both',
      effects: [{ kind: 'damage', amount: 2 }, { kind: 'applyStatus', status: 'status.burning', turns: 2 }],
    }, emit);
    expect(friend.actor.hp).toBe(20);
    expect(friend.stats?.statuses).toEqual([]);
    friend.actor.hp = 15;
    runEffect(context, { kind: 'heal', amount: 3, to: 'other' });
    expect(friend.actor.hp).toBe(18);
    runEffect({ ...context, self: foe.id }, { kind: 'damage', amount: 3, to: 'other' });
    expect(friend.actor.hp).toBe(15);
  });

  it('reserves Last Bastion for adventurers', () => {
    const { state, hero, ally } = setup([ABILITY_VANGUARD_LAST_BASTION.id]);
    const friend = keeper(state, { x: 2, y: 1 });
    const foe = rat(state, { x: 3, y: 1 });
    const events: SimEventBody[] = [];
    const damage = (other: number) => runEffect({
      state, self: foe.id, other, source: 'test', potency: 1, emit: (e) => events.push(e),
    }, { kind: 'damage', amount: 50, to: 'other' });

    damage(friend.id);
    expect(friend.actor.hp).toBe(0);
    expect(hero.actor.cooldowns?.[ABILITY_VANGUARD_LAST_BASTION.id]).toBeUndefined();
    damage(ally.id);
    expect(ally.actor.hp).toBe(1);
    expect(events.filter((event) => event.type === 'abilityTriggered')).toEqual([
      expect.objectContaining({ actor: hero.id, other: ally.id, ability: ABILITY_VANGUARD_LAST_BASTION.id }),
    ]);
  });

  it('prioritizes party threats, then visible keeper threats, then the weakest', () => {
    const { state, hero, ally } = setup();
    moveEntity(state, hero.id, D1, { x: 5, y: 3 });
    moveEntity(state, ally.id, D1, { x: 5, y: 5 });
    const friend = keeper(state, { x: 7, y: 2 });
    const attackingAlly = rat(state, { x: 5, y: 4 });
    const attackingKeeper = rat(state, { x: 7, y: 3 });
    const weak = rat(state, { x: 4, y: 1 });
    weak.actor.hp = 1;
    const ctx = { state, actor: hero, tactics: resolveTactics({ ...defaultPicks(HERO.classId), focus: 'tactic.protect_allies' }, HERO.classId) };
    const pick = () => chooseTarget(ctx, [attackingKeeper, attackingAlly, weak])?.target.id;
    expect(pick()).toBe(attackingAlly.id);
    moveEntity(state, ally.id, D1, { x: 17, y: 4 });
    expect(pick()).toBe(attackingKeeper.id);
    moveEntity(state, friend.id, D1, { x: 17, y: 2 });
    expect(pick()).toBe(weak.id);
  });

  it('pays no bounty, kill XP or marked prize for a keeper finishing blow', () => {
    const { state, hero } = setup();
    const friend = keeper(state, { x: 2, y: 1 });
    const foe = rat(state, { x: 3, y: 1 });
    if (foe.monster === undefined) throw new Error('No monster part');
    foe.monster.prize = { source: 'encounter.challenge_stone', xpPerDepth: 28, mastery: 75, fragments: 10 };
    foe.actor.hp = 1;
    const decide: Decide = ({ actor }) => actor.id === friend.id ? { id: 'attack', dir: { x: 1, y: 0 } } : { id: 'wait' };
    const events = [];
    for (let i = 0; i < 8 && state.entities[foe.id] !== undefined; i++) events.push(...step(state, [], { decide }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'killed', killer: friend.id, byParty: false }));
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'prizeWon' }));
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'xpGranted' }));
    expect(runKills(state)).toBe(0);
    expect(bountyViews(state)?.[0]?.current).toBe(0);

    moveEntity(state, state.party[1] as number, D1, { x: 5, y: 5 });
    const second = rat(state, { x: 1, y: 2 });
    second.actor.hp = 1;
    const finish: Decide = ({ actor }) => actor.id === hero.id ? { id: 'attack', dir: { x: 0, y: 1 } } : { id: 'wait' };
    for (let i = 0; i < 8 && state.entities[second.id] !== undefined; i++) step(state, [], { decide: finish });
    expect(runKills(state)).toBe(1);
    expect(bountyViews(state)?.[0]?.current).toBe(1);
  });

  it('keeps delayed damage from a fallen keeper ineligible for a marked prize', () => {
    const { state } = setup();
    const friend = keeper(state, { x: 2, y: 1 });
    const foe = rat(state, { x: 3, y: 1 });
    if (foe.monster === undefined) throw new Error('No monster part');
    foe.monster.prize = { source: 'encounter.challenge_stone', xpPerDepth: 28, mastery: 75, fragments: 10 };
    foe.actor.hp = 2;
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => events.push(e);
    createGroundZone(state, {
      floor: D1, pos: { ...foe.pos }, radius: 0, turns: 3, name: 'Test field', source: 'test',
      faction: 'party', owner: friend.id, affects: 'foes', effects: [{ kind: 'damage', amount: 1 }],
    }, emit);
    expect(foe.actor.hp).toBe(1);
    removeEntity(state, friend.id);
    state.turn++;
    tickGroundZones(state, emit);
    expect(state.entities[foe.id]).toBeUndefined();
    expect(events.some((e) => e.type === 'prizeWon' || e.type === 'fragmentsAwarded')).toBe(false);
  });

  it('reports a visible fall without naming an attacker outside party sight', () => {
    const { state, hero, ally } = setup();
    hero.stats = newStatsPart({ hp: hero.actor.hp, speed: 100, sight: 1 });
    moveEntity(state, ally.id, D1, { x: 23, y: 5 });
    const friend = keeper(state, { x: 2, y: 1 });
    keeper(state, { x: 25, y: 1 });
    const foe = rat(state, { x: 3, y: 1 });
    foe.stats = newStatsPart({ hp: 10, speed: 100, accuracy: 50, damage: 50 });
    friend.actor.hp = 1;
    const decide: Decide = ({ actor }) => actor.id === foe.id ? { id: 'attack', dir: { x: -1, y: 0 } } : { id: 'wait' };
    const events = [];
    for (let i = 0; i < 8 && state.entities[friend.id] !== undefined; i++) events.push(...step(state, [], { decide }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'died', actor: friend.id, killer: null, cause: 'combat.unknown' }));
    expect(events.some((e) => e.type === 'killed' && e.victim === friend.id)).toBe(false);
  });

  it('reports loss only when every fall was witnessed, then leaves no greeting', () => {
    const { state, floor, hero } = setup();
    const a = keeper(state, { x: 2, y: 1 });
    const b = keeper(state, { x: 3, y: 1 });
    a.actor.hp = 0;
    b.actor.hp = 0;
    const events = step(state, [], { decide: wait });
    expect(events.filter((e) => e.type === 'groveOfferLost')).toHaveLength(1);
    expect(floor.section?.grove).toMatchObject({ lost: true, lossKnown: true });
    expect(validateAction(state, hero, { id: 'interact' })).toContain('nothing');
  });

  it('shows and names only visible keepers and keeps a remote lost offer out of public events', () => {
    const { state, floor, hero } = setup();
    const local = keeper(state, { x: 2, y: 1 });
    const unseen = keeper(state, { x: 20, y: 1 });
    const remote = rat(state, { x: 21, y: 1 });
    perceiveParty(state);
    const view = snapshot(state);
    expect(view.floor.actors.filter((e) => e.groveKeeper === true).map((e) => e.id)).toEqual([local.id]);
    expect(describeTile(view, local.pos)?.things).toContain('Grove keeper (friendly), 20/20 HP');
    expect(enemyInThrowSight(view, hero.id)).toBe(false);
    unseen.actor.hp = 1;
    remote.actor.energy = 100;
    remote.stats = newStatsPart({ hp: 10, speed: 100, damage: 50, accuracy: 50 });
    const attack: Decide = ({ actor }) => actor.id === remote.id ? { id: 'attack', dir: { x: -1, y: 0 } } : { id: 'wait' };
    const events = [];
    for (let i = 0; i < 8 && state.entities[unseen.id] !== undefined; i++) events.push(...step(state, [], { decide: attack }));
    expect(state.entities[unseen.id]).toBeUndefined();
    expect(events.some((e) => ('target' in e && e.target === unseen.id) || ('actor' in e && e.actor === unseen.id) ||
      ('victim' in e && e.victim === unseen.id))).toBe(false);

    local.actor.hp = 0;
    const lastFall = step(state, [], { decide: wait });
    expect(lastFall).toContainEqual(expect.objectContaining({ type: 'died', actor: local.id, name: 'Grove keeper' }));
    expect(lastFall.some((e) => e.type === 'groveOfferLost')).toBe(false);
    expect(floor.section?.grove).toMatchObject({ lost: true });
    const copy = deserialize(serialize(state));
    expect(stateHash(copy)).toBe(stateHash(state));
    const greeting: SimEventBody[] = [];
    performAction(copy, copy.entities[hero.id] as ActorEntity, { id: 'interact' }, (e) => greeting.push(e));
    expect(greeting.some((e) => e.type === 'encounterUsed')).toBe(false);
  });
});
