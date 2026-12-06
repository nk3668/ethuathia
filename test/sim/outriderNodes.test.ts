/**
 * ETH-201: Outrider node numbers, the stat hooks (Long Draw, Trailwise) and the engine additions the trees need.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, ABILITY_OUTRIDER_HAMSTRING, ABILITY_OUTRIDER_PINNING_SHOT, effectSchema, TALENTS, talentSchema, talentBuildProblems } from '../../src/content';
import { applyStatus, checkInvariants, equippedIn, perceiveParty, RULE_ACTIONS, STAT_INFO, statValue, TRIGGERS } from '../../src/sim';
import type { AiActor, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { resolveAbility } from '../../src/sim/abilities/state';
import { conditionalFor } from '../../src/sim/combat/conditional';
import { shotRange } from '../../src/sim/combat/shoot';
import { BACK, FRONT, MARKSMAN_BASE, PATHFINDER_BASE, SKIRMISHER_BASE, rider, party, foe, tough, hasStatus, turnsOf, quiet } from '../setup/outriderFixtures';

describe('node numbers', () => {
  const MARKSMAN_ROW2 = { ...MARKSMAN_BASE, 'talent.outrider_dead_aim': 1, 'talent.outrider_barbed_pins': 2, 'talent.outrider_long_draw': 2 };

  it('Dead Aim: +1 damage per rank, and the -2 cooldown only at rank 3', () => {
    const cooldownAt = (rank: number) => {
      const { state, heroes } = party(1, rider('Rid', BACK, { ...MARKSMAN_ROW2, 'talent.outrider_dead_aim': rank }));
      const res = resolveAbility(state, heroes[0] as AiActor, ABILITIES.get('ability.aimed_shot'));
      return { cooldown: res.cooldown, damage: res.strikeDamageAdd };
    };
    expect(cooldownAt(1)).toEqual({ cooldown: 6, damage: 1 });
    expect(cooldownAt(2)).toEqual({ cooldown: 6, damage: 2 });
    expect(cooldownAt(3)).toEqual({ cooldown: 4, damage: 3 });
  });

  it('Overdraw and Quick Release exclude each other, and move Aimed Shot as written', () => {
    const base = { ...MARKSMAN_ROW2, 'talent.outrider_mark_prey': 1, 'talent.outrider_sharpened_focus': 3 };
    const over = { ...base, 'talent.outrider_overdraw': 1 };
    const quick = { ...base, 'talent.outrider_quick_release': 1 };
    expect(talentBuildProblems('class.outrider', over)).toEqual([]);
    expect(talentBuildProblems('class.outrider', { ...over, 'talent.outrider_quick_release': 1 }).join(' ')).not.toBe('');
    const res = (talents: Record<string, number>) => {
      const { state, heroes } = party(1, rider('Rid', BACK, talents));
      return resolveAbility(state, heroes[0] as AiActor, ABILITIES.get('ability.aimed_shot'));
    };
    expect(res(over)).toMatchObject({ cooldown: 9, strikeDamageAdd: 4 });
    expect(res(quick)).toMatchObject({ cooldown: 3, strikeDamageAdd: 1 });
  });

  it('Pinning Volley: -3 cooldown per rank, and rank 2 roots the neighbors of the target', () => {
    const build = (rank: number) => ({ ...MARKSMAN_ROW2, 'talent.outrider_mark_prey': 1, 'talent.outrider_sharpened_focus': 3, 'talent.outrider_quick_release': 1, 'talent.outrider_pinning_volley': rank });
    const a1 = party(3, rider('Rid', BACK, build(1)));
    const r1 = resolveAbility(a1.state, a1.heroes[0] as AiActor, ABILITY_OUTRIDER_PINNING_SHOT);
    expect(r1).toMatchObject({ cooldown: 7, radius: 0 });
    const a2 = party(3, rider('Rid', BACK, build(2)));
    const rid = a2.heroes[0] as AiActor;
    expect(resolveAbility(a2.state, rid, ABILITY_OUTRIDER_PINNING_SHOT)).toMatchObject({ cooldown: 4, radius: 1 });
    const main = tough(foe(a2.state, 6, 1));
    const next = tough(foe(a2.state, 7, 1));
    const events: SimEvent[] = [];
    runCast(a2.state, rid, ABILITY_OUTRIDER_PINNING_SHOT, main, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    if (events.some((e) => e.type === 'attacked')) {
      expect(hasStatus(main, 'status.rooted')).toBe(true);
      expect(hasStatus(next, 'status.rooted')).toBe(true);
      expect(turnsOf(main, 'status.rooted')).toBe(5);
    }
  });

  it('Sharpened Focus, Knife Work and Opportunist add their damage only under their condition, for plain blows and listed abilities', () => {
    const marks = { ...MARKSMAN_BASE, 'talent.outrider_dead_aim': 1, 'talent.outrider_barbed_pins': 2, 'talent.outrider_long_draw': 2, 'talent.outrider_mark_prey': 1, 'talent.outrider_sharpened_focus': 3 };
    const m = party(1, rider('Rid', BACK, marks));
    const rid = m.heroes[0] as AiActor;
    const rat = foe(m.state, 6);
    const dmg = (ability?: string) => conditionalFor(m.state, rid, rat, 'damage', ability).add;
    expect(dmg()).toBe(0);
    applyStatus(m.state, rat, 'status.exposed', 5, quiet);
    expect(dmg()).toBe(3);
    expect(dmg('ability.aimed_shot')).toBe(3);
    expect(dmg('ability.outrider_pinning_shot')).toBe(3);
    expect(dmg('ability.mend')).toBe(0);

    const skirm = { ...SKIRMISHER_BASE, 'talent.outrider_low_blow': 1, 'talent.outrider_wiry': 5, 'talent.outrider_opportunist': 1 };
    const s = party(1, rider('Rid', FRONT, skirm));
    const sr = s.heroes[0] as AiActor;
    const srat = foe(s.state, 2);
    expect(equippedIn(sr, 'mainHand')?.def).toBe('item.skinning_knife');
    expect(conditionalFor(s.state, sr, srat, 'damage').add).toBe(3);
    applyStatus(s.state, srat, 'status.chilled', 5, quiet);
    expect(conditionalFor(s.state, sr, srat, 'damage').add).toBe(5);
    expect(conditionalFor(s.state, sr, srat, 'damage', ABILITY_OUTRIDER_HAMSTRING.id).add).toBe(5);
    // Knife Work needs a blade: with the bow in hand it is gone.
    const bow = party(1, rider('Rid', BACK, skirm));
    const brat = foe(bow.state, 6);
    expect(conditionalFor(bow.state, bow.heroes[0] as AiActor, brat, 'damage').add).toBe(0);
  });

  it('Field Bandage upgrades: Field Medic, Long Reach, Quick Hands and Thick Bandage', () => {
    const fieldBandage = (talents: Record<string, number>) => {
      const { state, heroes } = party(1, rider('Rid', FRONT, talents));
      return resolveAbility(state, heroes[0] as AiActor, ABILITIES.get('ability.field_bandage'));
    };
    expect(fieldBandage(SKIRMISHER_BASE)).toMatchObject({ range: 3, effectAmountAdd: 4, cooldown: 20 });
    const pathfinder = { ...PATHFINDER_BASE, 'talent.outrider_flare': 1, 'talent.outrider_trail_hardened': 3 };
    expect(fieldBandage({ ...pathfinder, 'talent.outrider_quick_hands': 1 })).toMatchObject({ cooldown: 12, effectAmountAdd: 0 });
    expect(fieldBandage({ ...pathfinder, 'talent.outrider_thick_bandage': 1 })).toMatchObject({ cooldown: 20, effectAmountAdd: 4 });
  });

  it('plain stat nodes: Steady Hands, Hunter’s Stamina, Light Step, Far Sight, Hardy Traveler', () => {
    const plain = party(1, rider('Rid', FRONT));
    const grown = party(1, rider('Rid', FRONT, { ...PATHFINDER_BASE }));
    const [p, g] = [plain.heroes[0] as AiActor, grown.heroes[0] as AiActor];
    expect(statValue(grown.state, g, 'evasion') - statValue(plain.state, p, 'evasion')).toBe(3);
    expect(statValue(grown.state, g, 'sight') - statValue(plain.state, p, 'sight')).toBe(2);
    expect(statValue(grown.state, g, 'hp') - statValue(plain.state, p, 'hp')).toBe(10);
    const marks = party(1, rider('Rid', FRONT, MARKSMAN_BASE));
    const m = marks.heroes[0] as AiActor;
    expect(statValue(marks.state, m, 'accuracy') - statValue(plain.state, p, 'accuracy')).toBe(3);
    expect(statValue(marks.state, m, 'hp') - statValue(plain.state, p, 'hp')).toBe(9);
    expect(checkInvariants(marks.state)).toEqual([]);
  });
});

describe('stat hooks', () => {
  it('Long Draw adds range to the wielded bow, and to nothing else', () => {
    const base = party(1, rider('Rid', BACK));
    const drawn = party(1, rider('Rid', BACK, { ...MARKSMAN_BASE, 'talent.outrider_long_draw': 2, 'talent.outrider_dead_aim': 1, 'talent.outrider_barbed_pins': 2 }));
    const knife = party(1, rider('Rid', FRONT, { ...MARKSMAN_BASE, 'talent.outrider_long_draw': 2, 'talent.outrider_dead_aim': 1, 'talent.outrider_barbed_pins': 2 }));
    const before = shotRange(base.state, base.heroes[0] as AiActor);
    expect(before).toBe(6);
    expect(shotRange(drawn.state, drawn.heroes[0] as AiActor)).toBe(8);
    expect(shotRange(knife.state, knife.heroes[0] as AiActor)).toBe(0);
    // Aimed Shot and Pinning Shot read it too.
    expect(resolveAbility(drawn.state, drawn.heroes[0] as AiActor, ABILITIES.get('ability.aimed_shot')).range).toBe(8);
    expect(resolveAbility(drawn.state, drawn.heroes[0] as AiActor, ABILITY_OUTRIDER_PINNING_SHOT).range).toBe(8);
  });

  it('Trailwise adds 10% speed per rank only while no foe is in sight', () => {
    for (const rank of [1, 2, 3]) {
      const { state, heroes } = party(1, rider('Rid', BACK, { ...PATHFINDER_BASE, 'talent.outrider_trailwise': rank }));
      const rid = heroes[0] as AiActor;
      const plain = statValue(state, rid, 'speed');
      expect(plain).toBeCloseTo(100 * (1 + 0.1 * rank), 5);
      const rat = foe(state, 6);
      perceiveParty(state);
      expect(statValue(state, rid, 'speed')).toBe(100);
      // Gone from sight (dead): the speed comes back.
      rat.actor.hp = 0;
      expect(statValue(state, rid, 'speed')).toBeCloseTo(100 * (1 + 0.1 * rank), 5);
    }
    const none = party(1, rider('Rid', BACK));
    expect(statValue(none.state, none.heroes[0] as AiActor, 'speed')).toBe(100);
  });
});
describe('engine additions', () => {
  it('act.scout_ahead takes an optional factor from 1 to 6 and rejects the rest', () => {
    const action = RULE_ACTIONS.get('act.scout_ahead');
    expect(action.describe(undefined)).toBe('keep exploring ahead of the party');
    expect(action.describe({ factor: 4 })).toContain('4 times');
    expect(action.describe({ factor: 9 })).toContain('"factor" must be');
    expect(action.describe({ speed: 1 })).toContain('Unknown parameter');
  });

  it('a talent grant may name a cooldown per rank, and the schema rejects an empty list', () => {
    const grant = TALENTS.get('talent.outrider_dead_aim').grants[0];
    expect(grant).toMatchObject({ kind: 'abilityMod', cooldownByRank: [0, 0, -2] });
    const bad = { ...TALENTS.get('talent.outrider_dead_aim'), grants: [{ kind: 'abilityMod', abilities: ['ability.aimed_shot'], cooldownByRank: [] }] };
    expect(talentSchema.safeParse(bad).success).toBe(false);
    expect(talentSchema.safeParse(TALENTS.get('talent.outrider_dead_aim')).success).toBe(true);
  });

  it('revealStairs is an effect kind with a trigger kind to fire it, and the range stat has Codex words', () => {
    expect(effectSchema.safeParse({ kind: 'revealStairs' }).success).toBe(true);
    expect(effectSchema.safeParse({ kind: 'revealStairs', extra: 1 }).success).toBe(false);
    expect(TRIGGERS.has('trigger.floor_entered')).toBe(true);
    expect(STAT_INFO.range.label).toBe('Shot range');
  });
});
