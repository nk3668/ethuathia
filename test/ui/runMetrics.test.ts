// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { SimEvent } from '../../src/sim';
import { EMPTY_RUN_METRICS, tallyRunMetrics } from '../../src/ui/stores/runMetrics';
import { EVENT_BUFFER_SIZE, useSimStore } from '../../src/ui/stores/simStore';

beforeEach(() => {
  useSimStore.getState().reset();
});

describe('tallyRunMetrics', () => {
  it('attributes weapon damage, ability damage/healing/debuffs, ward mitigation, guard intercepts, and kills', () => {
    const events: SimEvent[] = [
      {
        type: 'runStarted',
        turn: 0,
        party: [
          { actor: 1, name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' },
          { actor: 2, name: 'Soren', classId: 'class.lorekeeper', raceId: 'race.human' },
        ],
        depth: null,
        floorType: null,
      },
      // Mira weapon hit & kill
      {
        type: 'attacked',
        turn: 1,
        actor: 1,
        actorDef: 'actor.adventurer',
        target: 10,
        targetDef: 'monster.gloam_rat',
        damage: 9,
        hp: 0,
        maxHp: 9,
        floor: 'f1',
        pos: { x: 2, y: 2 },
      },
      {
        type: 'killed',
        turn: 1,
        killer: 1,
        killerDef: 'actor.adventurer',
        byParty: true,
        victim: 10,
        victimDef: 'monster.gloam_rat',
        threat: 3,
        floor: 'f1',
        pos: { x: 2, y: 2 },
      },
      // Mira Shield Bash (strike + stun on monster)
      {
        type: 'abilityUsed',
        turn: 2,
        actor: 1,
        actorDef: 'actor.adventurer',
        ability: 'ability.shield_bash',
        targets: [11],
        targetDef: 'monster.gloam_rat',
        floor: 'f1',
        pos: { x: 1, y: 2 },
      },
      {
        type: 'attacked',
        turn: 2,
        actor: 1,
        actorDef: 'actor.adventurer',
        target: 11,
        targetDef: 'monster.gloam_rat',
        damage: 6,
        abilityStrike: true,
        hp: 4,
        maxHp: 10,
        floor: 'f1',
        pos: { x: 2, y: 2 },
      },
      {
        type: 'statusApplied',
        turn: 2,
        actor: 11,
        status: 'status.stunned',
        turns: 2,
        potency: 1,
        mode: 'new',
      },
      // Soren heals Mira with Mend and debuffs monster with Frailty (damage + weakened)
      {
        type: 'abilityUsed',
        turn: 3,
        actor: 2,
        actorDef: 'actor.adventurer',
        ability: 'ability.mend',
        targets: [1],
        floor: 'f1',
        pos: { x: 1, y: 1 },
      },
      {
        type: 'healed',
        turn: 3,
        actor: 1,
        amount: 8,
        source: 'ability.mend',
        origin: { kind: 'ability', actor: 2 },
      },
      {
        type: 'abilityUsed',
        turn: 4,
        actor: 2,
        actorDef: 'actor.adventurer',
        ability: 'ability.frailty',
        targets: [11],
        floor: 'f1',
        pos: { x: 1, y: 1 },
      },
      {
        type: 'damaged',
        turn: 4,
        actor: 11,
        amount: 7,
        source: 'ability.frailty',
        origin: { kind: 'ability', actor: 2 },
      },
      {
        type: 'statusApplied',
        turn: 4,
        actor: 11,
        status: 'status.weakened',
        turns: 3,
        potency: 1,
        mode: 'new',
      },
      // Mira guards Soren, absorbs ward, takes damage, consumes corpse
      {
        type: 'guarded',
        turn: 5,
        actor: 1,
        actorDef: 'actor.adventurer',
        protected: 2,
        protectedDef: 'actor.adventurer',
        attacker: 11,
        attackerDef: 'monster.gloam_rat',
        floor: 'f1',
        pos: { x: 1, y: 2 },
      },
      {
        type: 'shieldAbsorbed',
        turn: 5,
        actor: 1,
        status: 'status.warded',
        amount: 4,
        remaining: 2,
        source: 'monster.gloam_rat',
      },
      {
        type: 'attacked',
        turn: 5,
        actor: 11,
        actorDef: 'monster.gloam_rat',
        target: 1,
        targetDef: 'actor.adventurer',
        damage: 5,
        hp: 15,
        maxHp: 20,
        floor: 'f1',
        pos: { x: 1, y: 2 },
      },
      {
        type: 'corpseConsumed',
        turn: 6,
        actor: 1,
        monsterDef: 'monster.gloam_rat',
        monsterName: 'gloam rat',
        healed: 3,
        hp: 18,
        maxHp: 20,
        floor: 'f1',
        pos: { x: 2, y: 2 },
      },
      // These statuses have no known applier.
      { type: 'moved', turn: 7, actor: 1, from: { x: 1, y: 2 }, to: { x: 2, y: 2 } },
      { type: 'damaged', turn: 7, actor: 11, amount: 3, source: 'status.poisoned' },
      { type: 'healed', turn: 7, actor: 2, amount: 2, source: 'status.regenerating' },
    ];

    const metrics = tallyRunMetrics(EMPTY_RUN_METRICS, events);
    expect(metrics.totalKills).toBe(1);
    expect(metrics.totalDamageDealt).toBe(9 + 6 + 7 + 3);
    expect(metrics.totalHealingDone).toBe(8 + 3 + 2);
    expect(metrics.unattributed.damageDealt).toBe(3);
    expect(metrics.unattributed.healingDone).toBe(2);

    expect(metrics.byActor[1]).toMatchObject({
      damageDealt: 15,
      damageSources: { attack: { damage: 9, kills: 1 }, ability: { damage: 6, kills: 0 } },
      healingDone: 3,
      wardMitigated: 4,
      hitsGuarded: 1,
      controlLanded: 1,
      debuffsLanded: 1,
      kills: 1,
      damageTaken: 5,
      abilityCasts: { 'ability.shield_bash': 1 },
    });

    expect(metrics.byActor[2]).toMatchObject({
      damageDealt: 7,
      damageSources: { ability: { damage: 7, kills: 0 } },
      healingDone: 8,
      wardMitigated: 0,
      hitsGuarded: 0,
      controlLanded: 0,
      debuffsLanded: 1,
      kills: 0,
      damageTaken: 0,
      abilityCasts: { 'ability.mend': 1, 'ability.frailty': 1 },
    });
  });

  it('survives EVENT_BUFFER_SIZE rollover in simStore and resets cleanly', () => {
    const store = useSimStore.getState();
    store.receiveEvents([
      {
        type: 'runStarted',
        turn: 0,
        party: [{ actor: 1, name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
        depth: null,
        floorType: null,
      },
      {
        type: 'attacked',
        turn: 1,
        actor: 1,
        actorDef: 'actor.adventurer',
        target: 99,
        targetDef: 'monster.gloam_rat',
        damage: 12,
        hp: 0,
        maxHp: 12,
        floor: 'f1',
        pos: { x: 1, y: 1 },
      },
      {
        type: 'killed',
        turn: 1,
        killer: 1,
        killerDef: 'actor.adventurer',
        byParty: true,
        victim: 99,
        victimDef: 'monster.gloam_rat',
        threat: 2,
        floor: 'f1',
        pos: { x: 1, y: 1 },
      },
    ]);

    const filler: SimEvent[] = Array.from({ length: EVENT_BUFFER_SIZE + 50 }, (_, i) => ({
      type: 'waited',
      turn: i + 2,
      actor: 1,
    }));
    store.receiveEvents(filler);

    expect(useSimStore.getState().events).toHaveLength(EVENT_BUFFER_SIZE);
    expect(useSimStore.getState().runMetrics.totalKills).toBe(1);
    expect(useSimStore.getState().runMetrics.byActor[1]?.damageDealt).toBe(12);

    store.reset();
    expect(useSimStore.getState().runMetrics).toEqual(EMPTY_RUN_METRICS);
  });

  it('keeps pulses, status instances, proc kills and actual healing separate across batches', () => {
    const by = { id: 1, def: 'actor.adventurer' };
    const monster = { floor: 'f1', pos: { x: 3, y: 1 } };
    const first = tallyRunMetrics(EMPTY_RUN_METRICS, [
      { type: 'damaged', turn: 1, actor: 10, amount: 3, source: 'test.zone', origin: { kind: 'zone', actor: 1 } },
      { type: 'damaged', turn: 2, actor: 10, amount: 2, source: 'status.burning', status: { id: 'status.burning', by } },
      { type: 'damaged', turn: 2, actor: 10, amount: 1, source: 'status.burning', status: { id: 'status.burning', by: { ...by, id: 2 } }, lethal: true },
      { type: 'damaged', turn: 2, actor: 11, amount: 1, source: 'enchant.thorned', origin: { kind: 'equipment', actor: 1 }, lethal: true },
      { type: 'damaged', turn: 2, actor: 12, amount: 2, source: 'item.flask', origin: { kind: 'consumable', actor: 2 }, lethal: true },
      { type: 'damaged', turn: 2, actor: 13, amount: 2, source: 'enemy.action', origin: { kind: 'ability', actor: 14 } },
      { type: 'damaged', turn: 2, actor: 15, amount: 1, source: 'test', origin: { kind: 'unknown', actor: 1 } },
      { type: 'healed', turn: 2, actor: 2, amount: 3, source: 'test.zone', origin: { kind: 'zone', actor: 1 } },
      { type: 'healed', turn: 2, actor: 2, amount: 1, source: 'status.regenerating', status: { id: 'status.regenerating' }, origin: { kind: 'status', actor: 2 } },
      { type: 'healed', turn: 2, actor: 2, amount: 2, source: 'item.heal', origin: { kind: 'consumable', actor: 2 } },
      { type: 'healed', turn: 2, actor: 1, amount: 4, source: 'draught.clear', origin: { kind: 'direct', actor: null } },
      { type: 'recovered', turn: 2, actor: 1, amount: 1 },
      { type: 'revived', turn: 2, actor: 2, by: 1, name: 'Bram', hp: 5, maxHp: 10, depth: 1, source: 'ability.revive', ...monster },
      { type: 'shieldAbsorbed', turn: 2, actor: 2, amount: 4, remaining: 0, status: 'status.warded', source: 'test' },
    ], [1, 2]);
    const settled = tallyRunMetrics(first, [
      { type: 'killed', turn: 2, killer: 2, killerDef: by.def, byParty: true, victim: 10, victimDef: 'monster.test', threat: 1, status: 'status.burning', ...monster },
      { type: 'died', turn: 2, actor: 10, def: 'monster.test', name: 'Foe', cause: 'status.burning', killer: 2, ...monster },
      { type: 'killed', turn: 2, killer: 1, killerDef: by.def, byParty: true, victim: 11, victimDef: 'monster.test', threat: 1, ...monster },
      { type: 'died', turn: 2, actor: 11, def: 'monster.test', name: 'Foe', cause: 'test', killer: 1, ...monster },
      { type: 'died', turn: 2, actor: 12, def: 'monster.test', name: 'Foe', cause: 'combat.unknown', killer: null, ...monster },
    ]);

    expect(settled.totalKills).toBe(3);
    expect(settled.totalDamageDealt).toBe(10);
    expect(settled.totalHealingDone).toBe(16);
    expect(settled.lethalByVictim.size).toBe(0);
    expect(settled.unattributed.healingSources).toEqual({ direct: 4 });
    expect(settled.byActor[1]).toMatchObject({
      damageSources: {
        zone: { damage: 3, kills: 0 }, status: { damage: 2, kills: 0 },
        equipment: { damage: 1, kills: 1 }, unknown: { damage: 1, kills: 0 },
      },
      healingSources: { zone: 3, direct: 5, passive: 1 },
    });
    expect(settled.byActor[2]).toMatchObject({
      damageSources: { status: { damage: 1, kills: 1 }, consumable: { damage: 2, kills: 1 } },
      damageStatuses: { 'status.burning': { damage: 1, kills: 1 } },
      healingSources: { status: 1, consumable: 2 },
      healingStatuses: { 'status.regenerating': 1 },
      wardMitigated: 4,
    });
  });

  it('does not attribute unrelated, cross-batch, or DoT-interrupted statusApplied events', () => {
    const firstBatch = tallyRunMetrics(EMPTY_RUN_METRICS, [
      {
        type: 'runStarted',
        turn: 0,
        party: [{ actor: 1, name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
        depth: null,
        floorType: null,
      },
      {
        type: 'abilityUsed',
        turn: 2,
        actor: 1,
        actorDef: 'actor.adventurer',
        ability: 'ability.shield_bash',
        targets: [10],
        floor: 'f1',
        pos: { x: 1, y: 1 },
      },
      // The target's self-impairment on the same turn belongs to the monster's own action.
      { type: 'statusApplied', turn: 2, actor: 10, status: 'status.hobbled', turns: 3, potency: 1, mode: 'new', selfApplied: true },
      // Non-target monster #11 gets slowed by a zone/DoT on the same turn -> NOT Mira's debuff.
      {
        type: 'statusApplied',
        turn: 2,
        actor: 11,
        status: 'status.slowed',
        turns: 2,
        potency: 1,
        mode: 'new',
      },
      // Unattributed DoT tick clears statusAction before a status application on target #10.
      {
        type: 'damaged',
        turn: 2,
        actor: 10,
        amount: 3,
        source: 'status.poisoned',
      },
      {
        type: 'statusApplied',
        turn: 2,
        actor: 10,
        status: 'status.weakened',
        turns: 2,
        potency: 1,
        mode: 'new',
      },
    ]);

    expect(firstBatch.byActor[1]?.debuffsLanded).toBe(0);
    expect(firstBatch.byActor[1]?.controlLanded).toBe(0);

    // Separate batch even on the same turn should not attribute statusApplied to prior batch's action.
    const secondBatch = tallyRunMetrics(firstBatch, [
      {
        type: 'statusApplied',
        turn: 2,
        actor: 10,
        status: 'status.stunned',
        turns: 1,
        potency: 1,
        mode: 'new',
      },
    ]);
    expect(secondBatch.byActor[1]?.debuffsLanded).toBe(0);
    expect(secondBatch.byActor[1]?.controlLanded).toBe(0);
  });
});

describe('a shove into a trap (ETH-046)', () => {
  const at = { floor: 'f1', pos: { x: 1, y: 1 } };
  const start: SimEvent = { type: 'runStarted', turn: 0, party: [{ actor: 1, name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], depth: null, floorType: null };
  const killed = (turn: number, victim: number, status?: string): SimEvent => ({
    type: 'killed', turn, killer: 1, killerDef: 'actor.adventurer', byParty: true, victim, victimDef: 'monster.gloam_rat', threat: 2, ...(status === undefined ? {} : { status }), ...at,
  });
  const died = (turn: number, victim: number): SimEvent => ({ type: 'died', turn, actor: victim, def: 'monster.gloam_rat', name: 'Gloam rat', cause: 'x', killer: 1, ...at });
  const dart = (turn: number, victim: number): SimEvent => ({ type: 'damaged', turn, actor: victim, amount: 4, source: 'trap.dart_slit', origin: { kind: 'direct', actor: null }, lethal: true });
  const burn = (turn: number, victim: number): SimEvent => ({
    type: 'damaged', turn, actor: victim, amount: 2, source: 'status.burning', status: { id: 'status.burning', by: { id: 77, def: 'trap.firepot', trap: 'Firepot', shover: 1 } }, lethal: true,
  });

  it.each([
    ['a dart slit', dart],
    ['a firepot’s burning', burn],
  ])('gives the kill by %s to the shover, once', (_, lethal) => {
    const tally = tallyRunMetrics(EMPTY_RUN_METRICS, [start, lethal(1, 10), killed(1, 10), died(1, 10)]);
    expect(tally.totalKills).toBe(1);
    expect(tally.byActor[1]?.kills).toBe(1);
    expect(tally.unattributed.kills).toBe(0);
  });

  it('leaves ordinary, burning and ground kills counted once', () => {
    const by = { id: 1, def: 'actor.adventurer' };
    const tally = tallyRunMetrics(EMPTY_RUN_METRICS, [
      start,
      { type: 'attacked', turn: 1, actor: 1, actorDef: 'actor.adventurer', target: 10, targetDef: 'monster.gloam_rat', damage: 9, hp: 0, maxHp: 9, ...at },
      killed(1, 10),
      died(1, 10),
      { type: 'damaged', turn: 2, actor: 11, amount: 2, source: 'status.burning', status: { id: 'status.burning', by }, lethal: true },
      killed(2, 11, 'status.burning'),
      died(2, 11),
      { type: 'damaged', turn: 3, actor: 12, amount: 3, source: 'test.zone', origin: { kind: 'zone', actor: 1 }, lethal: true },
      killed(3, 12),
      died(3, 12),
    ]);
    expect(tally.totalKills).toBe(3);
    expect(tally.byActor[1]?.kills).toBe(3);
    expect(tally.unattributed.kills).toBe(0);
  });
});
