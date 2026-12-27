/**
 * The sim's core contract (docs/ARCHITECTURE.md §3.1 and §10): the same seed and the same commands
 * give the same state, and a save taken mid-run carries on exactly as if it had never been taken.
 */
import { NEUTRAL_PICKS } from '../../src/content';
import { describe, expect, it } from 'vitest';
import { createRun, deserialize, serialize, snapshot, stateHash, step } from '../../src/sim';
import type { Command, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';

const CONFIG: RunConfig = {
  party: [
    { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', tactics: NEUTRAL_PICKS },
    { name: 'Oren', classId: 'class.vanguard', raceId: 'race.human', tactics: NEUTRAL_PICKS },
  ],
  // A short floor turn cap sends the party down the stairs within the run, so floors are built
  // mid-run and the party sometimes splits across them.
  depth: 3,
  floorTurnCap: 30,
  // Recover the relic (ETH-024): the relic placed on the bottom floor, its pickup and the contract state.
  contracts: ['contract.recover_relic'],
  // Timed statuses with triggers, stacking and a speed change, so their ticking, expiry and
  // effects are covered by the hash and save checks (ETH-057).
  partyStatuses: [
    { status: 'status.hasted', turns: 30 },
    { status: 'status.regenerating', turns: 12 },
    { status: 'status.poisoned', turns: 5 },
    { status: 'status.poisoned', turns: 8, potency: 2 },
    { status: 'status.dazzled', turns: 50 },
  ],
  // Run-wide modifiers (ETH-115): a monster-side one that ends when the party leaves the first
  // floor, and a party-side one with a reward bonus and a flag that ends on a turn.
  runModifiers: [
    { key: 'test.swift_dark', source: { id: 'status.hasted', label: 'Swift Dark' }, scope: 'monsters', bundle: 'status.hasted', until: { floor: 'd1' } },
    { key: 'test.boon', source: { id: 'status.regenerating', label: 'Boon' }, scope: 'party', bundle: 'status.regenerating', potency: 0.5, flags: ['test.flag'], rewardBonus: 0.3, until: { turn: 60 } },
  ],
};

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

/** Party turns per run: long enough for two explorers to cover most of a floor. */
const STEPS = 100;

/** Take a state hash every this many steps, as well as at the end. */
const CHECK_EVERY = 20;

/**
 * The commands sent before step `i`: player actions for both members, one that may fail (a move
 * into whatever is east), and a malformed one that is rejected. The same for every seed.
 */
function commandsAt(state: RunState, i: number): Command[] {
  const [a, b] = state.party as [EntityId, EntityId];
  switch (i) {
    case 3:
      return [{ type: 'playerAction', actor: a, action: { id: 'wait' } }];
    case 8:
      return [{ type: 'playerAction', actor: b, action: { id: 'move', dir: { x: 1, y: 0 } } }];
    case 12:
      return [{ type: 'nonsense' } as unknown as Command];
    // Late enough that the party is below the first floor and can't walk out before the last check.
    case 85:
      return [{ type: 'retreat' }];
    // Tactics (ETH-162): swap picks mid-run, for one adventurer and for the party, and swap one back.
    case 30:
      return [{ type: 'setTactics', actor: b, role: 'tactic.tank', focus: 'tactic.strongest' }];
    case 55:
      return [
        { type: 'setTactics', formation: 'tactic.loose' },
        { type: 'setTactics', actor: a, habits: ['tactic.quick_to_quaff'] },
      ];
    case 62:
      return [{ type: 'setTactics', actor: b, role: 'tactic.damage' }];
    case 20:
      return [{ type: 'playerAction', actor: a, action: { id: 'stairs', dir: 'down' } }];
    case 41:
      return [
        { type: 'playerAction', actor: a, action: { id: 'move', dir: { x: 0, y: 1 } } },
        { type: 'playerAction', actor: b, action: { id: 'wait' } },
      ];
    default:
      return [];
  }
}

interface Played {
  /** Every step's events, in order. */
  events: SimEvent[][];
  /** The state hash every `CHECK_EVERY` steps and after the last. */
  hashes: string[];
}

/** Runs steps `from` up to (not including) `to` on `state`, sending `commandsAt` before each. */
function play(state: RunState, from: number, to: number): Played {
  const played: Played = { events: [], hashes: [] };
  for (let i = from; i < to; i++) {
    played.events.push(step(state, commandsAt(state, i)));
    if ((i + 1) % CHECK_EVERY === 0 || i + 1 === to) played.hashes.push(stateHash(state));
  }
  return played;
}

describe('determinism', () => {
  it(`gives the same state hash for the same seed and commands, for ${SEEDS.length} seeds`, () => {
    const finals = new Set<string>();
    for (const seed of SEEDS) {
      const first = play(createRun(CONFIG, seed), 0, STEPS);
      const second = play(createRun(CONFIG, seed), 0, STEPS);
      expect(second.hashes, `seed ${seed}`).toEqual(first.hashes);
      expect(second.events, `seed ${seed}`).toEqual(first.events);
      // The run moved on between checks, so equal hashes are not just an unchanging state.
      expect(new Set(first.hashes).size, `seed ${seed}`).toBe(first.hashes.length);
      finals.add(first.hashes.at(-1) as string);
    }
    // Different seeds make different runs.
    expect(finals.size).toBe(SEEDS.length);
  });

  it('exercises the commands it sends', () => {
    const { events } = play(createRun(CONFIG, 3), 0, STEPS);
    const all = events.flat();
    expect(all.some((e) => e.type === 'commandRejected')).toBe(true);
    // Four setTactics commands (role and focus; formation; habits; role again) make five tacticsSet events.
    expect(all.filter((e) => e.type === 'tacticsSet')).toHaveLength(5);
    expect(all.some((e) => e.type === 'turnedBack' && e.reason === 'ordered')).toBe(true);
    // Some run goes down the stairs, building a floor mid-run (which seeds find them within the steps depends on the loot they pick up).
    const descends = (seed: number) => play(createRun(CONFIG, seed), 0, STEPS).events.flat().some((e) => e.type === 'floorEntered' && e.firstVisit);
    expect(SEEDS.some(descends)).toBe(true);
    // A command changes the run: the same seed without them ends somewhere else.
    const quiet = createRun(CONFIG, 3);
    for (let i = 0; i < STEPS; i++) step(quiet, []);
    expect(stateHash(quiet)).not.toBe(play(createRun(CONFIG, 3), 0, STEPS).hashes.at(-1));
  });

  it('continues a run saved and loaded mid-run exactly like one never interrupted', () => {
    for (const seed of SEEDS.slice(0, 4)) {
      const whole = play(createRun(CONFIG, seed), 0, STEPS);
      // Before the first step, just before a step that sends commands, and late.
      for (const split of [0, 41, 83]) {
        const before = createRun(CONFIG, seed);
        play(before, 0, split);
        const loaded = deserialize(serialize(before));
        const after = play(loaded, split, STEPS);
        expect(after.events, `seed ${seed}, saved after ${split} steps`).toEqual(whole.events.slice(split));
        expect(after.hashes.at(-1), `seed ${seed}, saved after ${split} steps`).toBe(whole.hashes.at(-1));
      }
    }
  });
});

/**
 * Route forks on (ETH-297), with monsters: the Old Delve with a stand-in alternate, floors short enough for the
 * party to get past the fork within the run.
 */
describe('determinism past a route fork', () => {
  const FORK_SEEDS = [1, 2];
  const FORK_STEPS = 700;
  const forked = (routePreference: 'usual' | 'alternate'): RunConfig => ({
    party: CONFIG.party,
    contracts: ['contract.recover_relic'],
    floorTurnCap: 30,
    bonusSections: 'none',
    forks: { 'stratum.middle_workings': 'stratum.mycelial_warren' },
    routePreference,
  });

  for (const routePreference of ['usual', 'alternate'] as const) {
    it(`gives the same run twice on the ${routePreference} branch, and carries on from a save taken after the choice`, () => {
      for (const seed of FORK_SEEDS) {
        const state = createRun(forked(routePreference), seed);
        const events: SimEvent[][] = [];
        let saved: { at: number; text: string; hash: string } | undefined;
        for (let i = 0; i < FORK_STEPS; i++) {
          events.push(step(state, []));
          if (saved === undefined && state.dungeon.routes !== undefined) saved = { at: i + 1, text: serialize(state), hash: stateHash(state) };
        }
        expect(Object.values(state.dungeon.routes ?? {}), `seed ${seed}`).toEqual([routePreference]);
        expect(events.flat().some((e) => e.type === 'killed'), `seed ${seed}`).toBe(true);
        const hash = stateHash(state);

        const again = createRun(forked(routePreference), seed);
        expect(events.map(() => step(again, [])), `seed ${seed}`).toEqual(events);
        expect(stateHash(again), `seed ${seed}`).toBe(hash);

        if (saved === undefined) throw new Error(`seed ${seed} never chose a branch`);
        const loaded = deserialize(saved.text);
        // Straight after the load, before a later member's own trip down could record the route again.
        expect(stateHash(loaded), `seed ${seed}, as loaded`).toBe(saved.hash);
        const rest = events.slice(saved.at);
        expect(rest.map(() => step(loaded, [])), `seed ${seed}, saved after ${saved.at} steps`).toEqual(rest);
        expect(stateHash(loaded), `seed ${seed}, saved after ${saved.at} steps`).toBe(hash);
      }
    }, 60_000);
  }
});

/** Orders the alternate stairs (ETH-418) as soon as the shown floor takes an order: a command that follows from the state alone. */
function orderAlternate(state: RunState): Command[] {
  const { id, fork } = snapshot(state).floor;
  return fork === undefined || fork.order !== null ? [] : [{ type: 'orderRoute', floor: id, route: 'alternate' }];
}

describe('determinism with a route order', () => {
  const config: RunConfig = {
    party: CONFIG.party,
    contracts: ['contract.recover_relic'],
    floorTurnCap: 30,
    bonusSections: 'none',
    forks: { 'stratum.middle_workings': 'stratum.mycelial_warren' },
    routePreference: 'usual',
  };

  it('gives the same run twice, and carries on from a save taken with the order pending', () => {
    for (const seed of [1, 2]) {
      const state = createRun(config, seed);
      const events: SimEvent[][] = [];
      let saved: { at: number; text: string } | undefined;
      for (let i = 0; i < 700; i++) {
        events.push(step(state, orderAlternate(state)));
        if (saved === undefined && state.dungeon.routeOrders !== undefined) saved = { at: i + 1, text: serialize(state) };
      }
      expect(Object.values(state.dungeon.routes ?? {}), `seed ${seed}`).toEqual(['alternate']);
      expect(events.flat().some((e) => e.type === 'routeOrdered'), `seed ${seed}`).toBe(true);
      const hash = stateHash(state);

      const again = createRun(config, seed);
      expect(events.map(() => step(again, orderAlternate(again))), `seed ${seed}`).toEqual(events);
      expect(stateHash(again), `seed ${seed}`).toBe(hash);

      if (saved === undefined) throw new Error(`seed ${seed} never gave an order`);
      const loaded = deserialize(saved.text);
      expect(events.slice(saved.at).map(() => step(loaded, orderAlternate(loaded))), `seed ${seed}, saved after ${saved.at} steps`).toEqual(events.slice(saved.at));
      expect(stateHash(loaded), `seed ${seed}, saved after ${saved.at} steps`).toBe(hash);
    }
  }, 60_000);
});

/** Answers each open decision prompt (ETH-226) once, against the party's stance: a command that follows from the state alone. */
function answerAgainstStance(state: RunState): Command[] {
  return snapshot(state)
    .domains.prompts.open.filter((p) => p.answer === null)
    .map((p) => ({ type: 'answerPrompt', prompt: p.id, choice: p.choices.find((c) => c.id !== p.stance.choice)?.id ?? null }) as const);
}

describe('determinism with answered decision prompts', () => {
  const config: RunConfig = {
    party: CONFIG.party,
    contracts: ['contract.recover_relic'],
    floorTurnCap: 30,
    bonusSections: 'none',
    forks: { 'stratum.middle_workings': 'stratum.mycelial_warren' },
    prompts: true,
  };

  it('gives the same run twice, and carries on from a save taken after an answer', () => {
    for (const seed of [1, 2]) {
      const state = createRun(config, seed);
      const events: SimEvent[][] = [];
      let saved: { at: number; text: string } | undefined;
      for (let i = 0; i < 700; i++) {
        events.push(step(state, answerAgainstStance(state)));
        if (saved === undefined && state.dungeon.routeOrders !== undefined) saved = { at: i + 1, text: serialize(state) };
      }
      expect(Object.values(state.dungeon.routes ?? {}), `seed ${seed}`).toEqual(['alternate']);
      const hash = stateHash(state);

      const again = createRun(config, seed);
      expect(events.map(() => step(again, answerAgainstStance(again))), `seed ${seed}`).toEqual(events);
      expect(stateHash(again), `seed ${seed}`).toBe(hash);

      if (saved === undefined) throw new Error(`seed ${seed} never gave an answer`);
      const loaded = deserialize(saved.text);
      expect(events.slice(saved.at).map(() => step(loaded, answerAgainstStance(loaded))), `seed ${seed}, saved after ${saved.at} steps`).toEqual(events.slice(saved.at));
      expect(stateHash(loaded), `seed ${seed}, saved after ${saved.at} steps`).toBe(hash);
    }
  }, 60_000);
});
