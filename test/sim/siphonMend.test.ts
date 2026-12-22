/**
 * ETH-356: Siphon Mend targets a foe, yet the AI counts it as a self-heal; its talents grow the
 * heal and ward only; and the chill-only cast keeps 3 MP back.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  TALENT_RUNEWARD_SIPHONING_LINES,
  TALENT_RUNEWARD_THRIFTY_WARDS,
  TALENTS,
  talentSchema,
  TREE_RUNEWARD_SIGILCRAFT,
} from '../../src/content';
import type { AbilityEffect, TalentDef, TalentGrant } from '../../src/content';
import { checkTalentNodes } from '../../src/content/talentChecks';

import { bestByTag, chooseRule, isWounded, moveEntity } from '../../src/sim';
import type { AiActor, RunState } from '../../src/sim';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { scaledEffect } from '../../src/sim/abilities/numbers';
import { resolveAbility } from '../../src/sim/abilities/state';
import { habitYields } from '../../src/sim/combat/habitRules';
import { attributeValue } from '../../src/sim/stats/attributes';
import { statValue } from '../../src/sim/stats/getStat';
import { grantText } from '../../src/ui/codex/renderers/talent';
import { foe, RUNEWARD_CFG, setupRunewardRun } from '../setup/runewardHelpers';

const SIPHON = 'ability.siphon_mend';

/** A Runeward at (2,1) with an empty pack. */
function setup(talents: Record<string, number> = {}): { state: RunState; mira: AiActor } {
  const { state, actors } = setupRunewardRun([RUNEWARD_CFG()], 5);
  const mira = actors[0] as AiActor;
  // Set straight on the adventurer: only the ability numbers are under test, not the row gates.
  if (mira.adventurer !== undefined) mira.adventurer.talents = talents;
  moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
  mira.inventory = { items: [] };
  // A human Runeward has 13 Wits; the spec's numbers are quoted at 12.
  if (mira.stats !== undefined) mira.stats.attributes = { ...mira.stats.attributes, wits: (mira.stats.attributes?.wits ?? 0) - 1 };
  mira.actor.mp = 6;
  return { state, mira };
}

const hurt = (state: RunState, actor: AiActor, share: number): void => {
  actor.actor.hp = Math.max(1, Math.floor(statValue(state, actor, 'hp') * share));
};

describe('Siphon Mend as a self-heal (ETH-356)', () => {
  it('counts as a heal for a hurt Runeward with a foe in reach, aimed at that foe', () => {
    const { state, mira } = setup();
    hurt(state, mira, 0.2);
    const target = foe(state, 'monster.cavern_brute', 4, 1);
    expect(bestByTag({ state, actor: mira }, 'heal')).toMatchObject({ kind: 'ability', def: { id: SIPHON }, target: { id: target.id } });
    expect(isWounded(state, mira)).toBe(false);
  });

  it.each([
    ['no foe is in reach', (mira: AiActor) => mira, 8],
    ['it is on cooldown', (mira: AiActor) => (mira.actor.cooldowns = { [SIPHON]: 3 }), 4],
    ['the MP is short', (mira: AiActor) => (mira.actor.mp = 2), 4],
  ])('is no heal source when %s', (_why, spoil, foeX) => {
    const { state, mira } = setup();
    hurt(state, mira, 0.2);
    foe(state, 'monster.cavern_brute', foeX, 1);
    spoil(mira);
    expect(bestByTag({ state, actor: mira }, 'heal')).toBeNull();
    expect(isWounded(state, mira)).toBe(true);
  });

  it('leaves heal lookups for a foe or an ally, and other tags on the caster, as they were', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG(), RUNEWARD_CFG('Lor')], 5);
    const [mira, lor] = actors as [AiActor, AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    moveEntity(state, lor.id, 'd1', { x: 2, y: 2 });
    hurt(state, mira, 0.2);
    hurt(state, lor, 0.2);
    const near = foe(state, 'monster.cavern_brute', 3, 1);
    const far = foe(state, 'monster.cavern_brute', 4, 3);
    const ctx = { state, actor: mira };
    for (const scope of [near, far]) expect(bestByTag(ctx, 'heal', scope)).toMatchObject({ target: { id: scope.id } });
    expect(bestByTag(ctx, 'heal', lor)).toBeNull();
    expect(candidatesOf(ctx, 'damage', mira).some((c) => c.def.id === SIPHON)).toBe(false);
  });

  it.each([
    ['ready', undefined],
    ['on cooldown', 3],
  ])('makes a Finisher habit yield only when it is %s', (_label, cooldown) => {
    const { state, mira } = setup();
    // Quick to quaff (heal below 60%) at half HP: needing healing without yet running away.
    hurt(state, mira, 0.5);
    mira.ai.tactics = { ...mira.ai.tactics, habits: ['tactic.quick_to_quaff'] } as NonNullable<typeof mira.ai.tactics>;
    const prey = foe(state, 'monster.cavern_brute', 4, 1);
    prey.actor.hp = 1;
    if (cooldown !== undefined) mira.actor.cooldowns = { [SIPHON]: cooldown };
    mira.ai.rules.unshift({ condition: { id: 'cond.finisher_target' }, action: { id: 'act.finish_wounded' }, enabled: true });
    const ctx = { state, actor: mira };
    expect(habitYields(ctx)).toBe(cooldown === undefined);
    const choice = chooseRule(ctx);
    if (cooldown === undefined) {
      expect(choice?.action).not.toBe('act.finish_wounded');
      expect(choice?.request).toMatchObject({ id: 'cast', ability: SIPHON, target: prey.id });
    } else expect(choice?.action).toBe('act.finish_wounded');
  });
});

describe('Siphon Mend chill-only casts (ETH-356)', () => {
  const offered = (share: number, mp: number): boolean => {
    const { state, mira } = setup();
    hurt(state, mira, share);
    mira.actor.mp = mp;
    foe(state, 'monster.cavern_brute', 4, 1);
    return candidatesOf({ state, actor: mira }).some((c) => c.def.id === SIPHON);
  };

  it('needs 3 MP to spare at high HP, and only the cost when hurt', () => {
    expect(offered(1, 6)).toBe(true);
    expect(offered(1, 5)).toBe(false);
    expect(offered(0.5, 3)).toBe(true);
  });
});

describe('Siphon talent numbers (ETH-356)', () => {
  const lines = TALENT_RUNEWARD_SIPHONING_LINES.id;
  const thrifty = TALENT_RUNEWARD_THRIFTY_WARDS.id;

  const amounts = (talents: Record<string, number>, abilityId: string) => {
    const { state, mira } = setup(talents);
    expect(attributeValue(mira, 'wits')).toBe(12);
    const def = ABILITIES.get(abilityId);
    const res = resolveAbility(state, mira, def);
    const byKind: Record<string, number> = {};
    for (const entry of def.effects) {
      const scaled = scaledEffect(state, mira, entry, 0, res);
      if ('amount' in scaled) byKind[scaled.kind] = scaled.amount;
    }
    return { ...byKind, cooldown: res.cooldown };
  };

  it.each([
    ['unranked', {}, 7, 10],
    ['Siphoning Lines maxed', { [lines]: 2 }, 11, 8],
    ['Thrifty Wards maxed', { [thrifty]: 2 }, 11, 8],
    ['both maxed', { [lines]: 2, [thrifty]: 2 }, 15, 6],
  ])('%s: the heal grows and the damage does not', (_label, talents, heal, cooldown) => {
    expect(amounts(talents, SIPHON)).toEqual({ damage: 5, heal, cooldown });
  });

  it('keeps the Thrifty Wards bonus on both wards', () => {
    for (const ward of ['ability.runic_ward', 'ability.interpose_ward']) {
      const plain = amounts({}, ward) as Record<string, number>;
      expect((amounts({ [thrifty]: 2 }, ward) as Record<string, number>).ward).toBe((plain.ward as number) + 4);
    }
  });

  it('limits the bonus on zone sub-effects too', () => {
    const { state, mira } = setup();
    const zone: AbilityEffect = {
      effect: { kind: 'createZone', name: 'Test', radius: 1, turns: 3, affects: 'both', effects: [{ kind: 'heal', amount: 2 }, { kind: 'damage', amount: 2 }] },
    };
    const res = { ...resolveAbility(state, mira, ABILITIES.get(SIPHON)), effectAmountFor: { heal: 3 } };
    expect(scaledEffect(state, mira, zone, 0, res)).toMatchObject({ effects: [{ kind: 'heal', amount: 5 }, { kind: 'damage', amount: 2 }] });
  });

  it('checks amountKinds in the schema and against the ability', () => {
    const def = (grant: Record<string, unknown>): TalentDef => ({
      id: 'talent.test_amount_kinds', name: 'Test Kinds', kind: 'upgrade', description: 'Tests amountKinds validation.', hint: 'Test.',
      tags: [], tree: TREE_RUNEWARD_SIGILCRAFT.id, row: 1, column: 9,
      grants: [{ kind: 'abilityMod', abilities: [SIPHON], ...grant } as TalentGrant],
    });
    const issues = (grant: Record<string, unknown>) => JSON.stringify(talentSchema.safeParse(def(grant)).error?.issues ?? []);
    expect(talentSchema.safeParse(def({ effectAmountAdd: 1, amountKinds: ['heal'] })).success).toBe(true);
    expect(issues({ cooldownAdd: -1, amountKinds: ['heal'] })).toContain('amountKinds needs effectAmountAdd');
    expect(issues({ effectAmountAdd: 1, amountKinds: [] })).toContain('must name at least one effect kind');
    expect(talentSchema.safeParse(def({ effectAmountAdd: 1, amountKinds: ['identify'] })).success).toBe(false);
    expect(checkTalentNodes([def({ effectAmountAdd: 1, amountKinds: ['ward'] })])).toEqual([
      'talent "talent.test_amount_kinds": grants[0].amountKinds names no effect kind "ability.siphon_mend" has',
    ]);
  });

  it('names what grows in the Codex', () => {
    expect(grantText(TALENTS.get(lines).grants[0] as TalentGrant)).toBe('Siphon Mend: Cooldown −1, Heal +2');
    expect(grantText(TALENTS.get(thrifty).grants[0] as TalentGrant)).toBe('Runic Ward, Interpose Ward, Siphon Mend: Cooldown −10%, Ward / Heal +2');
  });
});
