/**
 * ETH-221: The Runeward (`class.runeward`) — Spellblade mechanics, Carved Stave & Crackling Follow-up
 * conditional coverage on plain blows + Rune Strike, Sunder the Ward lethal-first-foe regression,
 * and Aegis vs Spellblade vs Reaver balance check.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  TALENT_RUNEWARD_CARVED_STAVE,
  TALENT_RUNEWARD_CRACKLING_FOLLOW_UP,
  TALENT_RUNEWARD_RUNE_STRIKE,
} from '../../src/content';
import { applyStatus, checkInvariants, moveEntity, performAction, statValue } from '../../src/sim';
import type { AiActor, SimEventBody } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { applyConditional, conditionalFor } from '../../src/sim/combat/conditional';
import { killActor } from '../../src/sim/combat/death';
import { attributeValue } from '../../src/sim/stats/attributes';
import {
  AEGIS_VOW_BUILD,
  RUNEWARD_CFG,
  SPELLBLADE_SIPHON_BUILD,
  SPELLBLADE_THORNS_BUILD,
  castNow,
  foe,
  getStatus,
  hasStatus,
  landStrike,
  setupRunewardRun,
} from '../setup/runewardHelpers';

describe('Runeward Spellblade mechanics (ETH-221)', () => {
  it('Rune Strike performs a melee strike and applies status.exposed on hit', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 17);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    if (mira.stats !== undefined) mira.stats.base.accuracy = 30;
    const brute = foe(state, 'monster.cavern_brute', 3, 1);
    if (brute.stats !== undefined) brute.stats.base.statusResist = 0;
    const hpBefore = brute.actor.hp;

    const events: SimEventBody[] = [];
    for (let i = 0; i < 10; i++) {
      delete mira.actor.cooldowns?.['ability.rune_strike'];
      mira.actor.mp = 20;
      events.length = 0;
      runCast(state, mira, ABILITIES.get('ability.rune_strike'), brute, (e) => events.push(e));
      if (events.some((e) => e.type === 'attacked')) break;
    }
    expect(events.some((e) => e.type === 'attacked')).toBe(true);
    expect(brute.actor.hp).toBeLessThan(hpBefore);
    expect(hasStatus(brute, 'status.exposed')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Carved Stave applies +damage per rank on both plain blows and Rune Strike when wielding a staff', () => {
    const { state, actors } = setupRunewardRun(
      [
        RUNEWARD_CFG('Mira', {
          [TALENT_RUNEWARD_RUNE_STRIKE.id]: 1,
          [TALENT_RUNEWARD_CARVED_STAVE.id]: 3,
        }),
      ],
      31,
    );
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    if (mira.stats !== undefined) mira.stats.base.accuracy = 30;
    const brute = foe(state, 'monster.cavern_brute', 3, 1);
    brute.actor.hp = 100;

    expect(conditionalFor(state, mira, brute, 'damage')).toMatchObject({
      add: 3,
      parts: [{ source: TALENT_RUNEWARD_CARVED_STAVE.id, op: 'add', value: 3 }],
    });
    expect(conditionalFor(state, mira, brute, 'damage', 'ability.rune_strike')).toMatchObject({
      add: 3,
      parts: [{ source: TALENT_RUNEWARD_CARVED_STAVE.id, op: 'add', value: 3 }],
    });

    const plainEvents: SimEventBody[] = [];
    landStrike(state, mira, { id: 'attack', dir: { x: 1, y: 0 } }, (e) => plainEvents.push(e), plainEvents);
    const plainAttack = plainEvents.find((e) => e.type === 'attacked') as Extract<SimEventBody, { type: 'attacked' }>;
    expect(plainAttack.bonuses).toContainEqual({ source: TALENT_RUNEWARD_CARVED_STAVE.id, stat: 'damage', amount: 3 });

    const strikeEvents: SimEventBody[] = [];
    mira.actor.mp = statValue(state, mira, 'mp');
    runCast(state, mira, ABILITIES.get('ability.rune_strike'), brute, (e) => strikeEvents.push(e));
    const strikeAttack = strikeEvents.find((e) => e.type === 'attacked') as Extract<SimEventBody, { type: 'attacked' }>;
    expect(strikeAttack.bonuses).toContainEqual({ source: TALENT_RUNEWARD_CARVED_STAVE.id, stat: 'damage', amount: 3 });
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Crackling Follow-up applies +damage per rank on both plain blows and Rune Strike against Exposed or Burning foes', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 32);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    if (mira.stats !== undefined) mira.stats.base.accuracy = 30;
    const brute = foe(state, 'monster.cavern_brute', 3, 1);
    brute.actor.hp = 100;

    // Does not apply against an unstatused foe (only Carved Stave applies).
    expect(conditionalFor(state, mira, brute, 'damage').parts.some((p) => p.source === TALENT_RUNEWARD_CRACKLING_FOLLOW_UP.id)).toBe(false);
    expect(conditionalFor(state, mira, brute, 'damage', 'ability.rune_strike').parts.some((p) => p.source === TALENT_RUNEWARD_CRACKLING_FOLLOW_UP.id)).toBe(false);

    // Applies +2 (rank 2) on plain blow against Exposed foe.
    applyStatus(state, brute, 'status.exposed', 4, () => undefined, 1, false);
    const plainEvents: SimEventBody[] = [];
    landStrike(state, mira, { id: 'attack', dir: { x: 1, y: 0 } }, (e) => plainEvents.push(e), plainEvents);
    const plainAttack = plainEvents.find((e) => e.type === 'attacked') as Extract<SimEventBody, { type: 'attacked' }>;
    expect(plainAttack.bonuses).toContainEqual({ source: TALENT_RUNEWARD_CRACKLING_FOLLOW_UP.id, stat: 'damage', amount: 2 });

    // Applies +2 (rank 2) on Rune Strike against Burning foe.
    if (brute.stats !== undefined) brute.stats.statuses = [];
    applyStatus(state, brute, 'status.burning', 4, () => undefined, 1, false);
    const strikeEvents: SimEventBody[] = [];
    mira.actor.mp = statValue(state, mira, 'mp');
    runCast(state, mira, ABILITIES.get('ability.rune_strike'), brute, (e) => strikeEvents.push(e));
    const strikeAttack = strikeEvents.find((e) => e.type === 'attacked') as Extract<SimEventBody, { type: 'attacked' }>;
    expect(strikeAttack.bonuses).toContainEqual({ source: TALENT_RUNEWARD_CRACKLING_FOLLOW_UP.id, stat: 'damage', amount: 2 });
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Arcane Lash deals ranged-2 Wits-scaled damage and applies status.burning', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 18);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const brute = foe(state, 'monster.cavern_brute', 4, 1); // range 2
    if (brute.stats !== undefined) brute.stats.base.statusResist = 0;
    const hpBefore = brute.actor.hp;
    // Base 3 + Ember Etching rank 3 (+3) + floor(Wits * 0.25)
    const expectedDmg = 3 + 3 + Math.floor(attributeValue(mira, 'wits') * 0.25);

    castNow(state, mira, 'ability.arcane_lash', brute);
    expect(hpBefore - brute.actor.hp).toBe(expectedDmg);
    expect(hasStatus(brute, 'status.burning')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Shattering Sweep deals area damage and pushes adjacent foes back 1 tile', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 19);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 5, y: 2 });
    const left = foe(state, 'monster.cavern_brute', 4, 2);
    const right = foe(state, 'monster.cavern_brute', 6, 2);
    const leftHp = left.actor.hp;
    const rightHp = right.actor.hp;
    // Base 3 + Wide Sweep rank 2 (+4) + floor(Wits * 0.3)
    const expectedDmg = 3 + 4 + Math.floor(attributeValue(mira, 'wits') * 0.3);

    castNow(state, mira, 'ability.shattering_sweep');
    expect(leftHp - left.actor.hp).toBe(expectedDmg);
    expect(rightHp - right.actor.hp).toBe(expectedDmg);
    expect(left.pos.x).toBe(3);
    expect(right.pos.x).toBe(7);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Thorns of Chalk (trigger.struck -> status.burning) and Siphoning Edge (trigger.hit -> heal 1)', () => {
    const thornsRun = setupRunewardRun([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 20);
    const [thornsMira] = thornsRun.actors as [AiActor];
    moveEntity(thornsRun.state, thornsMira.id, 'd1', { x: 2, y: 1 });
    const attacker = foe(thornsRun.state, 'monster.cavern_brute', 3, 1);
    if (attacker.stats !== undefined) {
      attacker.stats.base.accuracy = 30;
      attacker.stats.base.statusResist = 0;
    }
    const strikeEvents: SimEventBody[] = [];
    landStrike(thornsRun.state, attacker, { id: 'attack', dir: { x: -1, y: 0 } }, (e) => strikeEvents.push(e), strikeEvents);
    expect(hasStatus(attacker, 'status.burning')).toBe(true);

    const siphonRun = setupRunewardRun([RUNEWARD_CFG('Mira', SPELLBLADE_SIPHON_BUILD)], 21);
    const [siphonMira] = siphonRun.actors as [AiActor];
    moveEntity(siphonRun.state, siphonMira.id, 'd1', { x: 2, y: 1 });
    if (siphonMira.stats !== undefined) siphonMira.stats.base.accuracy = 30;
    siphonMira.actor.hp = 10;
    const dummy = foe(siphonRun.state, 'monster.cavern_brute', 3, 1);
    const hitEvents: SimEventBody[] = [];
    landStrike(siphonRun.state, siphonMira, { id: 'attack', dir: { x: 1, y: 0 } }, (e) => hitEvents.push(e), hitEvents);
    expect(siphonMira.actor.hp).toBe(11);
    expect(hitEvents.some((e) => e.type === 'healed' && e.actor === siphonMira.id && e.amount === 1)).toBe(true);
    expect(dummy.actor.hp).toBeGreaterThan(0);
  });

  it("Spellblade's Tempo cuts Rune Strike and Arcane Lash cooldowns on kill", () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 22);
    const [mira] = actors as [AiActor];
    const rat = foe(state, 'monster.gloam_rat', 3, 1);
    mira.actor.cooldowns = {
      'ability.rune_strike': 6,
      'ability.arcane_lash': 10,
      'ability.runic_ward': 12,
    };
    const events: SimEventBody[] = [];
    killActor(state, rat, (e) => events.push(e), { cause: mira.def, killer: mira });
    expect(mira.actor.cooldowns).toEqual({
      'ability.rune_strike': 2,
      'ability.arcane_lash': 6,
      'ability.runic_ward': 12,
    });
    expect(events.filter((e) => e.type === 'cooldownCut')).toHaveLength(2);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Sunder the Ward deals area damage, applies Exposed and Burning, and weaves a self Ward', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 23);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 4, y: 2 });
    const brute = foe(state, 'monster.cavern_brute', 6, 2); // distance 2
    if (brute.stats !== undefined) brute.stats.base.statusResist = 0;

    const wits = attributeValue(mira, 'wits');
    const expectedDmg = 6 + Math.floor(wits * 0.4);
    const expectedWard = 4 + Math.floor(wits * 0.25);
    const hpBefore = brute.actor.hp;

    castNow(state, mira, 'ability.sunder_the_ward');
    expect(hpBefore - brute.actor.hp).toBe(expectedDmg);
    expect(hasStatus(brute, 'status.exposed')).toBe(true);
    expect(hasStatus(brute, 'status.burning')).toBe(true);
    expect(getStatus(mira, 'status.warded')?.shield).toBe(expectedWard);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Sunder the Ward still grants self Ward when the first affected foe dies from the blast', () => {
    const { state, actors } = setupRunewardRun([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 24);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 4, y: 2 });
    const fragileBrute = foe(state, 'monster.cavern_brute', 5, 2); // distance 1 (first affected foe)
    fragileBrute.actor.hp = 1;
    const expectedWard = 4 + Math.floor(attributeValue(mira, 'wits') * 0.25);

    castNow(state, mira, 'ability.sunder_the_ward');
    expect(fragileBrute.actor.hp).toBe(0);
    expect(state.entities[fragileBrute.id]).toBeUndefined();
    expect(getStatus(mira, 'status.warded')?.shield).toBe(expectedWard);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('Runeward balance check: Aegis vs Spellblade vs Reaver (ETH-221)', () => {
  it('Aegis deals significantly less plain and burst damage than Spellblade (and less plain melee than Reaver), while mitigating much more damage', () => {
    const { state, actors } = setupRunewardRun(
      [
        RUNEWARD_CFG('Aegis', AEGIS_VOW_BUILD),
        RUNEWARD_CFG('Spellblade', SPELLBLADE_THORNS_BUILD),
        { name: 'Reaver', classId: 'class.reaver', raceId: 'race.human' },
      ],
      40,
    );
    const [aegis, spellblade, reaver] = actors as [AiActor, AiActor, AiActor];

    const aegisDummy = foe(state, 'monster.cavern_brute', 10, 1);
    aegisDummy.actor.hp = 200;
    const spellDummy = foe(state, 'monster.cavern_brute', 12, 1);
    spellDummy.actor.hp = 200;

    // Effective melee damage bonus: Aegis (3) < Spellblade with Carved Stave (3 + 3 = 6), and Aegis (3) < Reaver (hatchet +2, Brawn 12).
    const aegisMeleeBonus = applyConditional(statValue(state, aegis, 'damage'), conditionalFor(state, aegis, aegisDummy, 'damage'));
    const spellMeleeBonus = applyConditional(statValue(state, spellblade, 'damage'), conditionalFor(state, spellblade, spellDummy, 'damage'));
    const reaverMeleeBonus = statValue(state, reaver, 'damage');
    expect(aegisMeleeBonus).toBeLessThan(spellMeleeBonus);
    expect(aegisMeleeBonus).toBeLessThan(reaverMeleeBonus);

    // Plain melee swings over 3 hits + burst abilities: Spellblade deals far more damage than Aegis.
    if (aegis.stats !== undefined) aegis.stats.base.accuracy = 30;
    if (spellblade.stats !== undefined) spellblade.stats.base.accuracy = 30;

    moveEntity(state, aegis.id, 'd1', { x: 9, y: 1 });
    for (let i = 0; i < 3; i++) {
      performAction(state, aegis, { id: 'attack', dir: { x: 1, y: 0 } }, () => undefined);
    }
    const aegisDamageDealt = 200 - aegisDummy.actor.hp;

    moveEntity(state, spellblade.id, 'd1', { x: 11, y: 1 });
    spellblade.actor.mp = 40;
    runCast(state, spellblade, ABILITIES.get('ability.sunder_the_ward'), undefined, () => undefined);
    runCast(state, spellblade, ABILITIES.get('ability.rune_strike'), spellDummy, () => undefined);
    runCast(state, spellblade, ABILITIES.get('ability.arcane_lash'), spellDummy, () => undefined);
    const spellDamageDealt = 200 - spellDummy.actor.hp;
    expect(spellDamageDealt).toBeGreaterThan(aegisDamageDealt * 1.8);

    // Defensive mitigation: Aegis activates Runic Ward + Sanctuary Shell + Dampening Rune
    // vs unwarded Spellblade taking 5 landed hits from identical heavy-hitting brutes.
    const defRun = setupRunewardRun([RUNEWARD_CFG('Aegis', AEGIS_VOW_BUILD), RUNEWARD_CFG('Spellblade', SPELLBLADE_THORNS_BUILD)], 50);
    const [aegisDef, spellDef] = defRun.actors as [AiActor, AiActor];
    for (const hero of [aegisDef, spellDef]) {
      if (hero.stats !== undefined) hero.stats.base.hp = (hero.stats.base.hp ?? 0) + 40;
      hero.actor.hp = statValue(defRun.state, hero, 'hp');
    }
    moveEntity(defRun.state, aegisDef.id, 'd1', { x: 2, y: 1 });
    moveEntity(defRun.state, spellDef.id, 'd1', { x: 6, y: 1 });
    const bruteA = foe(defRun.state, 'monster.cavern_brute', 3, 1);
    const bruteB = foe(defRun.state, 'monster.cavern_brute', 7, 1);
    for (const b of [bruteA, bruteB]) {
      if (b.stats !== undefined) {
        b.stats.base.accuracy = 30;
        b.stats.base.damage = 9;
        b.stats.base.statusResist = 0;
      }
    }

    aegisDef.actor.mp = 30;
    runCast(defRun.state, aegisDef, ABILITIES.get('ability.runic_ward'), undefined, () => undefined);
    runCast(defRun.state, aegisDef, ABILITIES.get('ability.sanctuary_shell'), undefined, () => undefined);

    const aegisHpStart = aegisDef.actor.hp;
    const spellHpStart = spellDef.actor.hp;
    const aegisEvents: SimEventBody[] = [];
    const spellEvents: SimEventBody[] = [];
    for (let i = 0; i < 5; i++) {
      landStrike(defRun.state, bruteA, { id: 'attack', dir: { x: -1, y: 0 } }, (e) => aegisEvents.push(e), aegisEvents);
      landStrike(defRun.state, bruteB, { id: 'attack', dir: { x: -1, y: 0 } }, (e) => spellEvents.push(e), spellEvents);
    }
    const aegisHpLost = aegisHpStart - aegisDef.actor.hp;
    const spellHpLost = spellHpStart - spellDef.actor.hp;
    expect(hasStatus(bruteA, 'status.weakened')).toBe(true);
    expect(aegisHpLost).toBeLessThan(spellHpLost);
    expect(checkInvariants(defRun.state)).toEqual([]);
  });
});
