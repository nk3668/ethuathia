/**
 * Chart Fragments and Lost Charts in the run (ETH-300): arrivals, the relic, section outcomes,
 * mini-boss drops, and how Omens, wipes and reloads treat them.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CONTRACT_FAR_MUSTER,
  CONTRACT_RECOVER_RELIC,
  defineEncounter,
  DUNGEON_OLD_DELVE,
  DUNGEON_UNDERFOLD,
  ENCOUNTER_KIND,
  ENCOUNTERS,
  FEATURE_FOUNTAIN,
  ITEM_EMBER_RELIQUARY,
  LOST_CHARTS,
  SPARE_CHART,
  STRATA,
} from '../../src/content';
import type { EncounterOutcome } from '../../src/content';
import {
  checkInvariants,
  createRun,
  deserialize,
  ensureFloor,
  projectedRewards,
  reduceTrackers,
  runResult,
  serialize,
  step,
  wipeLoss,
} from '../../src/sim';
import type { ActorEntity, RunConfig, RunState, SimEvent } from '../../src/sim';
import { killActor } from '../../src/sim/combat/death';
import { floorIdAt } from '../../src/sim/floors/dungeon';
import { addToInventory } from '../../src/sim/items/inventory';
import { newItem } from '../../src/sim/items/instance';
import { contractReward, knownContractReward } from '../../src/sim/quests/contracts';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const FRIEND = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const ALL_CHARTS = LOST_CHARTS.all().map((c) => c.id);
const SKETCH = 'chart.rootwarden_sketch';
const WARREN = 'stratum.mycelial_warren';
const CISTERNS = 'stratum.drowned_cisterns';

/** Seeds whose Warren roll drops the chart, and doesn't. */
const DROP_SEED = 1;
const NO_DROP_SEED = 2;

function underfold(seed: number, extra: Partial<RunConfig> = {}): RunState {
  return createRun({ party: [HERO], dungeonId: DUNGEON_UNDERFOLD.id, ...extra }, seed);
}

/** Builds the last floor of `stratum` and returns its mini-boss. */
function warden(state: RunState, stratum: string): ActorEntity {
  const span = state.dungeon.strata.find((s) => s.stratum === stratum);
  if (span === undefined) throw new Error(`no ${stratum}`);
  ensureFloor(state, floorIdAt(span.to));
  const monster = STRATA.get(stratum).miniBoss?.monster;
  const boss = Object.values(state.entities).find((e) => e.def === monster);
  if (boss?.actor === undefined) throw new Error(`no ${String(monster)}`);
  return boss as ActorEntity;
}

/** Kills `boss` (by the hero, unless `killer` says otherwise) and folds the events into the trackers. */
function slay(state: RunState, boss: ActorEntity, killer?: ActorEntity): SimEvent[] {
  const events: SimEvent[] = [];
  boss.actor.hp = 0;
  killActor(state, boss, (e) => events.push({ ...e, turn: state.turn } as SimEvent), {
    cause: 'test',
    killer: killer ?? (state.entities[state.party[0] as number] as ActorEntity),
  });
  reduceTrackers(state, events);
  return events;
}

const slayOf = (state: RunState, stratum: string) => slay(state, warden(state, stratum));
const found = (events: SimEvent[]) => events.flatMap((e) => (e.type === 'lostChartFound' ? [e.chart] : []));
const awarded = (events: SimEvent[]) => events.reduce((n, e) => (e.type === 'fragmentsAwarded' ? n + e.amount : n), 0);
const atRisk = (state: RunState) => state.domains.run.rewards.atRisk.fragments ?? 0;

/**
 * Stands the Cisterns and the Fathoms in as spare carriers, so the spare rule is covered whatever the real strata
 * carry (ETH-311, ETH-312). Restored after each test.
 */
function spareCarriers(): void {
  const get = STRATA.get.bind(STRATA);
  vi.spyOn(STRATA, 'get').mockImplementation((id) => (id === CISTERNS || id === 'stratum.black_fathoms' ? { ...get(id), lostChart: SPARE_CHART } : get(id)));
}

/** The first `count` seeds for which every one of `strata`, killed in turn, finds a chart. */
function seedsDropping(strata: readonly string[], extra: Partial<RunConfig> = {}): number {
  for (let seed = 1; seed < 500; seed++) {
    const state = underfold(seed, extra);
    if (strata.every((s) => found(slayOf(state, s)).length === 1)) return seed;
  }
  throw new Error('no seed drops every chart');
}

describe('a mini-boss and its Lost Chart', () => {
  afterEach(() => vi.restoreAllMocks());

  it('drops it on one seed and not on another', () => {
    const drop = underfold(DROP_SEED);
    expect(found(slayOf(drop, WARREN))).toEqual([SKETCH]);
    expect(drop.domains.run.lostCharts).toEqual({ wardens: [WARREN], found: [SKETCH] });
    expect(drop.domains.run.trackers['track.fragments']).toEqual({ fragments: 0, found: [SKETCH] });
    expect(atRisk(drop)).toBe(0);
    expect(checkInvariants(drop)).toEqual([]);

    const none = underfold(NO_DROP_SEED);
    const events = slayOf(none, WARREN);
    expect(found(events)).toEqual([]);
    expect(awarded(events)).toBe(0);
  });

  it('never drops an owned chart, and pays 2 Fragments instead, on every seed', () => {
    for (const seed of [DROP_SEED, NO_DROP_SEED]) {
      const state = underfold(seed, { ownedLostCharts: [SKETCH] });
      const events = slayOf(state, WARREN);
      expect(found(events)).toEqual([]);
      expect(awarded(events)).toBe(2);
      expect(atRisk(state)).toBe(2);
    }
  });

  it('pays or drops once, whatever kills it again', () => {
    const state = underfold(DROP_SEED, { ownedLostCharts: [SKETCH] });
    const boss = warden(state, WARREN);
    const copy = structuredClone(boss);
    slay(state, boss);
    state.entities[copy.id] = copy;
    expect(awarded(slay(state, copy))).toBe(0);
    expect(atRisk(state)).toBe(2);
  });

  it('pays nothing for a kill that is not the party’s, or for an Old Delve mini-boss', () => {
    const state = underfold(DROP_SEED);
    const boss = warden(state, WARREN);
    const other = Object.values(state.entities).find((e) => e.monster !== undefined && e.id !== boss.id && e.actor !== undefined) as ActorEntity;
    expect(found(slay(state, boss, other))).toEqual([]);
    expect(state.domains.run.lostCharts).toBeUndefined();

    const delve = createRun({ party: [HERO], dungeonId: DUNGEON_OLD_DELVE.id }, 3);
    const events = slayOf(delve, 'stratum.upper_workings');
    expect(found(events)).toEqual([]);
    expect(awarded(events)).toBe(0);
    expect(delve.domains.run.lostCharts).toBeUndefined();
  });

  it('drops a spare the guild lacks and has not found this run, or pays when none is left', () => {
    spareCarriers();
    const allBut = (id: string) => ALL_CHARTS.filter((c) => c !== id);
    const owned = allBut('chart.champion_writ');
    const seed = seedsDropping([CISTERNS], { ownedLostCharts: owned });
    expect(found(slayOf(underfold(seed, { ownedLostCharts: owned }), CISTERNS))).toEqual(['chart.champion_writ']);

    // Every chart owned: no roll, 2 Fragments.
    for (const s of [seed, seed + 1, seed + 2]) {
      const events = slayOf(underfold(s, { ownedLostCharts: ALL_CHARTS }), CISTERNS);
      expect(found(events)).toEqual([]);
      expect(awarded(events)).toBe(2);
    }

    // Both spare carriers: the second never repeats the first.
    for (let s = 1; s <= 30; s++) {
      const state = underfold(s);
      const charts = [...found(slayOf(state, CISTERNS)), ...found(slayOf(state, 'stratum.black_fathoms'))];
      expect(new Set(charts).size).toBe(charts.length);
    }
  });

  it('pays 2 Fragments when a spare already turned up the chart it carries', () => {
    spareCarriers();
    const owned = ALL_CHARTS.filter((c) => c !== 'chart.bell_ledger');
    const seed = seedsDropping([CISTERNS], { ownedLostCharts: owned });
    const state = underfold(seed, { ownedLostCharts: owned });
    expect(found(slayOf(state, CISTERNS))).toEqual(['chart.bell_ledger']);
    const events = slayOf(state, 'stratum.ash_kilns');
    expect(found(events)).toEqual([]);
    expect(awarded(events)).toBe(2);
    expect(state.domains.run.lostCharts?.found).toEqual(['chart.bell_ledger']);
  });

  it('gives the Drowned Cisterns a chart of their own, for the Flue Charts', () => {
    const chart = 'chart.glassblower_folio';
    expect(STRATA.get(CISTERNS).lostChart).toBe(chart);
    const seed = seedsDropping([CISTERNS]);
    expect(found(slayOf(underfold(seed), CISTERNS))).toEqual([chart]);
    const owned = underfold(seed, { ownedLostCharts: [chart] });
    const events = slayOf(owned, CISTERNS);
    expect(found(events)).toEqual([]);
    expect(awarded(events)).toBe(2);
  });

  it('stops at two finds a run', () => {
    const strata = [WARREN, 'stratum.ash_kilns'];
    const third = 'stratum.salt_catacombs';
    const seed = seedsDropping([third]);
    let tried = false;
    for (let s = seed; s < seed + 400 && !tried; s++) {
      const state = underfold(s);
      if (!strata.every((id) => found(slayOf(state, id)).length === 1) || found(slayOf(underfold(s), third)).length !== 1) continue;
      tried = true;
      const events = slayOf(state, third);
      expect(found(events)).toEqual([]);
      expect(awarded(events)).toBe(0);
      expect(state.domains.run.lostCharts?.found).toHaveLength(2);
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(tried).toBe(true);
  });

  it('changes no other roll when the guild owns charts', () => {
    const chartless = (events: SimEvent[]) => events.filter((e) => e.type !== 'lostChartFound' && e.type !== 'fragmentsAwarded');
    const play = (extra: Partial<RunConfig>) => {
      const state = underfold(DROP_SEED, { party: [HERO, FRIEND], ...extra });
      const events = [...slayOf(state, WARREN), ...slayOf(state, CISTERNS), ...slayOf(state, 'stratum.ash_kilns')];
      for (let i = 0; i < 200; i++) events.push(...step(state, []));
      return { state, events: chartless(events) };
    };
    const a = play({});
    const b = play({ ownedLostCharts: ALL_CHARTS });
    expect(b.events).toEqual(a.events);
    expect(b.state.rng).toEqual(a.state.rng);
    expect(b.state.entities).toEqual(a.state.entities);
    expect(b.state.floors).toEqual(a.state.floors);
  });

  it('counts a warden’s award from its death events in the step the party falls, and a wipe keeps 75% rounded down', () => {
    const state = underfold(DROP_SEED, { ownedLostCharts: [SKETCH] });
    const boss = warden(state, WARREN);
    const hero = state.entities[state.party[0] as number] as ActorEntity;
    const events: SimEvent[] = [];
    const emit = (e: object) => events.push({ ...e, turn: state.turn } as SimEvent);
    for (const [dead, killer] of [
      [boss, hero],
      [hero, boss],
    ] as const) {
      dead.actor.hp = 0;
      killActor(state, dead, emit, { cause: 'test', killer });
    }
    // Not folded into the trackers yet, as when the run settles mid-step.
    const rewards = projectedRewards(state, events);
    expect(rewards.fragments).toBe(2);
    expect(2 - (wipeLoss(rewards, 'wipe').fragments ?? 0)).toBe(1);
    expect(wipeLoss(rewards, 'retreat').fragments).toBeUndefined();
    expect(wipeLoss({ fragments: 10 }, 'wipe').fragments).toBe(3);
  });

  it('keeps its finds through a save and reload', () => {
    const state = underfold(DROP_SEED);
    slayOf(state, WARREN);
    const loaded = deserialize(serialize(state));
    expect(loaded.domains.run.lostCharts).toEqual(state.domains.run.lostCharts);
    expect(runResult({ ...loaded, domains: { ...loaded.domains, run: { ...loaded.domains.run, end: { outcome: 'retreat', turn: 0, cause: '', depth: 1 } } } }).extras['track.fragments']).toEqual({ fragments: 0, found: [SKETCH] });
  });
});

/** Walks the hero down (or up) one floor by standing it on the stairs. */
function climb(state: RunState, dir: 'up' | 'down'): SimEvent[] {
  const hero = state.entities[state.party[0] as number] as ActorEntity;
  const stairs = Object.values(state.entities).find((e) => e.floor === hero.floor && e.feature?.kind === 'stairs' && e.feature.dir === dir);
  if (stairs === undefined) throw new Error(`no stairs ${dir} on ${hero.floor}`);
  hero.pos = { ...stairs.pos };
  return step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'stairs', dir } }]);
}

/** Descends to `depth`, returning the run's events. */
function descend(state: RunState, depth: number): SimEvent[] {
  const events: SimEvent[] = [];
  const hero = () => state.entities[state.party[0] as number] as ActorEntity;
  while (Number(hero().floor.slice(1)) < depth) events.push(...climb(state, 'down'));
  return events;
}

describe('first arrival in a deep stratum', () => {
  const bottom = (state: RunState) => state.dungeon.strata.at(-1)?.from as number;

  it('pays 4, 6, 8 and 12 in strata 4 to 7, once, and nothing above them', () => {
    const state = underfold(5, { monsters: false });
    const salt = state.dungeon.strata[3]?.from as number;
    descend(state, salt - 1);
    expect(atRisk(state)).toBe(0);
    const events = descend(state, bottom(state));
    expect(events.flatMap((e) => (e.type === 'stratumEntered' && e.fragments !== undefined ? [e.fragments] : []))).toEqual([4, 6, 8, 12]);
    expect(atRisk(state)).toBe(30);

    // Back up and down again, with a reload between: nothing more.
    const loaded = deserialize(serialize(state));
    while (Number((loaded.entities[loaded.party[0] as number] as ActorEntity).floor.slice(1)) > salt - 1) climb(loaded, 'up');
    descend(loaded, bottom(loaded));
    expect(atRisk(loaded)).toBe(30);
  });

  it('is multiplied by Omens and rounded down', () => {
    const bonus = { key: 'test.omen', source: { id: 'bundle.test', label: 'Omen' }, scope: 'party' as const, rewardBonus: 0.25 };
    const state = underfold(5, { monsters: false, runModifiers: [bonus] });
    descend(state, state.dungeon.strata[4]?.from as number);
    // (4 + 6) x 1.25 = 12.5
    expect(atRisk(state)).toBe(12);
  });
});

describe('the Underfold relic', () => {
  const RELIC = CONTRACT_RECOVER_RELIC.id;
  const bonuses = { key: 'test.guild', source: { id: 'bundle.test', label: 'Guild' }, scope: 'party' as const, contractBonus: 0.2, rewardBonus: 0.25 };

  it('pays 15 Fragments on the full relic contract in the Underfold only', () => {
    const deep = underfold(1, { monsters: false, contracts: [RELIC] });
    expect(contractReward(RELIC, deep).fragments).toBe(15);
    expect(knownContractReward(RELIC, deep).reward.fragments).toBe(15);
    const delve = createRun({ party: [HERO], contracts: [RELIC], monsters: false }, 1);
    expect(contractReward(RELIC, delve).fragments).toBeUndefined();
    expect(contractReward(CONTRACT_FAR_MUSTER.id, deep).fragments).toBeUndefined();
  });

  it('skips the Guild contract bonus, takes Omens, and is lost when its bearer falls', () => {
    const state = underfold(1, { party: [HERO, FRIEND], monsters: false, contracts: [RELIC], runModifiers: [bonuses] });
    expect(contractReward(RELIC, state).fragments).toBe(15);
    step(state, []);
    const bearer = state.entities[state.party[1] as number] as ActorEntity;
    addToInventory(bearer, newItem(ITEM_EMBER_RELIQUARY.id, 1));
    step(state, []);
    // 15 x 1.25 = 18.75
    expect(atRisk(state)).toBe(18);
    bearer.actor.hp = 0;
    step(state, []);
    expect(atRisk(state)).toBe(0);
  });
});

describe('a section’s Fragments', () => {
  const register = (id: string, outcome: EncounterOutcome) =>
    ENCOUNTERS.has(id)
      ? ENCOUNTERS.get(id)
      : defineEncounter({
          id,
          name: 'Test Section',
          description: 'A test reward.',
          tags: ['fountain'],
          feature: FEATURE_FOUNTAIN.id,
          reach: 'on',
          uses: 1,
          outcome,
          verb: { base: 'claim', present: 'claims', gerund: 'claiming' },
        });

  it.each([
    ['encounter.test_fragments', { kind: 'fragments', amount: 8 }],
    ['encounter.test_fragments_all', { kind: 'all', outcomes: [{ kind: 'gold', amount: 1 }, { kind: 'fragments', amount: 8 }] }],
    ['encounter.test_fragments_table', { kind: 'table', rollAt: 'use', entries: [{ id: 'row', weight: 1, outcome: { kind: 'fragments', amount: 8 } }] }],
  ] as const)('are awarded once by %s, in either dungeon', (id, outcome) => {
    register(id, outcome as EncounterOutcome);
    for (const dungeonId of [DUNGEON_OLD_DELVE.id, DUNGEON_UNDERFOLD.id]) {
      const room = ['#####', '#<@.#', '#####'];
      const state = createRun({ party: [HERO], dungeonId, floorText: room, depth: 1, monsters: false, placedEncounters: [{ encounter: id, depth: 1, pos: { x: 3, y: 1 } }] }, 2);
      const hero = state.entities[state.party[0] as number] as ActorEntity;
      hero.pos = { x: 3, y: 1 };
      const use = () => step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'interact' } }]);
      expect(awarded(use())).toBe(8);
      expect(atRisk(state)).toBe(8);
      const loaded = deserialize(serialize(state));
      expect(awarded(step(loaded, [{ type: 'playerAction', actor: hero.id, action: { id: 'interact' } }]))).toBe(0);
      expect(atRisk(loaded)).toBe(8);
    }
  });

  it('need limited uses', () => {
    const def = register('encounter.test_fragments', { kind: 'fragments', amount: 8 });
    expect(ENCOUNTER_KIND.schema.safeParse({ ...def, uses: 'unlimited' }).success).toBe(false);
    expect(ENCOUNTER_KIND.schema.safeParse(def).success).toBe(true);
  });
});
