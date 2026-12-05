/**
 * Edge cases of the ability engine (ETH-037): every use-when clause true and false (including the
 * `atMost: 0` boundary), targeting (range edge, sight, sides, `notSelf`, area membership),
 * cooldown timing, push-back against doors, bodies and diagonals, and how Silenced, Stunned, Rooted
 * and a Ward interact with casts and triggers.
 */
import { describe, expect, it } from 'vitest';
import { defineAbility } from '../../src/content';
import type { AbilityDef, Clause } from '../../src/content';
import { createRun, getEntity, getFloor, getMemory, spawnMonster, step, validateAction, waitDecide } from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { resolveAbility } from '../../src/sim/abilities/state';
import { affectedSet, isValidTarget, validTargets } from '../../src/sim/abilities/targets';
import { judgeClause } from '../../src/sim/abilities/useWhen';
import { runEffect } from '../../src/sim/stats/effects';
import { applyStatus } from '../../src/sim/stats/statuses';

const base = { tags: [] as string[], hint: 'Test.', description: 'Test.' };
const mk = (id: string, patch: Partial<AbilityDef>): AbilityDef =>
  defineAbility({ ...base, id: `ability.edge_${id}`, name: `Edge ${id}`, abilityTags: ['heal'], cooldown: 4, effects: [{ effect: { kind: 'heal', amount: 4, to: 'other' } }], ...patch } as AbilityDef);

const ALLY = mk('ally', { target: 'ally', range: 3, useWhen: [[{ kind: 'hpBelow', percent: 70 }]] });
const OTHER = mk('other', { target: 'ally', range: 3, notSelf: true, useWhen: [[{ kind: 'hpBelow', percent: 70 }]] });
const AREA = mk('area', { target: 'alliesAround', radius: 2, useWhen: [[{ kind: 'hpBelow', percent: 70 }]] });
const FOE = mk('foe', { abilityTags: ['damage'], target: 'enemy', range: 5, effects: [{ effect: { kind: 'damage', amount: 2, to: 'other' } }], useWhen: [[{ kind: 'foesInSight' }]] });
const FOES = mk('foes', { abilityTags: ['damage'], target: 'enemiesAround', radius: 3, effects: [{ effect: { kind: 'damage', amount: 2, to: 'other' } }], useWhen: [[{ kind: 'foesInSight' }]] });
const SELF = mk('self', { target: 'self', effects: [{ effect: { kind: 'heal', amount: 3 } }], useWhen: [[{ kind: 'selfHpBelow', percent: 50 }]] });
const BASTION = mk('bastion', {
  abilityTags: ['buff'], trigger: 'allyWouldFall', radius: 3, cooldown: 50, intercept: { leaveAt: 1 },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 3, to: 'other' } }]
});
const TITHE = mk('tithe', { trigger: 'kill', cooldown: 4, effects: [{ effect: { kind: 'heal', amount: 3 } }] });

const member = (name: string, abilities: string[] = []): AdventurerConfig => ({ name, classId: 'class.vanguard', raceId: 'race.human', abilities });

function build(rows: string[], party: AdventurerConfig[]): { state: RunState; heroes: AiActor[] } {
  const state = createRun({ party, floorText: rows, depth: 1, monsters: false }, 1);
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const heroes = state.party.map((id) => {
    const h = getEntity(state, id as EntityId) as AiActor;
    h.actor.mp = 5;
    return h;
  });
  return { state, heroes };
}
const W = 30;
const wall = '#'.repeat(W);
const open = (rows = 5) => [wall, ...Array.from({ length: rows }, (_, i) => `#${i === 0 ? '@' : '.'}${'.'.repeat(W - 3)}#`), wall];
const place = (e: ActorEntity, x: number, y: number) => {
  e.pos = { x, y };
};
const foe = (state: RunState, x: number, y: number, def = 'monster.gloam_rat'): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const events = () => {
  const out: SimEvent[] = [];
  return { out, emit: (e: Omit<SimEvent, 'turn'>) => out.push({ ...e, turn: 0 } as SimEvent) };
};
const types = (list: SimEvent[], type: string) => list.filter((e) => e.type === type);

describe('use-when clauses', () => {
  const judge = (state: RunState, caster: ActorEntity, def: AbilityDef, clause: Clause, primary?: ActorEntity) => {
    const res = resolveAbility(state, caster, def);
    return judgeClause({ state, caster, def, res, affected: affectedSet(state, caster, def, res, primary) }, clause).ok;
  };

  it('selfHpBelow and mpLeft read the caster', () => {
    const { state, heroes } = build(open(), [member('Mira')]);
    const [mira] = heroes as [AiActor];
    mira.actor.hp = 1;
    expect(judge(state, mira, SELF, { kind: 'selfHpBelow', percent: 50 })).toBe(true);
    mira.actor.hp = 10_000;
    expect(judge(state, mira, SELF, { kind: 'selfHpBelow', percent: 50 })).toBe(false);
    const res = resolveAbility(state, mira, FOE);
    mira.actor.mp = res.mp + 2;
    expect(judge(state, mira, FOE, { kind: 'mpLeft', atLeast: 2 })).toBe(true);
    expect(judge(state, mira, FOE, { kind: 'mpLeft', atLeast: 3 })).toBe(false);
  });

  it('foesInSight and foesNear count, with atMost 0 meaning "none"', () => {
    const { state, heroes } = build(open(), [member('Mira')]);
    const [mira] = heroes as [AiActor];
    place(mira, 1, 1);
    expect(judge(state, mira, FOE, { kind: 'foesInSight', atMost: 0 })).toBe(true);
    expect(judge(state, mira, FOE, { kind: 'foesInSight' })).toBe(false);
    foe(state, 4, 1);
    foe(state, 7, 1);
    expect(judge(state, mira, FOE, { kind: 'foesInSight' })).toBe(true);
    expect(judge(state, mira, FOE, { kind: 'foesInSight', atLeast: 2 })).toBe(true);
    expect(judge(state, mira, FOE, { kind: 'foesInSight', atLeast: 3 })).toBe(false);
    expect(judge(state, mira, FOE, { kind: 'foesInSight', atMost: 0 })).toBe(false);
    expect(judge(state, mira, FOE, { kind: 'foesNear', within: 3 })).toBe(true);
    expect(judge(state, mira, FOE, { kind: 'foesNear', within: 2 })).toBe(false);
    expect(judge(state, mira, FOE, { kind: 'foesNear', within: 2, atMost: 0 })).toBe(true);
    expect(judge(state, mira, FOE, { kind: 'foesNear', within: 3, atMost: 0 })).toBe(false);
  });

  it('affectedAtLeast, hpBelow and lacksStatus count the affected set', () => {
    const { state, heroes } = build(open(), [member('Mira'), member('Bram'), member('Cole')]);
    const [mira, bram, cole] = heroes as [AiActor, AiActor, AiActor];
    place(mira, 1, 1);
    place(bram, 2, 1);
    place(cole, 3, 1);
    expect(judge(state, mira, AREA, { kind: 'affectedAtLeast', n: 3 })).toBe(true);
    expect(judge(state, mira, AREA, { kind: 'affectedAtLeast', n: 4 })).toBe(false);
    bram.actor.hp = 1;
    expect(judge(state, mira, AREA, { kind: 'hpBelow', percent: 70 })).toBe(true);
    expect(judge(state, mira, AREA, { kind: 'hpBelow', percent: 70, atLeast: 2 })).toBe(false);
    cole.actor.hp = 1;
    expect(judge(state, mira, AREA, { kind: 'hpBelow', percent: 70, atLeast: 2 })).toBe(true);
    expect(judge(state, mira, AREA, { kind: 'lacksStatus', status: 'status.hasted', atLeast: 3 })).toBe(true);
    applyStatus(state, bram, 'status.hasted', 5, () => undefined);
    expect(judge(state, mira, AREA, { kind: 'lacksStatus', status: 'status.hasted', atLeast: 3 })).toBe(false);
    expect(judge(state, mira, AREA, { kind: 'lacksStatus', status: 'status.hasted', atLeast: 2 })).toBe(true);
  });

  it('isSelf holds only when the target is the caster', () => {
    const { state, heroes } = build(open(), [member('Mira'), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    place(mira, 1, 1);
    place(bram, 2, 1);
    expect(judge(state, mira, ALLY, { kind: 'isSelf' }, mira)).toBe(true);
    expect(judge(state, mira, ALLY, { kind: 'isSelf' }, bram)).toBe(false);
    expect(judge(state, mira, SELF, { kind: 'isSelf' })).toBe(true);
    expect(judge(state, mira, AREA, { kind: 'isSelf' })).toBe(false);
  });

  it('statusWouldLand, isCaster, hitsAlly and armorAtLeast judge the foes affected', () => {
    const { state, heroes } = build(open(), [member('Mira'), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    place(mira, 1, 1);
    place(bram, 2, 1);
    const stun = mk('stunner', { abilityTags: ['control'], target: 'enemiesAround', radius: 6, effects: [{ effect: { kind: 'applyStatus', status: 'status.stunned', turns: 2, to: 'other' } }], useWhen: [[{ kind: 'foesInSight' }]] });
    const rat = foe(state, 6, 1);
    const toad = foe(state, 7, 2, 'monster.mire_toad');
    expect(judge(state, mira, stun, { kind: 'statusWouldLand', atLeast: 2 })).toBe(true);
    applyStatus(state, rat, 'status.stunned', 2, () => undefined);
    expect(judge(state, mira, stun, { kind: 'statusWouldLand', atLeast: 2 })).toBe(false);
    expect(judge(state, mira, stun, { kind: 'statusWouldLand' })).toBe(true);
    const foes = mk('foes2', { abilityTags: ['damage'], target: 'enemiesAround', radius: 8, effects: [{ effect: { kind: 'damage', amount: 1, to: 'other' } }], useWhen: [[{ kind: 'foesInSight' }]] });
    expect(judge(state, mira, foes, { kind: 'isCaster' })).toBe(true);
    expect(judge(state, mira, foes, { kind: 'isCaster', atLeast: 2 })).toBe(false);
    expect(judge(state, mira, foes, { kind: 'hitsAlly' })).toBe(false);
    place(toad, 3, 1);
    expect(judge(state, mira, foes, { kind: 'hitsAlly' })).toBe(true);
    expect(judge(state, mira, foes, { kind: 'hitsAlly', allyBelow: 50 })).toBe(false);
    bram.actor.hp = 1;
    expect(judge(state, mira, foes, { kind: 'hitsAlly', allyBelow: 50 })).toBe(true);
    expect(judge(state, mira, foes, { kind: 'armorAtLeast', armor: 1000 })).toBe(false);
    expect(judge(state, mira, foes, { kind: 'armorAtLeast', armor: 0 })).toBe(true);
  });
});

describe('targeting', () => {
  it('reaches exactly to its range, and no farther', () => {
    const { state, heroes } = build(open(), [member('Mira', [ALLY.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    place(mira, 1, 1);
    const res = resolveAbility(state, mira, ALLY);
    place(bram, 4, 1);
    expect(isValidTarget(state, mira, ALLY, res, bram)).toBe(true);
    place(bram, 5, 1);
    expect(isValidTarget(state, mira, ALLY, res, bram)).toBe(false);
    place(bram, 4, 4);
    expect(isValidTarget(state, mira, ALLY, res, bram)).toBe(true);
  });

  it('does not see through a wall', () => {
    const room = [wall, `#@.....#${'.'.repeat(W - 9)}#`, `#......#${'.'.repeat(W - 9)}#`, wall];
    const { state, heroes } = build(room, [member('Mira', [ALLY.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    place(mira, 5, 1);
    place(bram, 8, 1);
    const res = resolveAbility(state, mira, ALLY);
    expect(isValidTarget(state, mira, ALLY, res, bram)).toBe(false);
    expect(validTargets(state, mira, ALLY, res).map((e) => e.id)).toEqual([mira.id]);
  });

  it('refuses the wrong side, the dead and (notSelf) the caster', () => {
    const { state, heroes } = build(open(), [member('Mira', [ALLY.id, OTHER.id, FOE.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    place(mira, 1, 1);
    place(bram, 2, 1);
    const rat = foe(state, 3, 1);
    const ally = resolveAbility(state, mira, ALLY);
    const other = resolveAbility(state, mira, OTHER);
    const bolt = resolveAbility(state, mira, FOE);
    expect(isValidTarget(state, mira, ALLY, ally, rat)).toBe(false);
    expect(isValidTarget(state, mira, FOE, bolt, bram)).toBe(false);
    expect(isValidTarget(state, mira, FOE, bolt, rat)).toBe(true);
    expect(isValidTarget(state, mira, ALLY, ally, mira)).toBe(true);
    expect(isValidTarget(state, mira, OTHER, other, mira)).toBe(false);
    expect(validTargets(state, mira, OTHER, other).map((e) => e.id)).toEqual([bram.id]);
    bram.actor.hp = 0;
    expect(isValidTarget(state, mira, ALLY, ally, bram)).toBe(false);
  });

  it('an area of allies includes the caster and stops at its radius', () => {
    const { state, heroes } = build(open(), [member('Mira', [AREA.id]), member('Bram'), member('Cole')]);
    const [mira, bram, cole] = heroes as [AiActor, AiActor, AiActor];
    place(mira, 1, 1);
    place(bram, 3, 1);
    place(cole, 4, 1);
    const res = resolveAbility(state, mira, AREA);
    expect(affectedSet(state, mira, AREA, res).map((e) => e.id)).toEqual([mira.id, bram.id]);
    const foes = resolveAbility(state, mira, FOES);
    foe(state, 4, 2);
    foe(state, 5, 2);
    expect(affectedSet(state, mira, FOES, foes)).toHaveLength(1);
  });
});

describe('cooldowns', () => {
  const left = (e: ActorEntity, id: string) => e.actor.cooldowns?.[id] ?? 0;

  it('a Hasted caster’s cooldown ticks down sooner than a plain one’s', () => {
    const { state, heroes } = build(open(), [member('Mira'), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    mira.actor.cooldowns = { [SELF.id]: 30 };
    bram.actor.cooldowns = { [SELF.id]: 30 };
    applyStatus(state, mira, 'status.hasted', 200, () => undefined);
    for (let i = 0; i < 20; i++) step(state, [], { decide: waitDecide });
    expect(left(mira, SELF.id)).toBeLessThan(left(bram, SELF.id));
  });

  it('a stunned turn still ticks the cooldown', () => {
    const { state, heroes } = build(open(), [member('Mira')]);
    const [mira] = heroes as [AiActor];
    mira.actor.cooldowns = { [SELF.id]: 30 };
    applyStatus(state, mira, 'status.stunned', 6, () => undefined);
    for (let i = 0; i < 4; i++) step(state, [], { decide: waitDecide });
    expect(left(mira, SELF.id)).toBeLessThan(30);
  });
});

describe('push back', () => {
  const push = (state: RunState, from: ActorEntity, target: ActorEntity) => {
    const { out, emit } = events();
    runEffect({ state, emit, self: from.id, other: target.id, source: 'test', potency: 1 }, { kind: 'pushBack', tiles: 3, to: 'other' });
    return out;
  };

  it('stops at a closed door', () => {
    const room = [wall, `#@..+${'.'.repeat(W - 6)}#`, wall];
    const { state, heroes } = build(room, [member('Mira')]);
    const [mira] = heroes as [AiActor];
    place(mira, 1, 1);
    const rat = foe(state, 2, 1);
    expect(types(push(state, mira, rat), 'pushedBack')).toMatchObject([{ tiles: 1 }]);
    expect(rat.pos.x).toBe(3);
  });

  it('stops against another actor', () => {
    const { state, heroes } = build(open(), [member('Mira')]);
    const [mira] = heroes as [AiActor];
    place(mira, 1, 1);
    const rat = foe(state, 2, 1);
    foe(state, 4, 1);
    expect(types(push(state, mira, rat), 'pushedBack')).toMatchObject([{ tiles: 1 }]);
    expect(rat.pos.x).toBe(3);
  });

  it('pushes along the diagonal away from the caster', () => {
    const { state, heroes } = build(open(), [member('Mira')]);
    const [mira] = heroes as [AiActor];
    place(mira, 1, 1);
    const rat = foe(state, 2, 2);
    expect(types(push(state, mira, rat), 'pushedBack')).toMatchObject([{ tiles: 3 }]);
    expect(rat.pos).toEqual({ x: 5, y: 5 });
  });

  it('does not move a Rooted target', () => {
    const { state, heroes } = build(open(), [member('Mira')]);
    const [mira] = heroes as [AiActor];
    place(mira, 1, 1);
    const rat = foe(state, 2, 1);
    applyStatus(state, rat, 'status.rooted', 4, () => undefined);
    expect(types(push(state, mira, rat), 'pushedBack')).toEqual([]);
    expect(rat.pos.x).toBe(2);
  });
});

describe('Silenced, Stunned and Warded', () => {
  it('a Silenced caster cannot cast, and its triggers do not fire', () => {
    const { state, heroes } = build(open(), [member('Mira', [SELF.id, BASTION.id, TITHE.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    place(mira, 1, 1);
    place(bram, 2, 1);
    mira.actor.hp = 1;
    applyStatus(state, mira, 'status.silenced', 6, () => undefined);
    expect(validateAction(state, mira, { id: 'cast', ability: SELF.id })).toMatch(/cannot use abilities/i);
    const { out, emit } = events();
    bram.actor.hp = 3;
    runEffect({ state, emit, self: bram.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 50 });
    expect(bram.actor.hp).toBe(0);
    expect(types(out, 'abilityTriggered')).toEqual([]);
  });

  it('a Stunned holder does not catch a falling ally', () => {
    const { state, heroes } = build(open(), [member('Mira', [BASTION.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    place(mira, 1, 1);
    place(bram, 2, 1);
    applyStatus(state, mira, 'status.stunned', 6, () => undefined);
    const { out, emit } = events();
    bram.actor.hp = 3;
    runEffect({ state, emit, self: bram.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 50 });
    expect(bram.actor.hp).toBe(0);
    expect(types(out, 'abilityTriggered')).toEqual([]);
  });

  it('a Ward that absorbs the whole blow fells nobody and does not fire Last Bastion', () => {
    const { state, heroes } = build(open(), [member('Mira', [BASTION.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    place(mira, 1, 1);
    place(bram, 2, 1);
    const { out, emit } = events();
    runEffect({ state, emit, self: bram.id, source: 'test', potency: 1 }, { kind: 'ward', amount: 100, turns: 8 });
    bram.actor.hp = 3;
    runEffect({ state, emit, self: bram.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 50 });
    expect(bram.actor.hp).toBe(3);
    expect(types(out, 'abilityTriggered')).toEqual([]);
    // A Ward too small to stop the blow lets the rest through, and Bastion then catches it.
    runEffect({ state, emit, self: bram.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 1000 });
    expect(bram.actor.hp).toBe(1);
    expect(types(out, 'abilityTriggered')).toHaveLength(1);
  });

  it('catches any lethal damage, a poison tick included (a plain damage effect)', () => {
    const { state, heroes } = build(open(), [member('Mira', [BASTION.id]), member('Bram')]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    place(mira, 1, 1);
    place(bram, 2, 1);
    bram.actor.hp = 2;
    const { out, emit } = events();
    runEffect({ state, emit, self: bram.id, source: 'status.poisoned', potency: 1 }, { kind: 'damage', amount: 9 });
    expect(bram.actor.hp).toBe(1);
    expect(types(out, 'abilityTriggered')).toHaveLength(1);
  });
});
