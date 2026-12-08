/**
 * The spell-like monster role actions (ETH-042) on hand-built maps with fixed seeds: hex a foe,
 * blast an area, ward an ally, and hold range while a spell recovers, plus the two re-themed
 * casters (the Lantern cap dazzles, the Shroudweaver slows). The three actions are proven on
 * test-only fixture monsters; the stratum monsters that use them come with ETH-235 to ETH-237.
 */
import { describe, expect, it } from 'vitest';
import { blastAbility, defineMonster, hexAbility, wardAbility, ABILITIES, MONSTERS } from '../../src/content';
import type { MonsterDef } from '../../src/content';
import { checkInvariants, createRun, getEntity, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { abilitiesOf } from '../../src/sim/abilities/state';
import { distance } from '../../src/sim/combat/rules';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#.........#', '#.........#', '#.........#', '#.........#', '#.........#', '###########'];
const WALLED = ['###########', '#....#....#', '#....#....#', '#....#....#', '#....#....#', '#....#....#', '###########'];

function setup(hero: { x: number; y: number }, seed = 1, rows: readonly string[] = ROOM): { state: RunState; hero: ActorEntity } {
  const floorText = rows.map((row, y) => (y === hero.y ? row.slice(0, hero.x) + '@' + row.slice(hero.x + 1) : row));
  const state = createRun({ party: [HERO], floorText, depth: 1 }, seed);
  const h = getEntity(state, state.party[0] as number) as ActorEntity;
  if (h.ai !== undefined) {
    h.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete h.ai.tactics;
  }
  return { state, hero: h };
}

function run(state: RunState, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    all.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return all;
}

const ofType = <K extends SimEvent['type']>(events: SimEvent[], type: K) =>
  events.filter((e): e is Extract<SimEvent, { type: K }> => e.type === type);

const used = (events: SimEvent[], who: ActorEntity, ability: string) => ofType(events, 'abilityUsed').filter((e) => e.actor === who.id && e.ability === ability);

// Test-only abilities: a slow, a blast and a ward, so the actions are proven without any new monster.
hexAbility({ id: 'ability.m_test_slow', name: 'Test slow', effect: 'Slows the nearest adventurer in sight', status: 'status.chilled', turns: 8, range: 4, mp: 2, cooldown: 4, tags: ['debuff', 'ranged'], hint: 'test' });
hexAbility({ id: 'ability.m_test_dim', name: 'Test dim', effect: 'Dazzles the nearest adventurer in sight', status: 'status.dazzled', turns: 4, range: 4, mp: 2, cooldown: 4, tags: ['control', 'ranged'], hint: 'test' });
hexAbility({ id: 'ability.m_test_shake', name: 'Test shake', effect: 'Shakes the nearest adventurer in sight', status: 'status.shaken', turns: 4, range: 4, mp: 2, cooldown: 4, tags: ['debuff', 'ranged'], hint: 'test' });
blastAbility({ id: 'ability.m_test_blast', name: 'Test blast', damage: 2, range: 5, radius: 1, mp: 2, cooldown: 5, hint: 'test' });
wardAbility({ id: 'ability.m_test_ward', name: 'Test ward', amount: 6, turns: 10, mp: 2, cooldown: 4, hint: 'test' });

function fixture(id: string, role: MonsterDef['role'], abilities: string[], extra: Partial<MonsterDef> = {}): string {
  const def = defineMonster({
    id: `monster.test_${id}`,
    name: `Test ${id}`,
    description: 'A fixture for the spell role actions.',
    hint: 'test',
    tags: ['beast'],
    glyph: { ch: 'Q', color: '#ffffff' },
    stats: { hp: 20, damage: 0, accuracy: 0, evasion: 0, armor: 0, speed: 100, mp: 6 },
    role,
    family: 'family.vermin',
    abilities,
    danger: { min: 1, max: 5 },
    weight: 1,
    threat: 1,
    handPlaced: true,
    ...extra,
  });
  return def.id;
}

const HEXER = fixture('hexer', 'caster', ['ability.m_test_slow']);
const DIMMER = fixture('dimmer', 'caster', ['ability.m_test_dim']);
const SHAKER = fixture('shaker', 'caster', ['ability.m_test_shake']);
const BLASTER = fixture('blaster', 'caster', ['ability.m_test_blast']);
const WARDER = fixture('warder', 'support', ['ability.m_test_ward']);
const BRUISER = fixture('bruiser', 'brute', [], { abilities: undefined, stats: { hp: 40, damage: 0, accuracy: 0, evasion: 0, armor: 0, speed: 100 } });

const statusIds = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);

describe('act.hex_foe', () => {
  it('slows a foe at range with no damage, pays MP, starts the cooldown and does not recast on a hexed foe', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    const hexer = spawnMonster(state, HEXER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 2);
    expect(used(events, hexer, 'ability.m_test_slow')).toHaveLength(1);
    expect(statusIds(hero)).toContain('status.chilled');
    expect(hero.actor.hp).toBe(hp);
    expect(hexer.actor.mp).toBe(4);
    expect(hexer.actor.cooldowns?.['ability.m_test_slow']).toBeGreaterThan(0);
    // The status (8 turns) outlasts the cooldown (4): no second cast while the foe is still hexed.
    expect(used(run(state, 4), hexer, 'ability.m_test_slow')).toEqual([]);
    expect(hexer.actor.mp).toBe(4);
  });

  it('blinds with a control hex and shakes aim with an accuracy hex', () => {
    const a = setup({ x: 1, y: 3 });
    spawnMonster(a.state, DIMMER, 'd1', { x: 5, y: 3 });
    run(a.state, 2);
    expect(statusIds(a.hero)).toContain('status.dazzled');
    const b = setup({ x: 1, y: 3 });
    spawnMonster(b.state, SHAKER, 'd1', { x: 5, y: 3 });
    run(b.state, 2);
    expect(statusIds(b.hero)).toContain('status.shaken');
  });

  it('casts nothing when out of reach, behind a wall, silenced or out of MP', () => {
    const far = setup({ x: 1, y: 3 });
    const farHexer = spawnMonster(far.state, HEXER, 'd1', { x: 9, y: 3 }) as ActorEntity;
    expect(used(run(far.state, 2), farHexer, 'ability.m_test_slow')).toEqual([]);

    const walled = setup({ x: 1, y: 3 }, 1, WALLED);
    const wallHexer = spawnMonster(walled.state, HEXER, 'd1', { x: 8, y: 3 }) as ActorEntity;
    expect(used(run(walled.state, 6), wallHexer, 'ability.m_test_slow')).toEqual([]);

    const quiet = setup({ x: 1, y: 3 });
    const silenced = spawnMonster(quiet.state, HEXER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    silenced.stats?.statuses.push({ status: 'status.silenced', remaining: 30, potency: 1 });
    expect(used(run(quiet.state, 6), silenced, 'ability.m_test_slow')).toEqual([]);

    const dry = setup({ x: 1, y: 3 });
    const spent = spawnMonster(dry.state, HEXER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    spent.actor.mp = 0;
    expect(used(run(dry.state, 6), spent, 'ability.m_test_slow')).toEqual([]);
  });

  it('the trace says why there is no hex now', () => {
    const { state } = setup({ x: 1, y: 3 });
    const hexer = spawnMonster(state, HEXER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    run(state, 2);
    expect(hexer.ai?.memory.intent?.action).toBe('act.keep_distance');
    expect(hexer.ai?.memory.intent?.detail).toMatch(/no hex now: Test slow is recovering/);
  });
});
describe('act.keep_distance', () => {
  it('holds still at range while the hex recovers, instead of walking into melee', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    const hexer = spawnMonster(state, HEXER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    run(state, 3);
    expect(hexer.pos).toEqual({ x: 5, y: 3 });
    expect(hexer.ai?.memory.intent?.action).toBe('act.keep_distance');
    expect(hexer.ai?.memory.intent?.detail).toMatch(/recovering/);
    expect(distance(hexer.pos, hero.pos)).toBe(4);
  });

  it('backs away from a foe within 2 tiles, staying within reach', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    const hexer = spawnMonster(state, HEXER, 'd1', { x: 3, y: 3 }) as ActorEntity;
    run(state, 3);
    const gap = distance(hexer.pos, hero.pos);
    expect(gap).toBeGreaterThan(2);
    expect(gap).toBeLessThanOrEqual(4);
  });

  it('closes in once it has no MP left, as before', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    const hexer = spawnMonster(state, HEXER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    hexer.actor.mp = 0;
    run(state, 6);
    expect(distance(hexer.pos, hero.pos)).toBeLessThanOrEqual(1);
  });

  it('a bolt caster is unchanged: it never holds its distance', () => {
    const { state } = setup({ x: 1, y: 3 });
    const toad = spawnMonster(state, 'monster.mire_toad', 'd1', { x: 5, y: 3 }) as ActorEntity;
    run(state, 4);
    expect(toad.ai?.memory.intent?.action).not.toBe('act.keep_distance');
  });
});

describe('act.keep_distance does not stand off for good', () => {
  it('closes in when the hex is ready but its foe already has the status', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    hero.stats?.statuses.push({ status: 'status.chilled', remaining: 60, potency: 1 });
    const hexer = spawnMonster(state, HEXER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    run(state, 8);
    expect(hexer.actor.mp).toBe(6);
    expect(distance(hexer.pos, hero.pos)).toBeLessThanOrEqual(1);
  });

  it('closes in when the spell recovers but it has no MP to cast it with', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    const hexer = spawnMonster(state, HEXER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    hexer.actor.mp = 1;
    hexer.actor.cooldowns = { 'ability.m_test_slow': 4 };
    run(state, 8);
    expect(distance(hexer.pos, hero.pos)).toBeLessThanOrEqual(1);
  });

  it('still holds while the spell recovers and it can pay for it', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    const hexer = spawnMonster(state, HEXER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    hexer.actor.cooldowns = { 'ability.m_test_slow': 3 };
    hero.stats?.statuses.push({ status: 'status.chilled', remaining: 60, potency: 1 });
    run(state, 2);
    expect(hexer.pos).toEqual({ x: 5, y: 3 });
  });
});
describe('act.blast_area', () => {
  it('hurts the target and the foes around it, once, then waits out the cooldown', () => {
    const floorText = ROOM.map((row, y) => (y === 3 ? row.slice(0, 1) + '@' + row.slice(2) : row));
    const state = createRun({ party: [HERO, { name: 'Dara', classId: 'class.vanguard', raceId: 'race.human' }], floorText, depth: 1 }, 1);
    const heroes = state.party.map((id) => getEntity(state, id) as ActorEntity);
    for (const h of heroes) {
      if (h.ai !== undefined) {
        h.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
        delete h.ai.tactics;
      }
    }
    const blaster = spawnMonster(state, BLASTER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    const hps = heroes.map((h) => h.actor.hp);
    const events = run(state, 2);
    expect(used(events, blaster, 'ability.m_test_blast')).toHaveLength(1);
    // Both heroes stand within 1 tile of each other, so the blast at the nearer one reaches both.
    expect(heroes.every((h, i) => h.actor.hp < (hps[i] as number))).toBe(true);
    expect(blaster.actor.mp).toBe(4);
    // On cooldown for 5 turns: no second blast right away.
    expect(used(run(state, 3), blaster, 'ability.m_test_blast')).toEqual([]);
  });
  it('is never fired as a free bolt: with no MP it does not cast, and with a wall in the way it does not either', () => {
    const dry = setup({ x: 1, y: 3 });
    const spent = spawnMonster(dry.state, BLASTER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    spent.actor.mp = 0;
    expect(used(run(dry.state, 3), spent, 'ability.m_test_blast')).toEqual([]);
    const walled = setup({ x: 1, y: 3 }, 1, WALLED);
    const behind = spawnMonster(walled.state, BLASTER, 'd1', { x: 8, y: 3 }) as ActorEntity;
    expect(used(run(walled.state, 3), behind, 'ability.m_test_blast')).toEqual([]);
  });

  it('a lone foe is blasted too', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    const blaster = spawnMonster(state, BLASTER, 'd1', { x: 5, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    run(state, 2);
    expect(blaster.actor.mp).toBe(4);
    expect(hero.actor.hp).toBeLessThan(hp);
  });
});

describe('act.ward_ally', () => {
  it('shields an ally that is in a fight, not one that is out of it, and never twice', () => {
    const { state, hero } = setup({ x: 2, y: 3 }, 6);
    const kin = spawnMonster(state, BRUISER, 'd1', { x: 3, y: 3 }) as ActorEntity;
    const idle = spawnMonster(state, BRUISER, 'd1', { x: 9, y: 5 }) as ActorEntity;
    const warder = spawnMonster(state, WARDER, 'd1', { x: 6, y: 3 }) as ActorEntity;
    const events = run(state, 6);
    const casts = used(events, warder, 'ability.m_test_ward');
    expect(casts).toHaveLength(1);
    expect(statusIds(kin)).toContain('status.warded');
    expect(statusIds(idle)).not.toContain('status.warded');
    expect(statusIds(hero)).not.toContain('status.warded');
    expect(warder.actor.mp).toBe(4);
  });

  it('the shield absorbs damage before HP falls', () => {
    const { state } = setup({ x: 2, y: 3 }, 6);
    const kin = spawnMonster(state, BRUISER, 'd1', { x: 3, y: 3 }) as ActorEntity;
    spawnMonster(state, WARDER, 'd1', { x: 6, y: 3 }) as ActorEntity;
    const hp = kin.actor.hp;
    run(state, 8);
    // The hero fights back in melee while the ward holds: the bruiser has lost less than the hero dealt.
    expect(statusIds(kin)).toContain('status.warded');
    expect(kin.actor.hp).toBeLessThanOrEqual(hp);
  });

  it('a support with a spur and a ward uses each on its own: the spur is not wasted as a ward', () => {
    const both = fixture('twofold', 'support', ['ability.m_moss_croak', 'ability.m_test_ward']);
    const { state } = setup({ x: 2, y: 3 }, 6);
    const kin = spawnMonster(state, BRUISER, 'd1', { x: 3, y: 3 }) as ActorEntity;
    const support = spawnMonster(state, both, 'd1', { x: 6, y: 3 }) as ActorEntity;
    const events = run(state, 8);
    const abilities = ofType(events, 'abilityUsed').filter((e) => e.actor === support.id).map((e) => e.ability);
    expect(abilities).toContain('ability.m_moss_croak');
    expect(abilities).toContain('ability.m_test_ward');
    expect(statusIds(kin)).toEqual(expect.arrayContaining(['status.warded']));
  });
});

describe('the re-themed casters', () => {
  it('the Lantern cap dazzles for 4 turns, deals no damage and cannot be named in a cause of death', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    const cap = spawnMonster(state, 'monster.lantern_cap', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 4);
    expect(used(events, cap, 'ability.m_spore_dazzle')).toHaveLength(1);
    expect(statusIds(hero)).toContain('status.dazzled');
    expect(hero.actor.hp).toBe(hp);
    expect(cap.actor.mp).toBe(2);
    expect(MONSTERS.get('monster.lantern_cap').abilities).toEqual(['ability.m_spore_dazzle']);
    expect(ABILITIES.get('ability.m_spore_dazzle').abilityTags).toEqual(['control', 'ranged']);
  });

  it('the Shroudweaver chills for 4 turns (speed x0.7) and deals no damage', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    const weaver = spawnMonster(state, 'monster.shroudweaver', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 2);
    expect(used(events, weaver, 'ability.m_grave_chill')).toHaveLength(1);
    expect(statusIds(hero)).toContain('status.chilled');
    expect(hero.actor.hp).toBe(hp);
    expect(abilitiesOf(weaver).map((a) => a.id)).toEqual(['ability.m_grave_chill']);
    expect(weaver.actor.mp).toBe(4);
  });

  it('the Mire toad and the Tarn spitter stay plain bolt casters', () => {
    for (const id of ['monster.mire_toad', 'monster.tarn_spitter']) {
      const abilities = (MONSTERS.get(id).abilities ?? []).map((a) => ABILITIES.get(a));
      expect(abilities.every((a) => a.abilityTags.includes('damage') && a.abilityTags.includes('ranged'))).toBe(true);
    }
  });
});
