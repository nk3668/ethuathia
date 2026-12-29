/**
 * ETH-422: abilities cast or triggered by a monster outside the party's sight carry `visible: false`,
 * discover nothing in the Codex, stay out of the log and highlights, and leave visible consequences
 * (damage, pull, zone) reporting themselves. Hand-built maps, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, ABILITY_BLOOD_TITHE, ABILITY_M_BOG_SLIME, ABILITY_M_BONE_KNIT, ABILITY_M_MEAT_HOOK, ABILITY_M_SOW_THORNSEED, ABILITY_VANGUARD_LAST_BASTION, ABILITY_VANGUARD_TAUNT, STATUS_SNUFFED } from '../../src/content';
import {
  applyStatus,
  CHRONICLE_TRACKER,
  CODEX_TRACKER,
  createRun,
  discoveriesOf,
  getEntity,
  spawnMonster,
  step,
} from '../../src/sim';
import type { ActorEntity, CodexDiscoveries, RunState, SimEvent, SimEventBody } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { fireTriggeredAbility, interceptFall } from '../../src/sim/abilities/triggers';
import { ensureStats } from '../../src/sim/stats/statuses';
import { describe as describeEvent, highlightOf, logLines } from '../../src/ui/shell/text';

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const DOORS = ['##############', '#.....#......#', '#.....#......#', '#....@+......#', '#.....#......#', '#.....#......#', '##############'];
const HALL = ['########################', '#......................#', '#.@....................#', '#......................#', '########################'];

function still(hero: ActorEntity): void {
  if (hero.ai === undefined) return;
  hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
  delete hero.ai.tactics;
}

function setup(floorText: string[] = DOORS, seed = 1): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], floorText, depth: 1 }, seed);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  still(hero);
  return { state, hero };
}

function collect(state: RunState): { events: SimEvent[]; emit: (body: SimEventBody) => void } {
  const events: SimEvent[] = [];
  return { events, emit: (body) => events.push({ ...body, turn: state.turn } as SimEvent) };
}

function expectHiddenEvent(event: SimEvent, hero: ActorEntity, monsterId: number): void {
  expect(event).toHaveProperty('visible', false);
  expect(discoveriesOf(event)).toEqual([]);
  expect(highlightOf(event)).toBeUndefined();
  expect(CHRONICLE_TRACKER.reduce(CHRONICLE_TRACKER.init(), event).entries).toEqual([]);
  const nameOf = (id: number) => (id === hero.id ? 'Mira' : `#${id}`);
  expect(logLines([{ seq: 0, event }], nameOf)).toEqual([]);
  expect(event.type === 'abilityUsed' || event.type === 'abilityTriggered').toBe(true);
  if (event.type === 'abilityUsed' || event.type === 'abilityTriggered') expect(event.actor).toBe(monsterId);
}

describe('unseen monster casts (ETH-422)', () => {
  it('hides an unseen monster spending its last MP to heal an unseen ally behind a closed door', () => {
    const { state, hero } = setup(DOORS);
    const cantor = spawnMonster(state, 'monster.grave_cantor', 'd1', { x: 9, y: 3 }) as ActorEntity;
    const ally = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 10, y: 3 }) as ActorEntity;
    cantor.actor.mp = ABILITY_M_BONE_KNIT.mp ?? 0;
    ally.actor.hp = Math.max(1, ally.actor.hp - 3);
    const beforeHp = ally.actor.hp;
    const { events, emit } = collect(state);
    runCast(state, cantor, ABILITY_M_BONE_KNIT, ally, emit);
    const used = events.find((e) => e.type === 'abilityUsed');
    expect(used).toBeDefined();
    expectHiddenEvent(used as SimEvent, hero, cantor.id);
    expect(cantor.actor.mp).toBe(0);
    expect(ally.actor.hp).toBeGreaterThan(beforeHp);
    expect(events.some((e) => e.type === 'monsterSpent')).toBe(false);
    expect(logLines(events.map((event, seq) => ({ seq, event })), (id) => (id === hero.id ? 'Mira' : `#${id}`))).toEqual([]);
    expect(events.flatMap(discoveriesOf).filter((d) => d.id === ABILITY_M_BONE_KNIT.id)).toEqual([]);
  });

  it('hides and does not discover an unseen ranged bolt hitting a snuffed adventurer, while keeping the blow', () => {
    const { state, hero } = setup(HALL);
    const { emit: statusEmit } = collect(state);
    applyStatus(state, hero, STATUS_SNUFFED.id, 10, statusEmit, 1, false);
    const toad = spawnMonster(state, 'monster.mire_toad', 'd1', { x: 6, y: 2 }) as ActorEntity;
    ensureStats(toad).base.accuracy = 20;
    const { events, emit } = collect(state);
    runCast(state, toad, ABILITY_M_BOG_SLIME, hero, emit);
    const used = events.find((e) => e.type === 'abilityUsed');
    expect(used).toBeDefined();
    expectHiddenEvent(used as SimEvent, hero, toad.id);
    expect(events.some((e) => e.type === 'attacked' && e.target === hero.id)).toBe(true);
    expect(events.flatMap(discoveriesOf).filter((d) => d.id === ABILITY_M_BOG_SLIME.id)).toEqual([]);
  });

  it('hides and does not discover Meat-hook cast from the dark, while ETH-441 pulled still speaks', () => {
    const { state, hero } = setup(HALL, 4);
    const { emit: statusEmit } = collect(state);
    applyStatus(state, hero, STATUS_SNUFFED.id, 10, statusEmit, 1, false);
    const hookhand = spawnMonster(state, 'monster.hookhand', 'd1', { x: 7, y: 2 }) as ActorEntity;
    const { events, emit } = collect(state);
    runCast(state, hookhand, ABILITY_M_MEAT_HOOK, hero, emit);
    const used = events.find((e) => e.type === 'abilityUsed');
    expect(used).toBeDefined();
    expectHiddenEvent(used as SimEvent, hero, hookhand.id);
    const pulled = events.find((e) => e.type === 'pulled');
    expect(pulled).toBeDefined();
    expect(pulled).not.toHaveProperty('visible');
    expect(pulled).not.toHaveProperty('byDef');
    expect(describeEvent(pulled as SimEvent, (id) => (id === hero.id ? 'Mira' : `#${id}`)).text).toContain('something in the dark');
    expect(events.flatMap(discoveriesOf).filter((d) => d.id === ABILITY_M_MEAT_HOOK.id)).toEqual([]);
  });

  it('hides and does not discover a zone cast by an unseen caster onto a visible tile, while zoneCreated still fires', () => {
    const { state, hero } = setup(HALL);
    const { emit: statusEmit } = collect(state);
    applyStatus(state, hero, STATUS_SNUFFED.id, 10, statusEmit, 1, false);
    const sower = spawnMonster(state, 'monster.thornsower', 'd1', { x: 7, y: 2 }) as ActorEntity;
    const { events, emit } = collect(state);
    runCast(state, sower, ABILITY_M_SOW_THORNSEED, undefined, emit, { x: hero.pos.x, y: hero.pos.y });
    const used = events.find((e) => e.type === 'abilityUsed');
    expect(used).toBeDefined();
    expectHiddenEvent(used as SimEvent, hero, sower.id);
    const zone = events.find((e) => e.type === 'zoneCreated');
    expect(zone).toBeDefined();
    expect(zone).not.toHaveProperty('visible');
    expect(events.flatMap(discoveriesOf).filter((d) => d.id === ABILITY_M_SOW_THORNSEED.id)).toEqual([]);
  });

  it('keeps Codex empty during a real step when an unseen monster casts Meat-hook', () => {
    const { state, hero } = setup(HALL, 4);
    applyStatus(state, hero, STATUS_SNUFFED.id, 20, () => undefined, 1, false);
    const hookhand = spawnMonster(state, 'monster.hookhand', 'd1', { x: 7, y: 2 }) as ActorEntity;
    ensureStats(hookhand).base.speed = 1000;
    const events: SimEvent[] = [];
    for (let i = 0; i < 4 && !events.some((e) => e.type === 'abilityUsed' && e.actor === hookhand.id); i++) {
      events.push(...step(state, []));
    }
    const used = events.find((e) => e.type === 'abilityUsed' && e.actor === hookhand.id);
    expect(used).toBeDefined();
    expect(used).toHaveProperty('visible', false);
    const codex = state.domains.run.trackers[CODEX_TRACKER.id] as CodexDiscoveries;
    expect(codex[ABILITY_M_MEAT_HOOK.id]).toBeUndefined();
    expect(events.find((e) => e.type === 'pulled')).toBeDefined();
  });

  it('still discovers and logs a monster cast in sight and a party cast', () => {
    const { state, hero } = setup(HALL);
    const cantor = spawnMonster(state, 'monster.grave_cantor', 'd1', { x: 5, y: 2 }) as ActorEntity;
    const ally = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 6, y: 2 }) as ActorEntity;
    cantor.actor.mp = ABILITY_M_BONE_KNIT.mp ?? 0;
    ally.actor.hp = Math.max(1, ally.actor.hp - 3);
    const seenOut = collect(state);
    runCast(state, cantor, ABILITY_M_BONE_KNIT, ally, seenOut.emit);
    const seenUsed = seenOut.events.find((e) => e.type === 'abilityUsed');
    expect(seenUsed).toBeDefined();
    expect(seenUsed).not.toHaveProperty('visible');
    expect(discoveriesOf(seenUsed as SimEvent)).toEqual([{ id: ABILITY_M_BONE_KNIT.id, mark: 'used' }]);
    expect(logLines([{ seq: 0, event: seenUsed as SimEvent }], (id) => (id === hero.id ? 'Mira' : `#${id}`))).toHaveLength(1);
    const spent = seenOut.events.filter((e) => e.type === 'monsterSpent');
    expect(spent).toEqual([expect.objectContaining({ actor: cantor.id, ability: ABILITY_M_BONE_KNIT.id })]);
    expect(logLines(spent.map((event, seq) => ({ seq, event })), (id) => (id === hero.id ? 'Mira' : `#${id}`)).map((line) => line.text))
      .toEqual(['The grave cantor’s bone-knit falters: it is spent.']);

    const partyOut = collect(state);
    runCast(state, hero, ABILITY_VANGUARD_TAUNT, ally, partyOut.emit);
    const partyUsed = partyOut.events.find((e) => e.type === 'abilityUsed');
    expect(partyUsed).toBeDefined();
    expect(partyUsed).not.toHaveProperty('visible');
    expect(discoveriesOf(partyUsed as SimEvent)).toEqual([{ id: ABILITY_VANGUARD_TAUNT.id, mark: 'used' }]);
    expect(logLines([{ seq: 0, event: partyUsed as SimEvent }], (id) => (id === hero.id ? 'Mira' : `#${id}`))).toHaveLength(1);
  });
});

describe('unseen triggered abilities (ETH-422)', () => {
  it('hides and does not discover an unseen monster triggering an ability', () => {
    const { state, hero } = setup(DOORS);
    const monster = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 9, y: 3 }) as ActorEntity;
    const { events, emit } = collect(state);
    fireTriggeredAbility(state, monster, ABILITY_BLOOD_TITHE, hero, emit);
    const fired = events.find((e) => e.type === 'abilityTriggered');
    expect(fired).toBeDefined();
    expectHiddenEvent(fired as SimEvent, hero, monster.id);
    expect(discoveriesOf(fired as SimEvent)).toEqual([]);
  });

  it('still discovers and logs a triggered ability from a seen monster or a party member', () => {
    const { state, hero } = setup(HALL);
    const monster = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 5, y: 2 }) as ActorEntity;
    const seenOut = collect(state);
    fireTriggeredAbility(state, monster, ABILITY_BLOOD_TITHE, hero, seenOut.emit);
    const seenFired = seenOut.events.find((e) => e.type === 'abilityTriggered');
    expect(seenFired).toBeDefined();
    expect(seenFired).not.toHaveProperty('visible');
    expect(discoveriesOf(seenFired as SimEvent)).toEqual([{ id: ABILITY_BLOOD_TITHE.id, mark: 'used' }]);
    expect(logLines([{ seq: 0, event: seenFired as SimEvent }], (id) => (id === hero.id ? 'Mira' : `#${id}`))).toHaveLength(1);

    // Real interceptFall path for a party member.
    const state2 = createRun({ party: [HERO, { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' }], floorText: HALL, depth: 1 }, 1);
    const mira = getEntity(state2, state2.party[0] as number) as ActorEntity;
    const bram = getEntity(state2, state2.party[1] as number) as ActorEntity;
    if (mira.adventurer === undefined || bram.adventurer === undefined) throw new Error('expected adventurers');
    mira.adventurer.abilities = [ABILITY_VANGUARD_LAST_BASTION.id];
    bram.adventurer.abilities = [];
    const partyOut = collect(state2);
    interceptFall(state2, bram, bram.actor.hp + 5, partyOut.emit);
    const partyFired = partyOut.events.find((e) => e.type === 'abilityTriggered');
    expect(partyFired).toBeDefined();
    expect(partyFired).not.toHaveProperty('visible');
    expect(discoveriesOf(partyFired as SimEvent)).toEqual([{ id: ABILITY_VANGUARD_LAST_BASTION.id, mark: 'used' }]);
    expect(logLines([{ seq: 0, event: partyFired as SimEvent }], (id) => (id === mira.id ? 'Mira' : 'Bram'))).toHaveLength(1);
    expect(ABILITIES.has(ABILITY_VANGUARD_LAST_BASTION.id)).toBe(true);
  });
});
