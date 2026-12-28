/**
 * The stats domain (ETH-057): `getStat` with sources, bundles, timed statuses and their stacking
 * rules, the effect interpreter, triggers, turn hooks and invariants.
 */
import { describe, expect, it } from 'vitest';
import { bundleRefs, defineBundle, defineStatus, STATUSES, STATUS_KIND, statusResistMode } from '../../src/content';
import type { EffectKind, StatusResistMode } from '../../src/content';
import {
  addEntity,
  applyStatus,
  attachBundle,
  BUNDLE_SOURCES,
  checkGame,
  checkInvariants,
  clampVitals,
  combatValue,
  createRun,
  deserialize,
  exactText,
  detachBundles,
  discoveriesOf,
  fieldOfView,
  fireTrigger,
  getEntity,
  getFloor,
  spawnMonster,
  getStat,
  knownStairs,
  newStatsPart,
  removeStatus,
  roundedText,
  runEffect,
  serialize,
  snapshot,
  STAT_IDS,
  STAT_INFO,
  STAT_PROVIDERS,
  statValue,
  step,
  tickStatuses,
  TRIGGERS,
  waitDecide,
} from '../../src/sim';
import { grantLastingShield } from '../../src/sim/stats/statuses';
import type { ActorEntity, Entity, EntityId, RunConfig, RunState, SimEvent, SimEventBody } from '../../src/sim';

// Test content: registered once for this file (each test file has its own module registry).
const MIGHT = defineBundle({
  id: 'bundle.test_might',
  name: 'Test Might',
  description: 'A test bundle.',
  tags: [],
  bundle: {
    modifiers: [
      { stat: 'hp', op: 'add', value: 10 },
      { stat: 'hp', op: 'mul', value: 1.5 },
      { stat: 'damage', op: 'add', value: 3 },
    ],
  },
});
const SMALL_FEAST = defineStatus({
  id: 'status.test_small_feast',
  name: 'Small Feast',
  description: 'A test food buff.',
  tags: [],
  bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }] },
  stacking: 'refresh',
  group: 'status.test_feast',
  harmful: false,
  glyph: { ch: 'f', color: '#ffffff' },
});
const BIG_FEAST = defineStatus({
  ...SMALL_FEAST,
  id: 'status.test_big_feast',
  name: 'Big Feast',
});
const THORNS = defineStatus({
  id: 'status.test_thorns',
  name: 'Thorns',
  description: 'A test trigger aimed at the other party.',
  tags: [],
  bundle: { triggers: [{ on: 'trigger.test_struck', effects: [{ kind: 'damage', amount: 2, to: 'other' }] }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: 't', color: '#ffffff' },
});

/** An emit that drops events. */
const noop = (): void => undefined;

const ROOM = ['#######', '#@....#', '#.....#', '#######'];
const CONFIG: RunConfig = { party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], floorText: ROOM };

function setup(config: RunConfig = CONFIG): { state: RunState; hero: ActorEntity; events: SimEventBody[]; emit: (e: SimEventBody) => void } {
  const state = createRun(config, 1);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  // Start bare-handed: the Vanguard's class kit (ETH-176) is covered by classKit.test.ts.
  Reflect.deleteProperty(hero, 'inventory');
  clampVitals(state, hero);
  const events: SimEventBody[] = [];
  return { state, hero, events, emit: (e) => events.push(e) };
}

function addDummy(state: RunState, hp = 10, speed = 0, pos = { x: 5, y: 2 }): ActorEntity {
  return addEntity(state, {
    def: 'monster.test',
    floor: 'd1',
    pos,
    actor: { energy: 0, hp, mp: 0, faction: 'monster' },
    stats: newStatsPart({ hp, speed }),
  }) as ActorEntity;
}

function statusesOf(entity: Entity): [string, number, number][] {
  return (entity.stats?.statuses ?? []).map((s) => [s.status, s.remaining, s.potency]);
}

describe('getStat', () => {
  it('derives an adventurer from its attributes and race, with each source labeled', () => {
    const { state, hero } = setup();
    expect(getStat(state, hero, 'hp')).toEqual({
      stat: 'hp',
      value: 33,
      raw: 33,
      parts: [
        { op: 'add', value: 27, source: { id: 'attribute.grit', label: 'Grit 14' } },
        { op: 'add', value: 6, source: { id: 'attribute.brawn', label: 'Brawn 12' } },
      ],
    });
    expect(getStat(state, hero, 'speed').parts).toEqual([{ op: 'add', value: 100, source: { id: 'race.human', label: 'Human' } }]);
    expect(getStat(state, hero, 'speed').value).toBe(100);
    expect(getStat(state, hero, 'sight')).toMatchObject({ value: 8, parts: [{ op: 'add', value: 8, source: { label: 'Base' } }] });
  });

  it('sums add parts, then applies mul parts, whatever order they come in', () => {
    const { state, hero } = setup();
    attachBundle(state, hero, MIGHT.id, 'class.vanguard');
    // (27 + 6 + 10) × 1.5 = 64.5, rounded up
    const hp = getStat(state, hero, 'hp');
    expect(hp.value).toBe(65);
    expect(hp.parts.map((p) => [p.op, p.value, p.source.label])).toEqual([
      ['add', 27, 'Grit 14'],
      ['add', 6, 'Brawn 12'],
      ['add', 10, 'Vanguard'],
      ['mul', 1.5, 'Vanguard'],
    ]);
    // Brawn 12: (12 − 3) × 0.2 = 1.8, then the bundle's +3, rounded.
    expect(statValue(state, hero, 'damage')).toBe(5);
  });

  it('keeps the exact total beside the whole number combat uses (ETH-181)', () => {
    const { state, hero } = setup();
    // Brawn 12: (12 − 3) × 0.2 = 1.8 damage exactly, 2 in combat.
    const damage = getStat(state, hero, 'damage');
    expect(damage.raw).toBeCloseTo(1.8, 10);
    expect(damage.value).toBe(2);
    expect(statValue(state, hero, 'damage')).toBe(combatValue('damage', damage.raw));
    expect(roundedText('damage', damage.raw)).toBe('1.8, rounded to 2 in combat');
    // A whole total says nothing about rounding.
    expect(roundedText('hp', getStat(state, hero, 'hp').raw)).toBe('33');
    // Every stat's value is its raw total through the one helper.
    for (const stat of STAT_IDS) {
      const result = getStat(state, hero, stat);
      expect(result.value).toBe(combatValue(stat, result.raw));
      expect(Number.isInteger(result.value)).toBe(true);
    }
  });

  it('combatValue rounds half up and clamps to the stat range', () => {
    expect(combatValue('damage', 2.5)).toBe(3);
    expect(combatValue('damage', 2.4)).toBe(2);
    expect(combatValue('damage', -3)).toBe(0);
    expect(combatValue('hp', 0.2)).toBe(STAT_INFO.hp.min);
    expect(exactText(2.4000000000000004)).toBe('2.4');
  });

  it('agrees with statValue for every stat', () => {
    const { state, hero, emit } = setup();
    attachBundle(state, hero, MIGHT.id);
    applyStatus(state, hero, 'status.hasted', 3, emit);
    applyStatus(state, hero, 'status.dazzled', 3, emit, 0.5);
    for (const stat of STAT_IDS) expect(statValue(state, hero, stat)).toBe(getStat(state, hero, stat).value);
  });

  it('rounds and clamps to each stat minimum', () => {
    const { state, hero } = setup();
    const stats = hero.stats as NonNullable<Entity['stats']>;
    stats.base.sight = -20;
    expect(statValue(state, hero, 'sight')).toBe(0);
    stats.base.hp = -100;
    expect(statValue(state, hero, 'hp')).toBe(1);
    stats.base.hp = 0.6;
    expect(statValue(state, hero, 'hp')).toBe(34);
  });

  it('is fed by the stats domain providers and bundle sources, in order', () => {
    expect(STAT_PROVIDERS.map((p) => p.id)).toEqual([
      'stats.base',
      'stats.class_race',
      'stats.attributes',
      'stats.mastery_overflow',
      'stats.trailwise',
      'stats.gilded_yoke',
      'stats.flickering_dark',
      'combat.overlay',
    ]);
    expect(BUNDLE_SOURCES.map((s) => s.id)).toEqual([
      'stats.attached',
      'stats.statuses',
      'stats.run',
      'stats.talents',
      'stats.fit',
      'combat.innate',
      'combat.templates',
      'items.equipped',
    ]);
    expect(TRIGGERS.has('trigger.turn_start') && TRIGGERS.has('trigger.turn_end')).toBe(true);
  });
});

describe('bundles', () => {
  it('attach without healing and detach by source, clamping HP back down', () => {
    const { state, hero } = setup();
    attachBundle(state, hero, MIGHT.id, 'item.test_ring');
    expect(hero.actor.hp).toBe(33);
    hero.actor.hp = 45;
    expect(detachBundles(state, hero, 'item.test_ring')).toBe(1);
    expect(hero.actor.hp).toBe(33);
    expect(hero.stats?.bundles).toEqual([]);
  });

  it('refuse an id that carries no bundle', () => {
    const { state, hero } = setup();
    expect(() => attachBundle(state, hero, 'class.vanguard')).toThrow(/has no bundle/);
    expect(() => attachBundle(state, hero, 'bundle.nope')).toThrow(/Unknown bundle/);
  });

  it('can be given to the party by the run config', () => {
    const { state, hero } = setup({ ...CONFIG, partyBundles: [MIGHT.id], partyStatuses: [{ status: 'status.hasted', turns: 4 }] });
    expect(hero.actor.hp).toBe(statValue(state, hero, 'hp'));
    expect(hero.actor.hp).toBe(65);
    expect(statusesOf(hero)).toEqual([['status.hasted', 4, 1]]);
    expect(() => setup({ ...CONFIG, partyStatuses: [{ status: 'status.nope', turns: 1 }] })).toThrow(/Unknown party status/);
  });

  it('list the ids they mention for validation', () => {
    expect(bundleRefs('bundle', THORNS.bundle).map((r) => `${r.kind}:${r.id}`)).toEqual(['trigger:trigger.test_struck']);
    // The shipped content and its stats, statuses and trigger kinds all check out.
    expect(checkGame().filter((p) => !p.includes('test_'))).toEqual([]);
  });
});

describe('timed statuses', () => {
  it('refresh: one per group, the longer duration and the stronger potency win', () => {
    const { state, hero, emit, events } = setup();
    applyStatus(state, hero, SMALL_FEAST.id, 5, emit, 1);
    applyStatus(state, hero, BIG_FEAST.id, 3, emit, 2);
    expect(statusesOf(hero)).toEqual([['status.test_big_feast', 5, 2]]);
    applyStatus(state, hero, SMALL_FEAST.id, 9, emit, 1);
    expect(statusesOf(hero)).toEqual([['status.test_big_feast', 9, 2]]);
    expect(events.map((e) => (e.type === 'statusApplied' ? e.mode : e.type))).toEqual(['new', 'refreshed', 'refreshed']);
    // Potency 2 doubles the +2 HP.
    expect(statValue(state, hero, 'hp')).toBe(37);
  });

  it('different groups stack side by side', () => {
    const { state, hero, emit } = setup();
    applyStatus(state, hero, SMALL_FEAST.id, 5, emit);
    applyStatus(state, hero, 'status.hasted', 5, emit);
    expect(statusesOf(hero).map((s) => s[0])).toEqual(['status.test_small_feast', 'status.hasted']);
    expect(statValue(state, hero, 'speed')).toBe(150);
  });

  it('extend: adds the turns', () => {
    const { state, hero, emit } = setup();
    // Not resistible: these tests are about stacking, not Grit (ETH-081).
    applyStatus(state, hero, 'status.dazzled', 4, emit, 1, false);
    applyStatus(state, hero, 'status.dazzled', 3, emit, 1, false);
    expect(statusesOf(hero)).toEqual([['status.dazzled', 7, 1]]);
  });

  it('stack: separate instances up to maxStacks, then the shortest is replaced', () => {
    const { state, hero, emit } = setup();
    for (const turns of [5, 2, 7, 4]) applyStatus(state, hero, 'status.poisoned', turns, emit, 1, false);
    expect(statusesOf(hero)).toEqual([
      ['status.poisoned', 5, 1],
      ['status.poisoned', 4, 1],
      ['status.poisoned', 7, 1],
    ]);
  });

  it('tick down once per holder turn and expire with an event', () => {
    const { state, hero } = setup();
    applyStatus(state, hero, 'status.hasted', 2, noop);
    const all: SimEvent[] = [];
    for (let i = 0; i < 3; i++) all.push(...step(state, [], { decide: waitDecide }));
    const expired = all.filter((e) => e.type === 'statusExpired');
    expect(expired).toEqual([{ type: 'statusExpired', actor: hero.id, status: 'status.hasted', turn: expired[0]?.turn }]);
    expect(statusesOf(hero)).toEqual([]);
  });

  it('change how often the holder acts and how far it sees', () => {
    const { state, hero } = setup();
    const before = fieldOfView(state, hero).length;
    applyStatus(state, hero, 'status.dazzled', 50, noop);
    expect(fieldOfView(state, hero).length).toBeLessThanOrEqual(before);
    expect(statValue(state, hero, 'sight')).toBe(5);

    const plain = addDummy(state, 10, 100, { x: 5, y: 1 });
    const hasted = addDummy(state, 10, 100);
    applyStatus(state, hasted, 'status.hasted', 500, noop);
    const turns = new Map<EntityId, number>();
    for (let i = 0; i < 40; i++) {
      for (const e of step(state, [], { decide: waitDecide })) {
        if (e.type === 'waited') turns.set(e.actor, (turns.get(e.actor) ?? 0) + 1);
      }
    }
    // Speed 150 against 100: half again as many turns, give or take the step boundary.
    expect(Math.abs((turns.get(hasted.id) ?? 0) - 1.5 * (turns.get(plain.id) ?? 0))).toBeLessThanOrEqual(2);
  });

  it('are cured by group, and never land on the dead', () => {
    const { state, hero, emit, events } = setup();
    applyStatus(state, hero, SMALL_FEAST.id, 5, emit);
    expect(removeStatus(state, hero, BIG_FEAST.id, emit)).toBe(1);
    expect(events.at(-1)).toEqual({ type: 'statusRemoved', actor: hero.id, status: SMALL_FEAST.id });
    hero.actor.hp = 0;
    expect(applyStatus(state, hero, 'status.hasted', 3, emit)).toBe(false);
    expect(() => applyStatus(state, hero, 'status.hasted', 0, emit)).toThrow(/whole turns/);
  });

  it('expire while the holder waits, leaving nothing behind', () => {
    const { state, hero } = setup();
    applyStatus(state, hero, 'status.poisoned', 1, noop);
    tickStatuses(state, hero, noop);
    expect(hero.stats?.statuses).toEqual([]);
  });
});

describe('effects and triggers', () => {
  it('regeneration heals and poison hurts at the start of each turn, scaled by potency', () => {
    const { state, hero } = setup();
    hero.actor.hp = 10;
    applyStatus(state, hero, 'status.regenerating', 3, noop);
    const events = step(state, [], { decide: waitDecide });
    expect(events.find((e) => e.type === 'healed')).toMatchObject({ actor: hero.id, amount: 1, source: 'status.regenerating' });
    expect(hero.actor.hp).toBe(11);

    applyStatus(state, hero, 'status.poisoned', 3, noop, 3);
    const next = step(state, [], { decide: waitDecide });
    expect(next.find((e) => e.type === 'damaged')).toMatchObject({ actor: hero.id, amount: 3, source: 'status.poisoned' });
  });

  it('never heals above max HP, and lethal damage stops the actor before it acts', () => {
    const { state, hero, emit, events } = setup();
    runEffect({ state, emit, self: hero.id, source: 'test', potency: 1 }, { kind: 'heal', amount: 5 });
    expect(events).toEqual([]);
    hero.actor.hp = 1;
    hero.actor.queued = { id: 'wait' };
    applyStatus(state, hero, 'status.poisoned', 3, emit);
    const stepped = step(state, []);
    expect(hero.actor.hp).toBe(0);
    expect(hero.actor.queued).toBeUndefined();
    // The run domain notices the fall (ETH-062): the lone hero's death ends the run as a wipe.
    expect(stepped.filter((e) => 'actor' in e && e.actor === hero.id && e.type !== 'kitIssued').map((e) => e.type)).toEqual(['damaged', 'fell']);
    expect(stepped.at(-1)).toMatchObject({ type: 'runEnded', outcome: 'wipe' });
    expect(checkInvariants(state)).toEqual([]);
  });

  it('fire for the kind asked, with effects aimed at the other party', () => {
    const { state, hero, emit, events } = setup();
    const foe = addDummy(state, 10);
    applyStatus(state, hero, THORNS.id, 5, emit);
    expect(fireTrigger(state, hero, 'trigger.turn_start', emit, foe.id)).toBe(0);
    expect(fireTrigger(state, hero, 'trigger.test_struck', emit, foe.id)).toBe(1);
    expect(foe.actor.hp).toBe(8);
    expect(hero.actor.hp).toBe(33);
    // With no other party, an effect aimed at it does nothing.
    fireTrigger(state, hero, 'trigger.test_struck', emit);
    expect(events.filter((e) => e.type === 'damaged')).toHaveLength(1);
  });

  it('applyStatus effects land on their target', () => {
    const { state, hero, emit } = setup();
    runEffect({ state, emit, self: hero.id, source: 'test', potency: 1 }, { kind: 'applyStatus', status: 'status.hasted', turns: 2, potency: 2 });
    expect(statusesOf(hero)).toEqual([['status.hasted', 2, 2]]);
    expect(statValue(state, hero, 'speed')).toBe(200);
  });
});

describe('snapshot and invariants', () => {
  it('show each party member with statuses and stats with sources', () => {
    const { state, hero } = setup();
    applyStatus(state, hero, 'status.hasted', 4, noop);
    const view = snapshot(state).domains.stats.members[hero.id];
    expect(view?.statuses).toEqual([{ status: 'status.hasted', remaining: 4, potency: 1 }]);
    expect(view?.stats.speed.parts.map((p) => p.source.label)).toEqual(['Human', 'Hasted']);
    expect(snapshot(state).party[0]).toMatchObject({ hp: 33, maxHp: 33 });
  });

  it('discover a status for the Codex when it lands', () => {
    expect(
      discoveriesOf({ type: 'statusApplied', turn: 1, actor: 1, status: 'status.poisoned', turns: 3, potency: 1, mode: 'new' }),
    ).toEqual([{ id: 'status.poisoned', mark: 'seen' }]);
  });

  it('catch statuses out of turns, unknown ids and non-finite values', () => {
    const { state, hero, emit } = setup();
    applyStatus(state, hero, 'status.hasted', 4, emit);
    const stats = hero.stats as NonNullable<Entity['stats']>;
    (stats.statuses[0] as { remaining: number }).remaining = 0;
    stats.bundles.push({ bundle: 'bundle.nope' });
    stats.base.speed = Number.POSITIVE_INFINITY;
    const problems = checkInvariants(state);
    expect(problems).toContainEqual(expect.stringMatching(/^\[stats\.parts\] .*status "status\.hasted" with 0 turns left/));
    expect(problems).toContainEqual(expect.stringMatching(/^\[stats\.parts\] .*unknown bundle "bundle\.nope"/));
  });
});

describe('exhaustive Effect potency contract (ETH-131)', () => {
  const EFFECT_POTENCY_CASES: Record<EffectKind, () => void> = {
    arc: () => {
      for (const [potency, expected] of [[0.5, 2], [1, 3], [1.5, 5]] as const) {
        const { state, hero, emit } = setup();
        const struck = addDummy(state, 20, 0, { x: hero.pos.x + 1, y: hero.pos.y });
        const beside = addDummy(state, 20, 0, { x: hero.pos.x + 1, y: hero.pos.y + 1 });
        runEffect({ state, emit, self: hero.id, other: struck.id, source: 'test', potency }, { kind: 'arc', amount: 3 });
        expect(beside.actor.hp, `arc @ ${potency}`).toBe(20 - expected);
      }
    },
    heal: () => {
      for (const [potency, expected] of [[0.5, 5], [1, 10], [1.5, 15]] as const) {
        const { state, hero, emit } = setup();
        if (hero.stats !== undefined) hero.stats.base.hp = 40;
        hero.actor.hp = 1;
        runEffect({ state, emit, self: hero.id, source: 'test', potency }, { kind: 'heal', amount: 10 });
        expect(hero.actor.hp, `heal @ ${potency}`).toBe(1 + expected);
      }
    },
    damage: () => {
      for (const [potency, expected] of [[0.5, 5], [1, 10], [1.5, 15]] as const) {
        const { state, hero, emit } = setup();
        hero.actor.hp = 20;
        runEffect({ state, emit, self: hero.id, source: 'test', potency }, { kind: 'damage', amount: 10 });
        expect(hero.actor.hp, `damage @ ${potency}`).toBe(20 - expected);
      }
    },
    applyStatus: () => {
      for (const [potency, expected] of [[0.5, 4], [1, 8], [1.5, 12], [2, 16]] as const) {
        const { state, hero, emit } = setup();
        runEffect({ state, emit, self: hero.id, source: 'test', potency }, { kind: 'applyStatus', status: 'status.hasted', turns: 8 });
        expect(statusesOf(hero), `applyStatus @ ${potency}`).toEqual([['status.hasted', expected, 1]]);
      }
    },
    identify: () => {
      for (const [potency, expectedIdentified] of [[0.5, 1], [1, 1], [1.5, 2]] as const) {
        const { state, hero, emit, events } = setup();
        hero.inventory = {
          items: [
            { def: 'item.iron_hatchet', qty: 1, enchant: 1, identified: false },
            { def: 'item.arming_sword', qty: 1, enchant: 1, identified: false },
          ],
        };
        runEffect({ state, emit, self: hero.id, source: 'test', potency }, { kind: 'identify' });
        expect(events.filter((e) => e.type === 'itemIdentified'), `identify @ ${potency}`).toHaveLength(expectedIdentified);
      }
    },
    uncurse: () => {
      for (const [potency, expectedUncursed] of [[0.5, 1], [1, 1], [1.5, 2]] as const) {
        const { state, hero, emit, events } = setup();
        hero.inventory = {
          items: [{ def: 'item.arming_sword', qty: 1, blessing: 'cursed' }],
          equipped: { mainHand: { def: 'item.iron_hatchet', qty: 1, blessing: 'cursed' } },
        };
        runEffect({ state, emit, self: hero.id, source: 'test', potency }, { kind: 'uncurse' });
        expect(events.filter((e) => e.type === 'itemUncursed'), `uncurse @ ${potency}`).toHaveLength(expectedUncursed);
      }
    },
    pushBack: () => {
      for (const [potency, expected] of [[0.5, 1], [1, 2], [1.5, 3]] as const) {
        const { state, hero, emit, events } = setup();
        const dummy = addDummy(state, 10, 0, { x: hero.pos.x + 1, y: hero.pos.y });
        runEffect({ state, emit, self: hero.id, other: dummy.id, source: 'test', potency }, { kind: 'pushBack', tiles: 2, to: 'other' });
        const moved = events.find((e) => e.type === 'pushedBack');
        expect(moved && 'tiles' in moved ? moved.tiles : -1, `pushBack @ ${potency}`).toBe(expected);
        expect(moved, `pushBack @ ${potency}`).toBeDefined();
      }
    },
    pull: () => {
      for (const [potency, expected] of [[0.5, 1], [1, 2], [1.5, 3]] as const) {
        const { state, hero, emit, events } = setup();
        const dummy = addDummy(state, 10, 0, { x: hero.pos.x + 5, y: hero.pos.y });
        runEffect({ state, emit, self: dummy.id, other: hero.id, source: 'test', potency }, { kind: 'pull', tiles: 2, to: 'other' });
        const moved = events.find((e) => e.type === 'pulled');
        expect(moved && 'tiles' in moved ? moved.tiles : -1, `pull @ ${potency}`).toBe(expected);
      }
    },
    hatch: () => {
      for (const potency of [0.5, 1, 1.5] as const) {
        const { state, hero, emit } = setup();
        const nurse = spawnMonster(state, 'monster.husk_nurse', 'd1', { x: hero.pos.x + 3, y: hero.pos.y }) as ActorEntity;
        const before = getFloor(state, 'd1').entities.length;
        runEffect({ state, emit, self: nurse.id, source: 'test', potency }, { kind: 'hatch', monster: 'monster.ashwing_cloud', limit: 2 });
        expect(getFloor(state, 'd1').entities.length - before, `hatch @ ${potency}`).toBe(1);
        expect(nurse.monster?.hatches).toBe(1);
      }
    },
    ward: () => {
      for (const [potency, expected] of [[0.5, 5], [1, 10], [1.5, 15]] as const) {
        const { state, hero, emit } = setup();
        runEffect({ state, emit, self: hero.id, source: 'test', potency }, { kind: 'ward', amount: 10, turns: 8 });
        expect(hero.stats?.statuses, `ward @ ${potency}`).toEqual([
          { status: 'status.warded', remaining: 8, potency: 1, shield: expected },
        ]);
        // With `alliesWithin` (ETH-351) the holder gets the same scaled pool.
        const near = setup();
        runEffect({ state: near.state, emit: near.emit, self: near.hero.id, source: 'test', potency }, { kind: 'ward', amount: 10, turns: 8, alliesWithin: 1 });
        expect(near.hero.stats?.statuses, `allied ward @ ${potency}`).toMatchObject([{ status: 'status.warded', shield: expected }]);
      }
    },
    restoreMp: () => {
      for (const [potency, expected] of [[0.5, 3], [1, 6], [1.5, 9]] as const) {
        const { state, hero, emit } = setup();
        if (hero.stats !== undefined) hero.stats.base.mp = 20;
        hero.actor.mp = 0;
        runEffect({ state, emit, self: hero.id, source: 'test', potency }, { kind: 'restoreMp', amount: 6 });
        expect(hero.actor.mp, `restoreMp @ ${potency}`).toBe(expected);
      }
    },
    cutCooldowns: () => {
      for (const [potency, expected] of [[0.5, 7], [1, 4], [1.5, 1]] as const) {
        const { state, hero, emit } = setup();
        hero.actor.cooldowns = { 'ability.other': 10, 'ability.test': 10 };
        runEffect({ state, emit, self: hero.id, source: 'ability.test', potency }, { kind: 'cutCooldowns', turns: 6 });
        expect(hero.actor.cooldowns, `cutCooldowns @ ${potency}`).toEqual({ 'ability.other': expected, 'ability.test': 10 });
      }
    },
    removeStatus: () => {
      for (const potency of [0.5, 1, 1.5]) {
        const { state, hero, emit } = setup();
        applyStatus(state, hero, 'status.burning', 5, emit);
        applyStatus(state, hero, 'status.hasted', 5, emit);
        runEffect({ state, emit, self: hero.id, source: 'test', potency }, { kind: 'removeStatus', which: 'harmful' });
        expect(hero.stats?.statuses.map((s) => s.status), `removeStatus @ ${potency}`).toEqual(['status.hasted']);
      }
    },
    revealStairs: () => {
      // The stairs down are shown at any potency, and nothing else on the floor is.
      for (const potency of [0.5, 1, 1.5]) {
        const state = createRun({ party: [{ name: 'Rid', classId: 'class.outrider', raceId: 'race.human' }], depth: 2, floorTexts: [['#########', '#@.+...>#', '#########'], ['#####', '#<.>#', '#####']] }, 1);
        const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
        runEffect({ state, emit: () => undefined, self: hero.id, source: 'test', potency }, { kind: 'revealStairs' });
        expect(knownStairs(state, 'd1', 'down'), `revealStairs @ ${potency}`).toEqual({ x: 7, y: 1 });
      }
    },
    createZone: () => {
      for (const [potency, expectedTurns] of [[0.5, 4], [1, 8], [1.5, 12]] as const) {
        const { state, hero, emit } = setup();
        runEffect(
          { state, emit, self: hero.id, source: 'test.zone', potency, pos: { x: hero.pos.x, y: hero.pos.y } },
          {
            kind: 'createZone',
            name: 'Test Spring',
            radius: 1,
            turns: 8,
            affects: 'allies',
            effects: [{ kind: 'heal', amount: 2 }],
          },
        );
        expect(state.domains.combat.zones?.[0]?.turnsLeft, `createZone @ ${potency}`).toBe(expectedTurns);
      }
    },
    revive: () => {
      for (const potency of [0.5, 1, 1.5] as const) {
        const { state, hero, emit } = setup();
        const maxHp = statValue(state, hero, 'hp');
        const expectedHp = Math.min(maxHp, Math.max(1, Math.floor(maxHp * 0.4 * potency)));
        hero.actor.hp = 0;
        state.domains.run.fallen.push(hero.id);
        runEffect({ state, emit, self: hero.id, other: hero.id, source: 'test.revive', potency }, { kind: 'revive', hpShare: 0.4, to: 'other' });
        expect(hero.actor.hp, `revive @ ${potency}`).toBe(expectedHp);
        expect(state.domains.run.fallen).not.toContain(hero.id);
      }
    },
  };

  for (const [kind, verify] of Object.entries(EFFECT_POTENCY_CASES)) {
    it(`honors ctx.potency for "${kind}"`, verify);
  }
});

describe('ETH-199 data statuses, ward stacking and shield invariants', () => {
  it('heals with Renewing scaled by potency, and hurts with Burning and stacked Bleeding', () => {
    const { state, hero } = setup();
    hero.actor.hp = 10;
    applyStatus(state, hero, 'status.renewing', 3, noop, 2);
    const renewEvents = step(state, [], { decide: waitDecide });
    expect(renewEvents.find((e) => e.type === 'healed')).toMatchObject({ actor: hero.id, amount: 2, source: 'status.renewing' });
    expect(hero.actor.hp).toBe(12);
    removeStatus(state, hero, 'status.renewing', noop);

    applyStatus(state, hero, 'status.burning', 2, noop, 1, false);
    const burnEvents = step(state, [], { decide: waitDecide });
    expect(burnEvents.find((e) => e.type === 'damaged')).toMatchObject({ actor: hero.id, amount: 2, source: 'status.burning' });
    expect(hero.actor.hp).toBe(10);
    removeStatus(state, hero, 'status.burning', noop);

    // Bleeding stacks up to 5.
    for (let i = 0; i < 6; i++) applyStatus(state, hero, 'status.bleeding', 3, noop, 1, false);
    expect(hero.stats?.statuses.filter((s) => s.status === 'status.bleeding')).toHaveLength(5);
    const bleedEvents = step(state, [], { decide: waitDecide });
    expect(bleedEvents.filter((e) => e.type === 'damaged' && e.source === 'status.bleeding')).toHaveLength(5);
    expect(hero.actor.hp).toBe(5);
  });

  it('applies Chilled, Weakened, Exposed (stacking to 2), Fortified and Inspired modifiers', () => {
    const { state } = setup();
    const dummy = addDummy(state, 20, 100);
    if (dummy.stats !== undefined) {
      dummy.stats.base.damage = 5;
      dummy.stats.base.armor = 5;
      dummy.stats.base.accuracy = 2;
    }

    applyStatus(state, dummy, 'status.chilled', 4, noop, 1, false);
    expect(statValue(state, dummy, 'speed')).toBe(70);

    applyStatus(state, dummy, 'status.weakened', 4, noop, 1, false);
    expect(statValue(state, dummy, 'damage')).toBe(3);

    for (let i = 0; i < 3; i++) applyStatus(state, dummy, 'status.exposed', 4, noop, 1, false);
    expect(dummy.stats?.statuses.filter((s) => s.status === 'status.exposed')).toHaveLength(2);
    expect(statValue(state, dummy, 'armor')).toBe(3);

    removeStatus(state, dummy, 'status.exposed', noop);
    applyStatus(state, dummy, 'status.fortified', 4, noop, 2, false);
    expect(statValue(state, dummy, 'armor')).toBe(7);

    removeStatus(state, dummy, 'status.weakened', noop);
    applyStatus(state, dummy, 'status.inspired', 4, noop, 2, false);
    expect(statValue(state, dummy, 'accuracy')).toBe(4);
    expect(statValue(state, dummy, 'damage')).toBe(7);
  });

  it('refreshes Ward keeping the stronger shield and longer duration, and absorbs effect damage', () => {
    const { state, hero, emit, events } = setup();
    runEffect({ state, emit, self: hero.id, source: 'test', potency: 1 }, { kind: 'ward', amount: 6, turns: 4 });
    runEffect({ state, emit, self: hero.id, source: 'test', potency: 1 }, { kind: 'ward', amount: 10, turns: 2 });
    runEffect({ state, emit, self: hero.id, source: 'test', potency: 1 }, { kind: 'ward', amount: 4, turns: 8 });
    expect(hero.stats?.statuses).toEqual([{ status: 'status.warded', remaining: 8, potency: 1, shield: 10 }]);

    // Full absorb: no damaged event, HP untouched.
    hero.actor.hp = 20;
    runEffect({ state, emit, self: hero.id, source: 'status.burning', potency: 1 }, { kind: 'damage', amount: 6 });
    expect(hero.actor.hp).toBe(20);
    expect(hero.stats?.statuses).toEqual([{ status: 'status.warded', remaining: 8, potency: 1, shield: 4 }]);
    expect(events.filter((e) => e.type === 'damaged')).toHaveLength(0);
    expect(events.at(-1)).toEqual({
      type: 'shieldAbsorbed',
      actor: hero.id,
      status: 'status.warded',
      amount: 6,
      remaining: 4,
      source: 'status.burning',
    });

    // Partial absorb: remaining 4 breaks, remaining 3 hits HP.
    runEffect({ state, emit, self: hero.id, source: 'status.burning', potency: 1 }, { kind: 'damage', amount: 7 });
    expect(hero.actor.hp).toBe(17);
    expect(hero.stats?.statuses).toEqual([]);
    expect(events.slice(-2)).toEqual([
      { type: 'shieldAbsorbed', actor: hero.id, status: 'status.warded', amount: 4, remaining: 0, source: 'status.burning' },
      { type: 'damaged', actor: hero.id, amount: 3, source: 'status.burning' },
    ]);
  });

  it('enforces the shield pool invariant on ActiveStatus in stats.parts', () => {
    const { state, hero, emit } = setup();
    applyStatus(state, hero, 'status.warded', 5, emit, 1, false, undefined, 8);
    const stats = hero.stats as NonNullable<Entity['stats']>;
    stats.statuses[0] = { status: 'status.warded', remaining: 5, potency: 1, shield: 0 };
    expect(checkInvariants(state)).toContainEqual(expect.stringMatching(/^\[stats\.parts\] .*shield status "status\.warded" with shield 0/));

    stats.statuses = [{ status: 'status.hasted', remaining: 5, potency: 1, shield: 4 }];
    expect(checkInvariants(state)).toContainEqual(expect.stringMatching(/^\[stats\.parts\] .*non-shield status "status\.hasted" with shield 4/));
  });
});

describe('exhaustive StatusResistMode contract & status resist guards (ETH-199, §11.6)', () => {
  const STATUS_RESIST_CASES: Record<StatusResistMode, () => void> = {
    shorten: () => {
      const { state, emit, events } = setup();
      const dummy = addDummy(state, 20, 100);
      if (dummy.stats !== undefined) dummy.stats.base.statusResist = 50;
      const rngBefore = JSON.stringify(state.rng);

      expect(applyStatus(state, dummy, 'status.poisoned', 4, emit)).toBe(true);
      expect(events.at(-1)).toMatchObject({ type: 'statusApplied', status: 'status.poisoned', turns: 2, resisted: 2 });

      // Never shortens below 1 turn, and draws nothing from RNG.
      expect(applyStatus(state, dummy, 'status.chilled', 1, emit)).toBe(true);
      const chillEvent = events.at(-1) as Extract<SimEventBody, { type: 'statusApplied' }>;
      expect(chillEvent).toMatchObject({ type: 'statusApplied', status: 'status.chilled', turns: 1 });
      expect(chillEvent.resisted).toBeUndefined();
      expect(JSON.stringify(state.rng)).toBe(rngBefore);

      // resistible = false bypasses shortening.
      removeStatus(state, dummy, 'status.poisoned', noop);
      expect(applyStatus(state, dummy, 'status.poisoned', 4, emit, 1, false)).toBe(true);
      const nonResist = events.at(-1) as Extract<SimEventBody, { type: 'statusApplied' }>;
      expect(nonResist.turns).toBe(4);
      expect(nonResist.resisted).toBeUndefined();
    },
    avoid: () => {
      // With high statusResist, even a 1-turn control status can be shrugged off whole (without leaving its `then` immunity).
      let avoided = 0;
      let landed = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const s = createRun(CONFIG, seed);
        const dummy = addDummy(s, 20, 100);
        if (dummy.stats !== undefined) dummy.stats.base.statusResist = 75;
        const evs: SimEventBody[] = [];
        const ok = applyStatus(s, dummy, 'status.stunned', 1, (e) => evs.push(e));
        if (ok) {
          landed++;
          expect(dummy.stats?.statuses).toEqual([{ status: 'status.stunned', remaining: 1, potency: 1 }]);
        } else {
          avoided++;
          expect(evs).toEqual([{ type: 'statusResisted', actor: dummy.id, status: 'status.stunned', chance: 75 }]);
          expect(dummy.stats?.statuses).toEqual([]);
        }
      }
      expect(avoided).toBeGreaterThan(0);
      expect(landed).toBeGreaterThan(0);

      // Deterministic across runs with the same seed.
      const runSeq = () => {
        const s = createRun(CONFIG, 42);
        const dummy = addDummy(s, 20, 100);
        if (dummy.stats !== undefined) dummy.stats.base.statusResist = 50;
        const results = Array.from({ length: 12 }, () => {
          removeStatus(s, dummy, 'status.stunned', noop);
          return applyStatus(s, dummy, 'status.stunned', 1, noop);
        });
        return { results, saved: serialize(s) };
      };
      expect(runSeq()).toEqual(runSeq());
      expect(deserialize(runSeq().saved).seed).toBe(42);

      // 0% resist draws nothing from RNG and always lands; resistible = false also skips RNG.
      const zero = setup();
      const rat = addDummy(zero.state, 20, 100);
      const zeroRng = JSON.stringify(zero.state.rng);
      expect(applyStatus(zero.state, rat, 'status.stunned', 1, zero.emit)).toBe(true);
      expect(JSON.stringify(zero.state.rng)).toBe(zeroRng);

      const nonResist = setup();
      const target = addDummy(nonResist.state, 20, 100);
      if (target.stats !== undefined) target.stats.base.statusResist = 75;
      const nonResistRng = JSON.stringify(nonResist.state.rng);
      expect(applyStatus(nonResist.state, target, 'status.stunned', 1, nonResist.emit, 1, false)).toBe(true);
      expect(JSON.stringify(nonResist.state.rng)).toBe(nonResistRng);
    },
  };

  for (const [mode, verify] of Object.entries(STATUS_RESIST_CASES)) {
    it(`honors resist mode "${mode}"`, verify);
  }

  it('keeps resist metadata valid and exercises status resistance across all registered statuses', () => {
    expect(STATUS_KIND.check?.([{ ...STATUSES.get('status.hasted'), resist: 'avoid' }])).toEqual([
      'status "status.hasted" sets resist="avoid" on a helpful status',
    ]);

    for (const def of STATUSES.all()) {
      if (!def.harmful) {
        expect(def.resist, `${def.id} is helpful and must not set resist`).toBeUndefined();
      }
      if (def.harmful && (def.disables !== undefined || def.immobilizes === true || def.behavior !== undefined)) {
        expect(statusResistMode(def), `${def.id} is harmful control and should use avoid`).toBe('avoid');
      }

      if (def.id.includes('test_')) continue;
      if (def.untilSpent === true) {
        // No duration to resist or shorten (ETH-306): it has its own way on, and `applyStatus` refuses it.
        const { state, emit } = setup();
        const dummy = addDummy(state, 20, 100);
        expect(def.harmful, def.id).toBe(false);
        expect(() => applyStatus(state, dummy, def.id, 4, emit), def.id).toThrow();
        expect(grantLastingShield(state, dummy, def.id, 4, emit), def.id).toBe(true);
      } else if (!def.harmful) {
        const { state, emit, events } = setup();
        const dummy = addDummy(state, 20, 100);
        if (dummy.stats !== undefined) dummy.stats.base.statusResist = 75;
        expect(applyStatus(state, dummy, def.id, 4, emit), def.id).toBe(true);
        expect(events.some((e) => e.type === 'statusResisted'), def.id).toBe(false);
        expect(events.find((e) => e.type === 'statusApplied'), def.id).toMatchObject({ turns: 4 });
      } else if (statusResistMode(def) === 'shorten') {
        const { state, emit, events } = setup();
        const dummy = addDummy(state, 20, 100);
        if (dummy.stats !== undefined) dummy.stats.base.statusResist = 75;
        expect(applyStatus(state, dummy, def.id, 4, emit), def.id).toBe(true);
        expect(events.find((e) => e.type === 'statusApplied'), def.id).toMatchObject({ turns: 1, resisted: 3 });
      } else {
        const { state, emit, events } = setup();
        const dummy = addDummy(state, 20, 100);
        if (dummy.stats !== undefined) dummy.stats.base.statusResist = 75;
        for (let i = 0; i < 20; i++) {
          removeStatus(state, dummy, def.id, noop);
          applyStatus(state, dummy, def.id, 1, emit);
        }
        expect(events.some((e) => e.type === 'statusResisted' && e.by === undefined && e.chance === 75), def.id).toBe(true);
      }
    }
  });
});
