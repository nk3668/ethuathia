/**
 * Resurrection edge cases (ETH-173): the real combat fell -> revived path, when seeking must not start,
 * Frail expiry, stance yielding and placement safety. Shared scene in esurrectionScene.ts.
 */
import { describe, expect, it } from 'vitest';
import { ABILITY_CALL_BACK, FORMATION_STICK_TOGETHER, ITEM_CALLING_SALT, STATUS_FRAIL } from '../../src/content';
import {
  awaitsPlayer,
  checkInvariants,
  createRun,
  ensureFloor,
  getEntity,
  getFloor,
  isPossessed,
  moveEntity,
  perceive,
  possessedMember,
  removeEntity,
  ruleDecide,
  snapshot,
  spawnMonster,
  step,
} from '../../src/sim';
import type { AiActor, EntityId } from '../../src/sim';
import { ACT_SEEK_FALLEN_ALLY, COND_CAN_REVIVE_ALLY } from '../../src/sim/abilities/ai';
import type { AiCtx } from '../../src/sim/ai/types';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { castProblem } from '../../src/sim/abilities/cast';
import { findReviveSpot, MAX_REVIVE_PLACE_DISTANCE } from '../../src/sim/abilities/reviveEffects';
import { abilitiesOf, resolveAbility } from '../../src/sim/abilities/state';
import { isValidTarget, validTargets } from '../../src/sim/abilities/targets';
import { quietRadius } from '../../src/sim/abilities/useWhen';
import { statValue } from '../../src/sim/stats/getStat';
import { ABILITIES, ABILITY_MEND, FEATURE_DOOR } from '../../src/content';

import { OUT, VAN, dropPartyMember, loreConfig, revealFloor, scene } from './resurrectionScene';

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

  it('walks to a touch tile only when Call Back itself would be allowed there: no foe within its quiet radius of that tile', () => {
    // The body sits in a one-tile-wide pocket, so (3, 2) is the only touch tile.
    const pocket = [
      '#############',
      '#<@........>#',
      '###.#########',
      '###.#########',
      '#############',
    ];
    const build = (foeX: number) => {
      const s = createRun(
        { party: [loreConfig(), VAN], floorText: pocket, monsters: false, townSupplies: [{ item: ITEM_CALLING_SALT.id, qty: 1 }] },
        1,
      );
      revealFloor(s, 'd1');
      const l = getEntity(s, s.party[0] as EntityId) as AiActor;
      const v = getEntity(s, s.party[1] as EntityId) as AiActor;
      l.actor.mp = 20;
      l.pos = { x: 2, y: 1 };
      v.pos = { x: 3, y: 3 };
      dropPartyMember(s, v);
      spawnMonster(s, 'monster.gloam_rat', 'd1', { x: foeX, y: 1 });
      perceive(s, l.id);
      return { s, l };
    };
    expect(quietRadius(ABILITY_CALL_BACK)).toBe(3);
    // A foe 3 tiles from the body is 3 from the touch tile: the cast would be refused there, so do not walk.
    const near = build(6);
    expect(COND_CAN_REVIVE_ALLY.evaluate({ state: near.s, actor: near.l } as AiCtx, undefined).ok).toBe(false);
    expect(ACT_SEEK_FALLEN_ALLY.resolve({ state: near.s, actor: near.l }, undefined)).toBeNull();
    // A foe 4 from the touch tile leaves the cast legal: walk.
    const far = build(7);
    expect(COND_CAN_REVIVE_ALLY.evaluate({ state: far.s, actor: far.l } as AiCtx, undefined).ok).toBe(true);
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
        tactics: { formation: FORMATION_STICK_TOGETHER.id },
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

  it('clears ai.possessed on combat death so Call Back revival returns control to AI without stalling step() (ETH-282)', () => {
    const { state, lore, van } = scene({ reagents: 1 });
    lore.actor.mp = statValue(state, lore, 'mp');
    lore.pos = { x: 2, y: 2 };
    van.pos = { x: 12, y: 2 };

    step(state, [{ type: 'possess', actor: van.id }]);
    step(state, [{ type: 'playerAction', actor: van.id, action: { id: 'wait' } }]);
    expect(van.ai.possessed).toBe(true);

    van.actor.hp = 1;
    const foe = spawnMonster(state, 'monster.mire_toad', 'd1', { x: 13, y: 2 }) as AiActor;
    if (foe.stats !== undefined) {
      foe.stats.base.accuracy = 40;
      foe.stats.base.damage = 40;
    }
    foe.actor.energy = 100;

    let fellEvents = 0;
    let releasedEvents = 0;
    for (let t = 0; t < 15 && van.actor.hp > 0; t++) {
      const events = step(state, [{ type: 'playerAction', actor: van.id, action: { id: 'wait' } }], {
        decide: (ctx) => (ctx.actor.id === lore.id ? { id: 'wait' } : ruleDecide(ctx)),
      });
      fellEvents += events.filter((e) => e.type === 'fell' && e.actor === van.id).length;
      releasedEvents += events.filter((e) => e.type === 'released').length;
    }

    expect(fellEvents).toBe(1);
    expect(releasedEvents).toBe(0);
    expect(van.actor.hp).toBe(0);
    expect(van.ai.possessed).toBeUndefined();
    expect(van.ai.memory.intent).toBeNull();
    expect(possessedMember(state)).toBeNull();
    expect(snapshot(state).party[1]).toMatchObject({ alive: false, possessed: false, awaitingInput: false });
    expect(checkInvariants(state)).toEqual([]);

    removeEntity(state, foe.id);
    let revivedEvents = 0;
    for (let t = 0; t < 30 && van.actor.hp <= 0; t++) {
      const events = step(state, []);
      revivedEvents += events.filter((e) => e.type === 'revived' && e.actor === van.id).length;
    }

    expect(revivedEvents).toBe(1);
    expect(van.actor.hp).toBeGreaterThan(0);
    expect(van.ai.possessed).toBeUndefined();
    expect(isPossessed(van)).toBe(false);
    expect(awaitsPlayer(van)).toBe(false);
    expect(snapshot(state).party[1]).toMatchObject({ alive: true, possessed: false, awaitingInput: false });

    const turnBefore = state.turn;
    const postRevive = step(state, []);
    expect(state.turn).toBeGreaterThan(turnBefore);
    expect(postRevive.some((e) => e.type === 'ruleFired' && e.actor === van.id)).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('defensively clears stale ai.possessed inside EFFECT_REVIVE on pre-fix fallen saves without stalling (ETH-282)', () => {
    const { state, lore, van } = scene({ reagents: 1 });
    lore.actor.mp = statValue(state, lore, 'mp');
    dropPartyMember(state, van);
    van.ai.possessed = true;
    van.ai.memory.intent = { rule: { set: 'player', index: 0 }, action: 'wait', detail: 'Your command: wait' };

    expect(isPossessed(van)).toBe(false);
    expect(possessedMember(state)).toBeNull();
    expect(snapshot(state).party[1]).toMatchObject({ alive: false, possessed: false, awaitingInput: false });
    expect(checkInvariants(state).some((p) => p.includes('[core.possession]'))).toBe(true);

    const reviveEvents = step(state, [], {
      decide: ({ actor }) => (actor.id === lore.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: van.id } : { id: 'wait' }),
    });
    expect(reviveEvents.some((e) => e.type === 'revived' && e.actor === van.id)).toBe(true);
    expect(van.actor.hp).toBeGreaterThan(0);
    expect(van.ai.possessed).toBeUndefined();
    expect(van.ai.memory.intent).toBeNull();
    expect(awaitsPlayer(van)).toBe(false);
    expect(checkInvariants(state)).toEqual([]);

    const turnBefore = state.turn;
    const after = step(state, []);
    expect(state.turn).toBeGreaterThan(turnBefore);
    expect(after.some((e) => e.type === 'ruleFired' && e.actor === van.id)).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });
});
