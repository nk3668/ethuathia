/**
 * ETH-221: The Runeward (`class.runeward`) — starter abilities (`Runic Ward`, `Siphon Mend`)
 * plus Aegis and Sigilcraft talent & ability mechanics on fixed-seed sim rooms.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, TALENT_RUNEWARD_BECKONING_SIGIL } from '../../src/content';
import { applyStatus, checkInvariants, distance, moveEntity, spawnMonster, statValue, step, waitDecide } from '../../src/sim';
import type { AiActor, SimEvent, SimEventBody } from '../../src/sim';
import { rolledEffect } from '../../src/sim/abilities/numbers';
import { attributeValue } from '../../src/sim/stats/attributes';
import { runEffect } from '../../src/sim/stats/effects';
import {
  AEGIS_BREATH_BUILD,
  AEGIS_VOW_BUILD,
  RUNEWARD_CFG,
  SIGILCRAFT_BUILD,
  TWO_FLOORS,
  castNow,
  foe,
  getStatus,
  hasStatus,
  landStrike,
  setupRunewardRun,
} from '../setup/runewardHelpers';

describe('Runeward starter & Aegis mechanics (ETH-221)', () => {
  it('Runic Ward grants status.warded that absorbs damage on hit', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG()], 4);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    if (mira.stats !== undefined) mira.stats.base.armor = 0;

    const wits = attributeValue(mira, 'wits');
    const expectedWard = 4 + Math.floor(wits * 0.25);
    const rolled = rolledEffect(state, mira, ABILITIES.get('ability.runic_ward').effects[0] as never);
    expect((rolled as { amount: number }).amount).toBe(expectedWard);

    const castEvents = castNow(state, mira, 'ability.runic_ward');
    expect(castEvents.some((e) => e.type === 'abilityUsed' && e.ability === 'ability.runic_ward')).toBe(true);
    expect(getStatus(mira, 'status.warded')?.shield).toBe(expectedWard);

    const brute = foe(state, 'monster.cavern_brute', 3, 1);
    if (brute.stats !== undefined) brute.stats.base.accuracy = 30;
    const hpBefore = mira.actor.hp;
    const hitEvents: SimEventBody[] = [];
    landStrike(state, brute, { id: 'attack', dir: { x: -1, y: 0 } }, (ev) => hitEvents.push(ev), hitEvents);
    const absorbed = hitEvents.find((e) => e.type === 'shieldAbsorbed');
    expect(absorbed).toMatchObject({ actor: mira.id, status: 'status.warded' });
    expect((absorbed as Extract<SimEventBody, { type: 'shieldAbsorbed' }>).amount).toBeGreaterThan(0);
    const attacked = hitEvents.find((e) => e.type === 'attacked') as Extract<SimEventBody, { type: 'attacked' }>;
    expect(hpBefore - mira.actor.hp).toBe(attacked.damage);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Runic Ward flashes outward to Weaken adjacent foes within 1 tile', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG()], 41);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 4, y: 2 });
    const near = foe(state, 'monster.gloam_rat', 5, 2); // distance 1
    const far = foe(state, 'monster.gloam_rat', 6, 2); // distance 2

    castNow(state, mira, 'ability.runic_ward');
    expect(hasStatus(mira, 'status.warded')).toBe(true);
    expect(hasStatus(near, 'status.weakened')).toBe(true);
    expect(hasStatus(far, 'status.weakened')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Runic Ward wakes a sleeping foe beside the caster and leaves it Weakened', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG()], 41);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 4, y: 2 });
    const sleeper = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 5, y: 2 }, undefined, { asleep: true }) as AiActor;
    expect(sleeper.monster?.asleep).toBe(true);

    castNow(state, mira, 'ability.runic_ward');
    expect(sleeper.monster?.asleep).toBeUndefined();
    expect(hasStatus(sleeper, 'status.weakened')).toBe(true);
    expect(sleeper.monster?.alert?.pos).toEqual({ x: 4, y: 2 });
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Siphon Mend damages and chills a nearby foe while healing self scaled by Wits', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG()], 5);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const target = foe(state, 'monster.cavern_brute', 4, 1); // distance 2
    if (target.stats !== undefined) target.stats.base.statusResist = 0;
    const wits = attributeValue(mira, 'wits');
    const expectedDmg = 2 + Math.floor(wits * 0.25);
    const expectedHeal = 4 + Math.floor(wits * 0.3);
    const targetHpBefore = target.actor.hp;

    mira.actor.hp = 5;
    const events = castNow(state, mira, 'ability.siphon_mend', target);
    expect(targetHpBefore - target.actor.hp).toBe(expectedDmg);
    expect(hasStatus(target, 'status.chilled')).toBe(true);
    expect(mira.actor.hp).toBe(5 + expectedHeal);
    expect(events.some((e) => e.type === 'healed' && e.actor === mira.id && e.amount === expectedHeal)).toBe(true);
    expect(mira.actor.cooldowns?.['ability.siphon_mend']).toBe(10);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Beckoning Sigil applies status.taunted to foes within radius 2 and not beyond', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', { [TALENT_RUNEWARD_BECKONING_SIGIL.id]: 1 })], 6);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 4, y: 2 });
    const near = foe(state, 'monster.gloam_rat', 6, 2); // distance 2
    const far = foe(state, 'monster.gloam_rat', 8, 2); // distance 4

    castNow(state, mira, 'ability.beckoning_sigil');
    expect(hasStatus(near, 'status.taunted')).toBe(true);
    expect(getStatus(near, 'status.taunted')?.by?.id).toBe(mira.id);
    expect(hasStatus(far, 'status.taunted')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Interpose Ward grants Ward and status.guarded to an adjacent hurt ally, redirecting melee blows to Runeward', () => {
    const { state, actors } = setupRunewardRun(
      [
        RUNEWARD_CFG('Mira', AEGIS_VOW_BUILD),
        { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' },
      ],
      7,
    );
    const [mira, lor] = actors as [AiActor, AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    moveEntity(state, lor.id, 'd1', { x: 3, y: 1 });
    lor.actor.hp = 6;

    castNow(state, mira, 'ability.interpose_ward', lor);
    expect(hasStatus(lor, 'status.warded')).toBe(true);
    expect(hasStatus(lor, 'status.guarded')).toBe(true);
    expect(getStatus(lor, 'status.guarded')?.by?.id).toBe(mira.id);

    const brute = foe(state, 'monster.cavern_brute', 4, 1); // adjacent to Lor, not Mira
    if (brute.stats !== undefined) brute.stats.base.accuracy = 30;
    const lorHpBefore = lor.actor.hp;
    const miraHpBefore = mira.actor.hp;
    const events: SimEventBody[] = [];
    landStrike(state, brute, { id: 'attack', dir: { x: -1, y: 0 } }, (ev) => events.push(ev), events);

    expect(events.some((e) => e.type === 'guarded' && e.actor === mira.id && e.protected === lor.id)).toBe(true);
    expect(events.some((e) => e.type === 'attacked' && e.target === mira.id)).toBe(true);
    expect(lor.actor.hp).toBe(lorHpBefore);
    expect(mira.actor.hp).toBeLessThan(miraHpBefore);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Sanctuary Shell applies status.fortified and cleanses 1 harmful status', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', AEGIS_VOW_BUILD)], 8);
    const [mira] = actors as [AiActor];
    const armorBefore = statValue(state, mira, 'armor');
    applyStatus(state, mira, 'status.poisoned', 5, () => undefined, 1, false);
    expect(hasStatus(mira, 'status.poisoned')).toBe(true);

    castNow(state, mira, 'ability.sanctuary_shell');
    // Base potency 2 + Thickened Shell rank 2 (+2) = potency 4; verify base ability def potency is 2 as well.
    expect(ABILITIES.get('ability.sanctuary_shell').effects[0]?.effect).toMatchObject({ kind: 'applyStatus', status: 'status.fortified', potency: 2 });
    expect(getStatus(mira, 'status.fortified')?.potency).toBe(4);
    expect(statValue(state, mira, 'armor')).toBe(armorBefore + 4);
    expect(hasStatus(mira, 'status.poisoned')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Dampening Rune (trigger.struck) applies status.weakened to melee attacker', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', AEGIS_VOW_BUILD)], 9);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const brute = foe(state, 'monster.cavern_brute', 3, 1);
    if (brute.stats !== undefined) {
      brute.stats.base.accuracy = 30;
      brute.stats.base.statusResist = 0;
    }
    const events: SimEventBody[] = [];
    landStrike(state, brute, { id: 'attack', dir: { x: -1, y: 0 } }, (ev) => events.push(ev), events);

    expect(hasStatus(brute, 'status.weakened')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Aegis Vow (scope: party) grants +2 max HP and +5 statusResist to allies and drops on bearer death', () => {
    const base = setupRunewardRun([RUNEWARD_CFG('Mira'), { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' }], 10);
    const aura = setupRunewardRun(
      [
        RUNEWARD_CFG('Mira', AEGIS_VOW_BUILD),
        { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' },
      ],
      10,
    );
    const lorBase = base.actors[1] as AiActor;
    const miraAura = aura.actors[0] as AiActor;
    const lorAura = aura.actors[1] as AiActor;

    const expectedMaxHp = statValue(base.state, lorBase, 'hp');
    expect(statValue(aura.state, lorAura, 'hp')).toBe(expectedMaxHp + 2);
    expect(statValue(aura.state, lorAura, 'statusResist')).toBe(statValue(base.state, lorBase, 'statusResist') + 5);
    expect(lorAura.actor.hp).toBe(expectedMaxHp + 2);

    runEffect({ state: aura.state, emit: () => undefined, self: miraAura.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 999 });
    expect(miraAura.actor.hp).toBe(0);
    expect(statValue(aura.state, lorAura, 'hp')).toBe(expectedMaxHp);
    expect(lorAura.actor.hp).toBe(expectedMaxHp);
    expect(statValue(aura.state, lorAura, 'statusResist')).toBe(statValue(base.state, lorBase, 'statusResist'));
    expect(checkInvariants(aura.state)).toEqual([]);
  });

  it('Ward of Last Breath intercepts lethal damage once per floor at 1 HP with a Ward, and not a second time on that floor', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', AEGIS_BREATH_BUILD)], 11, TWO_FLOORS);
    const [mira] = actors as [AiActor];
    const events: SimEvent[] = [];
    const emit = (e: Omit<SimEvent, 'turn'>) => events.push({ ...e, turn: state.turn } as SimEvent);
    const expectedWard = 6 + Math.floor(attributeValue(mira, 'wits') * 0.25);

    mira.actor.hp = 5;
    runEffect({ state, emit, self: mira.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 999 });
    expect(mira.actor.hp).toBe(1);
    expect(events.some((e) => e.type === 'abilityTriggered' && e.ability === 'ability.ward_of_last_breath')).toBe(true);
    expect(getStatus(mira, 'status.warded')?.shield).toBe(expectedWard);
    expect(mira.actor.floorUses?.['ability.ward_of_last_breath']).toEqual(['d1']);

    // Even if Ward and cooldown are cleared, a second lethal hit on the same floor kills Mira.
    delete mira.actor.cooldowns?.['ability.ward_of_last_breath'];
    if (mira.stats !== undefined) mira.stats.statuses = [];
    mira.actor.hp = 5;
    runEffect({ state, emit, self: mira.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 999 });
    expect(mira.actor.hp).toBe(0);
    expect(events.filter((e) => e.type === 'abilityTriggered' && e.ability === 'ability.ward_of_last_breath')).toHaveLength(1);
  });

  it('Dome of Chalk places an ally ground zone granting Ward and Fortified per tick', () => {
    const { state, actors } = setupRunewardRun(
      [
        RUNEWARD_CFG('Mira', AEGIS_VOW_BUILD),
        { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' },
      ],
      12,
    );
    const [mira, lor] = actors as [AiActor, AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    moveEntity(state, lor.id, 'd1', { x: 3, y: 1 });
    const enemy = foe(state, 'monster.gloam_rat', 4, 1);

    castNow(state, mira, 'ability.dome_of_chalk', undefined, { x: 2, y: 1 });
    expect(state.domains.combat.zones?.some((z) => z.name === 'Dome of Chalk' && z.affects === 'allies')).toBe(true);
    expect(getStatus(mira, 'status.warded')?.shield).toBe(3);
    expect(getStatus(mira, 'status.fortified')?.potency).toBe(2);
    expect(getStatus(lor, 'status.warded')?.shield).toBe(3);
    expect(getStatus(lor, 'status.fortified')?.potency).toBe(2);
    expect(hasStatus(enemy, 'status.warded')).toBe(false);
    expect(hasStatus(enemy, 'status.fortified')).toBe(false);

    if (mira.stats !== undefined) mira.stats.statuses = [];
    step(state, [], { decide: waitDecide });
    expect(getStatus(mira, 'status.warded')?.shield).toBe(3);
    expect(getStatus(mira, 'status.fortified')?.potency).toBe(2);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('Runeward Sigilcraft mechanics (ETH-221)', () => {
  it('Snare Glyph applies status.rooted and status.chilled', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SIGILCRAFT_BUILD)], 13);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const target = foe(state, 'monster.bone_gnawer', 5, 1); // range 3
    if (target.stats !== undefined) target.stats.base.statusResist = 0;

    castNow(state, mira, 'ability.snare_glyph', target);
    expect(hasStatus(target, 'status.rooted')).toBe(true);
    expect(hasStatus(target, 'status.chilled')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Null Circle applies status.silenced and removes 1 helpful status (status.emboldened)', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SIGILCRAFT_BUILD)], 14);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const target = foe(state, 'monster.bone_gnawer', 5, 1);
    if (target.stats !== undefined) target.stats.base.statusResist = 0;
    applyStatus(state, target, 'status.emboldened', 5, () => undefined, 1, false);
    expect(hasStatus(target, 'status.emboldened')).toBe(true);

    castNow(state, mira, 'ability.null_circle', target);
    expect(hasStatus(target, 'status.silenced')).toBe(true);
    expect(hasStatus(target, 'status.emboldened')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Mire Rune places a foe ground zone applying status.chilled and status.weakened per tick', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SIGILCRAFT_BUILD)], 15);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const target = foe(state, 'monster.bone_gnawer', 5, 1);
    if (target.stats !== undefined) target.stats.base.statusResist = 0;

    castNow(state, mira, 'ability.mire_rune', undefined, { x: 5, y: 1 });
    expect(state.domains.combat.zones?.some((z) => z.name === 'Mire Rune' && z.affects === 'foes')).toBe(true);
    expect(hasStatus(target, 'status.chilled')).toBe(true);
    expect(hasStatus(target, 'status.weakened')).toBe(true);
    expect(hasStatus(mira, 'status.chilled')).toBe(false);

    if (target.stats !== undefined) target.stats.statuses = [];
    step(state, [], { decide: waitDecide });
    expect(hasStatus(target, 'status.chilled')).toBe(true);
    expect(hasStatus(target, 'status.weakened')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Seal of Repulsion pushes foes back, applies status.dazzled + status.weakened, and deals Wits-scaled damage', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SIGILCRAFT_BUILD)], 16);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 3, y: 2 });
    const target = foe(state, 'monster.cavern_brute', 5, 2); // distance 2 with room behind up to x=18
    if (target.stats !== undefined) target.stats.base.statusResist = 0;
    const hpBefore = target.actor.hp;
    const expectedDmg = 3 + Math.floor(attributeValue(mira, 'wits') * 0.25);

    castNow(state, mira, 'ability.seal_of_repulsion');
    expect(distance(mira.pos, target.pos)).toBe(4);
    expect(hasStatus(target, 'status.dazzled')).toBe(true);
    expect(hasStatus(target, 'status.weakened')).toBe(true);
    expect(hpBefore - target.actor.hp).toBe(expectedDmg);
    expect(checkInvariants(state)).toEqual([]);
  });
});
