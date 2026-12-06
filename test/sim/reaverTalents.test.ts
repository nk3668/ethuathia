/**
 * ETH-202: the Carnage and Bloodrage nodes. Each upgrade changes the resolved number as its text says, the
 * conditional bonuses reach plain blows and the named abilities, Relentless cuts cooldowns on a kill, Headsman moves
 * Execute's threshold, Bite Deep's splash skips the target, and Cold Fury makes the Reaver stun-proof.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../../src/content';
import { applyStatus, checkInvariants, perceiveParty, statValue } from '../../src/sim';
import type { AiActor, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { resolveAbility } from '../../src/sim/abilities/state';
import { conditionalFor } from '../../src/sim/combat/conditional';
import { runTurnStart } from '../../src/sim/domains';
import { killActor } from '../../src/sim/combat/death';
import { A, T, can, foe, hasStatus, hurt, party, quiet, reaver, setHpPercent, stacksOf, tough, turnsOf } from '../setup/reaverFixtures';

/** Rows 1 and 2 of Carnage (12 points), so rows 3 and 4 are open. */
const CARNAGE = {
  [T('rend')]: 1, [T('brute_force')]: 3, [T('serrated_edge')]: 2,
  [T('cleave')]: 1, [T('deep_wounds')]: 3, [T('bloodied_grip')]: 2,
  [T('execute')]: 1, [T('hardened')]: 3,
};
/** Rows 1 and 2 of Bloodrage (14 points) and Iron Gut. */
const BLOODRAGE = {
  [T('reckless_swing')]: 1, [T('thick_blood')]: 5, [T('thirst')]: 2,
  [T('berserk')]: 1, [T('pain_fuels')]: 3, [T('feast')]: 2,
  [T('iron_gut')]: 3,
};
const def = (name: string) => ABILITIES.get(A(name));
const resolved = (talents: Record<string, number>, ability: string, seed = 1) => {
  const { state, heroes } = party(seed, reaver('Rav', talents));
  return resolveAbility(state, heroes[0] as AiActor, ABILITIES.get(ability));
};
/** Casts `name` on fresh parties until a blow lands, and returns that scene. */
function castUntilHit(talents: Record<string, number>, name: string, targetAt: { x: number; y: number }) {
  for (let seed = 1; seed <= 40; seed++) {
    const { state, heroes } = party(seed, reaver('Rav', talents));
    const rav = heroes[0] as AiActor;
    const rat = tough(foe(state, targetAt.x, targetAt.y));
    const out: SimEvent[] = [];
    runCast(state, rav, def(name), rat, (e) => out.push({ ...e, turn: 0 } as SimEvent));
    if (hasStatus(rat, 'status.bleeding') || hasStatus(rat, 'status.feared')) return { state, rav, rat, out };
  }
  throw new Error(`${name} never hit in 40 seeds`);
}

describe('Carnage nodes', () => {
  it('Brute Force and Hardened multiply by rank', () => {
    const base = party(1, reaver('Rav'));
    const built = party(1, reaver('Rav', CARNAGE));
    const [b, r] = [base.heroes[0] as AiActor, built.heroes[0] as AiActor];
    expect(statValue(built.state, r, 'damage') - statValue(base.state, b, 'damage')).toBe(3);
    expect(statValue(built.state, r, 'accuracy') - statValue(base.state, b, 'accuracy')).toBe(2);
    expect(statValue(built.state, r, 'hp') - statValue(base.state, b, 'hp')).toBe(9);
  });

  it('Serrated Edge and Deep Wounds: Bleeding lasts 9 turns at potency 4 and hurts 4 a turn per stack', () => {
    const { state, rat } = castUntilHit(CARNAGE, 'rend', { x: 2, y: 1 });
    expect(turnsOf(rat, 'status.bleeding')).toBe(9);
    expect(rat.stats?.statuses.find((s) => s.status === 'status.bleeding')?.potency).toBe(4);
    expect(resolved(CARNAGE, def('rend').id).statusPotencyAdd).toBe(3);
    // The turn-start trigger deals potency times 1: four HP for the one stack.
    const before = rat.actor.hp;
    runTurnStart({ state, actor: rat, emit: quiet, events: [] });
    expect(before - rat.actor.hp).toBe(4);
  });

  it('Rend with no Deep Wounds leaves Bleeding at potency 1 for 5 turns', () => {
    const { rat } = castUntilHit({ [T('rend')]: 1 }, 'rend', { x: 2, y: 1 });
    expect(turnsOf(rat, 'status.bleeding')).toBe(5);
    expect(rat.stats?.statuses.find((s) => s.status === 'status.bleeding')?.potency).toBe(1);
  });

  it('Wide Arc reaches foes within 2 of the target; Bite Deep makes the splash Bleed but not the target', () => {
    expect(resolved({ ...CARNAGE, [T('wide_arc')]: 1 }, def('cleave').id).radius).toBe(2);
    expect(resolved(CARNAGE, def('cleave').id).radius).toBe(1);
    const { state, heroes } = party(3, reaver('Rav', { ...CARNAGE, [T('bite_deep')]: 1 }));
    const rav = heroes[0] as AiActor;
    const a = tough(foe(state, 2, 1));
    const b = tough(foe(state, 3, 1));
    perceiveParty(state);
    runCast(state, rav, def('cleave'), a, quiet);
    expect(turnsOf(b, 'status.bleeding')).toBe(3);
    expect(hasStatus(a, 'status.bleeding')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Wide Arc and Bite Deep exclude each other', () => {
    const wide = { ...CARNAGE, [T('wide_arc')]: 1, [T('bite_deep')]: 1 };
    expect(() => party(3, reaver('Rav', wide))).toThrow();
  });

  it('Headsman moves Execute’s threshold 5% and cuts 2 turns a rank', () => {
    const at = (rank: number) => {
      const { state, heroes } = party(3, reaver('Rav', rank === 0 ? CARNAGE : { ...CARNAGE, [T('headsman')]: rank }));
      const rav = heroes[0] as AiActor;
      const rat = foe(state, 2);
      setHpPercent(state, rat, 100);
      perceiveParty(state);
      const max = statValue(state, rat, 'hp');
      const canAt = (percent: number) => {
        rat.actor.hp = Math.ceil((max * percent) / 100);
        // Rounded up, so the share is at or just over `percent`: 2 under the threshold is below it, 1 over is not.
        return can(state, rav).includes(A('execute'));
      };
      return { cooldown: resolveAbility(state, rav, def('execute')).cooldown, max, canAt, rat, state };
    };
    const r0 = at(0);
    expect([r0.cooldown, r0.canAt(28), r0.canAt(31)]).toEqual([12, true, false]);
    const r1 = at(1);
    expect([r1.cooldown, r1.canAt(33), r1.canAt(36)]).toEqual([10, true, false]);
    const r3 = at(3);
    expect([r3.cooldown, r3.canAt(43), r3.canAt(46)]).toEqual([6, true, false]);
  });

  it('Relentless: each kill takes 2 a rank off Rend and Cleave only', () => {
    const { state, heroes } = party(2, reaver('Rav', { ...CARNAGE, [T('relentless')]: 2 }));
    const rav = heroes[0] as AiActor;
    const rat = foe(state, 2);
    rav.actor.cooldowns = { [A('rend')]: 8, [A('cleave')]: 10, [A('execute')]: 12 };
    killActor(state, rat, quiet, { cause: rav.def, killer: rav });
    expect(rav.actor.cooldowns).toMatchObject({ [A('rend')]: 4, [A('cleave')]: 6, [A('execute')]: 12 });
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Carver adds +1 a rank against Bleeding foes, for plain blows and every damaging Reaver ability', () => {
    const talents = { ...CARNAGE, [T('headsman')]: 1, [T('carver')]: 2 };
    const { state, heroes } = party(1, reaver('Rav', talents));
    const rav = heroes[0] as AiActor;
    const rat = foe(state, 2);
    const dmg = (ability?: string) => conditionalFor(state, rav, rat, 'damage', ability).add;
    expect(dmg()).toBe(0);
    applyStatus(state, rat, 'status.bleeding', 5, quiet);
    expect(dmg()).toBe(2);
    for (const name of ['rend', 'cleave', 'execute']) expect(dmg(A(name)), name).toBe(2);
    expect(dmg('ability.mend')).toBe(0);
    expect(stacksOf(rat, 'status.bleeding')).toBe(1);
  });
});

describe('Bloodrage nodes', () => {
  it('Thick Blood, Thirst and Feast: +15 HP, Blood Tithe heals 2 more and recovers in 2', () => {
    const base = party(1, reaver('Rav'));
    const built = party(1, reaver('Rav', BLOODRAGE));
    const [b, r] = [base.heroes[0] as AiActor, built.heroes[0] as AiActor];
    expect(statValue(built.state, r, 'hp') - statValue(base.state, b, 'hp')).toBe(15);
    const tithe = ABILITIES.get('ability.blood_tithe');
    expect(resolveAbility(built.state, r, tithe)).toMatchObject({ effectAmountAdd: 2, cooldown: 2 });
    expect(resolveAbility(base.state, b, tithe)).toMatchObject({ effectAmountAdd: 0, cooldown: 4 });
  });

  it('Pain Fuels: +1 a rank while strictly below half HP, for plain blows and the damaging abilities', () => {
    const { state, heroes } = party(1, reaver('Rav', BLOODRAGE));
    const rav = heroes[0] as AiActor;
    const rat = foe(state, 2);
    const dmg = (ability?: string) => conditionalFor(state, rav, rat, 'damage', ability).add;
    const max = statValue(state, rav, 'hp');
    rav.actor.hp = max;
    expect(dmg()).toBe(0);
    rav.actor.hp = Math.ceil(max / 2);
    expect(dmg()).toBe(max % 2 === 0 ? 0 : 3);
    rav.actor.hp = Math.ceil(max / 2) - 1;
    expect(dmg()).toBe(3);
    expect(dmg(A('reckless_swing'))).toBe(3);
    expect(dmg(A('butchers_sweep'))).toBe(3);
    expect(dmg('ability.mend')).toBe(0);
  });

  it('Wild Abandon lengthens Berserk by 2; Cold Fury adds Steadied for 4 turns, so a stun cannot land', () => {
    const wild = party(1, reaver('Rav', { ...BLOODRAGE, [T('wild_abandon')]: 1 }));
    const w = wild.heroes[0] as AiActor;
    runCast(wild.state, w, def('berserk'), undefined, quiet);
    expect([turnsOf(w, 'status.hasted'), turnsOf(w, 'status.emboldened'), hasStatus(w, 'status.steadied')]).toEqual([6, 6, false]);

    const cold = party(1, reaver('Rav', { ...BLOODRAGE, [T('cold_fury')]: 1 }));
    const c = cold.heroes[0] as AiActor;
    runCast(cold.state, c, def('berserk'), undefined, quiet);
    expect([turnsOf(c, 'status.hasted'), turnsOf(c, 'status.emboldened'), turnsOf(c, 'status.steadied')]).toEqual([4, 4, 4]);
    applyStatus(cold.state, c, 'status.stunned', 3, quiet);
    expect(hasStatus(c, 'status.stunned')).toBe(false);
    expect(() => party(1, reaver('Rav', { ...BLOODRAGE, [T('wild_abandon')]: 1, [T('cold_fury')]: 1 }))).toThrow();
  });

  it('Blood for Blood: Reckless Swing has −1 cooldown and +1 damage a rank', () => {
    const talents = { ...BLOODRAGE, [T('blood_for_blood')]: 3 };
    const { state, heroes } = party(1, reaver('Rav', talents));
    const rav = heroes[0] as AiActor;
    expect(resolveAbility(state, rav, def('reckless_swing'))).toMatchObject({ cooldown: 3, strikeDamageAdd: 3 });
    expect(resolveAbility(state, rav, def('berserk')).cooldown).toBe(25);
  });

  it('Scarred Hide and Savagery: +1 armor and +3 accuracy', () => {
    const base = party(1, reaver('Rav'));
    const talents = { ...BLOODRAGE, [T('scarred_hide')]: 1, [T('savagery')]: 3 };
    const built = party(1, reaver('Rav', talents));
    const [b, r] = [base.heroes[0] as AiActor, built.heroes[0] as AiActor];
    expect(statValue(built.state, r, 'armor') - statValue(base.state, b, 'armor')).toBe(1);
    expect(statValue(built.state, r, 'accuracy') - statValue(base.state, b, 'accuracy')).toBe(3);
  });

  it('a wounded Reaver at half HP with a foe adjacent casts Berserk through the AI', () => {
    const { state, heroes } = party(1, reaver('Rav', BLOODRAGE));
    const rav = heroes[0] as AiActor;
    tough(foe(state, 2));
    perceiveParty(state);
    hurt(state, rav, 40);
    expect(can(state, rav)).toContain(A('berserk'));
  });
});
