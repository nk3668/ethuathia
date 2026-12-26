/**
 * Bounty givers found in the dungeon (ETH-030): where they are placed (generation only, many seeds), what
 * taking one does and counts, the walk to one and its limits, and that what a giver holds is secret until
 * it is used (docs/ARCHITECTURE.md §11.6). Fixed seeds, hand-built maps.
 */
import { describe, expect, it } from 'vitest';
import { BOUNTIES, BOUNTY_GIVER_IDS, BOUNTY_GIVER_PLEAS, BOUNTY_GIVER_WINDOWS, bountyType, defineBounty, ENCOUNTERS, STRATA } from '../../src/content';
import type { BountyDef } from '../../src/content';
import {
  checkInvariants,
  chooseRule,
  createRun,
  deserialize,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  RENOWN,
  runResult,
  serialize,
  snapshot,
  spawnMonster,
  stateHash,
  step,
  TROPHIES,
  waitDecide,
  wipeLoss,
} from '../../src/sim';
import type { ActorEntity, AiActor, BountyRecord, Command, Entity, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { planFloor } from '../../src/sim/floors/dungeon';
import { floorSpan } from '../../src/sim/floors/stratum';
import { syncQuests, takeFoundBounty } from '../../src/sim/quests/bounties';
import { bountyGiversOn } from '../../src/sim/quests/bountyGivers';
import type { GiverChoice } from '../../src/sim/quests/bountyGivers';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const HUNTER = 'tactic.bounty_hunter';
const CAGE = 'encounter.captive_cage';
const SHRINE = 'encounter.leaning_shrine';
const LETTER = 'encounter.last_letter';
const FOUNTAIN = 'encounter.fountain';
const RATS = 'bounty.found_gloam_rats';
const MOSSLINGS = 'bounty.found_mosslings';
const WATER = 'bounty.found_delve_water';
const SNARES = 'bounty.found_delve_snares';
const CARRY = 'bounty.found_delve_letter';
const RAT = 'monster.gloam_rat';
const OLD = 'dungeon.old_delve';
const UNDER = 'dungeon.underfold';

const found = () => BOUNTIES.all().filter((def) => def.found !== undefined);

interface Choice extends GiverChoice {
  depth: number;
  floor: string;
  stratum: string;
}

/** Every giver a run holds, one per depth: the two sides of a fork each have their own, and a run walks one. */
function givers(config: Partial<RunConfig>, seed: number): { state: RunState; all: Choice[] } {
  const state = createRun({ party: [HERO], bountyEncounters: true, traps: true, ...config }, seed);
  const all = Object.values(state.dungeon.nodes).flatMap((node) =>
    bountyGiversOn(state, node.id).map((g) => ({ ...g, depth: node.depth, floor: node.id, stratum: floorSpan(state, node.id)?.stratum as string })),
  );
  return { state, all };
}

const SEEDS = 400;

describe('content', () => {
  it('gives every stratum of both dungeons two kills that any giver may ask', () => {
    for (const stratum of STRATA.all()) {
      const kills = found().filter((def) => bountyType(def) === 'kill' && def.found?.strata?.includes(stratum.id));
      expect(kills, stratum.id).toHaveLength(2);
      for (const def of kills) expect(def.found?.encounters).toEqual(BOUNTY_GIVER_IDS);
    }
  });

  it('asks the shrine for water or snares and the letter to be carried, below the board’s pay', () => {
    for (const [dungeon, kill, other] of [
      [OLD, { trophies: 10 }, { renown: 15 }],
      [UNDER, { trophies: 35 }, { renown: 50 }],
    ] as const) {
      const own = found().filter((def) => def.dungeon === dungeon);
      for (const def of own) expect(def.reward, def.id).toEqual(bountyType(def) === 'kill' ? kill : other);
      const asked = (encounter: string) =>
        own.filter((def) => bountyType(def) !== 'kill' && def.found?.encounters.includes(encounter)).map((def) => (def.objective.kind === 'count' ? def.objective.event : ''));
      expect(asked(SHRINE).sort()).toEqual(['encounterUsed', 'trapFound']);
      expect(asked(LETTER)).toEqual(['floorEntered']);
      expect(asked(CAGE)).toEqual([]);
    }
  });

  it('has a plea and a use once for each giver, which "use something" never seeks', () => {
    for (const id of BOUNTY_GIVER_IDS) {
      expect(ENCOUNTERS.get(id)).toMatchObject({ uses: 1, reach: 'adjacent', ai: { desire: 0 }, outcome: { kind: 'bounty' } });
      expect(BOUNTY_GIVER_PLEAS[id]).toBeTruthy();
    }
  });
});

describe('placement over many seeds', () => {
  const survey = (dungeonId: string) => Array.from({ length: SEEDS }, (_, i) => givers({ dungeonId }, i + 1));
  const old = survey(OLD);
  const under = survey(UNDER);

  it.each([
    ['the Old Delve', old, OLD],
    ['the Underfold', under, UNDER],
  ] as const)('keeps %s to about half the runs per window, inside its floors and never on a stratum’s last', (_, runs, dungeon) => {
    for (const window of BOUNTY_GIVER_WINDOWS[dungeon] ?? []) {
      let with_ = 0;
      const depths = new Set<number>();
      for (const { state, all } of runs) {
        const here = new Set(all.filter((g) => g.depth >= window.from && g.depth <= window.to).map((g) => g.depth));
        expect(here.size).toBeLessThanOrEqual(1);
        with_ += here.size;
        for (const depth of here) {
          depths.add(depth);
          expect(state.dungeon.strata.find((s) => depth >= s.from && depth <= s.to)?.to).not.toBe(depth);
        }
      }
      expect(with_ / SEEDS).toBeGreaterThan(0.42);
      expect(with_ / SEEDS).toBeLessThan(0.58);
      expect(Math.min(...depths)).toBeGreaterThanOrEqual(window.from);
      expect(Math.max(...depths)).toBeLessThanOrEqual(window.to);
      expect(depths.size).toBeGreaterThan(2);
    }
    const inside = (g: Choice) => (BOUNTY_GIVER_WINDOWS[dungeon] ?? []).some((w) => g.depth >= w.from && g.depth <= w.to);
    expect(runs.flatMap((r) => r.all).every(inside)).toBe(true);
  });

  it('asks for kills about three times in four, of creatures of the floor’s own stratum', () => {
    const all = [...old, ...under].flatMap((r) => r.all);
    const kills = all.filter((g) => bountyType(BOUNTIES.get(g.bounty)) === 'kill');
    expect(kills.length / all.length).toBeGreaterThan(0.67);
    expect(kills.length / all.length).toBeLessThan(0.83);
    for (const g of kills) expect(BOUNTIES.get(g.bounty).found?.strata).toContain(g.stratum);
    for (const g of all) expect(BOUNTIES.get(g.bounty).found?.encounters).toContain(g.encounter);
    for (const [runs, dungeon] of [[old, OLD], [under, UNDER]] as const) {
      expect(runs.flatMap((r) => r.all).filter((g) => BOUNTIES.get(g.bounty).dungeon !== dungeon)).toEqual([]);
    }
    expect(all.filter((g) => g.encounter === CAGE).every((g) => bountyType(BOUNTIES.get(g.bounty)) === 'kill')).toBe(true);
    // Each kind of request turns up.
    expect(new Set(all.map((g) => BOUNTIES.get(g.bounty).objective.kind === 'count' && (BOUNTIES.get(g.bounty).objective as { event: string }).event))).toEqual(
      new Set(['killed', 'encounterUsed', 'trapFound', 'floorEntered']),
    );
  });

  it('never gives a run the same giver or bounty twice, whichever side of a fork it takes', () => {
    let pairs = 0;
    for (const { all } of under) {
      const early = all.filter((g) => g.depth <= 8);
      const late = all.filter((g) => g.depth > 8);
      for (const a of early) {
        for (const b of late) {
          pairs++;
          expect(b.bounty).not.toBe(a.bounty);
          expect(b.encounter).not.toBe(a.encounter);
        }
      }
    }
    expect(pairs).toBeGreaterThan(50);
  });

  it('puts exactly those givers on the floors, on free tiles, and changes nothing else in a plan with them off', () => {
    let placed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { state, all } = givers({ dungeonId: OLD }, seed);
      const off = createRun({ party: [HERO], traps: true, dungeonId: OLD }, seed);
      for (const node of Object.values(state.dungeon.nodes)) {
        const plan = planFloor(state, node.id);
        const mine = plan.features.filter((f) => f.feature.kind === 'encounter' && BOUNTY_GIVER_IDS.includes(f.feature.encounter));
        const expected = all.filter((g) => g.floor === node.id);
        expect(mine.map((f) => f.feature.kind === 'encounter' && [f.feature.encounter, f.feature.data?.bounty])).toEqual(expected.map((g) => [g.encounter, g.bounty]));
        placed += mine.length;
        for (const f of mine) {
          expect(plan.features.filter((o) => o.pos.x === f.pos.x && o.pos.y === f.pos.y)).toHaveLength(1);
          expect((plan.spawns ?? []).some((s) => s.pos.x === f.pos.x && s.pos.y === f.pos.y)).toBe(false);
        }
        if (mine.length === 0) expect(plan).toEqual(planFloor(off, node.id));
      }
    }
    expect(placed).toBeGreaterThan(3);
  });

  it('places none with the switch off', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(givers({ dungeonId: OLD, bountyEncounters: undefined }, seed).all).toEqual([]);
    }
  });

  it('rules out water under Dry Wells 2 and snares without traps', () => {
    const events = (config: Partial<RunConfig>) =>
      new Set(
        Array.from({ length: 300 }, (_, i) => givers({ dungeonId: OLD, ...config }, i + 1).all)
          .flat()
          .map((g) => (BOUNTIES.get(g.bounty).objective as { event: string }).event),
      );
    const dry = events({ omens: [{ id: 'omen.dry_wells', rank: 2 }] });
    expect(dry).toContain('trapFound');
    expect(dry).not.toContain('encounterUsed');
    const bare = events({ traps: undefined });
    expect(bare).toContain('encounterUsed');
    expect(bare).not.toContain('trapFound');
  });

  it('asks a letter carried 3 floors only where the shallowest dungeon has them', () => {
    const carries = old.flatMap((r) => r.all).filter((g) => g.bounty === CARRY);
    expect(carries.length).toBeGreaterThan(0);
    // The Old Delve is never shallower than 9 floors, whatever this run rolled.
    expect(Math.max(...carries.map((g) => g.depth))).toBeLessThanOrEqual(6);
  });
});

// ---------------------------------------------------------------------------------------------
// On hand-built maps

const WIDTH = 40;

/** A walled one-row corridor with the adventurer at x = 1. */
function corridor(put: Record<number, string> = {}): string[] {
  const row = `#@${'.'.repeat(WIDTH - 3)}#`.split('');
  for (const [x, ch] of Object.entries(put)) row[Number(x)] = ch;
  return ['#'.repeat(WIDTH), row.join(''), '#'.repeat(WIDTH)];
}

interface Setup {
  giver?: string;
  bounty?: string;
  at?: number;
  hunter?: boolean;
  /** A hand-built dungeon instead of the one corridor. */
  floors?: string[][];
  config?: Partial<RunConfig>;
}

/** A run with one giver at x = `at`, the whole corridor known and the giver remembered. */
function setup({ giver = CAGE, bounty = RATS, at = 6, hunter = false, floors, config = {} }: Setup = {}) {
  const state = createRun(
    {
      party: [{ ...HERO, tactics: { habits: hunter ? [HUNTER] : [] } }],
      ...(floors === undefined ? { floorText: corridor(), depth: 1 } : { floorTexts: floors, depth: floors.length }),
      monsters: false,
      habitSlots: 1,
      bountyEncounters: true,
      placedEncounters: [{ encounter: giver, depth: 1, pos: { x: at, y: 1 }, data: { bounty } }],
      ...config,
    },
    7,
  );
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  const memory = getMemory(state, 'd1').terrain.cells;
  getFloor(state, 'd1').terrain.cells.forEach((t, i) => (memory[i] = t + 1));
  moveEntity(state, hero.id, 'd1', { x: Math.max(1, at - 3), y: 1 });
  step(state, [], { decide: waitDecide });
  moveEntity(state, hero.id, 'd1', { x: 1, y: 1 });
  return { state, hero };
}

const giverOf = (state: RunState): Entity => Object.values(state.entities).find((e) => e.feature?.kind === 'encounter' && BOUNTY_GIVER_IDS.includes(e.feature.encounter)) as Entity;
const choose = (state: RunState, actor: AiActor) => chooseRule({ state, actor });
const seeks = (state: RunState, actor: AiActor) => choose(state, actor)?.action === 'act.seek_bounty';
const of = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const bounties = (state: RunState) => state.domains.quests.bounties;
/** What the run's bounty tracker holds: the records the results, history and summary read. */
const records = (state: RunState) => (state.domains.run.trackers['track.bounties'] as { bounties: BountyRecord[] } | undefined)?.bounties;

/** Puts the adventurer beside the giver and has the player use it. */
function use(state: RunState, hero: AiActor): SimEvent[] {
  const giver = giverOf(state);
  moveEntity(state, hero.id, hero.floor, { x: giver.pos.x - 1, y: 1 });
  const commands: Command[] = [
    { type: 'possess', actor: hero.id },
    { type: 'playerAction', actor: hero.id, action: { id: 'interact' } },
  ];
  const events: SimEvent[] = [];
  for (let i = 0; i < 20 && !events.some((e) => e.type === 'encounterUsed'); i++) events.push(...step(state, i === 0 ? commands : []));
  expect(checkInvariants(state)).toEqual([]);
  events.push(...step(state, [{ type: 'release', actor: hero.id }]));
  return events;
}

/** A run that walks to the giver by itself and uses it. */
function walkAndUse(state: RunState): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < 60 && of(events, 'bountyFound').length === 0; i++) events.push(...step(state, []));
  return events;
}

/** Keeps a rat with 2 HP (hurt ones flee) beside the hero until `count` monsters have died. */
function hunt(state: RunState, hero: AiActor, count = 4): SimEvent[] {
  const events: SimEvent[] = [];
  // Away from the giver, so no rat stands on it.
  moveEntity(state, hero.id, hero.floor, { x: 15, y: 1 });
  for (let i = 0; i < 300 && of(events, 'killed').length < count; i++) {
    const beside = { x: hero.pos.x + 1, y: 1 };
    const rat = getFloor(state, 'd1').entities.find((id) => state.entities[id]?.def === RAT);
    if (rat === undefined) (spawnMonster(state, RAT, 'd1', beside) as ActorEntity).actor.hp = 2;
    else moveEntity(state, rat, 'd1', beside);
    events.push(...step(state, []));
  }
  return events;
}

/** One step's quest sync over events made up by the test. */
function sync(state: RunState, events: SimEvent[]): void {
  syncQuests(state, (e) => void events.push({ ...e, turn: state.turn } as SimEvent), events, true);
}

const killedRat = (state: RunState): SimEvent =>
  ({ type: 'killed', turn: state.turn, victim: 99, victimDef: RAT, killer: state.party[0], killerDef: 'class.vanguard', byParty: true, floor: 'd1', pos: { x: 3, y: 1 } }) as never;

describe('taking a giver’s bounty', () => {
  it('walks there, takes it without a slot, logs it and counts it in the status, record and results', () => {
    const { state, hero } = setup();
    expect(bounties(state)).toBeUndefined();
    expect(choose(state, hero)?.action).toBe('act.seek_bounty');
    // The trace names no bounty: the giver's is still secret.
    expect(choose(state, hero)?.detail).toBe('Go after a bounty: heading for a captive’s cage, 4 turns away');
    const events = walkAndUse(state);
    expect(of(events, 'bountyFound')).toMatchObject([{ actor: hero.id, encounter: CAGE, bounty: RATS, target: 4, reward: { trophies: 10 } }]);
    expect(of(events, 'bountiesTaken')).toEqual([]);
    expect(events.map((e) => describeEvent(e, () => 'Mira').text)).toContain(
      'The captive asks the party to pay back its captors, and slips away into the dark. Bounty: Gnawed rations (10 Trophies before Omens).',
    );
    expect(bounties(state)).toEqual([{ bounty: RATS, current: 0, target: 4, complete: false, found: true }]);
    expect(snapshot(state).domains.quests.bounties).toMatchObject([{ bounty: RATS, found: true, reward: { trophies: 10 } }]);
    expect(records(state)).toEqual([{ bounty: RATS, reward: { trophies: 10 }, complete: false }]);
    // Used up: nothing walks back to it.
    expect(seeks(state, hero)).toBe(false);
    for (let i = 0; i < 5; i++) expect(of(step(state, []), 'bountyFound')).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('counts kills from the use on, and pays them once', () => {
    const { state, hero } = setup({ config: { monsters: true } });
    use(state, hero);
    const events = hunt(state, hero, 6);
    expect(of(events, 'bountyProgress').map((e) => e.current)).toEqual([1, 2, 3]);
    expect(of(events, 'bountyCompleted')).toMatchObject([{ bounty: RATS, actor: hero.id, reward: { trophies: 10 } }]);
    expect(records(state)).toEqual([{ bounty: RATS, reward: { trophies: 10 }, complete: true }]);
  });

  it('counts nothing that happened earlier in the step it was taken in', () => {
    for (const [bounty, event] of [
      [RATS, killedRat],
      [SNARES, (s: RunState) => ({ type: 'trapFound', turn: s.turn, actor: s.party[0], trap: 'trap.snare', floor: 'd1', pos: { x: 3, y: 1 }, how: 'noticed' }) as never],
      [CARRY, (s: RunState) => ({ type: 'floorEntered', turn: s.turn, actor: s.party[0], floor: 'd2', depth: 2, firstVisit: true, floorType: null }) as never],
    ] as const) {
      const { state, hero } = setup();
      const events: SimEvent[] = [event(state)];
      // Both are in the step's events: only the use separates them.
      takeFoundBounty(state, bounty, hero.id, CAGE, (e) => void events.push({ ...e, turn: state.turn } as SimEvent));
      sync(state, events);
      expect(bounties(state)?.[0], bounty).toMatchObject({ current: 0 });
      sync(state, [event(state)]);
      expect(bounties(state)?.[0], bounty).toMatchObject({ current: 1 });
    }
  });

  it('does not count the use itself', () => {
    const id = 'bounty.test_found_kneel';
    if (!BOUNTIES.has(id)) {
      const def: BountyDef = {
        id,
        name: id,
        description: 'A test bounty that counts the shrine’s own use.',
        hint: 'Test.',
        tags: ['bounty'],
        dungeon: OLD,
        objective: { kind: 'count', event: 'encounterUsed', match: { encounter: SHRINE }, count: 2 },
        reward: { renown: 1 },
        found: { encounters: [SHRINE] },
      };
      defineBounty(def);
    }
    const { state, hero } = setup({ giver: SHRINE, bounty: id });
    const events = use(state, hero);
    expect(of(events, 'encounterUsed')).toHaveLength(1);
    expect(bounties(state)).toEqual([{ bounty: id, current: 0, target: 2, complete: false, found: true }]);
  });

  it('asks for a fountain the party hasn’t drunk from yet', () => {
    const { state, hero } = setup({
      giver: SHRINE,
      bounty: WATER,
      at: 8,
      config: {
        placedEncounters: [
          { encounter: FOUNTAIN, depth: 1, pos: { x: 3, y: 1 }, uses: 3, rolled: ['draught.still', 'draught.still', 'draught.still'] },
          { encounter: FOUNTAIN, depth: 1, pos: { x: 20, y: 1 }, uses: 3, rolled: ['draught.still', 'draught.still', 'draught.still'] },
          { encounter: SHRINE, depth: 1, pos: { x: 8, y: 1 }, data: { bounty: WATER } },
        ],
      },
    });
    const drink = (x: number) => {
      moveEntity(state, hero.id, 'd1', { x, y: 1 });
      const events: SimEvent[] = [];
      for (let i = 0; i < 20 && of(events, 'encounterUsed').length === 0; i++) {
        events.push(...step(state, [{ type: 'possess', actor: hero.id }, { type: 'playerAction', actor: hero.id, action: { id: 'interact' } }]));
      }
      events.push(...step(state, [{ type: 'release', actor: hero.id }]));
      return events;
    };
    drink(3);
    use(state, hero);
    expect(bounties(state)?.[0]).toMatchObject({ current: 0, target: 1 });
    expect(of(drink(3), 'bountyCompleted')).toEqual([]);
    const renown = state.domains.run.rewards.atRisk[RENOWN] ?? 0;
    expect(of(drink(20), 'bountyCompleted')).toMatchObject([{ bounty: WATER, reward: { renown: 15 } }]);
    expect((state.domains.run.rewards.atRisk[RENOWN] ?? 0) - renown).toBe(15);
  });

  it('counts 2 hidden traps for the snares', () => {
    const { state, hero } = setup({ giver: SHRINE, bounty: SNARES });
    use(state, hero);
    const found = { type: 'trapFound', turn: state.turn, actor: hero.id, trap: 'trap.snare', floor: 'd1', pos: { x: 3, y: 1 }, how: 'noticed' } as never;
    const first: SimEvent[] = [found];
    sync(state, first);
    expect(of(first, 'bountyProgress')).toMatchObject([{ current: 1, target: 2 }]);
    const second: SimEvent[] = [found];
    sync(state, second);
    expect(of(second, 'bountyCompleted')).toMatchObject([{ bounty: SNARES }]);
  });

  it('pays the letter 3 new floors deeper', () => {
    const stairs = ['########', '#<@.>..#', '########'];
    const { state, hero } = setup({ giver: LETTER, bounty: CARRY, at: 6, floors: [stairs, stairs, stairs, stairs] });
    use(state, hero);
    const events: SimEvent[] = [];
    for (let i = 0; i < 200 && of(events, 'bountyCompleted').length === 0; i++) events.push(...step(state, []));
    expect(of(events, 'bountyProgress').map((e) => e.current)).toEqual([1, 2]);
    expect(of(events, 'bountyCompleted')).toMatchObject([{ bounty: CARRY, reward: { renown: 15 } }]);
    expect(state.domains.floors.deepest).toBe(4);
  });

  it('stands beside a board bounty without touching it', () => {
    const { state, hero } = setup({ config: { bounties: ['bounty.delve_floor'] } });
    const events = walkAndUse(state);
    expect(of(events, 'bountyFound')).toHaveLength(1);
    expect(bounties(state)?.map((b) => [b.bounty, b.found])).toEqual([
      ['bounty.delve_floor', undefined],
      [RATS, true],
    ]);
    expect(records(state)?.map((b) => b.bounty)).toEqual(['bounty.delve_floor', RATS]);
    expect(checkInvariants(state)).toEqual([]);
    expect(seeks(state, hero)).toBe(false);
  });

  it('survives a save before and after the use', () => {
    const before = setup();
    const loaded = deserialize(serialize(before.state));
    const a = walkAndUse(before.state);
    const b = walkAndUse(loaded);
    expect(b).toEqual(a);
    expect(stateHash(loaded)).toBe(stateHash(before.state));
    const again = deserialize(serialize(before.state));
    expect(bounties(again)).toEqual(bounties(before.state));
    expect(records(again)).toEqual(records(before.state));
    for (let i = 0; i < 5; i++) expect(step(again, [])).toEqual(step(before.state, []));
  });

  it('loads a run saved before givers, which has none', () => {
    const { state } = setup();
    delete state.config.bountyEncounters;
    const saved = JSON.parse(serialize(state)) as { version: number };
    saved.version = 71;
    const loaded = deserialize(JSON.stringify(saved));
    expect(loaded.version).toBe(72);
    expect(loaded.config.bountyEncounters).toBeUndefined();
  });

  it.each([
    ['without Omens', 0, 10],
    ['with the Omen multiplier and not the Guild’s contract bonus', 1, 20],
  ] as const)('pays a finished one at risk, as a board bounty does: %s', (_, rewardBonus, paid) => {
    const mods = [{ key: 'test.mod', source: { id: 'bundle.test', label: 'Test' }, scope: 'party' as const, rewardBonus, contractBonus: 0.5 }];
    // The same kills, with a bounty that wants them and with one that doesn't.
    const [with_, without] = [RATS, MOSSLINGS].map((bounty) => {
      const run = setup({ bounty, config: { monsters: true, runModifiers: mods } });
      use(run.state, run.hero);
      hunt(run.state, run.hero);
      return run;
    }) as [ReturnType<typeof setup>, ReturnType<typeof setup>];
    const atRisk = (state: RunState) => state.domains.run.rewards.atRisk[TROPHIES] ?? 0;
    expect(atRisk(with_.state) - atRisk(without.state)).toBe(paid);
    // A wipe loses its share of the bounty with the rest.
    const { state, hero } = with_;
    step(state, [{ type: 'possess', actor: hero.id }]);
    hero.actor.hp = 1;
    spawnMonster(state, 'monster.cavern_brute', 'd1', { x: hero.pos.x + 1, y: 1 });
    for (let i = 0; i < 200 && state.domains.run.end === null; i++) step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'wait' } }]);
    const result = runResult(state);
    expect(result.outcome).toBe('wipe');
    expect(result.atRisk[TROPHIES]).toBeGreaterThanOrEqual(paid);
    expect(result.lost).toEqual(wipeLoss(result.atRisk, 'wipe'));
  });
});

describe('the walk to a giver', () => {
  // It is used from the next tile, so the walk is x - 2 steps from x = 1.
  it.each([
    [false, 10, true],
    [false, 11, false],
    [true, 11, true],
    [true, 32, true],
    [true, 33, false],
  ] as const)('habit %s, a giver at x = %i: walks %s', (hunter, at, walks) => {
    const { state, hero } = setup({ hunter, at });
    expect(seeks(state, hero)).toBe(walks);
  });

  it.each(BOUNTY_GIVER_IDS)('goes to %s and uses it', (giver) => {
    const { state } = setup({ giver, bounty: giver === LETTER ? CARRY : RATS });
    expect(of(walkAndUse(state), 'bountyFound')).toMatchObject([{ encounter: giver }]);
  });

  it('makes none in a run without the switch', () => {
    const { state, hero } = setup({ hunter: true, config: { bountyEncounters: undefined } });
    expect(seeks(state, hero)).toBe(false);
  });

  const LIMITS: Record<string, (state: RunState, hero: AiActor) => void> = {
    fleeing: (state, hero) => (hero.ai.memory.fleeing = { since: state.turn, lastSeen: state.turn, held: 0 }),
    'below half HP': (_, hero) => (hero.actor.hp = 1),
    overloaded: (_, hero) => (hero.inventory = { items: [{ def: 'item.mending_draught', qty: 999 }] } as never),
    'heading home': (state) => (state.domains.run.leaving = { turn: state.turn, reason: 'order', by: null } as never),
    'past the floor’s turn limit': (state) => (state.turn += 100_000),
    'next to an enemy': (state) => void spawnMonster(state, 'monster.moss_tender', 'd1', { x: 2, y: 1 }),
    'an enemy in sight': (state) => void spawnMonster(state, RAT, 'd1', { x: 8, y: 1 }),
    'resting after flights': (state, hero) => {
      hero.actor.hp = Math.ceil(hero.actor.hp * 0.55);
      hero.ai.memory.fleeCycle = { episodes: 3, last: state.turn, restUntil: state.turn + 50 } as never;
    },
  };

  it.each(Object.keys(LIMITS))('makes none while %s', (name) => {
    const { state, hero } = setup({ hunter: true, config: { monsters: true } });
    expect(seeks(state, hero)).toBe(true);
    LIMITS[name]?.(state, hero);
    expect(seeks(state, hero)).toBe(false);
  });
});

describe('what a giver holds is secret until used', () => {
  /** Swaps the bounty the giver holds, in the entity and in what the party remembers of it. */
  function swap(state: RunState, bounty: string): void {
    for (const part of [
      giverOf(state).feature,
      ...Object.values(getMemory(state, 'd1').features).map((f) => f.feature),
    ]) {
      if (part?.kind === 'encounter' && BOUNTY_GIVER_IDS.includes(part.encounter)) part.data = { bounty };
    }
  }

  it.each([false, true])('decides, logs and shows the same whatever it holds (habit %s)', (hunter) => {
    const runs = [RATS, MOSSLINGS, WATER].map((bounty) => {
      const run = setup({ hunter, at: 9, config: { floorText: corridor() } });
      swap(run.state, bounty);
      return run;
    });
    const [first, ...others] = runs.map(({ state, hero }) => {
      const seen: unknown[] = [];
      // Up to the step of the use.
      for (let i = 0; i < 60; i++) {
        const decision = choose(state, hero);
        const events = step(state, []);
        const used = of(events, 'bountyFound').length > 0;
        if (used) break;
        seen.push({ decision, events, snapshot: snapshot(state), log: events.map((e) => describeEvent(e, () => 'Mira')) });
      }
      return { seen, used: bounties(state)?.map((b) => b.bounty) };
    });
    expect(first?.seen.length).toBeGreaterThan(3);
    expect(JSON.stringify(first?.seen)).not.toContain('bounty.found');
    for (const other of others) expect(other.seen).toEqual(first?.seen);
    // And each did hand its own over at the end.
    expect([first?.used, ...others.map((o) => o.used)]).toEqual([[RATS], [MOSSLINGS], [WATER]]);
  });
});
