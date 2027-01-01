/**
 * The nine legendaries of ETH-461: each effect inside and just outside its condition, and the log lines that name it.
 * Hand-built maps, fixed seeds. The weighing, secrecy and switch guards are in `legendaries.test.ts`, the healer
 * weighing in `legendaryHealers.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, TRAPS } from '../../src/content';
import { applyStatus, checkInvariants, fireTrigger, getEntity, killActor, runEffect, statValue } from '../../src/sim';
import type { ActorEntity, EntityId, SimEventBody } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { conditionalFor } from '../../src/sim/combat/conditional';
import { strike } from '../../src/sim/combat/strike';
import { tickGroundZones, zoneHarmfulFor, zonesOnFloor } from '../../src/sim/combat/zones';
import { perceiveParty } from '../../src/sim/perception';
import { springOnShove, springOnStep, springTrapAt } from '../../src/sim/traps/spring';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { art, BIG_HP, of, rat, setup, statuses, text, wear } from './legendarySetup';
import type { Setup } from './legendarySetup';
import { hide } from './trapsSetup';

withoutClassAbilities();

const kill = (s: Setup, killer: ActorEntity = s.bram, x = 4, y = 2) => killActor(s.state, rat(s.state, x, y, 0), s.emit, { cause: killer.def, killer });
const lines = (s: Setup, type: SimEventBody['type']) => of(s.events, type).map((e) => text(s, e));

describe('Quitting Time', () => {
  it('heals its wearer 5 HP on a kill of their own, and the line names it', () => {
    const s = setup();
    wear(s.bram, 'mainHand', art('artifact.quitting_time'));
    s.bram.actor.hp = 10;
    kill(s, s.mira);
    expect(s.bram.actor.hp).toBe(10);
    kill(s);
    expect(s.bram.actor.hp).toBe(15);
    expect(lines(s, 'healed')).toEqual(['Bram heals 5 HP (Quitting Time).']);
  });
});

describe.each([
  ['artifact.emberwick', 'mainHand', ['status.burning', 'status.bleeding', 'status.poisoned'], 'status.weakened'],
  ['artifact.grudge_tally', 'ring1', ['status.weakened', 'status.exposed', 'status.hobbled', 'status.chilled', 'status.rooted'], 'status.burning'],
] as const)('%s', (id, slot, wanted, other) => {
  it.each(wanted)('adds 30%% against a %s foe, on plain blows and ability blows', (status) => {
    const s = setup();
    wear(s.bram, slot, art(id));
    const foe = rat(s.state, 4, 2, BIG_HP);
    for (const ability of [undefined, 'ability.shield_bash']) expect(conditionalFor(s.state, s.bram, foe, 'damage', ability).mul).toBe(1);
    applyStatus(s.state, foe, status, 5, s.emit, 1, false);
    for (const ability of [undefined, 'ability.shield_bash']) {
      expect(conditionalFor(s.state, s.bram, foe, 'damage', ability)).toMatchObject({ mul: 1.3, parts: [{ source: id }] });
    }
  });

  it(`adds nothing against a ${other} foe`, () => {
    const s = setup();
    wear(s.bram, slot, art(id));
    const foe = rat(s.state, 4, 2, BIG_HP);
    applyStatus(s.state, foe, other, 5, s.emit, 1, false);
    expect(conditionalFor(s.state, s.bram, foe, 'damage').parts).toEqual([]);
  });
});

describe('Candlemother', () => {
  /** What `ability` restores to Mira, left at `hp`, cast by Bram with or without the amulet. */
  function mended(amulet: boolean, hp: (max: number) => number, ability = 'ability.mend'): number {
    const s = setup({ bram: [ability] });
    if (amulet) wear(s.bram, 'neck', art('artifact.candlemother'));
    s.bram.actor.mp = statValue(s.state, s.bram, 'mp');
    const before = hp(statValue(s.state, s.mira, 'hp'));
    s.mira.actor.hp = before;
    perceiveParty(s.state);
    runCast(s.state, s.bram, ABILITIES.get(ability), s.mira, s.emit);
    return s.mira.actor.hp - before;
  }

  it('adds 40% to a heal on someone below 40% HP, and nothing at 40% or above', () => {
    const below = (max: number) => Math.ceil(max * 0.4) - 1;
    const at = (max: number) => Math.ceil(max * 0.4);
    const plain = mended(false, below);
    expect(plain).toBeGreaterThan(0);
    expect(mended(true, below)).toBe(Math.round(plain * 1.4));
    expect(mended(true, at)).toBe(mended(false, at));
  });

  it('leaves healing ground as it was', () => {
    const zone = (amulet: boolean) => {
      const s = setup({ bram: ['ability.wellspring'] });
      if (amulet) wear(s.bram, 'neck', art('artifact.candlemother'));
      s.bram.actor.mp = 20;
      s.mira.actor.hp = 3;
      perceiveParty(s.state);
      runCast(s.state, s.bram, ABILITIES.get('ability.wellspring'), undefined, s.emit, { ...s.mira.pos });
      return s.mira.actor.hp;
    };
    expect(zone(true)).toBe(5);
    expect(zone(false)).toBe(5);
  });
});

describe('Tripwright’s Gloves', () => {
  /** Sets one trap off under Bram by `how`, beside a sleeping rat, and says what it did. */
  function spring(def: string, how: 'walk' | 'shove' | 'disarm', gloves: boolean) {
    const s = setup();
    if (gloves) wear(s.bram, 'ring1', art('artifact.tripwrights_gloves'));
    const sleeper = rat(s.state, 6, 2);
    (sleeper.monster as { asleep?: boolean }).asleep = true;
    hide(s.state, s.bram.pos.x, s.bram.pos.y, def);
    const hp = s.bram.actor.hp;
    if (how === 'walk') springOnStep(s.state, s.bram, s.emit);
    else if (how === 'shove') springOnShove(s.state, s.bram, s.emit);
    else springTrapAt(s.state, 'd1', s.bram.pos, s.bram, s.emit, true);
    expect(of(s.events, 'trapSprung')).toHaveLength(1);
    return { s, lost: hp - s.bram.actor.hp, got: statuses(s.bram), woke: (sleeper.monster as { asleep?: boolean }).asleep !== true };
  }

  it.each(TRAPS.all().flatMap((t) => (['walk', 'shove', 'disarm'] as const).map((how) => [t.id, how] as const)))('keeps %s off a wearer (%s), spent and logged', (def, how) => {
    const bare = spring(def, how, false);
    const worn = spring(def, how, true);
    const noise = TRAPS.get(def).effect.kind === 'noise';
    expect(bare.lost > 0 || bare.got.length > 0 || bare.woke).toBe(true);
    expect([worn.lost, worn.got]).toEqual([0, []]);
    // A clatter line still wakes what is near.
    expect(worn.woke).toBe(noise);
    expect(bare.woke).toBe(noise);
    expect(lines(worn.s, 'legendaryFired')).toEqual(['Bram’s Tripwright’s Gloves turn the trap aside: Bram takes nothing from it.']);
    springTrapAt(worn.s.state, 'd1', worn.s.bram.pos, worn.s.bram, worn.s.emit);
    expect(of(worn.s.events, 'trapSprung')).toHaveLength(1);
  });

  it('covers the wearer only, and does nothing with legendaries off', () => {
    for (const opts of [{}, { legendaries: false }]) {
      const s = setup(opts);
      const wearer = opts.legendaries === false ? s.mira : s.bram;
      wear(wearer, 'ring1', art('artifact.tripwrights_gloves'));
      hide(s.state, s.mira.pos.x, s.mira.pos.y);
      springOnStep(s.state, s.mira, s.emit);
      expect(s.mira.actor.hp).toBeLessThan(statValue(s.state, s.mira, 'hp'));
      expect(of(s.events, 'legendaryFired')).toEqual([]);
    }
  });
});

describe('Arm’s Length', () => {
  function struck(share: number, foeAt: { x: number; y: number }) {
    const s = setup();
    wear(s.bram, 'mainHand', art('artifact.arms_length'));
    s.bram.actor.hp = Math.floor(statValue(s.state, s.bram, 'hp') * share);
    const foe = rat(s.state, foeAt.x, foeAt.y, BIG_HP);
    fireTrigger(s.state, s.bram, 'trigger.struck', s.emit, foe.id);
    return { s, foe };
  }

  it('shoves an adjacent attacker 2 tiles when below 50% HP, and not at half or from further off', () => {
    const hurt = struck(0.45, { x: 4, y: 2 });
    expect(hurt.foe.pos).toEqual({ x: 6, y: 2 });
    expect(lines(hurt.s, 'legendaryFired')).toEqual(['Bram thrusts Arm’s Length out at whoever came too close.']);
    expect(struck(0.55, { x: 4, y: 2 }).foe.pos).toEqual({ x: 4, y: 2 });
    expect(struck(0.45, { x: 5, y: 2 }).foe.pos).toEqual({ x: 5, y: 2 });
    const s = setup();
    wear(s.bram, 'mainHand', art('artifact.arms_length'));
    s.bram.actor.hp = statValue(s.state, s.bram, 'hp') / 2;
    const foe = rat(s.state, 4, 2);
    fireTrigger(s.state, s.bram, 'trigger.struck', s.emit, foe.id);
    expect(foe.pos).toEqual({ x: 4, y: 2 });
  });

  it('follows a real blow, stops at a wall, and counts a kill by the trap it shoves onto', () => {
    const s = setup();
    wear(s.bram, 'mainHand', art('artifact.arms_length'));
    s.bram.actor.hp = 10;
    const foe = rat(s.state, 4, 2, 1);
    hide(s.state, 5, 2);
    for (let i = 0; i < 40 && of(s.events, 'attacked').length === 0; i++) strike(s.state, foe, s.bram, s.emit);
    expect(of(s.events, 'killed')).toMatchObject([{ killer: s.bram.id, victim: foe.id }]);
    expect(checkInvariants(s.state)).toEqual([]);

    const wall = setup();
    wear(wall.bram, 'mainHand', art('artifact.arms_length'));
    wall.bram.pos = { x: 8, y: 2 };
    wall.bram.actor.hp = 10;
    const cornered = rat(wall.state, 9, 2, BIG_HP);
    fireTrigger(wall.state, wall.bram, 'trigger.struck', wall.emit, cornered.id);
    expect(cornered.pos).toEqual({ x: 9, y: 2 });
    expect(of(wall.events, 'killed')).toEqual([]);
    expect(of(wall.events, 'damaged')).toEqual([]);
  });
});

describe('Runner’s Due', () => {
  it('hastes its wearer for 3 turns on a kill of their own', () => {
    const s = setup();
    wear(s.bram, 'mainHand', art('artifact.runners_due'));
    kill(s, s.mira);
    expect(statuses(s.bram)).toEqual([]);
    kill(s);
    expect(of(s.events, 'statusApplied')).toMatchObject([{ actor: s.bram.id, status: 'status.hasted', turns: 3 }]);
    expect(lines(s, 'legendaryFired')).toEqual(['Bram’s Runner’s Due pays out, and their feet quicken.']);
  });
});

describe('Mender’s Thimble', () => {
  const afflict = (s: Setup, e: ActorEntity) => {
    for (const id of ['status.poisoned', 'status.weakened']) applyStatus(s.state, e, id, 9, () => undefined, 1, false);
  };
  function cast(ability: string, opts: { thimble?: boolean; miraHp?: number; pos?: boolean } = {}) {
    const s = setup({ bram: [ability] });
    if (opts.thimble !== false) wear(s.bram, 'neck', art('artifact.menders_thimble'));
    s.bram.actor.mp = 30;
    s.mira.actor.hp = opts.miraHp ?? 5;
    afflict(s, s.mira);
    afflict(s, s.bram);
    perceiveParty(s.state);
    const def = ABILITIES.get(ability);
    runCast(s.state, s.bram, def, def.target === 'ally' ? s.mira : undefined, s.emit, opts.pos === true ? { ...s.mira.pos } : undefined);
    return s;
  }

  it('lifts one harmful status from whoever an ability heals', () => {
    const s = cast('ability.mend');
    expect(statuses(s.mira)).toEqual(['status.weakened']);
    expect(statuses(s.bram)).toEqual(['status.poisoned', 'status.weakened']);
    expect(lines(s, 'statusRemoved')).toEqual(['Mira is cured of Poisoned (Mender’s Thimble).']);
    expect(statuses(cast('ability.mend', { thimble: false }).mira)).toHaveLength(2);
  });

  it('does it once for each actor healed, the caster among them', () => {
    const s = setup({ bram: ['ability.mending_circle'] });
    wear(s.bram, 'neck', art('artifact.menders_thimble'));
    s.bram.actor.mp = 30;
    s.bram.actor.hp = 5;
    s.mira.actor.hp = 5;
    afflict(s, s.bram);
    afflict(s, s.mira);
    perceiveParty(s.state);
    runCast(s.state, s.bram, ABILITIES.get('ability.mending_circle'), undefined, s.emit);
    expect([statuses(s.bram), statuses(s.mira)]).toEqual([['status.weakened'], ['status.weakened']]);
    expect(of(s.events, 'statusRemoved')).toHaveLength(2);
  });

  it('does nothing for a heal that restored nothing, healing ground, a potion or regeneration', () => {
    const s = setup();
    const full = statValue(s.state, s.mira, 'hp');
    expect(statuses(cast('ability.mend', { miraHp: full }).mira)).toHaveLength(2);
    expect(statuses(cast('ability.wellspring', { pos: true }).mira)).toHaveLength(2);
    wear(s.bram, 'neck', art('artifact.menders_thimble'));
    s.mira.actor.hp = 5;
    afflict(s, s.mira);
    runEffect({ state: s.state, emit: s.emit, self: s.mira.id, source: 'item.healing_potion', potency: 1 }, { kind: 'heal', amount: 9 });
    applyStatus(s.state, s.mira, 'status.regenerating', 3, s.emit);
    fireTrigger(s.state, s.mira, 'trigger.turn_start', s.emit);
    expect(of(s.events, 'statusRemoved')).toEqual([]);
  });
});

describe('Ashen Litany', () => {
  function litany() {
    const s = setup();
    wear(s.bram, 'mainHand', art('artifact.ashen_litany'));
    return s;
  }
  const tick = (s: Setup) => {
    s.state.turn++;
    tickGroundZones(s.state, s.emit);
  };

  it('burns foes within 1 tile of where the foe fell, for 3 pulses, and never the party', () => {
    const s = litany();
    const near = rat(s.state, 5, 3, BIG_HP);
    const far = rat(s.state, 6, 2, BIG_HP);
    const party = [s.bram.actor.hp, s.mira.actor.hp];
    kill(s, s.mira);
    expect(zonesOnFloor(s.state, 'd1')).toEqual([]);
    kill(s);
    expect(zonesOnFloor(s.state, 'd1')).toMatchObject([{ pos: { x: 4, y: 2 }, radius: 1, turnsLeft: 3, affects: 'foes', owner: s.bram.id }]);
    for (const hero of [s.bram, s.mira]) expect(zoneHarmfulFor(zonesOnFloor(s.state, 'd1')[0] as Parameters<typeof zoneHarmfulFor>[0], hero)).toBe(false);
    expect(near.actor.hp).toBe(BIG_HP - 4);
    for (let i = 0; i < 5; i++) tick(s);
    expect([near.actor.hp, far.actor.hp]).toEqual([BIG_HP - 12, BIG_HP]);
    expect([s.bram.actor.hp, s.mira.actor.hp]).toEqual(party);
    expect(zonesOnFloor(s.state, 'd1')).toEqual([]);
    expect(lines(s, 'legendaryFired')).toEqual(['Bram’s Ashen Litany is read over the fallen.']);
    expect(lines(s, 'zoneCreated')).toEqual(['Ashen Litany fire covers the ground for 3 turns.']);
    expect(lines(s, 'damaged')[0]).toBe('The gloam rat loses 4 HP (Ashen Litany).');
  });

  it('gets the kill from its fire, which lights another, no deeper than the trigger limit', () => {
    const s = litany();
    s.mira.pos = { x: 1, y: 4 };
    const row = [5, 6, 7, 8, 9].map((x) => rat(s.state, x, 2, 3));
    kill(s);
    // The first kill, then one by each fire in turn: the fourth fire's kill lights none.
    expect(of(s.events, 'killed').map((e) => e.killer)).toEqual(Array(5).fill(s.bram.id));
    expect(of(s.events, 'killed').slice(1).map((e) => e.victim)).toEqual(row.slice(0, 4).map((r) => r.id));
    expect(of(s.events, 'zoneCreated')).toHaveLength(4);
    expect(row.map((r) => s.state.entities[r.id] === undefined)).toEqual([true, true, true, true, false]);
    expect(checkInvariants(s.state)).toEqual([]);
  });

  it('leaves other fallen for whoever struck them', () => {
    const s = litany();
    const other = rat(s.state, 5, 2, 0);
    kill(s);
    expect(s.state.entities[other.id]).toBeDefined();
  });

  it('still kills once its owner is down, and lights no new fire', () => {
    const s = litany();
    const foe = rat(s.state, 5, 2, 8);
    kill(s);
    expect(foe.actor.hp).toBe(4);
    s.bram.actor.hp = 0;
    tick(s);
    expect(s.state.entities[foe.id]).toBeUndefined();
    // A fallen owner is still credited, as with any ground of theirs.
    expect(of(s.events, 'killed').map((e) => e.killer)).toEqual([s.bram.id, s.bram.id]);
    expect(zonesOnFloor(s.state, 'd1')).toHaveLength(1);
  });

  it('lays its fire where the foe fell when the kill is made on another floor', () => {
    const s = litany();
    const foe = rat(s.state, 5, 2, 8);
    kill(s);
    const bram = getEntity(s.state, s.bram.id as EntityId) as ActorEntity;
    bram.floor = 'd2';
    tickGroundZones(s.state, s.emit);
    s.state.turn++;
    tickGroundZones(s.state, s.emit);
    expect(s.state.entities[foe.id]).toBeUndefined();
    expect(zonesOnFloor(s.state, 'd1').map((z) => z.pos)).toContainEqual({ x: 5, y: 2 });
    expect(zonesOnFloor(s.state, 'd2')).toEqual([]);
  });
});
