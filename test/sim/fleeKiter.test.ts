/**
 * A flight that cannot shake a faster ranged kiter gives up (ETH-320): a hurt hero running from a Swift Hexspitting foe
 * used to alternate flee and rush for thousands of turns. After `FLEE_FUTILE_TURNS`, a `stuck` event reports the
 * give-up and the hero fights or keeps fleeing other threats (ETH-425).
 */
import { describe, expect, it } from 'vitest';
import { BASELINE_RULES, checkInvariants, createRun, deserialize, FLEE_CALM_TURNS, FLEE_FUTILE_MEMORY, FLEE_FUTILE_TURNS, getEntity, moveEntity, serialize, spawnMonster, stateHash, step } from '../../src/sim';
import type { AiActor, RunState, SimEvent } from '../../src/sim';
import type { SimEventBody } from '../../src/sim/events';
import { fleeMarks, fleeThreats, updateThreatMemory } from '../../src/sim/combat/threat';
import { checkFutileFlee } from '../../src/sim/combat/futileFlee';
import { chooseRule } from '../../src/sim/ai/engine';
import { FLEE_FUTILE_RUSHES } from '../../src/sim/combat/fleeConfig';
import { ACT_RUSH_CASTER } from '../../src/sim/combat/roles';
import { ACT_FLEE } from '../../src/sim/combat/rules';
import { runEffect } from '../../src/sim/stats/effects';
import { statValue } from '../../src/sim/stats/getStat';
import { dropPartyMember, scene } from './resurrectionScene';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const W = 70;
const wall = '#'.repeat(W);
// A hall three tiles tall with a dead end at each side: the hero starts in the middle, the foe to its east.
const HALL = [wall, `#${'.'.repeat(W - 2)}#`, `#${'.'.repeat(30)}@${'.'.repeat(W - 33)}#`, `#${'.'.repeat(W - 2)}#`, wall];
const KITER = { templates: ['template.swift', 'template.hexspitting'] };

type Stuck = Extract<SimEvent, { type: 'stuck' }>;

function setup(templates: readonly string[] = KITER.templates, defId = 'monster.pollen_mites'): { state: RunState; hero: AiActor; foe: AiActor } {
  const state = createRun({ party: [HERO], floorText: HALL, depth: 1, monsters: false }, 1);
  const hero = getEntity(state, state.party[0] as number) as AiActor;
  const foe = spawnMonster(state, defId, 'd1', { x: 36, y: 2 }, { templates: [...templates] }) as AiActor;
  hero.actor.hp = Math.round(hero.actor.hp * 0.3);
  return { state, hero, foe };
}

describe('futile flight (ETH-320)', () => {
  it('gives up running from a faster ranged foe, says so once, and fights', () => {
    const { state, hero, foe } = setup();
    if (hero.stats !== undefined) hero.stats.base.hp = 100;
    hero.actor.hp = Math.round(100 * 0.3);
    if (foe.stats !== undefined) foe.stats.base.hp = 100;
    foe.actor.hp = 100;
    const stuck: Stuck[] = [];
    const intents: string[] = [];
    let gaveUpAt = -1;
    const wounded = hero.actor.hp;
    for (let i = 0; i < 400 && hero.actor.hp > 0 && foe.actor.hp > 0; i++) {
      // The hex would kill a hero this hurt in a few turns; hold HP so the test sees only the decisions.
      hero.actor.hp = wounded;
      for (const e of step(state, [])) if (e.type === 'stuck') stuck.push(e);
      if (gaveUpAt < 0 && stuck.length > 0) gaveUpAt = intents.length;
      intents.push(hero.ai.memory.intent?.action ?? '-');
    }
    const giveUps = stuck.filter((s) => s.detail.includes("can't shake it"));
    expect(giveUps).toHaveLength(1);
    expect((giveUps[0] as Stuck).detail).toContain('pollen-mites');
    expect(hero.ai.memory.futile?.foes).toContain(foe.id);
    // The flight lasted about FLEE_FUTILE_TURNS decisions, not for ever: nothing flees after the give-up while it lasts.
    const flights = intents.filter((a) => a === 'act.flee').length;
    expect(flights).toBeLessThanOrEqual(FLEE_FUTILE_TURNS + 2);
    expect(flights).toBeGreaterThan(0);
    // Flee and rush no longer alternate.
    let flips = 0;
    for (let i = 1; i < intents.length; i++) if (intents[i] !== intents[i - 1] && (intents[i] === 'act.flee' || intents[i - 1] === 'act.flee')) flips++;
    expect(flips).toBeLessThan(10);
    // After the give-up the hero fights (chases, strikes) and never runs from the kiter again while the memory lasts.
    const after = intents.slice(gaveUpAt + 1);
    expect(after.length).toBeGreaterThan(20);
    expect(after.some((a) => a === 'act.rush_caster' || a === 'act.attack_adjacent')).toBe(true);
    expect(after).not.toContain('act.flee');
    expect((giveUps[0] as Stuck).detail).not.toContain('Rush the caster');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('flee-only: HP pinned between the start and release levels, a faster hexer (a Wickhound) in reach, gives up within a bounded number of decisions', () => {
    const { state, hero } = setup(['template.hexspitting'], 'monster.wickhound');
    // Keep the hero sturdy enough not to be one-shot by a Wickhound hit while HP is pinned at 41%.
    if (hero.stats !== undefined) hero.stats.base.hp = 100;
    const max = 100;
    const stuck: Stuck[] = [];
    let flights = 0;
    // The first decision starts the flight at 30%; then HP stays at 41%: above the start level, below the 60% release, so only the give-up can end it.
    for (let i = 0; i < 120; i++) {
      hero.actor.hp = Math.round(max * (i === 0 ? 0.3 : 0.41));
      for (const e of step(state, [])) if (e.type === 'stuck' && e.detail.includes("can't shake it")) stuck.push(e);
      if (hero.ai.memory.intent?.action === 'act.flee') flights++;
    }
    expect(stuck).toHaveLength(1);
    expect(stuck[0]?.detail).toContain('wickhound');
    expect(hero.ai.memory.futile?.foes).toHaveLength(1);
    expect(flights).toBeLessThanOrEqual(FLEE_FUTILE_TURNS + 8);
  });

  it('keeps fleeing a slower ranged foe: no give-up', () => {
    const { state, hero } = setup([], 'monster.tarn_spitter');
    const stuck: Stuck[] = [];
    const wounded = hero.actor.hp;
    for (let i = 0; i < 200; i++) {
      hero.actor.hp = wounded;
      for (const e of step(state, [])) if (e.type === 'stuck') stuck.push(e);
    }
    expect(hero.ai.memory.futile).toBeUndefined();
    expect(stuck.filter((s) => s.detail.includes("can't shake it"))).toHaveLength(0);
  });

  it('resets the count when the pursuer is out of reach, and ignores the kiter only until the memory runs out', () => {
    const { state, hero, foe } = setup();
    const wounded = hero.actor.hp;
    for (let i = 0; i < 6; i++) {
      hero.actor.hp = wounded;
      step(state, []);
    }
    expect(hero.ai.memory.fleeing?.chased ?? 0).toBeGreaterThan(0);
    foe.pos = { x: 68, y: 1 };
    hero.pos = { x: 1, y: 3 };
    step(state, []);
    // The count fades rather than resets: one decision out of reach does not undo it.
    expect(hero.ai.memory.fleeing?.chased ?? 0).toBeGreaterThan(0);
    for (let i = 0; i < 6; i++) {
      hero.actor.hp = wounded;
      step(state, []);
    }
    expect(hero.ai.memory.fleeing?.chased).toBeUndefined();
    hero.ai.memory.futile = { foes: [foe.id], until: state.turn + 1 };
    step(state, []);
    step(state, []);
    expect(hero.ai.memory.futile).toBeUndefined();
  });

  it('still flees other threats while a kiter is ignored, and the kiter neither extends nor repeats the give-up', () => {
    const { state, hero, foe } = setup();
    const until = state.turn + FLEE_FUTILE_MEMORY;
    hero.ai.memory.futile = { foes: [foe.id], until };
    // An ordinary threat (not faster, no ranged power) that stays in sight and never moves or strikes.
    const mite = spawnMonster(state, 'monster.pollen_mites', 'd1', { x: 33, y: 2 }) as AiActor;
    mite.ai.rules = [];
    const wounded = hero.actor.hp;
    const stuck: Stuck[] = [];
    const intents: string[] = [];
    let cut = false;
    for (let i = 0; i < 80; i++) {
      hero.actor.hp = wounded;
      mite.pos = { x: Math.min(68, hero.pos.x + 3), y: 2 };
      for (const e of step(state, [])) if (e.type === 'stuck') stuck.push(e);
      intents.push(hero.ai.memory.intent?.action ?? '-');
      if (i >= 2 && hero.ai.memory.fleeing === null) cut = true;
    }
    // The flight from the ordinary threat goes on past decision 24 and is never cut, the kiter is not counted again,
    // `until` is not pushed out, and no second give-up is announced.
    expect(intents.filter((a) => a === 'act.flee').length).toBeGreaterThan(FLEE_FUTILE_TURNS);
    expect(cut).toBe(false);
    expect(stuck.filter((e) => e.detail.includes("can't shake it"))).toHaveLength(0);
    expect(hero.ai.memory.futile?.until).toBe(until);
    expect(hero.ai.memory.fleeing?.chased).toBeUndefined();
  });

  it('the invariant rejects a bad chased count or futile record', () => {
    const { state, hero } = setup();
    hero.ai.memory.futile = { foes: [], until: state.turn };
    expect(checkInvariants(state).join()).toContain('invalid futile');
    delete hero.ai.memory.futile;
    hero.ai.memory.fleeing = { since: 0, lastSeen: 0, held: 0, chased: -1 };
    expect(checkInvariants(state).join()).toContain('fleeing.chased');
  });

  it('round-trips through a save, with the fields set and without them (old saves have none)', () => {
    const { state, hero, foe } = setup();
    const plain = deserialize(serialize(state));
    expect((getEntity(plain, hero.id) as AiActor).ai.memory.futile).toBeUndefined();
    expect(checkInvariants(plain)).toEqual([]);
    hero.ai.memory.fleeing = { since: 0, lastSeen: 0, held: 0, chased: 5 };
    hero.ai.memory.futile = { foes: [foe.id], until: state.turn + FLEE_FUTILE_MEMORY, say: 'the foe' };
    const copy = deserialize(serialize(state));
    expect((getEntity(copy, hero.id) as AiActor).ai.memory.futile).toEqual(hero.ai.memory.futile);
    expect((getEntity(copy, hero.id) as AiActor).ai.memory.fleeing?.chased).toBe(5);
    expect(checkInvariants(copy)).toEqual([]);
    expect(serialize(copy)).toBe(serialize(state));
  });
});

describe('keeping a flight after giving up on a faster pursuer (ETH-425)', () => {
  function beforeGiveUp() {
    const { state, hero, foe } = setup(KITER.templates, 'monster.wickhound');
    moveEntity(state, foe.id, 'd1', { x: 34, y: 2 });
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 33, y: 2 });
    if (hero.stats !== undefined) hero.stats.base.hp = 100;
    const maxHp = statValue(state, hero, 'hp');
    hero.actor.hp = Math.floor(maxHp * 0.3);
    updateThreatMemory(state, hero);
    hero.actor.hp = Math.ceil(maxHp * 0.5);
    for (let i = 1; i < FLEE_FUTILE_TURNS; i++) {
      state.turn++;
      updateThreatMemory(state, hero);
    }
    expect(hero.ai.memory.fleeing?.chased).toBe(FLEE_FUTILE_TURNS - 1);
    return { state, hero, foe, rat };
  }

  it('keeps the same flight from the rat at 50% HP without rushing the faster Wickhound', () => {
    const { state, hero, foe, rat } = beforeGiveUp();
    const flight = hero.ai.memory.fleeing;
    const events: SimEventBody[] = [];
    const ctx = { state, actor: hero };
    const fleeIndex = BASELINE_RULES.findIndex((rule) => rule.action.id === 'act.flee');
    for (let i = 0; i < 4; i++) {
      state.turn++;
      updateThreatMemory(state, hero);
      checkFutileFlee(ctx, (event) => events.push(event), () => fleeIndex);
      expect(hero.ai.memory.fleeing).toBe(flight);
      expect(flight?.chased).toBeUndefined();
      expect(fleeThreats(state, hero).map((e) => e.id)).toEqual([rat.id]);
      expect(chooseRule(ctx)).toMatchObject({ action: 'act.flee', request: { id: 'flee' }, detail: expect.stringContaining('gloam rat') });
      expect(ACT_RUSH_CASTER.resolve(ctx, {})).toMatchObject({ skipped: expect.stringContaining('wickhound') });
    }
    expect(hero.ai.memory.futile?.foes).toEqual([foe.id]);
    expect(events).toEqual([expect.objectContaining({ type: 'stuck', detail: expect.stringContaining('keeps fleeing other threats') })]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps fleeing the rat across live turns at 50% HP without rushing the faster Wickhound', () => {
    const { state, hero, foe, rat } = beforeGiveUp();
    const startX = hero.pos.x;
    const halfHp = hero.actor.hp;
    const foeHp = foe.actor.hp;
    const ratHp = (rat as AiActor).actor.hp;
    const events: SimEvent[] = [];
    for (let i = 0; i < 12; i++) {
      hero.actor.hp = halfHp;
      foe.actor.hp = foeHp;
      (rat as AiActor).actor.hp = ratHp;
      events.push(...step(state, []));
    }
    const giveUps = events.filter((e): e is Stuck => e.type === 'stuck' && e.detail.includes('keeps fleeing other threats'));
    expect(giveUps).toHaveLength(1);
    const giveUpIndex = events.indexOf(giveUps[0] as Stuck);
    const afterRules = events
      .slice(giveUpIndex + 1)
      .flatMap((e) => (e.type === 'ruleFired' && e.actor === hero.id ? [e] : []));
    expect(hero.pos.x).toBeLessThan(startX);
    expect(hero.ai.memory.futile?.foes).toEqual([foe.id]);
    expect(afterRules.filter((e) => e.action === 'act.flee' && e.detail.includes('gloam rat')).length).toBeGreaterThanOrEqual(3);
    expect(afterRules.filter((e) => e.action === 'act.rush_caster')).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('does not count the faster foe twice when a rush also reaches its limit', () => {
    const { state, hero, foe } = beforeGiveUp();
    const flight = hero.ai.memory.fleeing;
    if (flight === null) throw new Error('expected a flight');
    flight.rushed = FLEE_FUTILE_RUSHES - 1;
    const action = 'act.rush_caster';
    const index = BASELINE_RULES.findIndex((rule) => rule.action.id === action);
    hero.ai.memory.intent = { rule: { set: 'baseline', index }, action, detail: '' };
    state.turn++;
    updateThreatMemory(state, hero);
    expect(hero.ai.memory.fleeing).toBe(flight);
    expect(hero.ai.memory.futile).toMatchObject({ foes: [foe.id] });
    expect(hero.ai.memory.futile?.cornered).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it.each([50, 60])('still applies the normal flight release conditions at %i percent HP', (hp) => {
    const { state, hero, foe, rat } = beforeGiveUp();
    const lastSeen = state.turn;
    if (hp === 50) moveEntity(state, rat.id, 'd1', { x: 68, y: 2 });
    hero.actor.hp = Math.ceil((statValue(state, hero, 'hp') * hp) / 100);
    state.turn++;
    updateThreatMemory(state, hero);
    if (hp === 50) {
      while (state.turn < lastSeen + FLEE_CALM_TURNS) {
        expect(hero.ai.memory.fleeing?.lastSeen).toBe(lastSeen);
        expect(fleeMarks(state, hero).map((mark) => mark.id)).toEqual([rat.id]);
        state.turn++;
        updateThreatMemory(state, hero);
      }
    }
    expect(hero.ai.memory.fleeing).toBeNull();
    expect(hero.ai.memory.futile?.foes).toEqual([foe.id]);
  });
});

describe('overlapping futile flights (ETH-333)', () => {
  it('preserves each deadline, allows new threats, and announces only the new chasers', () => {
    const { state, hero, foe: a } = setup();
    moveEntity(state, hero.id, 'd1', { x: 2, y: 2 });
    moveEntity(state, a.id, 'd1', { x: 4, y: 2 });
    const b = spawnMonster(state, 'monster.wickhound', 'd1', { x: 5, y: 2 }, KITER) as AiActor;
    const memory = hero.ai.memory;
    const aUntil = state.turn + 300;
    memory.futile = { foes: [a.id], until: aUntil };
    updateThreatMemory(state, hero);
    expect(memory.fleeing).not.toBeNull();
    for (let i = 0; i < FLEE_FUTILE_TURNS; i++) {
      state.turn++;
      updateThreatMemory(state, hero);
    }
    const bUntil = state.turn + FLEE_FUTILE_MEMORY;
    expect(memory.fleeing).toBeNull();
    expect(memory.futile).toMatchObject({ foes: [a.id, b.id], until: bUntil, expiryByFoe: { [a.id]: aUntil } });
    const events: SimEventBody[] = [];
    const emit = (event: SimEventBody) => events.push(event);
    checkFutileFlee({ state, actor: hero }, emit, () => 0);
    checkFutileFlee({ state, actor: hero }, emit, () => 0);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'stuck', detail: expect.stringContaining('wickhound') });
    expect(events[0]).not.toMatchObject({ detail: expect.stringContaining('pollen-mites') });
    updateThreatMemory(state, hero);
    expect(memory.fleeing).toBeNull();
    expect(fleeThreats(state, hero)).toEqual([]);
    expect(fleeMarks(state, hero)).toEqual([]);
    expect(ACT_FLEE.resolve({ state, actor: hero }, {})).toMatchObject({ skipped: expect.stringContaining('wickhound') });

    const c = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 2 }) as AiActor;
    updateThreatMemory(state, hero);
    expect(memory.fleeing).not.toBeNull();
    expect(fleeThreats(state, hero).map((e) => e.id)).toEqual([c.id]);
    state.turn = aUntil - 1;
    updateThreatMemory(state, hero);
    expect(fleeMarks(state, hero).map((m) => m.id)).toEqual([c.id]);
    state.turn++;
    // Check consumers before the next decision prunes the record.
    expect(fleeThreats(state, hero).map((e) => e.id)).toContain(a.id);
    expect(fleeThreats(state, hero).map((e) => e.id)).not.toContain(b.id);
    expect(fleeMarks(state, hero).map((m) => m.id)).toContain(a.id);
    expect(fleeMarks(state, hero).map((m) => m.id)).not.toContain(b.id);
    updateThreatMemory(state, hero);
    expect(memory.futile).toEqual({ foes: [b.id], until: bUntil });
    state.turn = bUntil;
    expect(fleeThreats(state, hero).map((e) => e.id)).toContain(b.id);
    updateThreatMemory(state, hero);
    expect(memory.futile).toBeUndefined();
  });

  it('keeps the middle deadline when the earliest of three pursuers expires', () => {
    const { state, hero, foe: a } = setup();
    const b = spawnMonster(state, 'monster.wickhound', 'd1', { x: 37, y: 2 }, KITER);
    const c = spawnMonster(state, 'monster.wickhound', 'd1', { x: 38, y: 2 }, KITER);
    const until = state.turn + 200;
    const middle = state.turn + 100;
    hero.ai.memory.futile = { foes: [a.id, b.id, c.id], until, expiryByFoe: { [a.id]: state.turn, [b.id]: middle } };
    updateThreatMemory(state, hero);
    expect(hero.ai.memory.futile).toEqual({ foes: [b.id, c.id], until, expiryByFoe: { [b.id]: middle } });
  });

  it('round-trips staggered deadlines and replays identically through both expiries', () => {
    const { state, hero, foe: a } = setup();
    const b = spawnMonster(state, 'monster.wickhound', 'd1', { x: 37, y: 2 }, KITER) as AiActor;
    a.ai.rules = [];
    b.ai.rules = [];
    hero.ai.memory.futile = { foes: [a.id, b.id], until: state.turn + 8, say: 'the wickhound', expiryByFoe: { [a.id]: state.turn + 3 } };
    const copy = deserialize(serialize(state));
    expect(serialize(copy)).toBe(serialize(state));
    for (let i = 0; i < 15; i++) {
      expect(step(copy, [])).toEqual(step(state, []));
      expect(stateHash(copy)).toBe(stateHash(state));
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(hero.ai.memory.futile).toBeUndefined();
  });

  it('clears the entire overlapping record on revival', () => {
    const { state, lore, van } = scene();
    const a = spawnMonster(state, 'monster.pollen_mites', 'd1', { x: 10, y: 2 }, KITER);
    const b = spawnMonster(state, 'monster.wickhound', 'd1', { x: 11, y: 2 }, KITER);
    van.ai.memory.futile = { foes: [a.id, b.id], until: state.turn + 200, expiryByFoe: { [a.id]: state.turn + 100 } };
    dropPartyMember(state, van);
    runEffect({ state, emit: () => undefined, self: lore.id, other: van.id, source: 'test.revive', potency: 1 }, { kind: 'revive', hpShare: 0.5, to: 'other' });
    expect(van.actor.hp).toBeGreaterThan(0);
    expect(van.ai.memory.futile).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('checks individual deadline invariants and allows expired unpruned records', () => {
    const { state, hero, foe: a } = setup();
    const b = spawnMonster(state, 'monster.wickhound', 'd1', { x: 37, y: 2 }, KITER);
    const memory = hero.ai.memory;
    const until = state.turn + 200;
    memory.futile = { foes: [a.id, b.id], until, expiryByFoe: { [a.id]: state.turn - 1 } };
    expect(checkInvariants(state)).toEqual([]);
    for (const expiryByFoe of [{ [a.id]: until }, { [a.id]: until + 1 }, { [a.id]: 1.5 }, { [hero.id]: until - 1 }, { [a.id]: until - 1, [b.id]: until - 2 }, {}]) {
      memory.futile = { foes: [a.id, b.id], until, expiryByFoe };
      expect(checkInvariants(state).join()).toContain('invalid futile');
    }
    memory.futile = { foes: [a.id, a.id], until };
    expect(checkInvariants(state).join()).toContain('invalid futile');
    memory.futile = { foes: [a.id, state.nextEntityId], until };
    expect(checkInvariants(state).join()).toContain('invalid futile');
  });
});
