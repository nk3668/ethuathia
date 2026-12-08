/**
 * The `ability` content kind (ETH-037): the schema accepts well-formed defs, and the shape rules
 * (`abilityProblems`) and caps reject every invalid combination the spec lists. Defs here are
 * plain objects that are never registered.
 */
import { describe, expect, it } from 'vitest';
import { ABILITY_KIND, abilityProblems, MAX_ABILITY_COOLDOWN, MAX_ABILITY_MP, MAX_ABILITY_RADIUS, MAX_ABILITY_RANGE } from '../../src/content';
import type { AbilityDef } from '../../src/content';

const base = { name: 'Test', description: 'Test.', hint: 'Test.', tags: [] as string[] };

const MEND: AbilityDef = {
  ...base,
  id: 'ability.t_mend',
  abilityTags: ['heal'],
  target: 'ally',
  range: 4,
  cooldown: 5,
  mp: 2,
  effects: [{ effect: { kind: 'heal', amount: 6, to: 'other' }, scale: { from: 'level', per: 2 } }],
  useWhen: [[{ kind: 'hpBelow', percent: 70 }]],
  prefer: ['lowestHp'],
};
const SHOT: AbilityDef = {
  ...base,
  id: 'ability.t_shot',
  abilityTags: ['damage', 'ranged'],
  target: 'enemy',
  range: 'weapon',
  cooldown: 4,
  strike: { weapon: 'ranged', damage: 2 },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.hobbled', turns: 3, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'foesInSight' }]],
};
const TITHE: AbilityDef = { ...base, id: 'ability.t_tithe', abilityTags: ['heal'], trigger: 'kill', cooldown: 4, effects: [{ effect: { kind: 'heal', amount: 3 } }] };
const BASTION: AbilityDef = {
  ...base,
  id: 'ability.t_bastion',
  abilityTags: ['buff'],
  trigger: 'allyWouldFall',
  radius: 3,
  cooldown: 50,
  intercept: { leaveAt: 1 },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 3, to: 'other' } }],
};

const parses = (d: unknown) => ABILITY_KIND.schema.safeParse(d).success;
const problems = (d: Partial<AbilityDef>) => abilityProblems({ ...MEND, ...d } as AbilityDef);

describe('ability schema', () => {
  it('accepts a heal, a weapon shot and both triggers, with no shape problems', () => {
    for (const d of [MEND, SHOT, TITHE, BASTION]) {
      expect(parses(d), d.id).toBe(true);
      expect(abilityProblems(d), d.id).toEqual([]);
    }
  });

  it('rejects an unknown field, an empty tag list, bad caps and a bad clause', () => {
    expect(parses({ ...MEND, extra: 1 })).toBe(false);
    expect(parses({ ...MEND, abilityTags: [] })).toBe(false);
    expect(parses({ ...MEND, cooldown: -1 })).toBe(false);
    expect(parses({ ...MEND, cooldown: MAX_ABILITY_COOLDOWN + 1 })).toBe(false);
    expect(parses({ ...MEND, mp: MAX_ABILITY_MP + 1 })).toBe(false);
    expect(parses({ ...MEND, range: MAX_ABILITY_RANGE + 1 })).toBe(false);
    expect(parses({ ...MEND, target: 'alliesAround', radius: MAX_ABILITY_RADIUS + 1 })).toBe(false);
    expect(parses({ ...MEND, useWhen: [[]] })).toBe(false);
    expect(parses({ ...MEND, useWhen: [] })).toBe(false);
    expect(parses({ ...MEND, useWhen: [[{ kind: 'hpBelow', percent: 70, atLeast: 0 }]] })).toBe(false);
    expect(parses({ ...MEND, useWhen: [[{ kind: 'hpBelow', percent: 101 }]] })).toBe(false);
    expect(parses({ ...MEND, useWhen: [[{ kind: 'nonsense' }]] })).toBe(false);
    expect(parses({ ...MEND, effects: [{ effect: { kind: 'heal', amount: 1 }, scale: { from: 'level', per: 0 } }] })).toBe(false);
  });

  it('accepts atMost 0 on foe counts (the "no foes" boundary)', () => {
    expect(parses({ ...MEND, useWhen: [[{ kind: 'foesInSight', atMost: 0 }]] })).toBe(true);
    expect(parses({ ...MEND, useWhen: [[{ kind: 'foesNear', within: 2, atMost: 0 }]] })).toBe(true);
  });
});

describe('ability shape rules', () => {
  it('needs a target, useWhen and a range for ally and enemy', () => {
    expect(problems({ target: undefined })).toContainEqual(expect.stringMatching(/needs a target/));
    expect(problems({ useWhen: undefined })).toContainEqual(expect.stringMatching(/needs useWhen/));
    expect(problems({ range: undefined })).toContainEqual(expect.stringMatching(/needs a range/));
  });

  it('allows strike and range "weapon" only on an enemy target, and a ranged strike only with range "weapon"', () => {
    expect(problems({ strike: { weapon: 'melee' } })).toContainEqual(expect.stringMatching(/strike needs an enemy/));
    expect(problems({ range: 'weapon' })).toContainEqual(expect.stringMatching(/range "weapon"/));
    expect(abilityProblems({ ...SHOT, range: 3 })).toContainEqual(expect.stringMatching(/ranged strike needs range "weapon"/));
    expect(abilityProblems({ ...SHOT, strike: { weapon: 'melee' } })).toContainEqual(expect.stringMatching(/range "weapon"/));
  });

  it('allows a radius only on area targets and enemy, and needs one on area targets', () => {
    expect(problems({ radius: 2 })).toContainEqual(expect.stringMatching(/radius is only for/));
    expect(problems({ target: 'alliesAround', range: undefined })).toContainEqual(expect.stringMatching(/needs a radius/));
    expect(problems({ target: 'enemiesAround', range: undefined, radius: 0 })).toContainEqual(expect.stringMatching(/needs a radius/));
    expect(abilityProblems({ ...SHOT, range: 'weapon', radius: 1 })).toEqual([]);
  });

  it('allows notSelf only on ally, and enemy-only preferences only on enemy', () => {
    expect(problems({ target: 'self', range: undefined, notSelf: true })).toContainEqual(expect.stringMatching(/notSelf/));
    expect(problems({ prefer: ['caster'] })).toContainEqual(expect.stringMatching(/preferences are for enemy/));
  });

  it('only lets when "hit" through with a strike', () => {
    const noStrike = { ...MEND, effects: [{ effect: { kind: 'heal', amount: 1, to: 'other' }, when: 'hit' }] } as AbilityDef;
    expect(abilityProblems(noStrike)).toContainEqual(expect.stringMatching(/when hit needs a strike/));
  });

  it('keeps scale.into and spread to effects that have what they change', () => {
    const turns = { ...MEND, effects: [{ effect: { kind: 'heal', amount: 1, to: 'other' }, scale: { from: 'level', per: 1, into: 'turns' } }] } as AbilityDef;
    expect(abilityProblems(turns)).toContainEqual(expect.stringMatching(/turns scaling/));
    const potency = { ...MEND, effects: [{ effect: { kind: 'heal', amount: 1, to: 'other' }, scale: { from: 'level', per: 1, into: 'potency' } }] } as AbilityDef;
    expect(abilityProblems(potency)).toContainEqual(expect.stringMatching(/potency scaling/));
    const ok = { ...MEND, effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 2, to: 'other' }, scale: { from: 'level', per: 1, into: 'turns' } }] } as AbilityDef;
    expect(abilityProblems(ok)).toEqual([]);
    const noAmount = { ...MEND, effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 2, to: 'other' }, scale: { from: 'level', per: 1 } }] } as AbilityDef;
    expect(abilityProblems(noAmount)).toContainEqual(expect.stringMatching(/no amount to scale/));
    const spread = { ...MEND, effects: [{ effect: { kind: 'pushBack', tiles: 1, to: 'other' }, spread: 1 }] } as AbilityDef;
    expect(abilityProblems(spread)).toContainEqual(expect.stringMatching(/no amount to vary/));
  });

  it('holds a triggered ability to its own shape', () => {
    for (const field of [{ target: 'self' }, { range: 2 }, { useWhen: [[{ kind: 'foesInSight' }]] }, { prefer: ['lowestHp'] }, { strike: { weapon: 'melee' } }] as const) {
      expect(abilityProblems({ ...TITHE, ...field } as AbilityDef), JSON.stringify(field)).toContainEqual(expect.stringMatching(/triggered ability has no/));
    }
    expect(abilityProblems({ ...TITHE, effects: [] })).toContainEqual(expect.stringMatching(/at least one effect/));
    expect(abilityProblems({ ...TITHE, radius: 2 })).toContainEqual(expect.stringMatching(/only allyWouldFall has a radius/));
    expect(abilityProblems({ ...TITHE, intercept: { leaveAt: 1 } })).toContainEqual(expect.stringMatching(/intercept is only/));
    expect(abilityProblems({ ...BASTION, radius: undefined })).toContainEqual(expect.stringMatching(/needs a radius/));
    expect(abilityProblems({ ...BASTION, intercept: undefined })).toContainEqual(expect.stringMatching(/needs intercept/));
    expect(abilityProblems({ ...MEND, intercept: { leaveAt: 1 } })).toContainEqual(expect.stringMatching(/intercept is only/));
  });
});
