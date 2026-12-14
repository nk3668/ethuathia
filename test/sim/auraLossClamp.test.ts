/**
 * Regression tests for ETH-273: clamping party HP and MP when a max-HP / max-MP aura bearer falls.
 */
import { describe, expect, it } from 'vitest';
import {
  TALENT_VANGUARD_LONG_CAMPAIGN,
  defineTalent,
  defineTalentTree,
} from '../../src/content';
import { AEGIS_VOW_BUILD } from '../setup/runewardHelpers';
import {
  applyStatus,
  checkInvariants,
  createRun,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  reapDead,
  spawnMonster,
  statValue,
  step,
  strike,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { runEffect } from '../../src/sim/stats/effects';

const WIDTH = 20;
const WALL = '#'.repeat(WIDTH);
const HALL = [WALL, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, `#${'.'.repeat(WIDTH - 2)}#`, WALL];

const TEST_MP_TREE = defineTalentTree({
  id: 'talent_tree.test_mp_aura',
  name: 'Test MP Aura',
  description: 'Test tree for party-scope max MP aura clamping.',
  tags: [],
  classId: 'class.lorekeeper',
  order: 0,
});

const TALENT_TEST_MP_AURA = defineTalent({
  id: 'talent.test_party_mp_aura',
  name: 'Test Mana Banner',
  description: 'Party gains +4 max MP while bearer lives.',
  hint: 'Test party MP aura.',
  tags: [],
  tree: TEST_MP_TREE.id,
  kind: 'passive',
  row: 0,
  column: 0,
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 4 }] } }],
});

function setup(party: RunConfig['party'], seed = 11): RunState {
  const state = createRun({ party, floorText: HALL, depth: 1, monsters: false }, seed);
  const mem = getMemory(state, 'd1').terrain.cells;
  const cells = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < cells.length; i++) mem[i] = (cells[i] as number) + 1;
  return state;
}

describe('ETH-273: clamp party vitals on aura loss', () => {
  it('melee strike killing an aura bearer clamps full-HP ally, never heals partial-HP ally, and keeps invariants valid', () => {
    const state = setup([
      { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human', talents: { [TALENT_VANGUARD_LONG_CAMPAIGN.id]: 5 } },
      { name: 'Mira', classId: 'class.outrider', raceId: 'race.human' },
      { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' },
    ]);
    const bearer = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const fullAlly = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    const hurtAlly = getEntity(state, state.party[2] as EntityId) as ActorEntity;

    const fullMaxBefore = statValue(state, fullAlly, 'hp');
    expect(fullAlly.actor.hp).toBe(fullMaxBefore);
    hurtAlly.actor.hp = 3;

    moveEntity(state, bearer.id, 'd1', { x: 2, y: 1 });
    moveEntity(state, fullAlly.id, 'd1', { x: 5, y: 1 });
    moveEntity(state, hurtAlly.id, 'd1', { x: 6, y: 1 });

    const brute = spawnMonster(state, 'monster.cavern_brute', 'd1', { x: 3, y: 1 }) as ActorEntity;
    if (brute.stats !== undefined) {
      brute.stats.base.accuracy = 40;
      brute.stats.base.damage = 40;
    }
    bearer.actor.hp = 1;

    const events: SimEvent[] = [];
    for (let i = 0; i < 15 && bearer.actor.hp > 0; i++) {
      strike(state, brute, bearer, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
    }

    expect(bearer.actor.hp).toBe(0);
    const fullMaxAfter = statValue(state, fullAlly, 'hp');
    expect(fullMaxAfter).toBe(fullMaxBefore - 5);
    expect(fullAlly.actor.hp).toBe(fullMaxAfter);
    expect(hurtAlly.actor.hp).toBe(3);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('lethal status DoT tick killing an aura bearer clamps surviving allies and clears invariants', () => {
    const state = setup([
      { name: 'Mira', classId: 'class.runeward', raceId: 'race.human', talents: AEGIS_VOW_BUILD },
      { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' },
    ]);
    const bearer = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;

    const allyMaxBefore = statValue(state, ally, 'hp');
    expect(ally.actor.hp).toBe(allyMaxBefore);

    bearer.actor.hp = 1;
    applyStatus(state, bearer, 'status.burning', 3, () => undefined, 2, false);
    step(state, [], { decide: waitDecide });

    expect(bearer.actor.hp).toBe(0);
    const allyMaxAfter = statValue(state, ally, 'hp');
    expect(allyMaxAfter).toBe(allyMaxBefore - 2);
    expect(ally.actor.hp).toBe(allyMaxAfter);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('non-status runEffect death and reapDead (where killActor is skipped) clamp immediately for same-step effects', () => {
    const state = setup([
      { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human', talents: { [TALENT_VANGUARD_LONG_CAMPAIGN.id]: 4 } },
      { name: 'Mira', classId: 'class.outrider', raceId: 'race.human' },
    ]);
    const bearer = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    const allyMaxBefore = statValue(state, ally, 'hp');

    bearer.actor.hp = 2;
    const events: SimEvent[] = [];
    const emit = (e: Omit<SimEvent, 'turn'>) => events.push({ ...e, turn: state.turn } as SimEvent);

    // Non-status damage: reapDead skips killActor for party members when status === undefined.
    runEffect({ state, emit, self: bearer.id, source: 'trap.spike', potency: 1 }, { kind: 'damage', amount: 10 });
    expect(bearer.actor.hp).toBe(0);
    const allyMaxAfter = statValue(state, ally, 'hp');
    expect(allyMaxAfter).toBe(allyMaxBefore - 4);
    expect(ally.actor.hp).toBe(allyMaxAfter);

    // A follow-up heal in the same step before reapDead/settleRun sees clamped HP and emits no negative heal.
    runEffect({ state, emit, self: ally.id, source: 'test.heal', potency: 1 }, { kind: 'heal', amount: 5 });
    expect(ally.actor.hp).toBe(allyMaxAfter);
    expect(events.some((e) => e.type === 'healed')).toBe(false);

    reapDead(state, bearer.floor, emit, events, 0);
    expect(ally.actor.hp).toBe(allyMaxAfter);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Barbed trigger.struck retaliation killing a party aura bearer clamps surviving allies immediately', () => {
    const state = setup([
      { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human', talents: { [TALENT_VANGUARD_LONG_CAMPAIGN.id]: 5 } },
      { name: 'Mira', classId: 'class.outrider', raceId: 'race.human' },
    ]);
    const bearer = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    const allyMaxBefore = statValue(state, ally, 'hp');

    moveEntity(state, bearer.id, 'd1', { x: 2, y: 1 });
    moveEntity(state, ally.id, 'd1', { x: 6, y: 1 });
    const barbed = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 }, { templates: ['template.barbed'] }) as ActorEntity;
    if (barbed.stats !== undefined) {
      barbed.stats.base.hp = 200;
      barbed.stats.base.evasion = 0;
    }
    barbed.actor.hp = 200;
    if (bearer.stats !== undefined) bearer.stats.base.accuracy = 40;
    bearer.actor.hp = 1;

    for (let i = 0; i < 15 && bearer.actor.hp > 0; i++) {
      strike(state, bearer, barbed, () => undefined);
    }

    expect(bearer.actor.hp).toBe(0);
    const allyMaxAfter = statValue(state, ally, 'hp');
    expect(allyMaxAfter).toBe(allyMaxBefore - 5);
    expect(ally.actor.hp).toBe(allyMaxAfter);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('clamps max MP on both surviving allies and the fallen bearer, clearing stale mpClock', () => {
    const state = setup([
      { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human', talents: { [TALENT_TEST_MP_AURA.id]: 1 } },
      { name: 'Mira', classId: 'class.lorekeeper', raceId: 'race.human' },
    ]);
    const bearer = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;

    const bearerMaxMpBefore = statValue(state, bearer, 'mp');
    const allyMaxMpBefore = statValue(state, ally, 'mp');
    expect(bearer.actor.mp).toBe(bearerMaxMpBefore);
    expect(ally.actor.mp).toBe(allyMaxMpBefore);
    bearer.actor.mpClock = 2;
    ally.actor.mpClock = 3;

    runEffect({ state, emit: () => undefined, self: bearer.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 999 });

    expect(bearer.actor.hp).toBe(0);
    const bearerMaxMpAfter = statValue(state, bearer, 'mp');
    const allyMaxMpAfter = statValue(state, ally, 'mp');
    expect(bearerMaxMpAfter).toBe(bearerMaxMpBefore - 4);
    expect(allyMaxMpAfter).toBe(allyMaxMpBefore - 4);
    expect(bearer.actor.mp).toBe(bearerMaxMpAfter);
    expect(ally.actor.mp).toBe(allyMaxMpAfter);
    expect(bearer.actor.mpClock).toBeUndefined();
    expect(ally.actor.mpClock).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('settleRun backstop clamps surviving party vitals when a member enters step newly fallen', () => {
    const state = setup([
      { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human', talents: { [TALENT_VANGUARD_LONG_CAMPAIGN.id]: 3 } },
      { name: 'Mira', classId: 'class.outrider', raceId: 'race.human' },
    ]);
    const bearer = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    const allyMaxBefore = statValue(state, ally, 'hp');

    bearer.actor.hp = 0;
    const events = step(state, [], { decide: waitDecide });

    expect(events.some((e) => e.type === 'fell' && e.actor === bearer.id)).toBe(true);
    const allyMaxAfter = statValue(state, ally, 'hp');
    expect(allyMaxAfter).toBe(allyMaxBefore - 3);
    expect(ally.actor.hp).toBe(allyMaxAfter);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('reviving a fallen aura bearer restores max HP without healing surviving allies', () => {
    const state = setup([
      { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human', talents: { [TALENT_VANGUARD_LONG_CAMPAIGN.id]: 5 } },
      { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' },
    ]);
    const bearer = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const reviver = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    const buffedMax = statValue(state, reviver, 'hp');

    runEffect({ state, emit: () => undefined, self: bearer.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 999 });
    step(state, [], { decide: waitDecide });
    const unbuffedMax = statValue(state, reviver, 'hp');
    expect(unbuffedMax).toBe(buffedMax - 5);
    expect(reviver.actor.hp).toBe(unbuffedMax);

    runEffect({ state, emit: () => undefined, self: reviver.id, other: bearer.id, source: 'test.revive', potency: 1 }, { kind: 'revive', hpShare: 0.5, to: 'other' });

    expect(bearer.actor.hp).toBeGreaterThan(0);
    expect(statValue(state, reviver, 'hp')).toBe(buffedMax);
    expect(reviver.actor.hp).toBe(unbuffedMax);
    expect(checkInvariants(state)).toEqual([]);
  });
});
