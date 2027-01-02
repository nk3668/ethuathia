import { describe, expect, it } from 'vitest';
import { MONSTERS } from '../../src/content';
import { BOSS_TROPHIES } from '../../src/content/bossTrophies';
import { applyRunResult, buildRunConfig, decodeSave, encodeSave, newProfile } from '../../src/meta';
import { setHonourPlace } from '../../src/meta/bossTrophies';
import { createRun, deserialize, emptyRunResult, runResult, serialize, spawnMonster, step } from '../../src/sim';
import { killActor } from '../../src/sim/combat/death';
import type { SimEvent } from '../../src/sim/events';
import { reduceTrackers } from '../../src/sim/run/trackers';
import { getStat } from '../../src/sim/stats/getStat';
import { isStatId } from '../../src/sim/stats/statIds';
import type { ActorEntity, RunOutcome, RunState } from '../../src/sim';

const GRAN = 'monster.gran_hollowmoss';
const FOREMAN = 'monster.foreman_dunmarrow';
const TIDE = 'monster.tidemarshal';
const ETHAN = 'monster.ethan';

function partyLeader(state: RunState): ActorEntity {
  const id = state.party[0];
  const actor = id === undefined ? undefined : state.entities[id];
  if (actor?.actor === undefined) throw new Error('expected a party leader');
  return actor as ActorEntity;
}

function result(monsters: readonly string[], outcome: RunOutcome = 'retreat') {
  return {
    ...emptyRunResult(outcome),
    extras: {
      'track.kills': { byMonster: Object.fromEntries(monsters.map((monster) => [monster, 1])) },
      'run.bossTrophies': monsters.map((monster) => ({
        monster, depth: 4, party: ['Mira', 'Iven'], survivors: outcome === 'wipe' ? [] : ['Mira'],
      })),
    },
  };
}

describe('Guild Hall boss trophies', () => {
  it('authors one valid, distinct trophy per unique, including Ethan', () => {
    const uniques = MONSTERS.all().filter((monster) => monster.unique === true).map((monster) => monster.id);
    expect(Object.keys(BOSS_TROPHIES).sort()).toEqual(uniques.sort());
    expect(uniques).toHaveLength(17);
    expect(uniques).toContain(ETHAN);
    const definitions = Object.values(BOSS_TROPHIES);
    expect(new Set(definitions.map((def) => def.name)).size).toBe(uniques.length);
    expect(new Set(definitions.map((def) => def.inscription)).size).toBe(uniques.length);
    expect(definitions.every((def) => isStatId(def.stat) && def.amount > 0 && def.amount <= 2)).toBe(true);
  });

  it('fills vacant hooks once per trophy and keeps the first story through repeats and saves', () => {
    const fresh = newProfile();
    const credited = applyRunResult(fresh, result([GRAN, FOREMAN, TIDE, ETHAN], 'wipe'));
    expect(credited.codex.trophyRoom.places).toEqual([GRAN, FOREMAN, TIDE]);
    const cleared = setHonourPlace(credited, 1, null);
    const next = applyRunResult(cleared, result([GRAN]));
    expect(next.codex.trophyRoom.places).toEqual([GRAN, null, TIDE]);
    expect(next.codex.kills[GRAN]).toBe(2);
    expect(next.codex.trophyRoom.records[GRAN]?.first).toEqual({ depth: 4, party: ['Mira', 'Iven'], survivors: [], outcome: 'wipe' });
    expect(next.codex.trophyRoom.records[ETHAN]).toBeDefined();
    expect(decodeSave(encodeSave(next, 1))).toMatchObject({ ok: true, profile: { codex: next.codex } });
    expect(setHonourPlace(next, 0, TIDE).codex.trophyRoom.places).toEqual([TIDE, null, GRAN]);
    expect(setHonourPlace(next, 1, 'monster.sump_matron')).toBe(next);
  });

  it('backfills known counts and older unknown counts without creating a first story', () => {
    const fresh = newProfile();
    const save = JSON.parse(encodeSave(fresh, 1));
    save.slices.codex = {
      version: 2,
      data: { entries: { [ETHAN]: ['killed'], [TIDE]: ['seen'] }, kills: { [GRAN]: 3 } },
    };
    const loaded = decodeSave(JSON.stringify(save));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.profile.codex.trophyRoom).toEqual({
      records: { [GRAN]: { first: null }, [ETHAN]: { first: null, unknownLegacyKills: true } },
      places: [null, null, null],
    });
    const next = applyRunResult(loaded.profile, result([GRAN, ETHAN]));
    expect(next.codex.kills[GRAN]).toBe(4);
    expect(next.codex.trophyRoom).toEqual(loaded.profile.codex.trophyRoom);
  });

  it('waits for credited kills even when the Codex saw or marked a unique killed', () => {
    const visited = applyRunResult(newProfile(), {
      ...emptyRunResult('retreat'),
      extras: { 'track.codex': { [ETHAN]: ['killed'], [GRAN]: ['seen'] } },
    });
    expect(visited.codex.trophyRoom.records).toEqual({});
    expect(buildRunConfig(visited, visited.prepare.choices, 1).runModifiers).toBeUndefined();
  });

  it('applies displayed bonuses at launch and evaluates returning and fleeing gates during play', () => {
    const fresh = newProfile();
    const collected = applyRunResult(fresh, result([GRAN, TIDE, ETHAN]));
    const seed = 7;
    const active = createRun(buildRunConfig(collected, collected.prepare.choices, seed), seed);
    const baseline = createRun(buildRunConfig(fresh, fresh.prepare.choices, seed), seed);
    const hero = partyLeader(active);
    const base = partyLeader(baseline);
    expect(getStat(active, hero, 'hp').value).toBe(getStat(baseline, base, 'hp').value + 1);
    expect(getStat(active, hero, 'speed').value).toBe(getStat(baseline, base, 'speed').value);
    expect(getStat(active, hero, 'evasion').value).toBe(getStat(baseline, base, 'evasion').value);
    step(active, [{ type: 'retreat' }]);
    expect(getStat(active, hero, 'speed').value).toBe(getStat(baseline, base, 'speed').value + 2);
    if (hero.ai === undefined) throw new Error('expected an adventurer AI');
    hero.ai.memory.fleeing = { since: active.turn, lastSeen: active.turn, held: 0 };
    expect(getStat(active, hero, 'evasion').value).toBe(getStat(baseline, base, 'evasion').value + 1);
    const removed = setHonourPlace(collected, 0, null);
    const next = buildRunConfig(removed, removed.prepare.choices, seed);
    expect(next.runModifiers).toHaveLength(2);
    expect(active.config.runModifiers).toHaveLength(3);
  });

  it('settles the first credited floor from combat after a saved and resumed expedition', () => {
    const profile = newProfile();
    const floor = ['##########', '#@.......#', '##########'];
    const config = buildRunConfig(profile, profile.prepare.choices, 1);
    const state = createRun({ ...config, depth: 2, floorTexts: [floor, floor], monsters: false }, 1);
    const killer = partyLeader(state);
    const victim = spawnMonster(state, GRAN, killer.floor, { x: 4, y: 1 }) as ActorEntity;
    victim.actor.hp = 0;
    const events: SimEvent[] = [];
    killActor(state, victim, (event) => events.push({ ...event, turn: 1 } as SimEvent), { cause: 'combat.melee', killer });
    reduceTrackers(state, events);
    const resumed = deserialize(serialize(state));
    resumed.domains.run.end = { outcome: 'retreat', turn: 2, depth: 2, cause: 'Returned.' };
    const settled = applyRunResult(profile, runResult(resumed));
    const name = killer.adventurer?.name;
    expect(settled.codex.kills[GRAN]).toBe(1);
    expect(settled.codex.trophyRoom.records[GRAN]?.first).toEqual({ depth: 1, party: [name], survivors: [name], outcome: 'retreat' });
  });
});
