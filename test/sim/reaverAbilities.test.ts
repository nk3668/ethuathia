/**
 * ETH-202: the Reaver's eleven talent abilities. One test per ability: its use-when holds (and each clause that
 * fails keeps it from being cast), the cast resolves with the numbers in its text, and the cooldown is set.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../../src/content';
import type { AbilityDef } from '../../src/content';
import { applyStatus, checkInvariants, perceiveParty, statValue } from '../../src/sim';
import type { AiActor, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { resolveAbility, strikeModifiers } from '../../src/sim/abilities/state';
import { runEffect } from '../../src/sim/stats/effects';
import { attributeValue } from '../../src/sim/stats/attributes';
import { A, buddy, can, clearStatuses, foe, hasStatus, hurt, party, quiet, reaver, setHpPercent, stacksOf, tough, turnsOf } from '../setup/reaverFixtures';

const def = (name: string): AbilityDef => ABILITIES.get(A(name));
const lost = (e: AiActor, before: number) => before - e.actor.hp;
/** Casts `name` and returns the events it made. */
function cast(state: Parameters<typeof runCast>[0], hero: AiActor, name: string, target?: AiActor): SimEvent[] {
  const out: SimEvent[] = [];
  runCast(state, hero, def(name), target, (e) => out.push({ ...e, turn: 0 } as SimEvent));
  return out;
}
const damagedBy = (out: SimEvent[], who: AiActor, source: string) => out.filter((e) => e.type === 'damaged' && e.actor === who.id && e.source === source);
const struck = (out: SimEvent[]) => out.some((e) => e.type === 'attacked');

describe('Carnage abilities', () => {
  it('Rend: an adjacent foe that is not Bleeding; Bleeding for 5 turns on a hit, cooldown 8', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('rend')]));
    const [rav] = heroes as [AiActor];
    expect(can(state, rav)).toEqual([]);
    const rat = tough(foe(state, 2));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([A('rend')]);
    const out = cast(state, rav, 'rend', rat);
    expect(hasStatus(rat, 'status.bleeding')).toBe(struck(out) && rat.actor.hp > 0);
    if (hasStatus(rat, 'status.bleeding')) expect(turnsOf(rat, 'status.bleeding')).toBe(5);
    expect(rav.actor.cooldowns?.[A('rend')]).toBe(8);
    expect(checkInvariants(state)).toEqual([]);
    // A Bleeding foe is not a target; it is after the cooldown ends too, until the bleeding does.
    applyStatus(state, rat, 'status.bleeding', 3, quiet);
    delete rav.actor.cooldowns?.[A('rend')];
    expect(can(state, rav)).toEqual([]);
  });

  it('Cleave: needs the target and one more foe within 1; the splash skips the target and ignores armor', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('cleave')]));
    const [rav] = heroes as [AiActor];
    const a = tough(foe(state, 2, 1));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([]);
    const far = tough(foe(state, 6, 1));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([]);
    const b = tough(foe(state, 3, 1));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([A('cleave')]);
    const before = [a, b, far].map((f) => f.actor.hp);
    const out = cast(state, rav, 'cleave', a);
    const splash = 2 + Math.floor(attributeValue(rav, 'brawn') / 4);
    expect(lost(b, before[1] as number)).toBe(splash);
    expect(damagedBy(out, a, A('cleave'))).toHaveLength(0);
    expect(damagedBy(out, b, A('cleave'))).toHaveLength(1);
    expect(far.actor.hp).toBe(before[2]);
    expect(rav.actor.cooldowns?.[A('cleave')]).toBe(10);
  });

  it('Execute: a foe below 30% HP (not at 30%); the blow has +5 damage; cooldown 12', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('execute')]));
    const [rav] = heroes as [AiActor];
    const rat = foe(state, 2);
    setHpPercent(state, rat, 100);
    perceiveParty(state);
    expect(can(state, rav)).toEqual([]);
    const max = statValue(state, rat, 'hp');
    rat.actor.hp = Math.ceil(max * 0.3);
    expect(can(state, rav)).toEqual([]);
    rat.actor.hp = Math.ceil(max * 0.3) - 1;
    expect(can(state, rav)).toEqual([A('execute')]);
    expect(strikeModifiers(state, rav, def('execute'), resolveAbility(state, rav, def('execute'))).damage).toBe(5);
    cast(state, rav, 'execute', rat);
    expect(rav.actor.cooldowns?.[A('execute')]).toBe(12);
  });

  it('Butcher’s Sweep: 2 or more adjacent foes; each takes 5 + a third of Brawn, ignoring armor, and Bleeds 4 turns', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('butchers_sweep')]));
    const [rav] = heroes as [AiActor];
    const a = tough(foe(state, 2, 1));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([]);
    const b = tough(foe(state, 2, 2));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([A('butchers_sweep')]);
    const before = [a.actor.hp, b.actor.hp];
    cast(state, rav, 'butchers_sweep');
    const each = 5 + Math.floor(attributeValue(rav, 'brawn') / 3);
    expect([lost(a, before[0] as number), lost(b, before[1] as number)]).toEqual([each, each]);
    expect([turnsOf(a, 'status.bleeding'), turnsOf(b, 'status.bleeding')]).toEqual([4, 4]);
    expect(rav.actor.cooldowns?.[A('butchers_sweep')]).toBe(35);
  });
});

describe('Bloodrage abilities', () => {
  it('Reckless Swing: an adjacent foe; the blow has −2 accuracy and +4 damage; cooldown 6', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('reckless_swing')]));
    const [rav] = heroes as [AiActor];
    expect(can(state, rav)).toEqual([]);
    const rat = tough(foe(state, 2));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([A('reckless_swing')]);
    expect(strikeModifiers(state, rav, def('reckless_swing'), resolveAbility(state, rav, def('reckless_swing')))).toEqual({ accuracy: -2, damage: 4 });
    cast(state, rav, 'reckless_swing', rat);
    expect(rav.actor.cooldowns?.[A('reckless_swing')]).toBe(6);
  });

  it('Berserk: 2 adjacent foes, or below 50% HP with one adjacent, and not Emboldened; Hasted and Emboldened 4 turns, cooldown 25', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('berserk')]));
    const [rav] = heroes as [AiActor];
    tough(foe(state, 2, 1));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([]);
    hurt(state, rav, 60);
    expect(can(state, rav)).toEqual([]);
    hurt(state, rav, 40);
    expect(can(state, rav)).toEqual([A('berserk')]);
    applyStatus(state, rav, 'status.emboldened', 3, quiet);
    expect(can(state, rav)).toEqual([]);
    clearStatuses(rav);
    rav.actor.hp = statValue(state, rav, 'hp');
    expect(can(state, rav)).toEqual([]);
    tough(foe(state, 2, 2));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([A('berserk')]);
    cast(state, rav, 'berserk');
    expect([turnsOf(rav, 'status.hasted'), turnsOf(rav, 'status.emboldened')]).toEqual([4, 4]);
    expect(rav.actor.cooldowns?.[A('berserk')]).toBe(25);
  });

  it('Undying Rage: a lethal blow leaves 1 HP and Berserk for 4 turns, once on each floor, even while Stunned', () => {
    const { state, heroes } = party(4, reaver('Rav', undefined, [A('undying_rage')]));
    const [rav] = heroes as [AiActor];
    applyStatus(state, rav, 'status.stunned', 3, quiet);
    const out: SimEvent[] = [];
    const lethal = () => runEffect({ state, emit: (e) => out.push({ ...e, turn: 0 } as SimEvent), self: rav.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 999 });
    lethal();
    expect(rav.actor.hp).toBe(1);
    expect(out.filter((e) => e.type === 'abilityTriggered').map((e) => (e.type === 'abilityTriggered' ? e.ability : ''))).toEqual([A('undying_rage')]);
    expect([turnsOf(rav, 'status.hasted'), turnsOf(rav, 'status.emboldened')]).toEqual([4, 4]);
    // The cooldown is 1: ready again after a turn, but the floor's one use is spent.
    delete rav.actor.cooldowns?.[A('undying_rage')];
    lethal();
    expect(rav.actor.hp).toBeLessThanOrEqual(0);
  });
});

describe('Dread abilities', () => {
  it('Menace: a foe in sight within 4 that is not Weakened; Weakened 5 turns, cooldown 10', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('menace')]));
    const [rav] = heroes as [AiActor];
    const far = foe(state, 8);
    perceiveParty(state);
    expect(can(state, rav)).toEqual([]);
    const rat = foe(state, 5);
    perceiveParty(state);
    expect(can(state, rav)).toEqual([A('menace')]);
    cast(state, rav, 'menace', rat);
    expect(turnsOf(rat, 'status.weakened')).toBe(5);
    expect(rav.actor.cooldowns?.[A('menace')]).toBe(10);
    delete rav.actor.cooldowns?.[A('menace')];
    expect(can(state, rav)).toEqual([]);
    // The far foe is still out of range; a Weakened near one leaves nothing to cast at.
    expect(hasStatus(far, 'status.weakened')).toBe(false);
  });

  it('Bellow: 2 or more foes within 2 that can be Feared; Feared 3 turns each, cooldown 20', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('bellow')]));
    const [rav] = heroes as [AiActor];
    const a = tough(foe(state, 2, 1));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([]);
    const outside = foe(state, 4, 1);
    perceiveParty(state);
    expect(can(state, rav)).toEqual([]);
    const b = tough(foe(state, 3, 2));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([A('bellow')]);
    applyStatus(state, a, 'status.resolved', 6, quiet);
    applyStatus(state, b, 'status.resolved', 6, quiet);
    expect(can(state, rav)).toEqual([]);
    clearStatuses(a);
    clearStatuses(b);
    cast(state, rav, 'bellow');
    expect([turnsOf(a, 'status.feared'), turnsOf(b, 'status.feared')]).toEqual([3, 3]);
    expect(hasStatus(outside, 'status.feared')).toBe(false);
    expect(rav.actor.cooldowns?.[A('bellow')]).toBe(20);
  });

  it('Cowing Blow: an adjacent foe hitting an ally that can be Feared; Feared 2 turns on a hit, cooldown 12', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('cowing_blow')]), buddy());
    const [rav, bram] = heroes as [AiActor, AiActor];
    const alone = tough(foe(state, 2, 1));
    perceiveParty(state);
    // Adjacent to Rav only: it is not hitting an ally (Bram is at 1,2, which is adjacent to 2,1 too, so move him).
    bram.pos = { x: 1, y: 4 };
    perceiveParty(state);
    expect(can(state, rav)).toEqual([]);
    bram.pos = { x: 1, y: 2 };
    perceiveParty(state);
    expect(can(state, rav)).toEqual([A('cowing_blow')]);
    applyStatus(state, alone, 'status.resolved', 6, quiet);
    expect(can(state, rav)).toEqual([]);
    clearStatuses(alone);
    const out = cast(state, rav, 'cowing_blow', alone);
    expect(hasStatus(alone, 'status.feared')).toBe(struck(out) && alone.actor.hp > 0);
    if (hasStatus(alone, 'status.feared')) expect(turnsOf(alone, 'status.feared')).toBe(2);
    expect(rav.actor.cooldowns?.[A('cowing_blow')]).toBe(12);
  });

  it('Harbinger: 3 or more foes within 3; Feared 4 and Weakened 6 turns each, cooldown 50', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('harbinger')]));
    const [rav] = heroes as [AiActor];
    const foes = [tough(foe(state, 2, 1)), tough(foe(state, 3, 1))];
    perceiveParty(state);
    expect(can(state, rav)).toEqual([]);
    foes.push(tough(foe(state, 4, 1)));
    perceiveParty(state);
    expect(can(state, rav)).toEqual([A('harbinger')]);
    cast(state, rav, 'harbinger');
    for (const f of foes) expect([turnsOf(f, 'status.feared'), turnsOf(f, 'status.weakened')]).toEqual([4, 6]);
    expect(rav.actor.cooldowns?.[A('harbinger')]).toBe(50);
    expect(stacksOf(foes[0] as AiActor, 'status.feared')).toBe(1);
    expect(checkInvariants(state)).toEqual([]);
  });
});
