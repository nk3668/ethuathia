/**
 * The Hollow Court (ETH-253): the Vow-keeper's Rite of absolution, the Oathshield's stun and the Dusk-stalker's
 * snuff on hand-built maps with fixed seeds, a fast pursuer against the futile-flight rule, and the relic floor.
 */
import { describe, expect, it } from 'vitest';
import { STATUSES } from '../../src/content';
import { Grid } from '../../src/core';
import { applyStatus, checkInvariants, chooseRule, createRun, ensureFloor, getEntity, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, AiActor, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['################', '#..............#', '#..............#', '#..............#', '#..............#', '################'];

function setup(hero: { x: number; y: number }, seed = 3, passive = true): { state: RunState; hero: ActorEntity } {
  const floorText = ROOM.map((row, y) => (y === hero.y ? row.slice(0, hero.x) + '@' + row.slice(hero.x + 1) : row));
  const state = createRun({ party: [HERO], floorText, depth: 19, monsters: false }, seed);
  const h = getEntity(state, state.party[0] as number) as ActorEntity;
  if (passive && h.ai !== undefined) {
    h.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete h.ai.tactics;
  }
  return { state, hero: h };
}

function run(state: RunState, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    all.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return all;
}

const has = (e: ActorEntity, status: string): boolean => e.stats?.statuses.some((s) => s.status === status) === true;
const noop = (): void => undefined;
const sight = (m: ActorEntity): void => {
  m.monster = { ...(m.monster as NonNullable<ActorEntity['monster']>), sighted: true };
};
const casts = (events: SimEvent[], who: ActorEntity): number => events.filter((e) => e.type === 'abilityUsed' && e.actor === who.id && e.ability === 'ability.m_rite_of_absolution').length;

describe('Rite of absolution', () => {
  it('strips every harmful status from an afflicted ally, once, then recovers; and does nothing for a clean one', () => {
    const { state } = setup({ x: 1, y: 3 });
    const blade = spawnMonster(state, 'monster.oathblade', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const keeper = spawnMonster(state, 'monster.vow_keeper', 'd1', { x: 8, y: 3 }) as ActorEntity;
    sight(blade);
    sight(keeper);
    expect(applyStatus(state, blade, 'status.hobbled', 6, noop, 1, false)).toBe(true);
    expect(applyStatus(state, blade, 'status.snuffed', 6, noop, 1, false)).toBe(true);
    expect(keeper.actor?.mp).toBe(10);
    const events = run(state, 3);
    expect(casts(events, keeper)).toBe(1);
    expect(has(blade, 'status.hobbled')).toBe(false);
    expect(has(blade, 'status.snuffed')).toBe(false);
    expect(keeper.actor?.mp).toBe(8);
    // No harmful status left on anyone: the keeper holds its MP.
    expect(casts(run(state, 6), keeper)).toBe(0);
    expect(keeper.actor?.mp).toBe(8);
  });

  it('leaves helpful statuses alone', () => {
    const { state } = setup({ x: 1, y: 3 });
    const blade = spawnMonster(state, 'monster.oathblade', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const keeper = spawnMonster(state, 'monster.vow_keeper', 'd1', { x: 8, y: 3 }) as ActorEntity;
    sight(blade);
    sight(keeper);
    applyStatus(state, blade, 'status.stunned', 5, noop, 1, false);
    applyStatus(state, blade, 'status.hasted', 5, noop, 1, false);
    run(state, 3);
    expect(has(blade, 'status.stunned')).toBe(false);
    expect(has(blade, 'status.hasted')).toBe(true);
    expect(STATUSES.get('status.stunned').harmful).toBe(true);
  });

  it('picks the afflicted ally even when a clean one is more hurt', () => {
    const { state } = setup({ x: 1, y: 3 });
    const afflicted = spawnMonster(state, 'monster.oathblade', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const hurt = spawnMonster(state, 'monster.oathblade', 'd1', { x: 6, y: 2 }) as ActorEntity;
    const keeper = spawnMonster(state, 'monster.vow_keeper', 'd1', { x: 8, y: 3 }) as ActorEntity;
    for (const m of [afflicted, hurt, keeper]) sight(m);
    (hurt.actor as NonNullable<ActorEntity['actor']>).hp = 5;
    applyStatus(state, afflicted, 'status.hobbled', 8, noop, 1, false);
    applyStatus(state, hurt, 'status.hasted', 8, noop, 1, false);
    const events = run(state, 3);
    expect(casts(events, keeper)).toBe(1);
    expect(has(afflicted, 'status.hobbled')).toBe(false);
    expect(has(hurt, 'status.hasted')).toBe(true);
  });

  it('never cleanses itself: a keeper that is the only afflicted unit holds its MP', () => {
    const { state } = setup({ x: 1, y: 3 });
    const keeper = spawnMonster(state, 'monster.vow_keeper', 'd1', { x: 8, y: 3 }) as ActorEntity;
    sight(keeper);
    applyStatus(state, keeper, 'status.hobbled', 20, noop, 1, false);
    const events = run(state, 6);
    expect(casts(events, keeper)).toBe(0);
    expect(keeper.actor?.mp).toBe(10);
    expect(has(keeper, 'status.hobbled')).toBe(true);
  });

  it('names act.absolve_ally when it fires and says the rite is recovering when it is skipped', () => {
    const { state } = setup({ x: 1, y: 3 });
    const blade = spawnMonster(state, 'monster.oathblade', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const keeper = spawnMonster(state, 'monster.vow_keeper', 'd1', { x: 8, y: 3 }) as ActorEntity;
    sight(blade);
    sight(keeper);
    applyStatus(state, blade, 'status.hobbled', 20, noop, 1, false);
    const choice = chooseRule({ state, actor: keeper as AiActor });
    expect(choice?.detail).toMatch(/absolving the oathblade with rite of absolution/);
    expect(casts(run(state, 3), keeper)).toBe(1);
    // Afflicted again inside the 5-turn cooldown: the rule is skipped, with its reason in the trace.
    applyStatus(state, blade, 'status.hobbled', 20, noop, 1, false);
    const later = chooseRule({ state, actor: keeper as AiActor });
    expect(later?.skipped?.some((n) => /no cleanse now: .*recovering/.test(n)), `${later?.skipped?.join(' | ')}`).toBe(true);
  });
});

describe('a Hexspitting Vow-keeper (ETH-474)', () => {
  const setupKeeper = (): { state: RunState; hero: ActorEntity; blade: ActorEntity; keeper: ActorEntity } => {
    const { state, hero } = setup({ x: 5, y: 3 });
    const blade = spawnMonster(state, 'monster.oathblade', 'd1', { x: 9, y: 1 }) as ActorEntity;
    const keeper = spawnMonster(state, 'monster.vow_keeper', 'd1', { x: 8, y: 3 }, { templates: ['template.hexspitting'] }) as ActorEntity;
    sight(blade);
    sight(keeper);
    return { state, hero, blade, keeper };
  };

  it('casts the rite on an afflicted ally, ahead of its hex', () => {
    const { state, blade, keeper } = setupKeeper();
    expect(applyStatus(state, blade, 'status.hobbled', 20, noop, 1, false)).toBe(true);
    expect(chooseRule({ state, actor: keeper as AiActor })?.request).toEqual({ id: 'cast', ability: 'ability.m_rite_of_absolution', target: blade.id });
    expect(casts(run(state, 3), keeper)).toBe(1);
    expect(has(blade, 'status.hobbled')).toBe(false);
  });

  it('spits its hex when there is nobody to absolve', () => {
    const { state, hero, keeper } = setupKeeper();
    expect(chooseRule({ state, actor: keeper as AiActor })?.request).toEqual({ id: 'cast', ability: 'ability.m_sour_hex', target: hero.id });
    const events = run(state, 3);
    expect(events.some((e) => e.type === 'abilityUsed' && e.actor === keeper.id && e.ability === 'ability.m_sour_hex')).toBe(true);
    expect(casts(events, keeper)).toBe(0);
  });
});

describe('the Oathshield and the Dusk-stalker, on a hit', () => {
  it('the Oathshield stun lands for exactly one turn and is followed by Steadied, so it is not locked down', () => {
    let landed = 0;
    for (let seed = 1; seed <= 12 && landed === 0; seed++) {
      const { state, hero } = setup({ x: 5, y: 3 }, seed);
      (hero.actor as NonNullable<ActorEntity['actor']>).hp = 400;
      spawnMonster(state, 'monster.oathshield', 'd1', { x: 6, y: 3 }) as ActorEntity;
      let turnsStunned = 0;
      let appliedAt = -1;
      let steadiedAfter = false;
      for (let i = 0; i < 60; i++) {
        const events = step(state, []);
        for (const e of events) {
          if (e.type === 'statusApplied' && e.actor === hero.id && e.status === 'status.stunned' && appliedAt < 0) appliedAt = i;
        }
        if (appliedAt >= 0 && i >= appliedAt && has(hero, 'status.stunned')) turnsStunned++;
        if (appliedAt >= 0 && i > appliedAt && has(hero, 'status.steadied')) steadiedAfter = true;
        if (appliedAt >= 0 && i > appliedAt + 8) break;
      }
      if (appliedAt < 0) continue;
      landed++;
      // The stun was set at 1 turn: it is gone one step after it landed, and the Steadied window follows.
      expect(turnsStunned, `seed ${seed}`).toBeLessThanOrEqual(1);
      expect(steadiedAfter, `seed ${seed}`).toBe(true);
    }
    expect(landed, 'a stun landed on some seed').toBe(1);
  });

  it('the Oathshield cannot stun the same adventurer again inside the Steadied window', () => {
    const { state, hero } = setup({ x: 5, y: 3 }, 2);
    (hero.actor as NonNullable<ActorEntity['actor']>).hp = 600;
    spawnMonster(state, 'monster.oathshield', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const stuns: number[] = [];
    for (let i = 0; i < 120; i++) {
      for (const e of step(state, [])) if (e.type === 'statusApplied' && e.actor === hero.id && e.status === 'status.stunned') stuns.push(i);
    }
    expect(stuns.length).toBeGreaterThan(0);
    for (let i = 1; i < stuns.length; i++) expect((stuns[i] as number) - (stuns[i - 1] as number), `stuns at ${stuns.join(',')}`).toBeGreaterThan(6);
  });


  it('the Dusk-stalker snuffs the light on a hit', () => {
    const { state, hero } = setup({ x: 5, y: 3 });
    spawnMonster(state, 'monster.dusk_stalker', 'd1', { x: 6, y: 3 }) as ActorEntity;
    let snuffed = false;
    for (let i = 0; i < 40 && !snuffed && hero.actor !== undefined && hero.actor.hp > 0; i++) {
      snuffed = step(state, []).some((e) => e.type === 'statusApplied' && e.actor === hero.id && e.status === 'status.snuffed');
    }
    expect(snuffed).toBe(true);
  });

  it('a low-HP adventurer and a fast Dusk-stalker keep fighting until one falls: no stall, no endless flight', () => {
    const { state, hero } = setup({ x: 3, y: 3 }, 9, false);
    const stalker = spawnMonster(state, 'monster.dusk_stalker', 'd1', { x: 9, y: 3 }) as ActorEntity;
    sight(stalker);
    if (hero.actor !== undefined) hero.actor.hp = Math.max(1, Math.floor(hero.actor.hp * 0.3));
    const STEPS = 120;
    const WINDOW = 40;
    let lastBlow = -1;
    let i = 0;
    for (; i < STEPS && (hero.actor?.hp ?? 0) > 0 && (stalker.actor?.hp ?? 0) > 0; i++) {
      for (const e of step(state, [])) if (e.type === 'attacked' || e.type === 'missed') lastBlow = i;
    }
    const over = (hero.actor?.hp ?? 0) <= 0 || (stalker.actor?.hp ?? 0) <= 0 || state.entities[stalker.id] === undefined;
    // Either the fight ended, or blows were still being traded in the last WINDOW steps (a stall would show none).
    expect(over || lastBlow >= STEPS - WINDOW, `last blow at step ${lastBlow} of ${i}`).toBe(true);
  });

});

describe('the Hollow Court on generated floors', () => {
  const SEEDS = 40;

  it('puts the relic on the last floor with the Castellan and all five guards, whichever room it lands in', () => {
    const sizes: number[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const state = createRun({ party: [HERO], dungeonId: 'dungeon.underfold', contracts: ['contract.recover_relic'] }, seed);
      const span = state.dungeon.strata.find((s) => s.stratum === 'stratum.hollow_court') as { from: number; to: number };
      const floor = ensureFloor(state, `d${span.to}`);
      const terrain = Grid.wrap(floor.terrain);
      const ents = Object.values(state.entities).filter((e) => e.floor === floor.id);
      const relic = ents.find((e) => e.item?.def === 'item.ember_reliquary');
      expect(relic, `seed ${seed} relic`).toBeDefined();
      expect(ents.some((e) => e.feature?.kind === 'stairs' && e.feature.dir === 'down'), `seed ${seed} no stairs down`).toBe(false);
      const boss = ents.find((e) => e.def === 'monster.unsworn_castellan') as ActorEntity;
      expect(boss, `seed ${seed} Castellan`).toBeDefined();
      const group = ents.filter((e) => e.monster?.groupId !== undefined && e.monster.groupId === boss.monster?.groupId);
      sizes.push(group.length);
      const defs = group.map((g) => g.def).sort();
      expect(defs, `seed ${seed} group`).toEqual(['monster.oathblade', 'monster.oathshield', 'monster.oathshield', 'monster.unsworn_castellan', 'monster.vow_keeper', 'monster.vow_keeper']);
      for (const m of group) {
        expect(terrain.get(m.pos.x, m.pos.y)).toBe(1);
      }
      if (relic !== undefined) expect(Math.max(Math.abs(relic.pos.x - boss.pos.x), Math.abs(relic.pos.y - boss.pos.y)), `seed ${seed} near relic`).toBeLessThanOrEqual(6);
    }
    expect(sizes.filter((n) => n < 6).length, `groups cut short: ${sizes.join(',')}`).toBe(0);
  });
});
