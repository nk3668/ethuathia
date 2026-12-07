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
  runReport,
  spawnMonster,
  step,
} from '../../src/sim';
import type { AdventurerConfig, AiActor, EntityId, RunState } from '../../src/sim';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { castProblem } from '../../src/sim/abilities/cast';
import { statValue } from '../../src/sim/stats/getStat';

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

function scene(opts: { role?: string; reagents?: number; depth?: number; third?: boolean } = {}) {
  const depth = opts.depth ?? 1;
  const party = opts.third ? [loreConfig(opts.role), VAN, OUT] : [loreConfig(opts.role), VAN];
  const floorTexts = Array.from({ length: depth }, () => HALL);
  const state = createRun(
    {
      party,
      floorTexts,
      depth,
      monsters: false,
      ...(opts.reagents !== undefined && opts.reagents > 0 ? { townSupplies: [{ item: ITEM_CALLING_SALT.id, qty: opts.reagents }] } : {}),
    },
    1,
  );
  revealFloor(state, 'd1');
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
    lore.actor.mp = 20;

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
    lore.actor.mp = 20;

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
    lore.actor.mp = 20;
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
    lore.actor.mp = 20;
    addToInventory(lore, newItem(ITEM_CALLING_SALT.id, 1));
    addToInventory(lore, newKitItem(ITEM_CALLING_SALT.id));
    dropPartyMember(state, van);

    // Caster uses kit packet first.
    step(state, [], { decide: ({ actor }) => (actor.id === lore.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id } : { id: 'wait' }) });
    expect(lore.inventory?.items.some((i) => i.def === ITEM_CALLING_SALT.id && i.kit === true)).toBe(false);
    expect(lore.inventory?.items.some((i) => i.def === ITEM_CALLING_SALT.id && i.kit === undefined)).toBe(true);

    // Clear lore's pack, put reagent on living outrider -> succeeds; put on fallen ally -> fails.
    const { state: s2, lore: l2, van: v2, out: o2 } = scene({ third: true });
    l2.actor.mp = 20;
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
    lore.actor.mp = 20;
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
    l2.actor.mp = 20;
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
      lore.actor.mp = 20;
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
    lore.actor.mp = 20;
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
