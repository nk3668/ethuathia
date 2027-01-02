import { describe, expect, it } from 'vitest';
import { defineBundle, FEATURE_COMPANION } from '../../src/content';
import {
  addRunModifier, checkInvariants, companionsOf, createRun, deserialize, discoveriesOf, getEntity,
  partySide, performAction, runResult, serialize, snapshot, spawnCompanion, spawnMonster,
  STATE_VERSION, statValue, step, strike, trophiesForKill, waitDecide,
} from '../../src/sim';
import { ruleDecide } from '../../src/sim/ai/engine';
import { moveEntity } from '../../src/sim/entities';
import type { ActorEntity, Emit, RunState, SimEvent } from '../../src/sim';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { buildScene, cellGlyph, describeTile, GlyphTable } from '../../src/ui/map/scene';
import { glyphStyle } from '../../src/ui/map/glyphs';

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const HOUND = 'monster.slate_hound';
const RAT = 'monster.gloam_rat';
const D1 = ['#################', '#<@.........>...#', '#...............#', '#################'];
const D2 = ['#########', '#<......#', '#.......#', '#########'];

function fixture(party = [HERO]) {
  const state = createRun({ party, depth: 2, floorTexts: [D1, D2], monsters: false }, 18);
  const lead = getEntity(state, state.party[0] as number) as ActorEntity;
  return { state, lead };
}

function capture(state: RunState, events: SimEvent[]): Emit {
  return (e) => events.push({ ...e, turn: state.turn });
}

describe('combat companions', () => {
  it('loads a pre-companion save without changing its actors', () => {
    const { state } = fixture();
    const oldSave = serialize({ ...state, version: STATE_VERSION - 1 });
    expect(serialize(deserialize(oldSave))).toBe(serialize(state));
  });

  it('fights and shares XP with nearby members, crediting Trophies and party totals', () => {
    const { state, lead } = fixture([HERO, { ...HERO, name: 'Ruan' }, { ...HERO, name: 'Alden' }]);
    const nearby = getEntity(state, state.party[1] as number);
    const distant = getEntity(state, state.party[2] as number);
    moveEntity(state, nearby.id, 'd1', { x: 2, y: 2 });
    moveEntity(state, distant.id, 'd1', { x: 15, y: 2 });
    const events: SimEvent[] = [];
    const companion = spawnCompanion(state, HOUND, 'd1', { x: 3, y: 1 }, { kind: 'pet', leader: lead.id, follows: true },
      { stats: { add: { damage: 20, accuracy: 25 } } }, capture(state, events));
    const foe = spawnMonster(state, RAT, 'd1', { x: 4, y: 1 }) as ActorEntity;
    foe.actor.hp = 1;
    expect(events[0]).toMatchObject({ type: 'companionJoined', name: "Mira's slate hound" });
    expect(discoveriesOf(events[0] as SimEvent)).toEqual([{ id: FEATURE_COMPANION.id, mark: 'seen' }]);
    expect(partySide(state).map((e) => e.id)).toEqual([...state.party, companion.id]);

    for (let i = 0; i < 12 && state.entities[foe.id] !== undefined; i++) {
      events.push(...step(state, [], { decide: (ctx) => ctx.actor.id === companion.id ? ruleDecide(ctx) : waitDecide(ctx) }));
    }
    expect(events).toContainEqual(expect.objectContaining({ type: 'killed', victim: foe.id, killer: companion.id, byParty: true }));
    const attacks = events.filter((e) => e.type === 'attacked');
    expect(attacks.some((e) => describeEvent(e, () => '').text.includes("Mira's slate hound"))).toBe(true);
    expect(events.filter((e) => e.type === 'xpGained').map((e) => e.actor)).toEqual([lead.id, nearby.id]);
    expect(events.some((e) => e.type === 'ruleFired' && e.actor === companion.id)).toBe(false);
    expect(events.some((e) => e.type === 'monsterSighted' && e.monster === companion.id)).toBe(false);
    const started = events.find((e) => e.type === 'runStarted');
    expect(started?.party.map((e) => e.actor)).toEqual(state.party);
    expect(state.domains.run.trackers['track.kills']).toMatchObject({ kills: 1, trophies: trophiesForKill(1), byActor: {} });
    expect(companion.growth).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('approaches a visible foe near the leader and ignores an unseen foe', () => {
    const state = createRun({
      party: [HERO], depth: 1, monsters: false,
      floorText: ['#########', '#...#...#', '#.@.#...#', '#...+...#', '#.......#', '#########'],
    }, 18);
    const lead = getEntity(state, state.party[0] as number);
    const pet = spawnCompanion(state, HOUND, 'd1', { x: 2, y: 4 }, { kind: 'pet', leader: lead.id, follows: true });
    const decide = () => ruleDecide({ state, actor: pet, emit: () => undefined });
    expect(decide()).toEqual({ id: 'wait' });
    spawnMonster(state, RAT, 'd1', { x: 5, y: 2 });
    expect(decide()).toEqual({ id: 'wait' });
    spawnMonster(state, RAT, 'd1', { x: 2, y: 1 });
    expect(decide()).toMatchObject({ id: 'move', dir: { y: -1 } });
    expect(pet.ai?.memory.intent?.action).toBe('act.companion_engage');
  });

  it('follows a nearby leader down and back up without waiting for a distant companion', () => {
    const { state, lead } = fixture();
    moveEntity(state, lead.id, 'd1', { x: 12, y: 1 });
    const pet = spawnCompanion(state, HOUND, 'd1', { x: 11, y: 1 }, { kind: 'pet', leader: lead.id, follows: true });
    const late = spawnCompanion(state, RAT, 'd1', { x: 2, y: 2 }, { kind: 'escort', leader: lead.id, follows: true });
    const stationary = spawnCompanion(state, RAT, 'd1', { x: 11, y: 2 }, { kind: 'ghost', leader: lead.id, follows: false });
    const events = step(state, []);
    expect(events).toContainEqual(expect.objectContaining({ type: 'tookStairs', actor: lead.id, dir: 'down' }));
    expect(pet.floor).toBe('d2');
    expect(late.floor).toBe('d1');
    expect(stationary.floor).toBe('d1');
    expect(Math.max(Math.abs(pet.pos.x - lead.pos.x), Math.abs(pet.pos.y - lead.pos.y))).toBe(1);
    performAction(state, lead, { id: 'stairs', dir: 'up' }, capture(state, events));
    expect(pet.floor).toBe('d1');
    moveEntity(state, lead.id, 'd1', { x: 1, y: 1 });
    performAction(state, lead, { id: 'stairs', dir: 'up' }, capture(state, events));
    expect(companionsOf(state, lead.id)).toEqual([]);
    expect(events.filter((e) => e.type === 'companionLeft')).toHaveLength(3);
  });

  it('returns to its follow radius and deterministically picks a new leader', () => {
    const { state, lead } = fixture([HERO, { ...HERO, name: 'Ruan' }, { ...HERO, name: 'Alden' }]);
    const first = getEntity(state, state.party[1] as number);
    const second = getEntity(state, state.party[2] as number);
    moveEntity(state, first.id, 'd1', { x: 4, y: 1 });
    moveEntity(state, second.id, 'd1', { x: 4, y: 2 });
    const pet = spawnCompanion(state, HOUND, 'd1', { x: 9, y: 1 }, { kind: 'pet', leader: lead.id, follows: true });
    lead.actor.hp = 0;
    for (let n = 0; n < 8; n++) step(state, [], { decide: (ctx) => ctx.actor.id === pet.id ? ruleDecide(ctx) : waitDecide(ctx) });
    expect(pet.companion.leader).toBe(first.id);
    expect(pet.pos.x).toBe(6);
    expect(companionsOf(state, first.id)).toEqual([pet]);
  });

  it('leaves when expired and cannot prevent a wipe or appear in the run party', () => {
    const { state, lead } = fixture();
    const summon = spawnCompanion(state, HOUND, 'd1', { x: 3, y: 1 }, { kind: 'summon', leader: lead.id, follows: true, expires: 1 });
    const pet = spawnCompanion(state, RAT, 'd1', { x: 3, y: 2 }, { kind: 'pet', leader: lead.id, follows: true });
    const events = step(state, [], { decide: waitDecide });
    expect(events).toContainEqual(expect.objectContaining({ type: 'companionLeft', companion: summon.id, turn: 1 }));
    expect(state.entities[summon.id]).toBeUndefined();
    lead.actor.hp = 0;
    step(state, []);
    expect(runResult(state)?.outcome).toBe('wipe');
    expect(state.entities[pet.id]).toBe(pet);
    expect(runResult(state).extras['run.party']).toEqual([expect.objectContaining({ actor: lead.id })]);
  });

  it('names a companion as the victim, leaves no loot, and awards no kill discovery for it', () => {
    const { state, lead } = fixture();
    const pet = spawnCompanion(state, HOUND, 'd1', { x: 3, y: 1 }, { kind: 'pet', leader: lead.id, follows: true },
      { carries: [{ def: 'item.mending_draught', qty: 1 }] });
    const foe = spawnMonster(state, RAT, 'd1', { x: 4, y: 1 }, { stats: { add: { damage: 30, accuracy: 25 } } }) as ActorEntity;
    const events: SimEvent[] = [];
    for (let n = 0; n < 8 && state.entities[pet.id] !== undefined; n++) strike(state, foe, pet, capture(state, events));
    const attacked = events.find((e) => e.type === 'attacked') as SimEvent;
    const death = events.find((e) => e.type === 'died') as SimEvent;
    expect(describeEvent(attacked, () => '').text).toContain("Mira's slate hound");
    expect(describeEvent(death, () => '').text).toBe("Mira's slate hound falls.");
    expect(death).not.toHaveProperty('drops');
    const killed = events.find((e) => e.type === 'killed') as SimEvent;
    expect(discoveriesOf(killed)).toEqual([]);
    expect(state.domains.combat.corpses).toBeUndefined();
    expect(snapshot(state).domains.items.floor).toHaveLength(0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('uses party modifiers, preserves companions in saves, and marks their map glyph', () => {
    const { state, lead } = fixture();
    const pet = spawnCompanion(state, HOUND, 'd1', { x: 3, y: 1 }, { kind: 'pet', leader: lead.id, follows: true, recordId: 'fixture' });
    const hp = pet.actor.hp;
    const bonus = defineBundle({ id: 'bundle.test_companion_hp', name: 'Test HP', description: 'Five more HP', tags: [], bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 5 }] } });
    const source = { id: bonus.id, label: bonus.name };
    addRunModifier(state, { key: 'test.foe', source, scope: 'monsters', bundle: bonus.id }, () => undefined);
    expect(statValue(state, pet, 'hp')).toBe(hp);
    addRunModifier(state, { key: 'test.ally', source, scope: 'party', bundle: bonus.id }, () => undefined);
    expect(statValue(state, pet, 'hp')).toBe(hp + 5);
    const loaded = deserialize(serialize(state));
    expect(companionsOf(loaded, lead.id)).toEqual([pet]);
    expect(checkInvariants(loaded)).toEqual([]);

    const snap = snapshot(loaded);
    expect(snap.domains.combat.companions?.[0]).toMatchObject({ id: pet.id, name: "Mira's slate hound", hp, maxHp: hp + 5 });
    expect(describeTile(snap, pet.pos)?.things).toContain(`Mira's slate hound (companion), ${hp}/${hp + 5} HP`);
    const glyphs = new GlyphTable();
    const scene = buildScene(snap, { selected: null, hover: null }, glyphs);
    const glyph = cellGlyph(scene.codes[pet.pos.y * scene.width + pet.pos.x] as number);
    expect(glyphStyle(glyphs.id(glyph))).toMatchObject({ badge: '1', ch: glyphStyle(HOUND).ch });
  });

  it('credits a companion unique boss kill to the Trophy Room tracker', () => {
    const { state, lead } = fixture();
    const pet = spawnCompanion(state, HOUND, 'd1', { x: 3, y: 1 }, { kind: 'pet', leader: lead.id, follows: true },
      { stats: { add: { damage: 40, accuracy: 30 } } });
    const boss = spawnMonster(state, 'monster.gran_hollowmoss', 'd1', { x: 4, y: 1 }) as ActorEntity;
    boss.actor.hp = 1;
    for (let i = 0; i < 8 && state.entities[boss.id] !== undefined; i++) {
      step(state, [], { decide: (ctx) => ctx.actor.id === pet.id ? ruleDecide(ctx) : waitDecide(ctx) });
    }
    expect(state.entities[boss.id]).toBeUndefined();
    expect(state.domains.run.trackers['track.bossTrophies']).toEqual([{ monster: 'monster.gran_hollowmoss', floor: 'd1' }]);
    state.domains.run.end = { outcome: 'retreat', turn: state.turn, depth: 1, cause: 'Returned.' };
    expect(runResult(state).extras['run.bossTrophies']).toEqual([
      { monster: 'monster.gran_hollowmoss', depth: 1, party: ['Mira'], survivors: ['Mira'] },
    ]);
  });
});
