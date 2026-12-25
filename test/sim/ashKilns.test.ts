/**
 * The Ash Kilns (ETH-139) in play: the Cinder-flue's Gout of cinders, Kilnmaster Orsolt's Stoked buff as his own
 * flues live and die, the Old Delve deny, and the generated last Kilns floor, on hand-built maps with fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { STRATA } from '../../src/content';
import {
  checkInvariants,
  createRun,
  ensureFloor,
  getEntity,
  getFloor,
  killActor,
  spawnMonster,
  statValue,
  step,
  Terrain,
} from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { planFloor } from '../../src/sim/floors/dungeon';
import { STATS_LOG_TEXT } from '../../src/ui/shell/logText/stats';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const UNDERFOLD = 'dungeon.underfold';
const GOUT = 'ability.m_gout_of_cinders';
const ROOM = ['########################', '#......................#', '#......................#', '#......................#', '#......................#', '#......................#', '########################'];

function setup(): { state: RunState; hero: ActorEntity } {
  const floorText = ROOM.map((row, y) => (y === 3 ? row.slice(0, 1) + '@' + row.slice(2) : row));
  const state = createRun({ party: [HERO], floorText, depth: 1 }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  if (hero.ai !== undefined) {
    hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete hero.ai.tactics;
  }
  return { state, hero };
}

function run(state: RunState, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    all.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return all;
}

const statusIds = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);
const used = (events: SimEvent[], who: ActorEntity, ability: string) =>
  events.filter((e) => e.type === 'abilityUsed' && e.actor === who.id && e.ability === ability);
const stokedLines = (events: SimEvent[], who: ActorEntity, type: string) =>
  events.filter((e) => e.type === type && 'actor' in e && e.actor === who.id && 'status' in e && e.status === 'status.stoked');

describe('Gout of cinders', () => {
  it('the flue lays a patch on the hero, the hero burns, and it pays MP and recovers', () => {
    const { state, hero } = setup();
    const flue = spawnMonster(state, 'monster.cinder_flue', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const events = run(state, 3);
    expect(used(events, flue, GOUT)).toHaveLength(1);
    expect(flue.actor.mp).toBe(3);
    expect(flue.actor.cooldowns?.[GOUT]).toBeGreaterThan(0);
    expect(statusIds(hero)).toContain('status.burning');
    expect(statValue(state, hero, 'hp') - hero.actor.hp).toBeGreaterThan(0);
  });

  it('a flue out of MP lays nothing', () => {
    const { state } = setup();
    const flue = spawnMonster(state, 'monster.cinder_flue', 'd1', { x: 6, y: 3 }) as ActorEntity;
    flue.actor.mp = 0;
    expect(used(run(state, 4), flue, GOUT)).toHaveLength(0);
  });
});

describe("Orsolt's Stoked", () => {
  function boss(state: RunState): { orsolt: ActorEntity; flues: ActorEntity[] } {
    const orsolt = spawnMonster(state, 'monster.kilnmaster_orsolt', 'd1', { x: 21, y: 1 }, undefined, { groupId: 7 }) as ActorEntity;
    const flues = [
      spawnMonster(state, 'monster.cinder_flue', 'd1', { x: 21, y: 5 }, undefined, { groupId: 7 }) as ActorEntity,
      spawnMonster(state, 'monster.cinder_flue', 'd1', { x: 22, y: 5 }, undefined, { groupId: 7 }) as ActorEntity,
    ];
    return { orsolt, flues };
  }
  const kill = (state: RunState, who: ActorEntity) =>
    killActor(state, who, () => undefined, { cause: 'actor.adventurer', killer: getEntity(state, state.party[0] as number) });

  it('is fed while his flues live, logs the first application once, then ends within two turns of the last flue dying', () => {
    const { state } = setup();
    const { orsolt, flues } = boss(state);
    const fed = run(state, 4);
    expect(statusIds(orsolt)).toContain('status.stoked');
    expect(stokedLines(fed, orsolt, 'statusApplied')).toHaveLength(1);
    kill(state, flues[0] as ActorEntity);
    run(state, 3);
    expect(statusIds(orsolt)).toContain('status.stoked');
    kill(state, flues[1] as ActorEntity);
    const after = run(state, 3);
    expect(statusIds(orsolt)).not.toContain('status.stoked');
    expect(stokedLines(after, orsolt, 'statusExpired')).toHaveLength(1);
  });

  it('is not fed by a flue of another group, and is not fed with none at all', () => {
    const { state } = setup();
    const orsolt = spawnMonster(state, 'monster.kilnmaster_orsolt', 'd1', { x: 21, y: 1 }, undefined, { groupId: 7 }) as ActorEntity;
    spawnMonster(state, 'monster.cinder_flue', 'd1', { x: 21, y: 5 }, undefined, { groupId: 8 });
    run(state, 4);
    expect(statusIds(orsolt)).not.toContain('status.stoked');
    const lone = setup();
    const solo = spawnMonster(lone.state, 'monster.kilnmaster_orsolt', 'd1', { x: 21, y: 1 }) as ActorEntity;
    run(lone.state, 4);
    expect(statusIds(solo)).not.toContain('status.stoked');
  });

  it('hits harder and acts more often while Stoked', () => {
    const { state } = setup();
    const { orsolt } = boss(state);
    expect(statValue(state, orsolt, 'damage')).toBe(8);
    expect(statValue(state, orsolt, 'speed')).toBe(85);
    run(state, 4);
    expect(statusIds(orsolt)).toContain('status.stoked');
    expect(statValue(state, orsolt, 'damage')).toBe(11);
    expect(statValue(state, orsolt, 'speed')).toBe(102);
  });
});

describe('the log around Stoked', () => {
  it('stays quiet while Orsolt is out of the party\'s sight, and speaks once he is in view', () => {
    const quiet = setup();
    spawnMonster(quiet.state, 'monster.kilnmaster_orsolt', 'd1', { x: 21, y: 1 }, undefined, { groupId: 7 });
    spawnMonster(quiet.state, 'monster.cinder_flue', 'd1', { x: 21, y: 5 }, undefined, { groupId: 7 });
    const far = run(quiet.state, 4).filter((e) => e.type === 'statusApplied' && e.status === 'status.stoked');
    expect(far).toHaveLength(1);
    expect(far[0]).toMatchObject({ visible: false });
    expect(STATS_LOG_TEXT.statusApplied.quietWhen?.(far[0] as never)).toBe(true);

    const seen = setup();
    spawnMonster(seen.state, 'monster.kilnmaster_orsolt', 'd1', { x: 5, y: 3 }, undefined, { groupId: 7 });
    spawnMonster(seen.state, 'monster.cinder_flue', 'd1', { x: 5, y: 5 }, undefined, { groupId: 7 });
    const near = run(seen.state, 4).filter((e) => e.type === 'statusApplied' && e.status === 'status.stoked');
    expect(near).toHaveLength(1);
    expect(near[0]).not.toHaveProperty('visible');
    expect(STATS_LOG_TEXT.statusApplied.quietWhen?.(near[0] as never)).toBe(false);
  });
});

describe('the Old Delve', () => {
  it('never draws a stoker or a flue on the Lampless Galleries or the Buried Vigil', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const state = createRun({ party: [HERO], forks: {} }, seed);
      for (let depth = 1; depth <= Object.keys(state.dungeon.nodes).length; depth++) {
        ensureFloor(state, `d${depth}`);
        for (const id of getFloor(state, `d${depth}`).entities) {
          const def = getEntity(state, id).def;
          expect(def, `seed ${seed} floor ${depth}`).not.toBe('monster.kiln_stoker');
          expect(def, `seed ${seed} floor ${depth}`).not.toBe('monster.cinder_flue');
          expect(def, `seed ${seed} floor ${depth}`).not.toBe('monster.kilnmaster_orsolt');
        }
      }
    }
  });
});

describe('generated Kilns floors', () => {
  it('hold Orsolt and a complete guard on the last Kilns floor, in one group on floor tiles, on a fortress, with no shortfall', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const state = createRun({ party: [HERO], dungeonId: UNDERFOLD }, seed);
      const span = state.dungeon.strata.find((s) => s.stratum === STRATA.get('stratum.ash_kilns').id) as { from: number; to: number };
      const floorId = `d${span.to}`;
      const floor = ensureFloor(state, floorId);
      expect(floor.terrain.width, `seed ${seed}`).toBe(88);
      expect(floor.terrain.height, `seed ${seed}`).toBe(44);
      const all = getFloor(state, floorId).entities.map((id) => getEntity(state, id));
      const boss = all.filter((e) => e.def === 'monster.kilnmaster_orsolt');
      expect(boss, `seed ${seed}`).toHaveLength(1);
      expect(boss[0]?.monster?.overlay?.lootTier, `seed ${seed}`).toBe(3);
      const group = all.filter((e) => e.monster?.groupId === boss[0]?.monster?.groupId);
      const count = (def: string): number => group.filter((e) => e.def === def).length;
      expect(count('monster.cinder_flue'), `seed ${seed} flues`).toBe(2);
      expect(count('monster.kiln_stoker'), `seed ${seed} stokers`).toBeGreaterThanOrEqual(1);
      expect(count('monster.kiln_stoker'), `seed ${seed} stokers`).toBeLessThanOrEqual(2);
      expect(count('monster.clinker_automaton'), `seed ${seed} clinkers`).toBe(1);
      for (const e of group) {
        expect(floor.terrain.cells[e.pos.y * floor.terrain.width + e.pos.x], `seed ${seed} ${e.def}`).toBe(Terrain.Floor);
      }
      expect(planFloor(state, floorId).notes ?? [], `seed ${seed}`).toEqual([]);
    }
  });
});
