import { describe, expect, it } from 'vitest';
import {
  ABILITY_BLOOD_TITHE, ABILITY_EMBER_BOLT, ABILITY_MISTCALLER_KINDLE, ABILITY_REAVER_REND, ABILITY_VANGUARD_UNYIELDING, defineBundle,
} from '../../src/content';
import { addFloor, applyStatus, attachBundle, createRun, deserialize, moveEntity, parseFloorText, serialize, spawnMonster, step, waitDecide } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { deathPredicate } from '../../src/sim/combat/death';
import { createGroundZone } from '../../src/sim/combat/zones';
import { runResult } from '../../src/sim/run/end';
import { runKills } from '../../src/sim/run/trackers';
import { statValue } from '../../src/sim/stats/getStat';

const RAT = 'monster.gloam_rat';
const BURNING = 'status.burning';
const BLEEDING = 'status.bleeding';
const POISONED = 'status.poisoned';
const ROOM = ['##############', '#@@..........#', '#............#', '##############'];
const ignore = () => undefined;
const INDEPENDENT_DAMAGE = defineBundle({
  id: 'bundle.test_status_kill_credit', name: 'Independent damage', description: 'Damage on turn start.', tags: [],
  bundle: { triggers: [{ on: 'trigger.turn_start', effects: [{ kind: 'damage', amount: 1 }] }] },
});
const RELENTLESS_BUILD = {
  'talent.reaver_rend': 1,
  'talent.reaver_brute_force': 3,
  'talent.reaver_serrated_edge': 2,
  'talent.reaver_cleave': 1,
  'talent.reaver_deep_wounds': 3,
  'talent.reaver_bloodied_grip': 2,
  'talent.reaver_execute': 1,
  'talent.reaver_relentless': 1,
};

function setup(reaver = false) {
  const abilities = [ABILITY_EMBER_BOLT.id, ABILITY_MISTCALLER_KINDLE.id];
  const state = createRun({
    party: [
      reaver
        ? { name: 'Mira', classId: 'class.reaver', raceId: 'race.human', talents: RELENTLESS_BUILD }
        : { name: 'Mira', classId: 'class.mistcaller', raceId: 'race.human', abilities },
      { name: 'Bram', classId: 'class.mistcaller', raceId: 'race.human', abilities },
    ],
    floorText: ROOM, depth: 2, monsters: false,
  }, 42);
  const [first, second] = state.party.map((id) => state.entities[id]) as [ActorEntity, ActorEntity];
  const foe = spawnMonster(state, RAT, 'd1', { x: 4, y: 1 }) as ActorEntity;
  foe.actor.hp = 1;
  return { state, first, second, foe };
}

function nextTurn(state: RunState, actor: ActorEntity): SimEvent[] {
  actor.actor.energy = 100;
  return step(state, [], { decide: waitDecide });
}

function cast(state: RunState, caster: ActorEntity, foe: ActorEntity, ability: string): SimEvent[] {
  caster.actor.queued = { id: 'cast', ability, target: foe.id };
  return nextTurn(state, caster);
}

describe('status kill credit', () => {
  it('keeps returned tick events separate from the source of the next tick', () => {
    const { state, first, second, foe } = setup();
    foe.actor.hp = 3;
    applyStatus(state, foe, BURNING, 4, ignore, 1, false, first);
    const tick = nextTurn(state, foe).find((event) => event.type === 'damaged' && event.actor === foe.id);
    if (tick?.type !== 'damaged' || !tick.status?.by) throw new Error('Expected attributed damage');
    tick.status.by.id = second.id;
    expect(foe.stats?.statuses[0]?.by?.id).toBe(first.id);
    expect(nextTurn(state, foe).filter((event) => event.type === 'killed')).toMatchObject([{ killer: first.id }]);
  });

  it('credits Kindle as a direct kill would, including after loading before the lethal tick', () => {
    const { state, first, foe } = setup();
    expect(cast(state, first, foe, ABILITY_MISTCALLER_KINDLE.id)).toContainEqual(expect.objectContaining({
      type: 'statusApplied', actor: foe.id, status: BURNING,
    }));
    const restored = deserialize(serialize(state));
    const events = nextTurn(state, foe);
    expect(nextTurn(restored, restored.entities[foe.id] as ActorEntity)).toEqual(events);
    expect(restored.domains.run.trackers).toEqual(state.domains.run.trackers);
    expect(events.filter((e) => e.type === 'damaged')).toMatchObject([
      { actor: foe.id, amount: 1, source: BURNING, status: { id: BURNING, by: { id: first.id, def: first.def } }, lethal: true },
    ]);
    expect(events.filter((e) => e.type === 'killed')).toMatchObject([
      { killer: first.id, victim: foe.id, byParty: true, status: BURNING },
    ]);
    expect(events.filter((e) => e.type === 'died')).toMatchObject([{ actor: foe.id, cause: BURNING, killer: first.id }]);
    expect(state.domains.run.trackers['track.kills']).toMatchObject({
      kills: 1, byMonster: { [RAT]: 1 }, byActor: { [first.id]: 1 },
    });

    const direct = setup();
    expect(cast(direct.state, direct.first, direct.foe, ABILITY_EMBER_BOLT.id)).toContainEqual(expect.objectContaining({
      type: 'killed', killer: direct.first.id, victim: direct.foe.id,
    }));
    for (const key of ['track.kills', 'track.xp']) {
      expect(state.domains.run.trackers[key]).toEqual(direct.state.domains.run.trackers[key]);
    }
    for (const run of [state, direct.state]) {
      expect(run.domains.run.trackers['track.codex']).toMatchObject({ [RAT]: expect.arrayContaining(['killed']) });
    }
    expect(state.domains.run.rewards.atRisk.trophies).toBe(direct.state.domains.run.rewards.atRisk.trophies);
    const liveKills = runKills(state);
    for (const id of state.party) (state.entities[id] as ActorEntity).actor.hp = 0;
    step(state, [], { decide: waitDecide });
    expect(runResult(state).extras['track.kills']).toMatchObject({ kills: liveKills });
  });

  it('uses the lethal stack and leaves later competing statuses out of the cause', () => {
    const { state, first, second, foe } = setup();
    foe.actor.hp = 2;
    applyStatus(state, foe, BLEEDING, 3, ignore, 1, false, first);
    applyStatus(state, foe, BLEEDING, 3, ignore, 1, false, second);
    applyStatus(state, foe, POISONED, 3, ignore, 1, false, first);
    const events = nextTurn(state, foe);
    expect(events.filter((e) => e.type === 'damaged')).toMatchObject([
      { source: BLEEDING, amount: 1, status: { id: BLEEDING, by: { id: first.id } } },
      { source: BLEEDING, amount: 1, status: { id: BLEEDING, by: { id: second.id } }, lethal: true },
    ]);
    expect(events.filter((e) => e.type === 'killed')).toMatchObject([{ killer: second.id, status: BLEEDING }]);
    expect(events.filter((e) => e.type === 'died')).toMatchObject([{ cause: BLEEDING, killer: second.id }]);
  });

  it.each(['other applier', 'unknown', 'absent'] as const)('refreshes ownership with %s', (applier) => {
    const { state, first, second, foe } = setup();
    const missing = { ...second, id: 9999 };
    applyStatus(state, foe, BURNING, 4, ignore, 2, false, first);
    applyStatus(state, foe, BURNING, 2, ignore, 1, false,
      applier === 'other applier' ? second : applier === 'absent' ? missing : undefined);
    expect(foe.stats?.statuses[0]).toMatchObject({ remaining: 4, potency: 2 });
    const restored = deserialize(serialize(state));
    const events = nextTurn(restored, restored.entities[foe.id] as ActorEntity);
    if (applier === 'other applier') {
      expect(events.filter((e) => e.type === 'killed')).toMatchObject([{ killer: second.id, victim: foe.id }]);
    } else {
      expect(events.filter((e) => e.type === 'killed')).toEqual([]);
    }
    expect(events.filter((e) => e.type === 'died')).toMatchObject([
      { cause: BURNING, killer: applier === 'other applier' ? second.id : null },
    ]);
  });

  it.each(['near', 'far', 'other floor', 'fallen'] as const)('uses normal kill benefits with the killer %s', (location) => {
    const { state, first, second, foe } = setup(true);
    first.actor.hp = 4;
    first.actor.cooldowns = { [ABILITY_REAVER_REND.id]: 8 };
    applyStatus(state, foe, BLEEDING, 3, ignore, 1, false, first);
    if (location === 'far') moveEntity(state, first.id, 'd1', { x: 12, y: 1 });
    if (location === 'other floor') {
      addFloor(state, 'd2', parseFloorText(ROOM));
      moveEntity(state, first.id, 'd2', { x: 1, y: 1 });
    }
    if (location === 'fallen') first.actor.hp = 0;
    const events = nextTurn(state, foe);
    const xp = events.filter((e) => e.type === 'xpGained' && e.reason === 'kill');
    expect(xp.map((e) => 'actor' in e && e.actor)).toEqual(
      location === 'near' || location === 'far' ? [first.id, second.id] : [second.id],
    );
    expect(events.filter((e) => e.type === 'killed')).toMatchObject([{ killer: first.id, byParty: true }]);
    expect(state.domains.run.rewards.atRisk.trophies).toBeGreaterThan(0);
    expect(state.domains.run.trackers['track.codex']).toMatchObject({ [RAT]: expect.arrayContaining(['killed']) });
    expect(events.filter((e) => e.type === 'abilityTriggered')).toMatchObject(location === 'fallen' ? [] : [
      { actor: first.id, ability: ABILITY_BLOOD_TITHE.id },
    ]);
    expect(events.filter((e) => e.type === 'cooldownCut')).toMatchObject(location === 'fallen' ? [] : [
      { actor: first.id, ability: ABILITY_REAVER_REND.id, turns: 2 },
    ]);
  });

  it('names the lethal stack applier when a party member falls', () => {
    const { state, first, foe } = setup();
    const other = spawnMonster(state, RAT, 'd1', { x: 5, y: 1 }) as ActorEntity;
    first.actor.hp = 1;
    applyStatus(state, first, BLEEDING, 3, ignore, 1, false, foe);
    applyStatus(state, first, BLEEDING, 3, ignore, 1, false, other);
    const events = nextTurn(state, first);
    const fell = events.find((e) => e.type === 'fell');
    expect(fell?.killer).toMatchObject({ kind: 'status', def: BLEEDING, source: { id: foe.id } });
    expect(deathPredicate(fell?.killer ?? null)).toBe('died bleeding by a gloam rat');
    expect(events.filter((e) => e.type === 'killed')).toMatchObject([
      { killer: foe.id, victim: first.id, status: BLEEDING, byParty: false },
    ]);
    expect(runKills(state)).toBe(0);
  });

  it('reports actual healing with the status applier and produces no kill when a ward absorbs the tick', () => {
    const { state, first, second, foe } = setup();
    first.actor.hp = statValue(state, first, 'hp') - 1;
    applyStatus(state, first, 'status.renewing', 3, ignore, 4, false, second);
    const heals = nextTurn(state, first).filter((e) => e.type === 'healed');
    expect(heals).toMatchObject([{ actor: first.id, amount: 1, status: { id: 'status.renewing', by: { id: second.id } } }]);
    applyStatus(state, foe, 'status.warded', 3, ignore, 1, false, undefined, 4);
    applyStatus(state, foe, BURNING, 3, ignore, 1, false, first);
    const events = nextTurn(state, foe);
    expect(events).toContainEqual(expect.objectContaining({ type: 'shieldAbsorbed', actor: foe.id, source: BURNING }));
    expect(events.some((e) => e.type === 'killed' || e.type === 'died' || e.type === 'damaged')).toBe(false);
  });

  it('records self-applied healing through a save and clears it on a source-less refresh', () => {
    const { state, first, second } = setup();
    const renewing = 'status.renewing';
    const effect = (actor: ActorEntity) => ({ type: 'healed', actor: actor.id, status: expect.objectContaining({ id: renewing }), amount: 1 });
    first.actor.hp = statValue(state, first, 'hp') - 5;
    applyStatus(state, first, renewing, 6, ignore, 1, false, first);
    expect(first.stats?.statuses[0]).toMatchObject({ selfApplied: true });
    const loaded = deserialize(serialize(state));
    const restored = loaded.entities[first.id] as ActorEntity;
    expect(nextTurn(loaded, restored)).toContainEqual(expect.objectContaining({
      ...effect(restored), origin: { kind: 'status', actor: restored.id },
    }));
    applyStatus(state, first, renewing, 6, ignore, 1, false, second);
    expect(first.stats?.statuses[0]?.selfApplied).toBeUndefined();
    expect(nextTurn(state, first)).toContainEqual(expect.objectContaining({
      ...effect(first), origin: { kind: 'status', actor: second.id },
    }));
    applyStatus(state, first, renewing, 6, ignore, 1, false);
    expect(first.stats?.statuses[0]?.by).toBeUndefined();
    expect(nextTurn(state, first)).toContainEqual(expect.objectContaining({
      ...effect(first), origin: { kind: 'status', actor: null },
    }));
  });

  it('does not award any kill when a survival ability intercepts lethal status damage', () => {
    const { state, first, second, foe } = setup();
    first.adventurer?.abilities?.push(ABILITY_VANGUARD_UNYIELDING.id);
    first.actor.hp = 1;
    second.actor.energy = 100;
    applyStatus(state, first, BURNING, 3, ignore, 1, false, foe);
    const events = nextTurn(state, first);
    expect(events).toContainEqual(expect.objectContaining({
      type: 'abilityTriggered', actor: first.id, ability: ABILITY_VANGUARD_UNYIELDING.id,
    }));
    expect(first.actor.hp).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'killed' || e.type === 'fell')).toBe(false);
  });

  it('retains the previous applier when a refresh is blocked', () => {
    const { state, first, second, foe } = setup();
    expect(applyStatus(state, foe, 'status.stunned', 2, ignore, 1, false, first)).toBe(true);
    expect(applyStatus(state, foe, 'status.steadied', 4, ignore, 1, false)).toBe(true);
    expect(applyStatus(state, foe, 'status.stunned', 3, ignore, 1, true, second)).toBe(false);
    expect(foe.stats?.statuses.find((s) => s.status === 'status.stunned')).toMatchObject({
      remaining: 2, by: { id: first.id, def: first.def },
    });
  });

  it('credits a status applied by a zone separately from its pulse when the owner leaves the floor', () => {
    const { state, first, foe } = setup();
    foe.actor.hp = 2;
    const pulse: Omit<SimEvent, 'turn'>[] = [];
    createGroundZone(state, {
      floor: foe.floor, pos: foe.pos, radius: 0, turns: 3, source: 'test.zone', name: 'Test Zone',
      faction: 'party', owner: first.id, affects: 'foes',
      effects: [{ kind: 'damage', amount: 1 }, { kind: 'applyStatus', status: BURNING, turns: 3 }],
    }, (e) => pulse.push(e));
    expect(pulse.filter((e) => e.type === 'damaged')).toEqual([
      { type: 'damaged', actor: foe.id, actorDef: 'monster.gloam_rat', source: 'test.zone', amount: 1, origin: { kind: 'zone', actor: first.id } },
    ]);
    addFloor(state, 'd2', parseFloorText(ROOM));
    moveEntity(state, first.id, 'd2', { x: 1, y: 1 });
    const events = nextTurn(state, foe);
    expect(events.filter((e) => e.type === 'killed')).toMatchObject([
      { killer: first.id, victim: foe.id, status: BURNING },
    ]);
    expect(events.filter((e) => e.type === 'damaged')).toMatchObject([
      { source: BURNING, status: { id: BURNING, by: { id: first.id } }, amount: 1, lethal: true },
    ]);
  });

  it('does not award status credit for unrelated lethal damage while Burning is active', () => {
    const { state, first, foe } = setup();
    attachBundle(state, foe, INDEPENDENT_DAMAGE.id);
    applyStatus(state, foe, BURNING, 3, ignore, 1, false, first);
    const events = nextTurn(state, foe);
    expect(events.filter((e) => e.type === 'died')).toMatchObject([{ cause: 'combat.unknown', killer: null }]);
    expect(events.filter((e) => e.type === 'killed')).toEqual([]);
  });
});
