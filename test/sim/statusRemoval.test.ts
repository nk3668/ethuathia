/**
 * ETH-218: the `removeStatus` effect. It removes a list of status ids, or every helpful or every
 * harmful status, from the target (`max` of them, oldest first), logs each removal with its source,
 * works inside a ground zone's tick, and is validated like any effect. No shipped content uses it.
 */
import { describe, expect, it } from 'vitest';
import { ABILITY_KIND, bundleRefs, defineAbility, effectRefs, effectSchema, removalText } from '../../src/content';
import type { Effect } from '../../src/content';
import { applyStatus, checkInvariants, createGroundZone, createRun, getEntity, getFloor, getMemory, spawnMonster, tickGroundZones } from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { zoneEffectsPolarity, zoneInvariantProblems } from '../../src/sim/combat/zones';
import { runEffect } from '../../src/sim/stats/effects';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const W = 20;
const wall = '#'.repeat(W);
const ROWS = [wall, `#@${'.'.repeat(W - 3)}#`, `#${'.'.repeat(W - 2)}#`, wall];
const none = () => undefined;

const PURIFY = defineAbility({
  tags: [],
  hint: 'Test.',
  description: 'Test.',
  id: 'ability.t218_purify',
  name: 'T218 Purify',
  abilityTags: ['heal'],
  target: 'ally',
  range: 4,
  cooldown: 5,
  effects: [{ effect: { kind: 'removeStatus', statuses: ['status.burning', 'status.poisoned'], to: 'other' } }],
  useWhen: [[{ kind: 'hpBelow', percent: 90 }]],
});

function build(): { state: RunState; hero: AiActor; ally: AiActor; out: SimEvent[]; emit: (e: Omit<SimEvent, 'turn'>) => void } {
  const state = createRun(
    {
      party: [
        { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human', abilities: [PURIFY.id] },
        { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', abilities: [PURIFY.id] },
      ],
      floorText: ROWS,
      depth: 1,
      monsters: false,
    },
    6,
  );
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const [hero, ally] = state.party.map((id) => getEntity(state, id as EntityId) as AiActor) as [AiActor, AiActor];
  hero.pos = { x: 1, y: 1 };
  ally.pos = { x: 2, y: 1 };
  const out: SimEvent[] = [];
  return { state, hero, ally, out, emit: (e) => out.push({ ...e, turn: 0 } as SimEvent) };
}

const statuses = (e: AiActor) => e.stats?.statuses.map((s) => s.status) ?? [];
const run = (s: RunState, hero: AiActor, emit: (e: Omit<SimEvent, 'turn'>) => void, effect: Effect, source = 'test.cleanse', potency = 1) =>
  runEffect({ state: s, emit, self: hero.id, source, potency }, effect);

describe('removeStatus effect', () => {
  it('removes the listed statuses and nothing else, logging each with its source', () => {
    const { state, hero, out, emit } = build();
    applyStatus(state, hero, 'status.burning', 5, none);
    applyStatus(state, hero, 'status.hasted', 5, none);
    applyStatus(state, hero, 'status.dazzled', 5, none);
    run(state, hero, emit, { kind: 'removeStatus', statuses: ['status.burning', 'status.dazzled', 'status.chilled'] });
    expect(statuses(hero)).toEqual(['status.hasted']);
    expect(out.filter((e) => e.type === 'statusRemoved')).toMatchObject([
      { status: 'status.burning', source: 'test.cleanse' },
      { status: 'status.dazzled', source: 'test.cleanse' },
    ]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('which: helpful strips helpful statuses, which: harmful strips harmful ones', () => {
    const { state, hero, emit } = build();
    for (const s of ['status.burning', 'status.hasted', 'status.poisoned']) applyStatus(state, hero, s, 5, none);
    run(state, hero, emit, { kind: 'removeStatus', which: 'helpful' });
    expect(statuses(hero)).toEqual(['status.burning', 'status.poisoned']);
    applyStatus(state, hero, 'status.hasted', 5, none);
    run(state, hero, emit, { kind: 'removeStatus', which: 'harmful' });
    expect(statuses(hero)).toEqual(['status.hasted']);
  });

  it('strips a Ward too, as a helpful status', () => {
    const { state, hero, emit } = build();
    run(state, hero, emit, { kind: 'ward', amount: 10, turns: 5 });
    expect(statuses(hero)).toEqual(['status.warded']);
    run(state, hero, emit, { kind: 'removeStatus', which: 'helpful' });
    expect(statuses(hero)).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('max limits how many go, oldest first', () => {
    const { state, hero, emit } = build();
    for (const s of ['status.poisoned', 'status.burning', 'status.dazzled']) applyStatus(state, hero, s, 5, none);
    run(state, hero, emit, { kind: 'removeStatus', which: 'harmful', max: 1 });
    expect(statuses(hero)).toEqual(['status.burning', 'status.dazzled']);
    run(state, hero, emit, { kind: 'removeStatus', which: 'harmful', max: 5 });
    expect(statuses(hero)).toEqual([]);
  });

  it('a status that is not there, or a target with none, is a no-op that logs nothing', () => {
    const { state, hero, out, emit } = build();
    run(state, hero, emit, { kind: 'removeStatus', statuses: ['status.burning'] });
    run(state, hero, emit, { kind: 'removeStatus', which: 'harmful' });
    expect(out).toEqual([]);
  });

  it('acts on the other party with to: other, and through an ability cast', () => {
    const { state, hero, ally, out, emit } = build();
    applyStatus(state, ally, 'status.poisoned', 5, none);
    ally.actor.hp = 3;
    runCast(state, hero, PURIFY, ally, emit);
    expect(statuses(ally)).toEqual([]);
    expect(out.find((e) => e.type === 'statusRemoved')).toMatchObject({ actor: ally.id, source: PURIFY.id });
  });

  it('works as a ground zone tick effect', () => {
    const { state, hero, ally, emit } = build();
    applyStatus(state, ally, 'status.burning', 9, none);
    applyStatus(state, ally, 'status.hasted', 9, none);
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 2, y: 1 },
        radius: 1,
        turns: 3,
        name: 'Cleansing Spring',
        source: 'ability.t218_spring',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'removeStatus', which: 'harmful', max: 1 }],
      },
      emit,
    );
    state.turn += 1;
    tickGroundZones(state, emit);
    expect(statuses(ally)).toEqual(['status.hasted']);
  });

  it('stripping helpful statuses from an unaware monster alerts it in both runCast and ground zones', () => {
    const DISPEL = defineAbility({
      tags: [],
      hint: 'Test.',
      description: 'Test.',
      id: 'ability.t218_dispel_test',
      name: 'T218 Dispel',
      abilityTags: ['debuff'],
      target: 'enemy',
      range: 5,
      cooldown: 4,
      effects: [{ effect: { kind: 'removeStatus', which: 'helpful', to: 'other' } }],
      useWhen: [[{ kind: 'foesInSight' }]],
    });
    const a = build();
    const rat1 = spawnMonster(a.state, 'monster.gloam_rat', a.hero.floor, { x: 4, y: 1 }) as AiActor;
    expect(rat1.monster?.alert).toBeUndefined();
    runCast(a.state, a.hero, DISPEL, rat1, a.emit);
    expect(rat1.monster?.alert).toBeDefined();

    const b = build();
    const rat2 = spawnMonster(b.state, 'monster.gloam_rat', b.hero.floor, { x: 4, y: 1 }) as AiActor;
    expect(rat2.monster?.alert).toBeUndefined();
    createGroundZone(
      b.state,
      {
        floor: b.hero.floor,
        pos: { x: 4, y: 1 },
        radius: 0,
        turns: 2,
        name: 'Null Field',
        source: 'ability.t218_null',
        faction: 'party',
        owner: b.hero.id,
        affects: 'foes',
        effects: [{ kind: 'removeStatus', statuses: ['status.warded'] }],
      },
      b.emit,
    );
    expect(rat2.monster?.alert).toBeDefined();
  });
});

describe('removeStatus content', () => {
  it('needs exactly one selector and a whole positive max', () => {
    const ok = { kind: 'removeStatus', which: 'harmful', max: 1 };
    expect(effectSchema.safeParse(ok).success).toBe(true);
    expect(effectSchema.safeParse({ kind: 'removeStatus', statuses: ['status.burning'] }).success).toBe(true);
    expect(effectSchema.safeParse({ kind: 'removeStatus' }).success).toBe(false);
    expect(effectSchema.safeParse({ kind: 'removeStatus', which: 'harmful', statuses: ['status.burning'] }).success).toBe(false);
    expect(effectSchema.safeParse({ kind: 'removeStatus', statuses: [] }).success).toBe(false);
    expect(effectSchema.safeParse({ ...ok, max: 0 }).success).toBe(false);
    expect(effectSchema.safeParse({ ...ok, which: 'neutral' }).success).toBe(false);
  });

  it('its status ids are checked as refs, including inside a zone', () => {
    const list: Effect = { kind: 'removeStatus', statuses: ['status.burning', 'status.nope'] };
    expect(effectRefs('effects', [list]).map((r) => r.id)).toEqual(['status.burning', 'status.nope']);
    const zone: Effect = { kind: 'createZone', name: 'Z', radius: 1, turns: 2, affects: 'allies', effects: [list] };
    expect(effectRefs('effects', [zone]).map((r) => r.id)).toEqual(['status.burning', 'status.nope']);
    expect(bundleRefs('bundle', { triggers: [{ on: 'trigger.hit', effects: [list] }] }).filter((r) => r.kind === 'status')).toHaveLength(2);
  });

  it('classifies removeStatus zone polarity by explicit status harmfulness and checks zone invariants', () => {
    expect(zoneEffectsPolarity([{ kind: 'removeStatus', statuses: ['status.warded'] }])).toEqual({ helpful: false, harmful: true, heals: false });
    expect(zoneEffectsPolarity([{ kind: 'removeStatus', statuses: ['status.poisoned'] }])).toEqual({ helpful: true, harmful: false, heals: false });
    expect(zoneEffectsPolarity([{ kind: 'removeStatus', which: 'helpful' }])).toEqual({ helpful: false, harmful: true, heals: false });

    const { state, hero, emit } = build();
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 2, y: 1 },
        radius: 1,
        turns: 2,
        name: 'Bad Zone',
        source: 'ability.t218_bad_zone',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'removeStatus', statuses: ['status.does_not_exist'] }],
      },
      emit,
    );
    expect(zoneInvariantProblems(state).join('\n')).toContain('status.does_not_exist');
  });

  it('the test ability is valid and its text is plain', () => {
    expect(ABILITY_KIND.check?.([PURIFY])).toEqual([]);
    expect(removalText({ kind: 'removeStatus', statuses: ['status.burning', 'status.poisoned', 'status.chilled'] })).toBe('removes Burning, Poisoned and Chilled');
    expect(removalText({ kind: 'removeStatus', which: 'helpful' })).toBe('strips every helpful status');
    expect(removalText({ kind: 'removeStatus', which: 'harmful', max: 1 })).toBe('washes away one harmful status');
  });
});
