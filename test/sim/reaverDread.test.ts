/**
 * ETH-202: the Dread nodes and the Dreadbringer role. Withering Glare and Hollowed change what Menace applies,
 * Carrying Voice and Lingering Dread change Bellow and Cowing Blow, Rout and Prey on Fear are conditional, and the
 * Dreadbringer frightens before it charges.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, describeConditional, TALENTS } from '../../src/content';
import type { ConditionalModifier } from '../../src/content';
import { applyStatus, checkInvariants, chooseRule, perceiveParty, statValue } from '../../src/sim';
import type { AiActor } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { resolveAbility } from '../../src/sim/abilities/state';
import { conditionalFor } from '../../src/sim/combat/conditional';
import { A, T, foe, hasStatus, party, quiet, reaver, tough, turnsOf } from '../setup/reaverFixtures';

/** Rows 1 and 2 of Dread (12 points) and the first four of row 3, so rows 3 and 4 are open. */
const DREAD = {
  [T('menace')]: 1, [T('heavy_arm')]: 3, [T('hard_eyes')]: 3,
  [T('bellow')]: 1, [T('withering_glare')]: 2, [T('carrying_voice')]: 2,
  [T('cowing_blow')]: 1, [T('thick_neck')]: 5,
};
/** A foe with plenty of damage and accuracy to lose, so a debuff is never clamped at 0. */
const brawny = (e: AiActor): AiActor => {
  if (e.stats !== undefined) {
    e.stats.base.damage = (e.stats.base.damage ?? 0) + 10;
    e.stats.base.accuracy = (e.stats.base.accuracy ?? 0) + 10;
  }
  return e;
};
const def = (name: string) => ABILITIES.get(A(name));
const scene = (talents: Record<string, number>, seed = 1) => {
  const { state, heroes } = party(seed, reaver('Rav', talents));
  return { state, rav: heroes[0] as AiActor };
};
const weakenedBy = (state: ReturnType<typeof scene>['state'], rat: AiActor) => {
  const potency = rat.stats?.statuses.find((s) => s.status === 'status.weakened')?.potency ?? 0;
  return { potency, damage: statValue(state, rat, 'damage') };
};

describe('Dread nodes', () => {
  it('Heavy Arm, Hard Eyes and Thick Neck multiply by rank', () => {
    const base = scene({});
    const built = scene(DREAD);
    const diff = (stat: 'damage' | 'statusResist' | 'hp') => statValue(built.state, built.rav, stat) - statValue(base.state, base.rav, stat);
    expect([diff('damage'), diff('statusResist'), diff('hp')]).toEqual([3, 15, 15]);
  });

  it('Withering Glare makes Menace’s Weakened take off 3, then 4 damage; only Weakened gets it', () => {
    const damageAt = (rank: number) => {
      const { state, rav } = scene(rank === 0 ? { ...DREAD, [T('withering_glare')]: 1 } : { ...DREAD, [T('withering_glare')]: rank });
      const rat = brawny(foe(state, 4));
      const before = statValue(state, rat, 'damage');
      runCast(state, rav, def('menace'), rat, quiet);
      return before - statValue(state, rat, 'damage');
    };
    expect([damageAt(0), damageAt(2)]).toEqual([3, 4]);
    const plain = scene({ [T('menace')]: 1 });
    const rat = brawny(foe(plain.state, 4));
    const before = statValue(plain.state, rat, 'damage');
    runCast(plain.state, plain.rav, def('menace'), rat, quiet);
    expect(before - statValue(plain.state, rat, 'damage')).toBe(2);
    expect(weakenedBy(plain.state, rat).potency).toBe(1);
  });

  it('Hollowed adds Shaken (−1 accuracy, 5 turns) to Menace; Rout is the other pick and excludes it', () => {
    const { state, rav } = scene({ ...DREAD, [T('hollowed')]: 1 });
    const rat = brawny(foe(state, 4));
    const acc = statValue(state, rat, 'accuracy');
    runCast(state, rav, def('menace'), rat, quiet);
    expect([turnsOf(rat, 'status.weakened'), turnsOf(rat, 'status.shaken')]).toEqual([5, 5]);
    expect(acc - statValue(state, rat, 'accuracy')).toBe(1);
    expect(() => scene({ ...DREAD, [T('hollowed')]: 1, [T('rout')]: 1 })).toThrow();
    const without = scene({ ...DREAD, [T('rout')]: 1 });
    const other = foe(without.state, 4);
    runCast(without.state, without.rav, def('menace'), other, quiet);
    expect(hasStatus(other, 'status.shaken')).toBe(false);
  });

  it('Carrying Voice: Bellow has −3 cooldown a rank and reaches 3 tiles at rank 2', () => {
    const at = (rank: number) => {
      const { state, rav } = scene({ ...DREAD, [T('carrying_voice')]: rank });
      const { cooldown, radius } = resolveAbility(state, rav, def('bellow'));
      return { cooldown, radius };
    };
    expect(at(1)).toEqual({ cooldown: 17, radius: 2 });
    expect(at(2)).toEqual({ cooldown: 14, radius: 3 });
    const { state, rav } = scene({ ...DREAD, [T('carrying_voice')]: 2 });
    const a = tough(foe(state, 2, 1));
    const b = tough(foe(state, 4, 1));
    perceiveParty(state);
    runCast(state, rav, def('bellow'), undefined, quiet);
    expect([hasStatus(a, 'status.feared'), hasStatus(b, 'status.feared')]).toEqual([true, true]);
  });

  it('Lingering Dread lengthens only the Feared of Bellow and Cowing Blow, not Harbinger', () => {
    const talents = { ...DREAD, [T('lingering_dread')]: 3 };
    const { state, rav } = scene(talents);
    expect(resolveAbility(state, rav, def('bellow')).effectTurnsAdd).toBe(3);
    expect(resolveAbility(state, rav, def('cowing_blow')).effectTurnsAdd).toBe(3);
    expect(resolveAbility(state, rav, def('harbinger')).effectTurnsAdd).toBe(0);
    const a = tough(foe(state, 2, 1));
    const b = tough(foe(state, 3, 1));
    perceiveParty(state);
    runCast(state, rav, def('bellow'), undefined, quiet);
    expect([turnsOf(a, 'status.feared'), turnsOf(b, 'status.feared')]).toEqual([6, 6]);
  });

  it('Rout adds +2 against Feared foes and Prey on Fear +1 accuracy a rank against Feared or Weakened, for blows and abilities', () => {
    const { state, rav } = scene({ ...DREAD, [T('rout')]: 1, [T('lingering_dread')]: 3, [T('prey_on_fear')]: 2 });
    const rat = foe(state, 2);
    const get = (stat: 'damage' | 'accuracy', ability?: string) => conditionalFor(state, rav, rat, stat, ability).add;
    expect([get('damage'), get('accuracy')]).toEqual([0, 0]);
    applyStatus(state, rat, 'status.weakened', 5, quiet);
    expect([get('damage'), get('accuracy'), get('accuracy', A('rend')), get('accuracy', A('cowing_blow'))]).toEqual([0, 2, 2, 2]);
    applyStatus(state, rat, 'status.feared', 5, quiet);
    expect([get('damage'), get('damage', A('cleave')), get('damage', A('cowing_blow')), get('accuracy')]).toEqual([2, 2, 2, 2]);
    // The area capstones have no hit roll, so no accuracy bonus names them; damage names Butcher's Sweep.
    expect(get('accuracy', A('butchers_sweep'))).toBe(0);
    expect(get('damage', A('butchers_sweep'))).toBe(2);
    expect(get('damage', 'ability.mend')).toBe(0);
  });

  it('describes its conditional bonuses in words', () => {
    const [plain] = TALENTS.get(T('rout')).grants.flatMap((g) => (g.kind === 'bundle' ? (g.bundle.conditional ?? []) : []));
    expect(describeConditional(plain as ConditionalModifier)).toContain('Feared');
  });
});

describe('the Dreadbringer role', () => {
  const play = (talents: Record<string, number>, role = 'tactic.dreadbringer', placeFoe = true) => {
    const { state, heroes } = party(4, reaver('Rav', talents, undefined, { role }));
    const rav = heroes[0] as AiActor;
    if (placeFoe) tough(foe(state, 5, 1));
    perceiveParty(state);
    return { state, rav };
  };
  const castOf = (choice: ReturnType<typeof chooseRule>) => (choice?.request.id === 'cast' ? (choice.request as { ability: string }).ability : null);

  it('frightens first: Menace on the most dangerous foe in range', () => {
    const { state, rav } = play({ [T('menace')]: 1 });
    expect(castOf(chooseRule({ state, actor: rav }))).toBe(A('menace'));
  });

  it('then Bellow when two foes are near, and charges when nothing is ready', () => {
    const two = play({ ...DREAD }, 'tactic.dreadbringer', false);
    tough(foe(two.state, 3, 1));
    tough(foe(two.state, 3, 2));
    perceiveParty(two.state);
    two.rav.actor.cooldowns = { [A('menace')]: 10 };
    expect(castOf(chooseRule({ state: two.state, actor: two.rav }))).toBe(A('bellow'));
    two.rav.actor.cooldowns = { [A('menace')]: 10, [A('bellow')]: 20, [A('cowing_blow')]: 12 };
    const choice = chooseRule({ state: two.state, actor: two.rav });
    expect(castOf(choice)).toBeNull();
    expect(choice).not.toBeNull();
    expect(checkInvariants(two.state)).toEqual([]);
  });

  it('is refused without the Menace talent', () => {
    expect(() => party(4, reaver('Rav', { [T('rend')]: 1 }, undefined, { role: 'tactic.dreadbringer' }))).toThrow();
  });
});
