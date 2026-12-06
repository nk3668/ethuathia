/**
 * ETH-202: a `splashOnly` effect never reaches the primary target, so the AI's power ranking and the
 * `statusWouldLand` clause leave the primary out too, exactly as `runCast` does.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../../src/content';
import { applyStatus, perceiveParty } from '../../src/sim';
import type { AiActor } from '../../src/sim';
import { candidatesOf, powerOf } from '../../src/sim/abilities/candidates';
import { resolveAbility } from '../../src/sim/abilities/state';
import { judgeClause } from '../../src/sim/abilities/useWhen';
import { attributeValue } from '../../src/sim/stats/attributes';
import { A, T, foe, party, quiet, reaver, tough } from '../setup/reaverFixtures';

const CLEAVE = ABILITIES.get(A('cleave'));
/** Rend, Cleave and Bite Deep, with the gates open. */
const BITE = {
  [T('rend')]: 1, [T('brute_force')]: 3, [T('serrated_edge')]: 2,
  [T('cleave')]: 1, [T('deep_wounds')]: 3, [T('bloodied_grip')]: 2,
  [T('execute')]: 1, [T('hardened')]: 3, [T('bite_deep')]: 1,
};

describe('splashOnly in the AI', () => {
  it('powerOf counts the splash on the neighbors only, not the target', () => {
    const { state, heroes } = party(3, reaver('Rav', undefined, [A('cleave')]));
    const rav = heroes[0] as AiActor;
    const a = tough(foe(state, 2, 1));
    const b = tough(foe(state, 3, 1));
    perceiveParty(state);
    const res = resolveAbility(state, rav, CLEAVE);
    const ctx = { state, actor: rav };
    const splash = 2 + Math.floor(attributeValue(rav, 'brawn') / 4);
    const withPrimary = powerOf(ctx, CLEAVE, [a, b], 'damage', res, a);
    const noPrimary = powerOf(ctx, CLEAVE, [a, b], 'damage', res);
    expect(noPrimary - withPrimary).toBe(splash);
    // The ranking the AI uses (through candidatesOf) is the primary-aware one.
    const mine = candidatesOf({ state, actor: rav }).find((c) => c.def.id === CLEAVE.id && c.primary?.id === a.id);
    expect(mine?.power).toBe(withPrimary);
  });

  it('statusWouldLand ignores the primary for a splash-only status: Bite Deep’s Bleeding', () => {
    const { state, heroes } = party(3, reaver('Rav', BITE));
    const rav = heroes[0] as AiActor;
    const a = tough(foe(state, 2, 1));
    const b = tough(foe(state, 3, 1));
    perceiveParty(state);
    const res = resolveAbility(state, rav, CLEAVE);
    const ctx = { state, caster: rav, def: CLEAVE, res, affected: [a, b], primary: a };
    const clause = { kind: 'statusWouldLand' } as const;
    // Nothing applies to the primary but the blow itself, so only the neighbor's Bleeding counts.
    expect(judgeClause({ ...ctx, affected: [a] }, clause).ok).toBe(false);
    expect(judgeClause(ctx, clause).ok).toBe(true);
    applyStatus(state, b, 'status.bleeding', 3, quiet);
    // Once the neighbor Bleeds nothing new would land on it, and the primary is not counted.
    expect(judgeClause(ctx, clause).ok).toBe(false);
    // Without a primary the clause would count the target as reached.
    expect(judgeClause({ ...ctx, affected: [a], primary: undefined }, clause).ok).toBe(true);
  });
});
