import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../../src/content';
import {
  BASELINE_RULES, chooseRule, createGroundZone, createRun, getEntity, noteHoldChoice,
  perceiveParty, spawnMonster, ZONE_HOLD_MAX,
} from '../../src/sim';
import type { AiActor } from '../../src/sim';
import { ACT_RUSH_CASTER, COND_IN_BOLT_RANGE } from '../../src/sim/combat/roles';
import { boltOf, casterZones, offenceAbilities } from '../../src/sim/combat/monsterPowers';
import { FLEE_FUTILE_RUSHES, FLEE_FUTILE_TURNS, FLEE_PINNED_HOLDS } from '../../src/sim/combat/fleeConfig';
import { updateThreatMemory } from '../../src/sim/combat/threat';
import { applyStatus } from '../../src/sim/stats/statuses';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const wall = '###########';
const lane = [wall, '#@.......>#', wall];
const hero = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };

function scene(def = 'monster.thornsower', gap = 3, floorText = lane) {
  const state = createRun({ party: [hero], floorText, depth: 1, monsters: false }, 336);
  const actor = getEntity(state, state.party[0] as number) as AiActor;
  const foe = spawnMonster(state, def, actor.floor, { x: 1 + gap, y: 1 }) as AiActor;
  perceiveParty(state);
  const ctx = { state, actor };
  const underFire = () => COND_IN_BOLT_RANGE.evaluate(ctx, {}).ok;
  const rush = () => ACT_RUSH_CASTER.resolve(ctx, {});
  function patch(x: number, source = 'ability.m_sow_thornseed') {
    const zone = ABILITIES.get(source).effects.map((e) => e.effect).find((e) => e.kind === 'createZone');
    if (zone?.kind !== 'createZone') throw new Error(`${source} lays no zone`);
    createGroundZone(state, {
      floor: actor.floor, pos: { x, y: 1 }, radius: 0, turns: 20, name: zone.name,
      source, faction: 'monster', owner: foe.id, affects: zone.affects,
      effects: zone.effects,
    }, () => undefined);
  }
  return { ...ctx, foe, underFire, rush, patch };
}

describe.each(['monster.thornsower', 'monster.cinder_flue'])('%s under fire (ETH-336)', (def) => {
  it.each([3, 5, 6, 7])('uses real patch reach at %i tiles', (gap) => {
    const ctx = scene(def, gap);
    expect(boltOf(ctx.foe)).toBeUndefined();
    expect(ctx.underFire()).toBe(gap <= 6);
    if (gap <= 6) {
      expect(ctx.rush()).toMatchObject({ request: { id: 'move' }, goal: ctx.foe.pos });
      expect(chooseRule(ctx)?.action).toBe('act.rush_caster');
    } else expect(ctx.rush()).toBeNull();
  });

  it('requires a visible target for the patch even inside the geometric range', () => {
    const ctx = scene(def, 6);
    if (ctx.foe.stats !== undefined) ctx.foe.stats.base.sight = 4;
    expect(ctx.underFire()).toBe(false);
    expect(ctx.rush()).toBeNull();
  });

  it('rejects a patch across a wall', () => {
    const ctx = scene(def, 5, [wall, '#@..#....>#', wall]);
    expect(ctx.underFire()).toBe(false);
    expect(ctx.rush()).toBeNull();
  });

  it('counts a recovering patch until the caster lacks MP or is silenced', () => {
    const ctx = scene(def);
    const { foe, state } = ctx;
    foe.actor.cooldowns = Object.fromEntries(casterZones(foe).map((def) => [def.id, 4]));
    foe.actor.mp = 3;
    expect(ctx.underFire()).toBe(true);
    expect(ctx.rush()).not.toBeNull();
    foe.actor.mp = 2;
    expect(ctx.underFire()).toBe(false);
    expect(ctx.rush()).toBeNull();
    foe.actor.mp = 3;
    applyStatus(state, foe, 'status.silenced', 2, () => undefined, 1, false);
    expect(ctx.underFire()).toBe(false);
    expect(ctx.rush()).toBeNull();
  });
});

describe('zone pursuit (ETH-336)', () => {
  it('excludes support smoke', () => {
    const ctx = scene('monster.thurifer');
    expect(ctx.underFire()).toBe(false);
    expect(ctx.rush()).toBeNull();
  });

  it.each(['monster.mire_toad', 'monster.delver_sapper', 'monster.weeping_shade'])('keeps direct reach for a spent %s', (def) => {
    const ctx = scene(def);
    ctx.foe.actor.cooldowns = Object.fromEntries(offenceAbilities(ctx.foe).map((def) => [def.id, 3]));
    ctx.foe.actor.mp = 0;
    ctx.patch(2);
    expect(ctx.underFire()).toBe(true);
    expect(ctx.rush()).toMatchObject({ request: { id: 'move' } });
  });

  it('detours when possible and leaves an active patch first', () => {
    const ctx = scene('monster.thornsower', 4, [wall, '#@.......>#', '#.........#', wall]);
    ctx.patch(2);
    expect(ctx.rush()).toMatchObject({ request: { id: 'move', dir: { y: 1 } } });
    ctx.patch(1);
    expect(chooseRule(ctx)?.action).toBe('act.leave_zone');
  });

  it.each([
    ['monster.thornsower', 'ability.m_sow_thornseed', 'Thornseed patch'],
    ['monster.cinder_flue', 'ability.m_gout_of_cinders', 'Cinders'],
  ])('waits at a blocked edge for at most the normal hold limit (%s)', (def, source, name) => {
    const ctx = scene(def);
    ctx.patch(2, source);
    for (let i = 0; i < ZONE_HOLD_MAX; i++) {
      const choice = chooseRule(ctx);
      expect(choice).toMatchObject({ action: 'act.rush_caster', request: { id: 'wait' }, zoneHold: { name } });
      if (choice) noteHoldChoice(ctx, choice.zoneHold, choice.rule, () => undefined);
      ctx.state.turn++;
    }
    expect(ctx.rush()).toMatchObject({ request: { id: 'move' } });
  });

  it('keeps the nearest eligible foe, adjacent attacks and personal rules ahead of a rush', () => {
    const ctx = scene();
    const { state, actor } = ctx;
    const other = spawnMonster(state, 'monster.mire_toad', actor.floor, { x: 5, y: 1 });
    expect(ctx.rush()).toMatchObject({ goal: ctx.foe.pos });
    ctx.foe.actor.mp = 0;
    expect(ctx.rush()).toMatchObject({ goal: other.pos });
    ctx.foe.actor.mp = 3;
    spawnMonster(state, 'monster.gloam_rat', actor.floor, { x: 2, y: 1 });
    expect(chooseRule(ctx)?.action).toBe('act.attack_adjacent');
    actor.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete actor.ai.tactics;
    expect(chooseRule(ctx)?.action).toBe('act.wait');
  });

  it.each(['chase', 'rush', 'pinned'])('uses zone reach for the %s flight safeguard', (mode) => {
    const { actor, state, foe } = scene();
    actor.actor.hp = 1;
    const memory = actor.ai.memory;
    memory.fleeing = { since: 0, lastSeen: 0, held: 0 };
    if (mode === 'chase') {
      if (foe.stats !== undefined) foe.stats.base.speed = 200;
      memory.fleeing.chased = FLEE_FUTILE_TURNS - 1;
    } else if (mode === 'rush') {
      memory.fleeing.rushed = FLEE_FUTILE_RUSHES - 1;
      const index = BASELINE_RULES.findIndex((r) => r.action.id === 'act.rush_caster');
      memory.intent = { rule: { set: 'baseline', index }, action: 'act.rush_caster', detail: '' };
    } else {
      spawnMonster(state, 'monster.gloam_rat', actor.floor, { x: 3, y: 1 });
      memory.futile = { foes: [foe.id], until: 100, cornered: [foe.id] };
      memory.fleeing.held = FLEE_PINNED_HOLDS - 1;
      const index = BASELINE_RULES.findIndex((r) => r.action.id === 'act.hold_position');
      memory.intent = { rule: { set: 'baseline', index }, action: 'act.hold_position', detail: '' };
    }
    updateThreatMemory(state, actor);
    expect(memory.fleeing).toBeNull();
    expect(memory.futile?.foes).toContain(foe.id);
    if (mode === 'pinned') expect(memory.futile?.foes).toHaveLength(2);
  });
});
