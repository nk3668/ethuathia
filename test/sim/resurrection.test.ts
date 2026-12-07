/**
 * Resurrection & Call Back tests (ETH-173): touch-range casting, oncePerFloor, Calling salt
 * consumption, Frail status (20 turns or floor change), placement on occupied tiles, DEATHS_TRACKER
 * + adventurer record handling, mid-floor & way-out AI seeking, and rare dungeon/monster drops.
 */
import { describe, expect, it } from 'vitest';
import { ABILITY_CALL_BACK, ITEM_CALLING_SALT, STATUS_FRAIL } from '../../src/content';
import { applyRunResult, newProfile } from '../../src/meta';
import {
  addToInventory,
  applyStatus,
  checkInvariants,
  createRun,
  ensureFloor,
  floorItems,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  newItem,
  newKitItem,
  overlayOf,
  perceive,
  removeEntity,
  ruleDecide,
  runReport,
  spawnMonster,
  step,
} from '../../src/sim';
import type { AdventurerConfig, AiActor, EntityId, RunState } from '../../src/sim';
import { ACT_SEEK_FALLEN_ALLY, COND_CAN_REVIVE_ALLY } from '../../src/sim/abilities/ai';
import type { AiCtx } from '../../src/sim/ai/types';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { castProblem } from '../../src/sim/abilities/cast';
import { findReviveSpot, MAX_REVIVE_PLACE_DISTANCE } from '../../src/sim/abilities/reviveEffects';
import { abilitiesOf, resolveAbility } from '../../src/sim/abilities/state';
import { isValidTarget, validTargets } from '../../src/sim/abilities/targets';
import { statValue } from '../../src/sim/stats/getStat';
import { ABILITIES, ABILITY_MEND, FEATURE_DOOR } from '../../src/content';

const WIDTH = 20;
const wall = '#'.repeat(WIDTH);
const HALL = [
  wall,
  `#<${'.'.repeat(WIDTH - 4)}>#`,
  `#@${'.'.repeat(WIDTH - 3)}#`,
  `#${'.'.repeat(WIDTH - 2)}#`,
  wall,
];

const CALL_BACK_TALENTS: Record<string, number> = {
  'talent.lorekeeper_renew': 1,
  'talent.lorekeeper_gentle_hands': 3,
  'talent.lorekeeper_hale': 3,
  'talent.lorekeeper_sanctuary_ward': 1,
  'talent.lorekeeper_wide_circle': 2,
  'talent.lorekeeper_swift_mending': 3,
  'talent.lorekeeper_patient_healer': 2,
  'talent.lorekeeper_serene': 3,
  'talent.lorekeeper_triage': 1,
  'talent.lorekeeper_bulwark_of_faith': 3,
  'talent.lorekeeper_call_back': 1,
};

function loreConfig(role?: string): AdventurerConfig {
  return {
    name: 'Mira',
    classId: 'class.lorekeeper',
    raceId: 'race.human',
    talents: CALL_BACK_TALENTS,
    ...(role === undefined ? {} : { tactics: { role } }),
  };
}

const VAN: AdventurerConfig = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const OUT: AdventurerConfig = { name: 'Nia', classId: 'class.outrider', raceId: 'race.human' };

function revealFloor(state: RunState, floorId = 'd1'): void {
  const terrain = getFloor(state, floorId).terrain.cells;
  const memory = getMemory(state, floorId).terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
}

function dropPartyMember(state: RunState, actor: AiActor, cause = 'monster.gloam_rat'): void {
  actor.actor.hp = 0;
  delete actor.actor.queued;
  if (!state.domains.run.fallen.includes(actor.id)) state.domains.run.fallen.push(actor.id);
  const tracker = state.domains.run.trackers['track.deaths'] as { fallen: { actor: number; name: string; depth: number; turn: number; killer: null; how: string }[] };
  tracker.fallen.push({ actor: actor.id, name: actor.adventurer?.name ?? 'Ally', depth: 1, turn: state.turn, killer: null, how: `was slain by ${cause}` });
}

function scene(opts: { role?: string; stance?: string; reagents?: number; depth?: number; third?: boolean; reveal?: boolean } = {}) {
  const depth = opts.depth ?? 1;
  const party = opts.third ? [loreConfig(opts.role), VAN, OUT] : [loreConfig(opts.role), VAN];
  const floorTexts = Array.from({ length: depth }, () => HALL);
  const state = createRun(
    {
      party,
      floorTexts,
      depth,
      monsters: false,
      ...(opts.stance === undefined ? {} : { tactics: { stance: opts.stance } }),
      ...(opts.reagents !== undefined && opts.reagents > 0 ? { townSupplies: [{ item: ITEM_CALLING_SALT.id, qty: opts.reagents }] } : {}),
    },
    1,
  );
  if (opts.reveal !== false) revealFloor(state, 'd1');
  const lore = getEntity(state, state.party[0] as EntityId) as AiActor;
  const van = getEntity(state, state.party[1] as EntityId) as AiActor;
  const out = opts.third ? (getEntity(state, state.party[2] as EntityId) as AiActor) : undefined;
  lore.pos = { x: 2, y: 2 };
  van.pos = { x: 3, y: 2 };
  if (out !== undefined) out.pos = { x: 4, y: 2 };
  return { state, lore, van, out };
}

describe('Call Back blockers, useWhen, and reagent rules (ETH-173)', () => {
  it('enforces touch range, MP, reagent, oncePerFloor, and foesNear <= 0 within 3', () => {
    const { state, lore, van } = scene({ reagents: 1, depth: 2 });
    lore.actor.mp = statValue(state, lore, 'mp');

    // Living ally is never a valid target for Call Back.
    expect(castProblem(state, lore, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id })).toContain('no fallen ally');
    expect(candidatesOf({ state, actor: lore }).some((c) => c.def.id === ABILITY_CALL_BACK.id)).toBe(false);

    // Fallen ally out of touch range (distance 2 > 1).
    van.pos = { x: 4, y: 2 };
    dropPartyMember(state, van);
    expect(castProblem(state, lore, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id })).toContain('no fallen ally');
    expect(candidatesOf({ state, actor: lore }).some((c) => c.def.id === ABILITY_CALL_BACK.id)).toBe(false);

    // Move adjacent -> valid candidate.
    van.pos = { x: 3, y: 2 };
    expect(castProblem(state, lore, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id })).toBeNull();
    expect(candidatesOf({ state, actor: lore }).some((c) => c.def.id === ABILITY_CALL_BACK.id)).toBe(true);

    // Foe within 3 blocks AI useWhen (castProblem still allows manual/possessed cast, useWhen gates AI).
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 5, y: 2 }) as AiActor;
    expect(candidatesOf({ state, actor: lore }).some((c) => c.def.id === ABILITY_CALL_BACK.id)).toBe(false);
    rat.pos = { x: 10, y: 2 }; // 8 tiles away
    expect(candidatesOf({ state, actor: lore }).some((c) => c.def.id === ABILITY_CALL_BACK.id)).toBe(true);

    // Low MP (< 12) blocks cast.
    lore.actor.mp = 11;
    expect(castProblem(state, lore, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id })).toContain('12 MP');
    lore.actor.mp = statValue(state, lore, 'mp');

    // Missing reagent blocks cast.
    lore.inventory = { items: [] };
    expect(castProblem(state, lore, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id })).toContain('Calling salt');

    // Give reagent back and cast -> succeeds, consumes reagent, marks oncePerFloor.
    addToInventory(lore, newItem(ITEM_CALLING_SALT.id, 2));
    const events = step(state, [], { decide: ({ actor }) => (actor.id === lore.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id } : { id: 'wait' }) });
    expect(events.some((e) => e.type === 'revived' && e.actor === van.id)).toBe(true);
    expect(lore.inventory.items.find((i) => i.def === ITEM_CALLING_SALT.id)?.qty).toBe(1);
    expect(checkInvariants(state)).toEqual([]);

    // Cannot cast a second time on the same floor even if another ally falls.
    dropPartyMember(state, van);
    lore.actor.mp = statValue(state, lore, 'mp');
    lore.actor.cooldowns = {};
    expect(castProblem(state, lore, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id })).toContain('already been used on this floor');

    // Moving to d2 allows Call Back again on d2 (and clears Frail if revived earlier).
    ensureFloor(state, 'd2');
    moveEntity(state, van.id, 'd2', { x: 3, y: 2 });
    moveEntity(state, lore.id, 'd2', { x: 2, y: 2 });
    expect(castProblem(state, lore, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id })).toBeNull();
  });

  it('prefers kit reagents on caster, else borrows from a living same-floor ally, never a fallen one', () => {
    const { state, lore, van } = scene({ third: true });
    lore.actor.mp = statValue(state, lore, 'mp');
    addToInventory(lore, newItem(ITEM_CALLING_SALT.id, 1));
    addToInventory(lore, newKitItem(ITEM_CALLING_SALT.id));
    dropPartyMember(state, van);

    // Caster uses kit packet first.
    step(state, [], { decide: ({ actor }) => (actor.id === lore.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id } : { id: 'wait' }) });
    expect(lore.inventory?.items.some((i) => i.def === ITEM_CALLING_SALT.id && i.kit === true)).toBe(false);
    expect(lore.inventory?.items.some((i) => i.def === ITEM_CALLING_SALT.id && i.kit === undefined)).toBe(true);

    // Clear lore's pack, put reagent on living outrider -> succeeds; put on fallen ally -> fails.
    const { state: s2, lore: l2, van: v2, out: o2 } = scene({ third: true });
    l2.actor.mp = statValue(s2, l2, 'mp');
    dropPartyMember(s2, v2);
    addToInventory(v2, newItem(ITEM_CALLING_SALT.id, 1));
    expect(castProblem(s2, l2, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: v2.id })).toContain('Calling salt');

    const outr = o2 as AiActor;
    addToInventory(outr, newItem(ITEM_CALLING_SALT.id, 1));
    expect(castProblem(s2, l2, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: v2.id })).toBeNull();
    step(s2, [], { decide: ({ actor }) => (actor.id === l2.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: v2.id } : { id: 'wait' }) });
    expect(outr.inventory?.items.some((i) => i.def === ITEM_CALLING_SALT.id)).toBe(false);
    expect(v2.actor.hp).toBeGreaterThan(0);
    expect(checkInvariants(s2)).toEqual([]);
  });
});

describe('Revival vitals, placement, Frail clearing, and death records (ETH-173)', () => {
  it('restores 1/3 HP, keeps MP clamped, clears pre-death DoTs, applies Frail bypassing statusResist, and steps aside if body tile is occupied', () => {
    const { state, lore, van, out } = scene({ reagents: 1, third: true, depth: 2 });
    lore.actor.mp = statValue(state, lore, 'mp');
    // Give van pre-death poison, high statusResist, partial MP, and an mpClock.
    applyStatus(state, van, 'status.poisoned', 5, () => undefined, 1, false);
    if (van.stats !== undefined) van.stats.base.statusResist = 100;
    van.actor.mp = 2;
    van.actor.mpClock = 1;
    van.actor.energy = 80;
    // Stand the outrider right on van's death tile!
    const outr = out as AiActor;
    outr.pos = { x: van.pos.x, y: van.pos.y };
    dropPartyMember(state, van);

    const expectedHp = Math.max(1, Math.floor(statValue(state, van, 'hp') / 3));
    const events = step(state, [], { decide: ({ actor }) => (actor.id === lore.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id } : { id: 'wait' }) });
    expect(events.some((e) => e.type === 'revived' && e.hp === expectedHp)).toBe(true);
    expect(van.actor.hp).toBe(expectedHp);
    expect(van.actor.mp).toBe(2);
    expect(van.actor.energy).toBe(0);
    // Placed on an adjacent open tile since outrider held death tile.
    expect(van.pos).not.toEqual(outr.pos);
    // Pre-death Poisoned was cleared, Frail applied for 20 turns (19 after van's turn if van acted, or 20 if energy 0).
    expect(van.stats?.statuses.some((s) => s.status === 'status.poisoned')).toBe(false);
    expect(van.stats?.statuses.some((s) => s.status === STATUS_FRAIL.id)).toBe(true);
    expect(state.domains.run.fallen).not.toContain(van.id);
    expect(checkInvariants(state)).toEqual([]);

    // Taking stairs down to d2 immediately clears Frail!
    van.pos = { x: 18, y: 1 };
    const stairEvents = step(state, [], { decide: ({ actor }) => (actor.id === van.id ? { id: 'stairs', dir: 'down' } : { id: 'wait' }) });
    expect(stairEvents.some((e) => e.type === 'tookStairs' && e.actor === van.id)).toBe(true);
    expect(van.floor).toBe('d2');
    expect(van.stats?.statuses.some((s) => s.status === STATUS_FRAIL.id)).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('returns revived survivors as active in roster, while double-falls record the final death', () => {
    // Case 1: revived survivor exits -> active in profile.adventurers
    const { state: s1, lore: l1, van: v1 } = scene({ reagents: 1 });
    l1.actor.mp = 20;
    dropPartyMember(s1, v1);
    step(s1, [], { decide: ({ actor }) => (actor.id === l1.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: v1.id } : { id: 'wait' }) });
    l1.pos = { x: 1, y: 1 }; // stairs up
    v1.pos = { x: 2, y: 1 };
    step(s1, [], { decide: ({ actor }) => (actor.id === l1.id ? { id: 'stairs', dir: 'up' } : { id: 'wait' }) });
    const rep1 = runReport(s1);
    expect(rep1.end.outcome).toBe('retreat');
    const p1 = applyRunResult(newProfile(), rep1.result);
    const vanRec1 = Object.values(p1.adventurers.records).find((r) => r.name === 'Bram');
    expect(vanRec1?.status).toBe('active');
    expect(vanRec1?.death).toBeUndefined();

    // Case 2: revived, then falls a second time before exit -> recorded as fallen
    const { state: s2, lore: l2, van: v2 } = scene({ reagents: 1 });
    l2.actor.mp = statValue(s2, l2, 'mp');
    dropPartyMember(s2, v2);
    step(s2, [], { decide: ({ actor }) => (actor.id === l2.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: v2.id } : { id: 'wait' }) });
    dropPartyMember(s2, v2, 'monster.mire_toad');
    l2.pos = { x: 1, y: 1 };
    step(s2, [], { decide: ({ actor }) => (actor.id === l2.id ? { id: 'stairs', dir: 'up' } : { id: 'wait' }) });
    const rep2 = runReport(s2);
    expect(rep2.end.outcome).toBe('retreat');
    const p2 = applyRunResult(newProfile(), rep2.result);
    const vanRec2 = Object.values(p2.adventurers.records).find((r) => r.name === 'Bram');
    expect(vanRec2?.status).toBe('fallen');
    expect(vanRec2?.death?.cause).toContain('mire_toad');
  });
});

describe('AI seeking & casting Call Back (mid-floor and on the way out)', () => {
  it('mid-floor: Lorekeeper walks across the hall to a fallen ally and casts Call Back (baseline and Healer role)', () => {
    for (const role of [undefined, 'tactic.healer']) {
      const { state, lore, van } = scene({ ...(role === undefined ? {} : { role }), reagents: 1 });
      lore.actor.mp = statValue(state, lore, 'mp');
      lore.pos = { x: 2, y: 2 };
      van.pos = { x: 10, y: 2 };
      dropPartyMember(state, van);

      let revived = false;
      for (let t = 0; t < 20 && !revived; t++) {
        const events = step(state, []);
        if (events.some((e) => e.type === 'revived' && e.actor === van.id)) revived = true;
      }
      expect(revived, `role=${String(role)}`).toBe(true);
      expect(van.actor.hp).toBeGreaterThan(0);
      expect(checkInvariants(state)).toEqual([]);
    }
  });

  it('on the way out (heading_out): Lorekeeper swings by fallen ally, revives them, and both exit together', () => {
    const { state, lore, van } = scene({ role: 'tactic.healer', reagents: 1 });
    lore.actor.mp = statValue(state, lore, 'mp');
    lore.pos = { x: 2, y: 1 }; // right next to stairs up (1, 1)
    van.pos = { x: 9, y: 2 }; // farther down the hall
    dropPartyMember(state, van);

    // Order retreat -> party is now heading_out!
    step(state, [{ type: 'retreat' }]);
    let revived = false;
    for (let t = 0; t < 40 && state.domains.run.end === null; t++) {
      const events = step(state, []);
      if (events.some((e) => e.type === 'revived' && e.actor === van.id)) revived = true;
    }
    expect(revived).toBe(true);
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect(van.actor.hp).toBeGreaterThan(0);
    expect(lore.actor.hp).toBeGreaterThan(0);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('Rare dungeon and monster reagent drops (ETH-173)', () => {
  it('never spawns Calling salt when nobody knows Call Back, and rarely spawns on depth 3+ when someone does', () => {
    let withoutCap = 0;
    let floorDrops = 0;
    let monsterDrops = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const sNo = createRun({ party: [VAN], depth: 4, dungeonId: 'dungeon.old_delve' }, seed);
      ensureFloor(sNo, 'd3');
      if (floorItems(sNo, 'd3').some((e) => e.def === ITEM_CALLING_SALT.id)) withoutCap++;
      for (const id of getFloor(sNo, 'd3').entities) {
        const e = getEntity(sNo, id);
        if (overlayOf(e)?.carries?.some((i) => i.def === ITEM_CALLING_SALT.id)) withoutCap++;
      }

      const sYes = createRun({ party: [loreConfig()], depth: 4, dungeonId: 'dungeon.old_delve' }, seed);
      ensureFloor(sYes, 'd3');
      if (floorItems(sYes, 'd3').some((e) => e.def === ITEM_CALLING_SALT.id)) floorDrops++;
      for (const id of getFloor(sYes, 'd3').entities) {
        const e = getEntity(sYes, id);
        if (overlayOf(e)?.carries?.some((i) => i.def === ITEM_CALLING_SALT.id)) monsterDrops++;
      }
    }
    expect(withoutCap).toBe(0);
    expect(floorDrops).toBeGreaterThan(0);
    expect(monsterDrops).toBeGreaterThan(0);
  });
});

describe('Real combat fell -> revived path, targeting edge cases, Frail expiry & placement safety (ETH-173)', () => {
  it('runs the full real combat fell -> revived lifecycle without synthetic helpers', () => {
    const { state, lore, van } = scene({ reagents: 1 });
    lore.actor.mp = statValue(state, lore, 'mp');
    lore.pos = { x: 2, y: 2 };
    van.pos = { x: 12, y: 2 };
    van.actor.hp = 1;
    const foe = spawnMonster(state, 'monster.mire_toad', 'd1', { x: 13, y: 2 }) as AiActor;
    foe.actor.energy = 100;

    let fellEvents = 0;
    for (let t = 0; t < 15 && van.actor.hp > 0; t++) {
      const events = step(state, [], {
        decide: (ctx) => (ctx.actor.id === lore.id || ctx.actor.id === van.id ? { id: 'wait' } : ruleDecide(ctx)),
      });
      fellEvents += events.filter((e) => e.type === 'fell' && e.actor === van.id).length;
    }
    expect(fellEvents).toBe(1);
    expect(van.actor.hp).toBe(0);
    expect(state.domains.run.fallen).toContain(van.id);
    const deaths = state.domains.run.trackers['track.deaths'] as { fallen: { actor: number }[] };
    expect(deaths.fallen.some((f) => f.actor === van.id)).toBe(true);

    removeEntity(state, foe.id);
    let revivedEvents = 0;
    for (let t = 0; t < 30 && van.actor.hp <= 0; t++) {
      const events = step(state, []);
      revivedEvents += events.filter((e) => e.type === 'revived' && e.actor === van.id).length;
    }
    expect(revivedEvents).toBe(1);
    expect(van.actor.hp).toBeGreaterThan(0);
    expect(state.domains.run.fallen).not.toContain(van.id);
    const deathsAfter = state.domains.run.trackers['track.deaths'] as { fallen: { actor: number }[] };
    expect(deathsAfter.fallen.some((f) => f.actor === van.id)).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('does not seek when missing Calling salt, low MP, walled off, or with a foe within 2 tiles of the body', () => {
    // 1) Missing Calling salt
    const { state: s1, lore: l1, van: v1 } = scene({ reagents: 0 });
    l1.actor.mp = 20;
    v1.pos = { x: 10, y: 2 };
    dropPartyMember(s1, v1);
    expect(COND_CAN_REVIVE_ALLY.evaluate({ state: s1, actor: l1 } as AiCtx, undefined).ok).toBe(false);
    expect(ACT_SEEK_FALLEN_ALLY.resolve({ state: s1, actor: l1 }, undefined)).toBeNull();

    // 2) < 12 MP
    const { state: s2, lore: l2, van: v2 } = scene({ reagents: 1 });
    l2.actor.mp = 11;
    v2.pos = { x: 10, y: 2 };
    dropPartyMember(s2, v2);
    expect(COND_CAN_REVIVE_ALLY.evaluate({ state: s2, actor: l2 } as AiCtx, undefined).ok).toBe(false);
    expect(ACT_SEEK_FALLEN_ALLY.resolve({ state: s2, actor: l2 }, undefined)).toBeNull();

    // 3) Walled off / unreachable body
    const walledMap = [
      '############',
      '#<..#.....>#',
      '#@..#......#',
      '#...#......#',
      '############',
    ];
    const s3 = createRun(
      { party: [loreConfig(), VAN], floorText: walledMap, monsters: false, townSupplies: [{ item: ITEM_CALLING_SALT.id, qty: 1 }] },
      1,
    );
    revealFloor(s3, 'd1');
    const l3 = getEntity(s3, s3.party[0] as EntityId) as AiActor;
    const v3 = getEntity(s3, s3.party[1] as EntityId) as AiActor;
    l3.actor.mp = 20;
    l3.pos = { x: 2, y: 2 };
    v3.pos = { x: 8, y: 2 };
    dropPartyMember(s3, v3);
    expect(COND_CAN_REVIVE_ALLY.evaluate({ state: s3, actor: l3 } as AiCtx, undefined).ok).toBe(false);
    expect(ACT_SEEK_FALLEN_ALLY.resolve({ state: s3, actor: l3 }, undefined)).toBeNull();

    // 4) Visible foe within 2 tiles of the body
    const { state: s4, lore: l4, van: v4 } = scene({ reagents: 1 });
    l4.actor.mp = 20;
    l4.pos = { x: 6, y: 2 };
    v4.pos = { x: 10, y: 2 };
    dropPartyMember(s4, v4);
    spawnMonster(s4, 'monster.gloam_rat', 'd1', { x: 12, y: 2 });
    perceive(s4, l4.id);
    expect(COND_CAN_REVIVE_ALLY.evaluate({ state: s4, actor: l4 } as AiCtx, undefined).ok).toBe(false);
    expect(ACT_SEEK_FALLEN_ALLY.resolve({ state: s4, actor: l4 }, undefined)).toBeNull();
  });

  it('Frail expires naturally after 20 turns on the same floor', () => {
    const { state, lore, van } = scene({ reagents: 1 });
    lore.actor.mp = statValue(state, lore, 'mp');
    dropPartyMember(state, van);
    step(state, [], { decide: ({ actor }) => (actor.id === lore.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id } : { id: 'wait' }) });
    expect(van.stats?.statuses.find((s) => s.status === STATUS_FRAIL.id)?.remaining).toBe(20);

    let vanTurns = 0;
    for (let t = 0; t < 40 && vanTurns < 20; t++) {
      const events = step(state, [], { decide: () => ({ id: 'wait' }) });
      if (events.some((e) => e.type === 'waited' && e.actor === van.id)) vanTurns++;
    }
    expect(vanTurns).toBe(20);
    expect(van.stats?.statuses.some((s) => s.status === STATUS_FRAIL.id)).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('rejects fallen allies on ordinary ally abilities such as Mend', () => {
    const { state, lore, van } = scene({ reagents: 1 });
    lore.actor.mp = statValue(state, lore, 'mp');
    van.actor.hp = 1;
    const mend = ABILITIES.get(ABILITY_MEND.id);
    const res = resolveAbility(state, lore, mend);
    expect(isValidTarget(state, lore, mend, res, van)).toBe(true);

    dropPartyMember(state, van);
    expect(isValidTarget(state, lore, mend, res, van)).toBe(false);
    expect(validTargets(state, lore, mend, res).some((t) => t.id === van.id)).toBe(false);
    expect(castProblem(state, lore, { id: 'cast', ability: ABILITY_MEND.id, target: van.id })).toContain('no ally');
    expect(candidatesOf({ state, actor: lore }).some((c) => c.def.id === ABILITY_MEND.id && c.affected.some((a) => a.id === van.id))).toBe(false);
  });

  it('ignores a fallen ally on another floor (not a valid target and not sought)', () => {
    const { state, lore, van } = scene({ reagents: 1, depth: 2 });
    lore.actor.mp = statValue(state, lore, 'mp');
    ensureFloor(state, 'd2');
    moveEntity(state, van.id, 'd2', { x: 3, y: 2 });
    dropPartyMember(state, van);

    const callBackDef = abilitiesOf(lore).find((a) => a.id === ABILITY_CALL_BACK.id);
    expect(callBackDef).toBeDefined();
    const callBackRes = resolveAbility(state, lore, callBackDef ?? ABILITY_CALL_BACK);
    expect(isValidTarget(state, lore, ABILITY_CALL_BACK, callBackRes, van)).toBe(false);
    expect(validTargets(state, lore, ABILITY_CALL_BACK, callBackRes)).toEqual([]);
    expect(castProblem(state, lore, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id })).toContain('no fallen ally');
    expect(COND_CAN_REVIVE_ALLY.evaluate({ state, actor: lore } as AiCtx, undefined).ok).toBe(false);
    expect(ACT_SEEK_FALLEN_ALLY.resolve({ state, actor: lore }, undefined)).toBeNull();
  });

  it('Delve, Reckless, and Scout yield to reviving instead of descending, charging away, or scouting away', () => {
    // 1) Delve: stairs down known & 100% >= 25% explored, Lorekeeper standing next to stairs down
    const { state: sDelve, lore: lDelve, van: vDelve } = scene({ stance: 'tactic.delve', reagents: 1, depth: 2 });
    lDelve.actor.mp = 20;
    lDelve.pos = { x: 17, y: 1 }; // adjacent to stairs down at (18, 1)
    vDelve.pos = { x: 10, y: 2 };
    dropPartyMember(sDelve, vDelve);
    let delveRevived = false;
    for (let t = 0; t < 30 && !delveRevived; t++) {
      const events = step(sDelve, []);
      if (events.some((e) => e.type === 'revived' && e.actor === vDelve.id)) delveRevived = true;
    }
    expect(delveRevived).toBe(true);
    expect(lDelve.floor).toBe('d1');
    expect(vDelve.actor.hp).toBeGreaterThan(0);

    // 2) Reckless: stairs down known & 100% >= 60% explored, plus distant visible foe that Reckless would otherwise charge
    const { state: sReck, lore: lReck, van: vReck } = scene({ stance: 'tactic.reckless', reagents: 1, depth: 2 });
    lReck.actor.mp = 20;
    lReck.pos = { x: 17, y: 1 };
    vReck.pos = { x: 12, y: 2 };
    dropPartyMember(sReck, vReck);
    const distantFoe = spawnMonster(sReck, 'monster.gloam_rat', 'd1', { x: 3, y: 2 }) as AiActor;
    distantFoe.ai.rules = []; // hold still so it doesn't walk within 3 tiles of body
    perceive(sReck, lReck.id);
    let reckRevived = false;
    for (let t = 0; t < 30 && !reckRevived; t++) {
      const events = step(sReck, [], { decide: (ctx) => (ctx.actor.id === distantFoe.id ? { id: 'wait' } : ruleDecide(ctx)) });
      if (events.some((e) => e.type === 'revived' && e.actor === vReck.id)) reckRevived = true;
    }
    expect(reckRevived).toBe(true);
    expect(vReck.actor.hp).toBeGreaterThan(0);

    // 3) Scout: party_scattered is true (Outrider is partyLead at x=2, Scout Lorekeeper at x=12, fallen Bram at x=10)
    const wideHall = [
      '#'.repeat(30),
      `#<${'.'.repeat(26)}>#`,
      `#@${'.'.repeat(27)}#`,
      `#${'.'.repeat(28)}#`,
      '#'.repeat(30),
    ];
    const sScout = createRun(
      {
        party: [OUT, loreConfig('tactic.scout'), VAN],
        floorText: wideHall,
        monsters: false,
        townSupplies: [{ item: ITEM_CALLING_SALT.id, qty: 1 }],
      },
      1,
    );
    const outLead = getEntity(sScout, sScout.party[0] as EntityId) as AiActor;
    const lScout = getEntity(sScout, sScout.party[1] as EntityId) as AiActor;
    const vScout = getEntity(sScout, sScout.party[2] as EntityId) as AiActor;
    outLead.pos = { x: 2, y: 2 };
    lScout.pos = { x: 12, y: 2 }; // gap = 10 > Stick together leash (8) -> cond.party_scattered holds
    vScout.pos = { x: 10, y: 2 };
    lScout.actor.mp = 20;
    perceive(sScout, outLead.id);
    perceive(sScout, lScout.id);
    dropPartyMember(sScout, vScout);
    let scoutRevived = false;
    for (let t = 0; t < 15 && !scoutRevived; t++) {
      const events = step(sScout, [], { decide: (ctx) => (ctx.actor.id === outLead.id ? { id: 'wait' } : ruleDecide(ctx)) });
      if (events.some((e) => e.type === 'revived' && e.actor === vScout.id)) scoutRevived = true;
    }
    expect(scoutRevived).toBe(true);
    expect(vScout.actor.hp).toBeGreaterThan(0);
    expect(checkInvariants(sScout)).toEqual([]);
  });

  it('fails castProblem cleanly and never overlaps actors when all tiles within MAX_REVIVE_PLACE_DISTANCE (and behind closed doors) are occupied', () => {
    // 1-tile-tall enclosed corridor separated from the rest of the floor by a closed door at x=5:
    // caster at (1,1), body at (2,1), monsters at (2,1), (3,1), (4,1), closed door at (5,1), open floor at (6,1)+.
    expect(MAX_REVIVE_PLACE_DISTANCE).toBe(3);
    const lockedMap = [
      '##########',
      '#<..+...>#',
      '##########',
    ];
    const state = createRun(
      {
        party: [loreConfig(), VAN],
        floorText: lockedMap,
        monsters: false,
        townSupplies: [{ item: ITEM_CALLING_SALT.id, qty: 1 }],
      },
      1,
    );
    revealFloor(state, 'd1');
    const lore = getEntity(state, state.party[0] as EntityId) as AiActor;
    const van = getEntity(state, state.party[1] as EntityId) as AiActor;
    lore.actor.mp = statValue(state, lore, 'mp');
    lore.pos = { x: 2, y: 1 };
    van.pos = { x: 3, y: 1 };
    // Ensure door at (4, 1) is closed.
    const door = getFloor(state, 'd1').entities.map((id) => getEntity(state, id)).find((e) => e.def === FEATURE_DOOR.id);
    expect(door?.feature?.kind).toBe('door');
    if (door?.feature?.kind === 'door') door.feature.open = false;

    // Occupy (1, 1) and (3, 1) so every tile inside the closed room (1..3, 1) is taken.
    dropPartyMember(state, van);
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 1, y: 1 });
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 });
    perceive(state, lore.id);

    expect(findReviveSpot(state, lore, van)).toBeNull();
    expect(castProblem(state, lore, { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id })).toBe('There is no free space to revive them');
    expect(candidatesOf({ state, actor: lore }).some((c) => c.def.id === ABILITY_CALL_BACK.id)).toBe(false);

    // Even if forced via a direct cast attempt, EFFECT_REVIVE refuses to overlap actors.
    const events = step(state, [], { decide: ({ actor }) => (actor.id === lore.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id } : { id: 'wait' }) });
    expect(events.some((e) => e.type === 'revived')).toBe(false);
    expect(van.actor.hp).toBe(0);
    expect(checkInvariants(state)).toEqual([]);

    // Now test MAX_REVIVE_PLACE_DISTANCE limit in an open 1-wide hall (without doors):
    // lore at (1,1), van at (2,1), monsters at (2,1), (3,1), (4,1), (5,1) -> dist 0..3 from van and 0..4 from lore are all blocked; (6,1) is dist 4 from van and 5 from lore.
    const openCorridor = [
      '##########',
      '#<......>#',
      '##########',
    ];
    const s2 = createRun(
      { party: [loreConfig(), VAN], floorText: openCorridor, monsters: false, townSupplies: [{ item: ITEM_CALLING_SALT.id, qty: 1 }] },
      1,
    );
    revealFloor(s2, 'd1');
    const l2 = getEntity(s2, s2.party[0] as EntityId) as AiActor;
    const v2 = getEntity(s2, s2.party[1] as EntityId) as AiActor;
    l2.actor.mp = statValue(s2, l2, 'mp');
    l2.pos = { x: 1, y: 1 };
    v2.pos = { x: 2, y: 1 };
    dropPartyMember(s2, v2);
    for (const x of [2, 3, 4, 5]) spawnMonster(s2, 'monster.gloam_rat', 'd1', { x, y: 1 });
    expect(findReviveSpot(s2, l2, v2)).toBeNull();
    // Free (5, 1) -> dist 3 from v2 -> now reachable!
    const blockerAt5 = getFloor(s2, 'd1').entities.map((id) => getEntity(s2, id)).find((e) => e.pos.x === 5 && e.pos.y === 1 && e.actor !== undefined);
    if (blockerAt5 !== undefined) removeEntity(s2, blockerAt5.id);
    expect(findReviveSpot(s2, l2, v2)).toEqual({ x: 5, y: 1 });
  });

  it('clears pre-death ai.memory fields (fleeing, intent, still, waited, dropped, waitingFor, fleeCycle, boxedIn, boxedCheck) on revive', () => {
    const { state, lore, van } = scene({ reagents: 1 });
    lore.actor.mp = statValue(state, lore, 'mp');
    van.ai.memory.fleeing = { since: 1, lastSeen: 2, held: 1 };
    van.ai.memory.intent = { rule: { set: 'baseline', index: 0 }, action: 'act.flee', detail: 'fleeing' };
    van.ai.memory.still = 3;
    van.ai.memory.waited = 2;
    van.ai.memory.dropped = { rule: { set: 'baseline', index: 1 }, action: 'act.explore', floor: 'd1', pos: { x: 3, y: 2 }, since: 1, until: 5 };
    van.ai.memory.waitingFor = lore.id;
    van.ai.memory.fleeCycle = { episodes: 2, last: 3, pos: { x: 3, y: 2 } };
    van.ai.memory.boxedIn = 4;
    van.ai.memory.boxedCheck = { turn: 4, hp: 5 };
    dropPartyMember(state, van);

    step(state, [], { decide: ({ actor }) => (actor.id === lore.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id } : { id: 'wait' }) });
    expect(van.actor.hp).toBeGreaterThan(0);
    expect(van.ai.memory.fleeing).toBeNull();
    expect(van.ai.memory.intent).toBeNull();
    expect(van.ai.memory.waitingFor).toBeNull();
    expect(van.ai.memory.still).toBe(0);
    expect(van.ai.memory.waited).toBe(0);
    expect(van.ai.memory.dropped).toBeNull();
    expect(van.ai.memory.fleeCycle).toBeUndefined();
    expect(van.ai.memory.boxedIn).toBeUndefined();
    expect(van.ai.memory.boxedCheck).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });
});
