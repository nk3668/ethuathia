import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { BONUS_SECTIONS, CONTRACT_RECOVER_RELIC, defineBounty, defineContract, defineDungeon, DUNGEON_OLD_DELVE, ENCOUNTER_GROVE_KEEPERS, FEATURE_GROVE_KEEPERS, ITEM_WARDLAMP, SECTION_ELDER_GROVE } from '../../src/content';
import { DIRS_8, Grid } from '../../src/core';
import { applyRunResult, newProfile, runRecord } from '../../src/meta';
import {
  checkInvariants,
  createRun,
  deserialize,
  explored,
  extraFloorRate,
  EXTRA_FLOOR_RESULT_KEY,
  getEntity,
  getFloor,
  inventoryOf,
  isWalkable,
  joinSection,
  moveEntity,
  runOver,
  runResult,
  serialize,
  snapshot,
  stairsOn,
  stateHash,
  step,
  waitDecide,
} from '../../src/sim';
import type { ActionRequest, ActorEntity, AiActor, Command, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { killActor } from '../../src/sim/combat/death';
import { projectedRewards, renownForFloor } from '../../src/sim/run/trackers';
import { ALTERNATE_STAIRS, handBuiltTwice } from './forkSetup';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const MIRA = { ...HERO, name: 'Mira' };
const D1 = ['##########', '#<@@....>#', '##########'];
const OPEN = ['##########', '#<......>#', '##########'];
const BOTTOM = ['##########', '#<.......#', '##########'];
const DUNGEON = defineDungeon({ ...DUNGEON_OLD_DELVE, id: 'dungeon.test_extra_floors', strata: undefined });
const REACH_TWO = defineContract({
  id: 'contract.test_extra_floor',
  name: 'Test the descent',
  description: 'Reach floor two.',
  tags: ['contract'],
  objective: { kind: 'reach', depth: 2 },
  reward: { renown: 100 },
});
const COLLECT = defineContract({
  id: 'contract.test_extra_floor_lamp',
  name: 'Collect the lamp',
  description: 'Recover a lamp from floor two.',
  tags: ['contract'],
  objective: { kind: 'gather', item: ITEM_WARDLAMP.id, count: 1, from: 2, to: 2 },
  reward: { renown: 10 },
});
const REACH_FOUR = defineBounty({
  dungeon: DUNGEON.id,
  id: 'bounty.test_extra_floor',
  name: 'Reach floor four',
  description: 'Reach floor four.',
  tags: ['bounty'],
  objective: { kind: 'reach', depth: 4 },
  reward: { renown: 25 },
});

function setup(maxExtraFloors = 4, config: Partial<RunConfig> = {}): RunState {
  const depth = typeof config.depth === 'number' ? config.depth : 7;
  const start = config.party?.length === 2 ? D1 : D1.map((line) => line.replace('@@', '@.'));
  return createRun({
    party: [HERO],
    depth,
    dungeonId: DUNGEON.id,
    floorTexts: [start, ...Array.from({ length: depth - 2 }, () => OPEN), BOTTOM],
    monsters: false,
    contracts: [REACH_TWO.id],
    maxExtraFloors,
    ...config,
  }, 11);
}

const byType = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const promptOf = (state: RunState) => snapshot(state).domains.prompts.open.find((p) => p.kind === 'extraFloor');
const member = (state: RunState, slot = 0) => getEntity(state, state.party[slot] as EntityId) as ActorEntity;

function playUntil(state: RunState, done: () => boolean, commands: Command[] = []): SimEvent[] {
  const events = step(state, commands);
  for (let i = 0; i < 150 && !runOver(state) && !done(); i++) events.push(...step(state, []));
  expect(done()).toBe(true);
  expect(checkInvariants(state)).toEqual([]);
  return events;
}

function answer(state: RunState, choice = 'descend'): Command {
  const prompt = promptOf(state);
  if (prompt === undefined) throw new Error('Expected an extra-floor prompt');
  return { type: 'answerPrompt', prompt: prompt.id, choice };
}

function atStairs(state: RunState, slot = 0, dir: 'up' | 'down' = 'down'): Command {
  const actor = member(state, slot);
  const pos = stairsOn(state, actor.floor, dir);
  if (pos === undefined) throw new Error('Fixture has no stairs');
  moveEntity(state, actor.id, actor.floor, pos.pos);
  return { type: 'playerAction', actor: actor.id, action: { id: 'stairs', dir } };
}

function restoreV75(state: RunState): RunState {
  const saved = JSON.parse(serialize(state)) as {
    version: number;
    config: { maxExtraFloors?: number };
    domains: { run: { trackers: Record<string, { contracts?: { completionDepth?: number }[] }> } };
  };
  saved.version = 75;
  delete saved.config.maxExtraFloors;
  for (const contract of saved.domains.run.trackers['track.contracts']?.contracts ?? []) delete contract.completionDepth;
  return deserialize(JSON.stringify(saved));
}

describe('the extra-floor decision', () => {
  it('offers a single floor with no answer sending the party home', () => {
    const state = setup(4);
    const events = playUntil(state, () => promptOf(state) !== undefined);
    const prompt = promptOf(state);
    expect(prompt).toMatchObject({ id: 'extraFloor:d2', floor: 'd2', choices: [{ id: 'descend' }, { id: 'home' }] });
    expect(prompt?.description).toContain('Chosen allowance left: 4');
    expect(byType(events, 'contractCompleted')).toMatchObject([{ completionDepth: 2 }]);
    expect(byType(events, 'turnedBack')).toEqual([]);
    expect(Object.keys(state.floors)).toEqual(['d1', 'd2']);
    expect(snapshot(state).domains.floors.depth).toBeNull();

    const loaded = deserialize(serialize(state));
    const home = playUntil(state, () => runOver(state));
    expect(playUntil(loaded, () => runOver(loaded))).toEqual(home);
    expect(byType(home, 'promptClosed')).toMatchObject([{ kind: 'extraFloor', choice: 'home' }]);
    expect(byType(home, 'turnedBack')).toHaveLength(1);
    expect(runResult(state)).toMatchObject({ outcome: 'victory', deepestDepth: 2 });
    expect(stateHash(loaded)).toBe(stateHash(state));
  });

  it('reveals neither the hidden bottom nor its distance in the prompt', () => {
    const near = setup(5, { depth: 3 });
    const far = setup(5, { depth: 8 });
    for (const state of [near, far]) playUntil(state, () => promptOf(state) !== undefined);
    expect(promptOf(near)).toEqual(promptOf(far));
    expect(snapshot(near).domains.floors.depth).toBeNull();
    expect(snapshot(far).domains.floors.depth).toBeNull();
  });

  it('asks only when all contracts are complete, with no offer at the bottom or at cap 0', () => {
    for (const state of [
      setup(0),
      setup(3, { depth: 2 }),
      setup(3, { contracts: [REACH_TWO.id, CONTRACT_RECOVER_RELIC.id] }),
      setup(3, { contracts: [] }),
    ]) {
      const events = playUntil(state, () => runOver(state));
      expect(byType(events, 'promptOpened')).toEqual([]);
      expect(state.domains.run.extraFloors).toBeUndefined();
    }
  });

  it.each(['home', 'retreat', 'fallBack'] as const)('ends the choice on %s and refuses a late yes', (decision) => {
    const state = setup();
    playUntil(state, () => promptOf(state) !== undefined);
    const yes = answer(state);
    const command: Command = decision === 'home'
      ? answer(state, 'home')
      : decision === 'retreat'
        ? { type: 'retreat' }
        : { type: 'setTactics', stance: 'tactic.fall_back' };
    const events = step(state, [command, yes]);
    expect(byType(events, 'turnedBack')).toHaveLength(1);
    expect(promptOf(state)).toBeUndefined();
    expect(byType([...events, ...step(state, [yes])], 'commandRejected')).toContainEqual(expect.objectContaining({ command: 'answerPrompt' }));
    expect(state.domains.floors.deepest).toBe(2);
  });

  it('allows both members through the approved link and requires another choice for the frontier', () => {
    const state = setup(2, { party: [HERO, MIRA] });
    playUntil(state, () => promptOf(state) !== undefined);
    moveEntity(state, member(state, 1).id, 'd2', { x: 3, y: 1 });
    const before = serialize(state);
    const yes = answer(state);
    const descend = atStairs(state);
    const accepted = step(state, [yes, descend], { decide: waitDecide });
    expect(byType(accepted, 'extraFloorEntered')).toMatchObject([{ ordinal: 1, depth: 3, rate: 10 }]);
    expect(member(state).floor).toBe('d3');
    expect(member(state, 1).floor).toBe('d2');
    const follower = step(state, [atStairs(state, 1)], { decide: waitDecide });
    expect(byType(follower, 'extraFloorEntered')).toEqual([]);
    expect(member(state, 1).floor).toBe('d3');
    const next = step(state, [atStairs(state)], { decide: waitDecide });
    expect(byType(next, 'tookStairs')).toEqual([]);
    expect(promptOf(state)).toMatchObject({ id: 'extraFloor:d3' });
    const replay = deserialize(before);
    expect(step(replay, [yes, atStairs(replay)], { decide: waitDecide })).toEqual(accepted);
    expect(step(replay, [atStairs(replay, 1)], { decide: waitDecide })).toEqual(follower);
    expect(step(replay, [atStairs(replay)], { decide: waitDecide })).toEqual(next);
    expect(stateHash(replay)).toBe(stateHash(state));
  });

  it('keeps a saved yes for one descent and does not use it after the floor limit', () => {
    const original = setup(1);
    playUntil(original, () => promptOf(original) !== undefined);
    step(original, [answer(original)], { decide: waitDecide });
    const state = deserialize(serialize(original));
    expect(promptOf(state)?.answer).toBe('descend');
    expect(byType(step(state, [atStairs(state)], { decide: waitDecide }), 'extraFloorEntered')).toHaveLength(1);
    expect(byType(step(state, [atStairs(state)], { decide: waitDecide }), 'turnedBack')).toHaveLength(1);
    expect(state.domains.floors.deepest).toBe(3);
    expect(promptOf(state)).toBeUndefined();
  });

  it('cancels the push when a carried contract is lost and allows recovery on the return', () => {
    const state = setup(3, { party: [HERO, MIRA], contracts: [COLLECT.id] });
    playUntil(state, () => promptOf(state) !== undefined);
    const bearer = [member(state), member(state, 1)].find((m) => inventoryOf(m).some((item) => item.def === ITEM_WARDLAMP.id));
    if (bearer === undefined) throw new Error('Nobody carries the lamp');
    const bearerSlot = state.party.indexOf(bearer.id);
    const otherSlot = 1 - bearerSlot;
    moveEntity(state, member(state, otherSlot).id, 'd2', { x: 3, y: 1 });
    step(state, [answer(state), atStairs(state, bearerSlot)], { decide: waitDecide });
    step(state, [atStairs(state, otherSlot)], { decide: waitDecide });
    expect(bearer.floor).toBe('d3');

    const loss = step(state, [], {
      decide({ actor, emit }) {
        if (actor.id === bearer.id) {
          actor.actor.hp = 0;
          killActor(state, bearer, emit, { cause: 'monster.gloam_rat', killer: null });
        }
        return { id: 'wait' };
      },
    });
    expect(byType(loss, 'contractLost')).toHaveLength(1);
    expect(state.domains.run.leaving).toMatchObject({ reason: 'rule', done: true });
    expect(promptOf(state)).toBeUndefined();

    const returnEvents = playUntil(state, () => runOver(state));
    expect(byType(returnEvents, 'contractCompleted')).toHaveLength(1);
    expect(byType(returnEvents, 'promptOpened').filter((e) => e.kind === 'extraFloor')).toEqual([]);
    expect(runResult(state)).toMatchObject({ outcome: 'victory', deepestDepth: 3 });
    expect(runResult(state).extras['track.contracts']).toMatchObject([{ completionDepth: 2 }]);
  });

  it.each(['before loss', 'after loss'])('keeps an unknown carried-contract depth when migrating %s', (saved) => {
    let state = setup(0, { party: [HERO, MIRA], contracts: [COLLECT.id] });
    playUntil(state, () => state.domains.run.leaving !== null);
    const bearer = [member(state), member(state, 1)].find((m) => inventoryOf(m).some((item) => item.def === ITEM_WARDLAMP.id));
    if (bearer === undefined) throw new Error('Nobody carries the lamp');
    if (saved === 'before loss') state = restoreV75(state);
    const loss = step(state, [], {
      decide({ actor, emit }) {
        if (actor.id === bearer.id) {
          actor.actor.hp = 0;
          killActor(state, actor, emit, { cause: 'monster.gloam_rat', killer: null });
        }
        return { id: 'wait' };
      },
    });
    expect(byType(loss, 'contractLost')).toHaveLength(1);
    state = saved === 'after loss' ? restoreV75(state) : deserialize(serialize(state));

    const events = playUntil(state, () => runOver(state));
    expect(byType(events, 'contractCompleted')).toHaveLength(1);
    const result = runResult(state);
    expect(result.outcome).toBe('victory');
    expect(result.extras['track.contracts']).toEqual([{ contract: COLLECT.id, reward: { renown: 10 }, complete: true }]);
    expect(runRecord(1, result).contracts[0]).not.toHaveProperty('completionDepth');
  });

  it('records the first completion after a v75 run saved before reaching the goods', () => {
    const state = restoreV75(setup(0, { contracts: [COLLECT.id] }));
    playUntil(state, () => runOver(state));
    expect(runResult(state).extras['track.contracts']).toMatchObject([{ complete: true, completionDepth: 2 }]);
  });

  it('uses the upward safety path when the extra floor’s turn safety net latches', () => {
    const state = setup();
    playUntil(state, () => promptOf(state) !== undefined);
    takeOffer(state);
    state.config.floorTurnCap = 5;
    for (let i = 0; i < 175; i++) step(state, [], { decide: waitDecide });
    const actor = member(state) as AiActor;
    actor.ai.memory.floorNet = {
      floor: actor.floor,
      arrived: state.turn - 175,
      mark: state.turn - 175,
      seen: explored(state, actor.floor).seen,
      kills: 0,
    };
    const events = step(state, []);
    expect(byType(events, 'floorBudgetSpent')).toMatchObject([{ dir: 'up', floor: 'd3' }]);
    expect(byType(events, 'turnedBack')).toHaveLength(1);
    expect(promptOf(state)).toBeUndefined();
    expect(state.domains.floors.deepest).toBe(3);
  });

  it('visits the approved bottom floor and turns back without another offer', () => {
    const state = setup(5, { depth: 3 });
    playUntil(state, () => promptOf(state) !== undefined);
    const events = playUntil(state, () => runOver(state), [answer(state)]);
    expect(byType(events, 'extraFloorEntered')).toMatchObject([{ ordinal: 1, depth: 3, rate: 10 }]);
    expect(byType(events, 'promptOpened').filter((e) => e.kind === 'extraFloor')).toEqual([]);
    expect(runResult(state)).toMatchObject({ outcome: 'victory', deepestDepth: 3 });
  });

  it('does not settle a fork until its extra descent is authorized', () => {
    const config = handBuiltTwice({ party: [HERO], contracts: [REACH_TWO.id], maxExtraFloors: 2 });
    const state = createRun(config, 11);
    playUntil(state, () => promptOf(state) !== undefined);
    takeOffer(state);
    const actor = member(state);
    expect(actor.floor).toBe('d3');
    moveEntity(state, actor.id, 'd3', ALTERNATE_STAIRS);
    const cross: Command = { type: 'playerAction', actor: actor.id, action: { id: 'stairs', dir: 'down' } };
    const refused = step(state, [cross], { decide: waitDecide });
    expect(byType(refused, 'stairsCollapsed')).toEqual([]);
    expect(state.dungeon.routes?.d3).toBeUndefined();
    expect(promptOf(state)).toMatchObject({ id: 'extraFloor:d3' });

    const crossed = step(state, [answer(state), cross], { decide: waitDecide });
    expect(byType(crossed, 'extraFloorEntered')).toMatchObject([{ ordinal: 2, floor: 'd4b', depth: 4, rate: 20 }]);
    expect(state.dungeon.routes?.d3).toBe('alternate');
    expect(byType(crossed, 'stairsCollapsed')).toHaveLength(1);
  });

  it('lets a possessed member answer but blocks their first unapproved descent', () => {
    const state = setup();
    const actor = member(state);
    step(state, [{ type: 'possess', actor: actor.id }]);
    step(state, [atStairs(state)], { decide: waitDecide });
    expect(actor.floor).toBe('d2');
    step(state, [atStairs(state)], { decide: waitDecide });
    expect(actor.floor).toBe('d2');
    expect(promptOf(state)).toMatchObject({ id: 'extraFloor:d2' });
    const events = step(state, [answer(state), atStairs(state)], { decide: waitDecide });
    expect(actor.floor).toBe('d3');
    expect(byType(events, 'extraFloorEntered')).toHaveLength(1);
  });

  it('cancels an approved descent when the possessed party leaves its frontier', () => {
    const state = setup();
    playUntil(state, () => promptOf(state) !== undefined);
    const actor = member(state);
    const yes = answer(state);
    const ascent = step(state, [yes, { type: 'possess', actor: actor.id }, atStairs(state, 0, 'up')], { decide: waitDecide });
    expect(byType(ascent, 'promptAnswered')).toMatchObject([{ choice: 'descend' }]);
    expect(actor.floor).toBe('d1');
    expect(actor.ai?.possessed).toBe(true);
    expect(byType(ascent, 'turnedBack')).toHaveLength(1);
    expect(promptOf(state)).toBeUndefined();

    step(state, [atStairs(state)], { decide: waitDecide });
    expect(actor.floor).toBe('d2');
    const retry = step(state, [yes, atStairs(state)], { decide: waitDecide });
    expect(byType(retry, 'commandRejected')).toContainEqual(expect.objectContaining({ command: 'answerPrompt' }));
    expect(byType(retry, 'extraFloorEntered')).toEqual([]);
    expect(actor.floor).toBe('d2');
  });
});

function growRoom(state: RunState): SimEvent[] {
  return step(state, [atStairs(state)], { decide: waitDecide });
}

function takeOffer(state: RunState): SimEvent[] {
  return step(state, [answer(state), atStairs(state)], { decide: waitDecide });
}

describe('extra-floor awards', () => {
  it.each([false, true])('credits +10/+20/+30/+30 on four distinct floors with Omens active %s', (omen) => {
    const state = setup(4, {
      bounties: [REACH_FOUR.id],
      ...(omen ? { omens: [{ id: 'omen.deep_surge', rank: 2 }, { id: 'omen.dry_wells', rank: 1 }] } : {}),
    });
    // Before any push, a floor and a contract have already paid.
    playUntil(state, () => promptOf(state) !== undefined);
    const before = state.domains.run.rewards.atRisk.renown ?? 0;
    const multi = omen ? 1.25 : 1;
    const awards: SimEvent[] = [];
    for (let i = 1; i <= 4; i++) {
      awards.push(...takeOffer(state));
      if (i < 4) growRoom(state);
    }
    const floors = byType(awards, 'extraFloorEntered');
    expect(floors.map((e) => e.rate)).toEqual([10, 20, 30, 30]);
    expect(byType(awards, 'bountyCompleted')).toContainEqual(expect.objectContaining({ extraFloorRate: 20, reward: { renown: 25 } }));
    const exactDepth = floors.reduce((sum, e) => sum + renownForFloor(e.depth, 0.8) * (multi + e.rate / 100), 0);
    const earlier = (100 + renownForFloor(2, 0.8)) * multi;
    expect(state.domains.run.rewards.atRisk.renown).toBe(Math.floor(earlier + exactDepth + 25 * (multi + 0.2) + 1e-9));
    expect(before).toBe(Math.floor(earlier));
    expect(projectedRewards(state, [])).toEqual(state.domains.run.rewards.atRisk);
    growRoom(state);
    playUntil(state, () => runOver(state));
    expect(runResult(state)).toMatchObject({ outcome: 'victory', deepestDepth: 6 });
    expect(runResult(state).extras['track.contracts']).toMatchObject([{ completionDepth: 2 }]);
    expect(runRecord(1, runResult(state)).extraFloors).toEqual(runResult(state).extras[EXTRA_FLOOR_RESULT_KEY]);
  });

  it('credits rewards on the floor they occur on, then restores the regular rate on a revisit and return', () => {
    const state = setup(4, { party: [HERO, MIRA] });
    playUntil(state, () => promptOf(state) !== undefined);
    moveEntity(state, member(state, 1).id, 'd2', { x: 3, y: 1 });
    takeOffer(state);
    step(state, [atStairs(state, 1)], { decide: waitDecide });
    growRoom(state);
    takeOffer(state);
    expect([member(state).floor, member(state, 1).floor]).toEqual(['d4', 'd3']);

    const collect = (commands: Command[] = []) => step(state, commands, {
      decide({ actor, emit }) {
        emit({ type: 'fragmentsAwarded', amount: 10, source: ENCOUNTER_GROVE_KEEPERS.id, name: 'Test fragments', floor: actor.floor, pos: actor.pos });
        return { id: 'wait' };
      },
    });
    const awards = byType(collect(), 'fragmentsAwarded');
    expect(awards).toMatchObject([{ floor: 'd4', extraFloorRate: 20 }, { floor: 'd3', extraFloorRate: 10 }]);
    expect(state.domains.run.rewards.atRisk.fragments).toBe(23);
    step(state, [atStairs(state, 1)], { decide: waitDecide });
    step(state, [atStairs(state, 1, 'up')], { decide: waitDecide });
    expect(member(state, 1).floor).toBe('d3');
    expect(byType(collect(), 'fragmentsAwarded').find((e) => e.floor === 'd3')?.extraFloorRate).toBeUndefined();
    expect(state.domains.run.rewards.atRisk.fragments).toBe(45);

    const returnAwards = byType(collect([{ type: 'retreat' }]), 'fragmentsAwarded');
    expect(returnAwards.every((e) => e.extraFloorRate === undefined)).toBe(true);
    expect(state.domains.run.rewards.atRisk.fragments).toBe(65);
  });

  it('counts awards on the fatal step in the ordinary wipe calculation', () => {
    const state = setup();
    playUntil(state, () => promptOf(state) !== undefined);
    takeOffer(state);
    growRoom(state);
    takeOffer(state);
    const events = step(state, [], {
      decide({ actor, emit }) {
        emit({ type: 'fragmentsAwarded', amount: 5, source: ENCOUNTER_GROVE_KEEPERS.id, name: 'Test fragments', floor: actor.floor, pos: actor.pos });
        actor.actor.hp = 0;
        return { id: 'wait' };
      },
    });
    expect(byType(events, 'earningsLost')).toMatchObject([{ atRisk: { fragments: 6 }, lost: { fragments: 2 } }]);
    expect(runResult(state)).toMatchObject({ atRisk: { fragments: 6 }, lost: { fragments: 2 } });
  });

  it('gives the Grove claim a real floor premium and banks the ordinary share after a wipe', () => {
    const onlyGrove = vi.spyOn(BONUS_SECTIONS, 'all').mockReturnValue([SECTION_ELDER_GROVE]);
    onTestFinished(() => { onlyGrove.mockRestore(); });
    const state = setup(4, {
      monsters: true,
      floorTexts: [],
      floorTextsById: { d1: D1.map((line) => line.replace('@@', '@.')), d2: OPEN, d3: OPEN, d5: OPEN, d6: OPEN, d7: BOTTOM },
      openSections: [SECTION_ELDER_GROVE.id],
    });
    playUntil(state, () => promptOf(state) !== undefined);
    takeOffer(state);
    growRoom(state);
    takeOffer(state);
    const actor = member(state);
    expect(actor.floor).toBe('d4');
    expect(joinSection(state, actor.floor)).toBe(true);
    const floor = getFloor(state, actor.floor);
    const keepers = floor.entities.map((id) => getEntity(state, id)).find((entity) => entity.def === FEATURE_GROVE_KEEPERS.id);
    if (keepers === undefined) throw new Error('Expected the Elder Grove encounter');
    const terrain = Grid.wrap(floor.terrain);
    const nearby = DIRS_8.map((d) => ({ x: keepers.pos.x + d.x, y: keepers.pos.y + d.y }))
      .find((p) => isWalkable(terrain.get(p.x, p.y)) && !floor.entities.some((id) => {
        const entity = getEntity(state, id);
        return entity.actor !== undefined && entity.pos.x === p.x && entity.pos.y === p.y;
      }));
    if (nearby === undefined) throw new Error('Expected an empty tile by the Elder Grove encounter');
    moveEntity(state, actor.id, actor.floor, nearby);
    const action: ActionRequest = { id: 'interact', pos: keepers.pos };
    const claim = step(state, [{ type: 'playerAction', actor: actor.id, action }], { decide: waitDecide });
    expect(byType(claim, 'fragmentsAwarded')).toContainEqual(expect.objectContaining({ amount: 5, source: ENCOUNTER_GROVE_KEEPERS.id, extraFloorRate: extraFloorRate(2) }));
    expect(state.domains.run.rewards.atRisk.fragments).toBe(6);
    const saved = deserialize(serialize(state));
    member(saved).actor.hp = 0;
    const loss = byType(step(saved, []), 'earningsLost');
    expect(loss).toMatchObject([{ atRisk: { fragments: 6 }, lost: { fragments: 2 } }]);
    const report = runResult(saved);
    const history = applyRunResult(newProfile(), report).history.recent[0];
    expect(history?.extraFloors?.bonus.fragments).toBe(1);
    expect(history?.banked.fragments).toBe(4);
  });
});
