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
      // Delayed poison / zone tick (after move clears lastAction) goes to unattributedDamage / unattributedHealing
      { type: 'moved', turn: 7, actor: 1, from: { x: 1, y: 2 }, to: { x: 2, y: 2 } },
      { type: 'damaged', turn: 7, actor: 11, amount: 3, source: 'status.poisoned' },
      { type: 'healed', turn: 7, actor: 2, amount: 2, source: 'status.regenerating' },
    ];

    const metrics = tallyRunMetrics(EMPTY_RUN_METRICS, events);
    expect(metrics.totalKills).toBe(1);
    expect(metrics.totalDamageDealt).toBe(9 + 6 + 7 + 3);
    expect(metrics.totalHealingDone).toBe(8 + 3 + 2);
    expect(metrics.unattributedDamage).toBe(3);
    expect(metrics.unattributedHealing).toBe(2);

    expect(metrics.byActor[1]).toEqual({
      damageDealt: 15,
      weaponDamage: 9,
      abilityDamage: 6,
      healingDone: 3,
      wardMitigated: 4,
      hitsGuarded: 1,
      controlLanded: 1,
      debuffsLanded: 1,
      kills: 1,
      damageTaken: 5,
      abilityCasts: { 'ability.shield_bash': 1 },
    });

    expect(metrics.byActor[2]).toEqual({
      damageDealt: 7,
      weaponDamage: 0,
      abilityDamage: 7,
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
