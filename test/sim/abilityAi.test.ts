/**
 * How the AI picks and uses abilities (ETH-037): `bestByTag` ranks an ability before a potion, then
 * by power and cost; a fleeing adventurer casts only heals and escapes; an enemy target comes from
 * `prefer` first and the actor's Focus after; Healer and Controller rows reach abilities by tag and
 * say why. Hand-built rooms, fixed seeds, test abilities.
 */
import { describe, expect, it } from 'vitest';
import { defineAbility } from '../../src/content';
import type { TacticPicks } from '../../src/sim';
import {
  bestByTag,
  chooseRule,
  createRun,
  getEntity,
  getFloor,
  getMemory,
  performAction,
  requestOf,
  sourcesByTag,
  spawnMonster,
} from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, AiCtx, EntityId, RunState, SimEventBody } from '../../src/sim';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const base = { tags: [] as string[], hint: 'Test.', description: 'Test.' };

const HEAL6 = defineAbility({
  ...base, id: 'ability.ai_heal6', name: 'Heal Six', abilityTags: ['heal'], target: 'self', cooldown: 4, mp: 2,
  effects: [{ effect: { kind: 'heal', amount: 6 } }], useWhen: [[{ kind: 'selfHpBelow', percent: 90 }]],
});
const HEAL9 = defineAbility({
  ...base, id: 'ability.ai_heal9', name: 'Heal Nine', abilityTags: ['heal'], target: 'self', cooldown: 4, mp: 2,
  effects: [{ effect: { kind: 'heal', amount: 9 } }], useWhen: [[{ kind: 'selfHpBelow', percent: 90 }]],
});
const HEAL9_CHEAP = defineAbility({
  ...base, id: 'ability.ai_heal9_cheap', name: 'Heal Nine Cheap', abilityTags: ['heal'], target: 'self', cooldown: 4, mp: 1,
  effects: [{ effect: { kind: 'heal', amount: 9 } }], useWhen: [[{ kind: 'selfHpBelow', percent: 90 }]],
});
const MEND = defineAbility({
  ...base, id: 'ability.ai_mend', name: 'Ally Mend', abilityTags: ['heal'], target: 'ally', range: 6, cooldown: 3, mp: 1, notSelf: true,
  effects: [{ effect: { kind: 'heal', amount: 8, to: 'other' } }], useWhen: [[{ kind: 'hpBelow', percent: 60 }]], prefer: ['lowestHp'],
});
const BOLT = defineAbility({
  ...base, id: 'ability.ai_bolt', name: 'Bolt', abilityTags: ['damage'], target: 'enemy', range: 8, cooldown: 2, mp: 1,
  effects: [{ effect: { kind: 'damage', amount: 3, to: 'other' } }], useWhen: [[{ kind: 'foesInSight' }]], prefer: ['caster'],
});
const BOLT_NOPREFER = defineAbility({
  ...base, id: 'ability.ai_bolt_plain', name: 'Plain Bolt', abilityTags: ['damage'], target: 'enemy', range: 8, cooldown: 2, mp: 1,
  effects: [{ effect: { kind: 'damage', amount: 3, to: 'other' } }], useWhen: [[{ kind: 'foesInSight' }]],
});
const STUN = defineAbility({
  ...base, id: 'ability.ai_stun', name: 'Stun Bolt', abilityTags: ['control'], target: 'enemy', range: 6, cooldown: 6, mp: 1,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.stunned', turns: 2, to: 'other' } }], useWhen: [[{ kind: 'statusWouldLand' }]],
});
const HOSTILE_CIRCLE = defineAbility({
  ...base, id: 'ability.ai_hostile_circle', name: 'Hostile Circle', abilityTags: ['damage'], target: 'enemiesAround', radius: 2, cooldown: 5,
  effects: [{ effect: { kind: 'damage', amount: 3, to: 'other' } }], useWhen: [[{ kind: 'affectedAtLeast', n: 1 }]],
});

const hero = (name: string, abilities: string[], tactics: Partial<TacticPicks> = {}): AdventurerConfig => ({
  name, classId: 'class.vanguard', raceId: 'race.human', abilities, tactics,
});

function setup(party: AdventurerConfig[]): { state: RunState; heroes: AiActor[] } {
  const state = createRun({ party, floorText: HALL, depth: 1, monsters: false, habitSlots: 1 }, 1);
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const heroes = state.party.map((id, i) => {
    const h = getEntity(state, id as EntityId) as AiActor;
    h.pos = { x: 1 + i, y: 1 };
    h.actor.mp = 5;
    return h;
  });
  return { state, heroes };
}
const ctxOf = (state: RunState, actor: AiActor): AiCtx => ({ state, actor });
const foe = (state: RunState, def: string, x: number, y = 1): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;

it('keeps sleepers out of AI area thresholds and hits them when an awake target qualifies (ETH-264)', () => {
  const cleave = 'ability.reaver_cleave';
  const { state, heroes: [mira] } = setup([hero('Mira', [cleave, HOSTILE_CIRCLE.id])]);
  const caster = mira as AiActor;
  const sleeper = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 }, undefined, { asleep: true }) as ActorEntity;
  const candidates = () => candidatesOf(ctxOf(state, caster), 'damage');
  expect(candidates().map((c) => c.def.id)).toEqual([]);

  const primary = foe(state, 'monster.gloam_rat', 2);
  expect(candidates().find((c) => c.def.id === cleave)).toBeUndefined();
  const second = foe(state, 'monster.gloam_rat', 2, 2);
  const candidate = candidates().find((c) => c.def.id === cleave && c.primary?.id === primary.id);
  expect(candidate?.affected.map((a) => a.id)).toEqual([primary.id, second.id]);
  const chosen = sourcesByTag(ctxOf(state, caster), 'damage', primary).find((source) => source.def.id === cleave);
  expect(chosen).toMatchObject({ kind: 'ability', target: { id: primary.id } });
  if (chosen === undefined) throw new Error('Expected Cleave to qualify');

  const events: SimEventBody[] = [];
  const hpBefore = sleeper.actor.hp;
  performAction(state, caster, requestOf(chosen), (e) => events.push(e));
  expect(events).toContainEqual(expect.objectContaining({ type: 'abilityUsed', targets: [sleeper.id, primary.id, second.id] }));
  expect(sleeper.actor.hp).toBeLessThan(hpBefore);
});

describe('bestByTag with abilities', () => {
  it('prefers an ability to a potion, then more power, then less MP', () => {
    const { state, heroes } = setup([hero('Mira', [HEAL6.id, HEAL9.id, HEAL9_CHEAP.id])]);
    const [mira] = heroes as [AiActor];
    mira.actor.hp = 10;
    mira.inventory = { items: [{ def: 'item.mending_draught', qty: 2 }] };
    const best = bestByTag(ctxOf(state, mira), 'heal');
    expect(best?.kind).toBe('ability');
    expect(best?.kind === 'ability' && best.def.id).toBe(HEAL9_CHEAP.id);
    const all = sourcesByTag(ctxOf(state, mira), 'heal');
    expect(all.map((s) => (s.kind === 'ability' ? s.def.id : 'item'))).toEqual([HEAL9_CHEAP.id, HEAL9.id, HEAL6.id, 'item']);
    expect(requestOf(best as NonNullable<typeof best>)).toEqual({ id: 'cast', ability: HEAL9_CHEAP.id });
  });

  it('falls back to the potion when the ability costs more MP than it has, or is on cooldown', () => {
    const { state, heroes } = setup([hero('Mira', [HEAL6.id])]);
    const [mira] = heroes as [AiActor];
    mira.actor.hp = 10;
    mira.inventory = { items: [{ def: 'item.mending_draught', qty: 1 }] };
    mira.actor.mp = 1;
    expect(bestByTag(ctxOf(state, mira), 'heal')?.kind).toBe('item');
    mira.actor.mp = 5;
    mira.actor.cooldowns = { [HEAL6.id]: 3 };
    expect(bestByTag(ctxOf(state, mira), 'heal')?.kind).toBe('item');
  });

  it('does not offer an ability whose use-when is false', () => {
    const { state, heroes } = setup([hero('Mira', [HEAL6.id])]);
    const [mira] = heroes as [AiActor];
    expect(sourcesByTag(ctxOf(state, mira), 'heal')).toEqual([]);
  });
});

describe('the baseline while fleeing', () => {
  it('casts only heals and escapes when running, and not a damage ability', () => {
    const { state, heroes } = setup([hero('Mira', [HEAL6.id, BOLT_NOPREFER.id])]);
    const [mira] = heroes as [AiActor];
    foe(state, 'monster.gloam_rat', 6);
    mira.actor.hp = 3;
    const c = chooseRule({ state, actor: mira });
    expect(c?.request).toMatchObject({ id: 'cast', ability: HEAL6.id });
  });

  it('does not cast a damage ability to cover its flight', () => {
    const { state, heroes } = setup([hero('Mira', [BOLT_NOPREFER.id])]);
    const [mira] = heroes as [AiActor];
    foe(state, 'monster.gloam_rat', 6);
    mira.actor.hp = 3;
    const c = chooseRule({ state, actor: mira });
    expect(c?.request.id).not.toBe('cast');
  });

  it('opens a fight with the damage ability when healthy', () => {
    const { state, heroes } = setup([hero('Mira', [BOLT_NOPREFER.id])]);
    const [mira] = heroes as [AiActor];
    const rat = foe(state, 'monster.gloam_rat', 6);
    const c = chooseRule({ state, actor: mira });
    expect(c?.request).toEqual({ id: 'cast', ability: BOLT_NOPREFER.id, target: rat.id });
    expect(c?.detail).toMatch(/^Cast: Plain Bolt \(Damaging\): 1 foe in sight/);
  });
});

describe('choosing a foe', () => {
  it('applies prefer first (a caster), then the actor’s Focus', () => {
    const { state, heroes } = setup([hero('Mira', [BOLT.id])]);
    const [mira] = heroes as [AiActor];
    const rat = foe(state, 'monster.gloam_rat', 3);
    const toad = foe(state, 'monster.mire_toad', 7);
    rat.actor.hp = 1;
    expect(chooseRule({ state, actor: mira })?.request).toEqual({ id: 'cast', ability: BOLT.id, target: toad.id });
  });

  it('with no preference the Focus decides: the weakest by default', () => {
    const { state, heroes } = setup([hero('Mira', [BOLT_NOPREFER.id])]);
    const [mira] = heroes as [AiActor];
    const near = foe(state, 'monster.gloam_rat', 3);
    const far = foe(state, 'monster.gloam_rat', 7);
    near.actor.hp = 9;
    far.actor.hp = 2;
    const c = chooseRule({ state, actor: mira });
    expect(c?.request).toMatchObject({ id: 'cast', target: far.id });
  });
});

describe('Healer and Controller rows reach abilities', () => {
  it('act.tend_ally heals the most hurt ally in reach and names the ability', () => {
    const { state, heroes } = setup([hero('Mira', [MEND.id], { role: 'tactic.healer' }), hero('Bram', []), hero('Cole', [])]);
    const [mira, bram, cole] = heroes as [AiActor, AiActor, AiActor];
    bram.actor.hp = 8;
    cole.actor.hp = 3;
    const c = chooseRule({ state, actor: mira });
    expect(c?.request).toEqual({ id: 'cast', ability: MEND.id, target: cole.id });
    expect(c?.action).toBe('act.tend_ally');
    expect(c?.detail).toMatch(/Ally Mend/);
  });

  it('act.tend_ally says so and carries on when nothing reaches an ally', () => {
    const { state, heroes } = setup([hero('Mira', [], { role: 'tactic.healer' }), hero('Bram', [])]);
    const [mira, bram] = heroes as [AiActor, AiActor];
    bram.actor.hp = 3;
    const c = chooseRule({ state, actor: mira });
    expect(c?.request.id).not.toBe('cast');
    expect(c?.skipped?.join(' ')).toMatch(/no healing that reaches allies/);
  });

  it('act.disable_foe uses a control ability on the most dangerous foe it can still affect', () => {
    const { state, heroes } = setup([hero('Mira', [STUN.id], { role: 'tactic.controller' })]);
    const [mira] = heroes as [AiActor];
    const rat = foe(state, 'monster.gloam_rat', 4);
    const gnawer = foe(state, 'monster.bone_gnawer', 6);
    const first = chooseRule({ state, actor: mira });
    expect(first?.request).toEqual({ id: 'cast', ability: STUN.id, target: gnawer.id });
    expect(first?.detail).toMatch(/^Controller: disabling the bone gnawer/);
    expect(first?.detail).toMatch(/Stun Bolt/);
    // Once the gnawer is stunned the role moves on to the rat.
    (gnawer as ActorEntity).stats?.statuses.push({ status: 'status.stunned', remaining: 2, potency: 1 });
    expect(chooseRule({ state, actor: mira })?.request).toEqual({ id: 'cast', ability: STUN.id, target: rat.id });
  });
});
