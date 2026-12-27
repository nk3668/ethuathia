/**
 * Taking a bounty giver's bounty (ETH-030): what it counts and pays, and saves. Where givers are placed is
 * `bountyGiversPlacement.test.ts`; walking to one and its secret are `bountyGiversAi.test.ts`. Fixed
 * seeds, hand-built maps.
 */
import { describe, expect, it } from 'vitest';
import { BOUNTIES, defineBounty } from '../../src/content';
import type { BountyDef } from '../../src/content';
import { checkInvariants, deserialize, moveEntity, RENOWN, runResult, serialize, snapshot, spawnMonster, stateHash, STATE_VERSION, step, TROPHIES, wipeLoss } from '../../src/sim';
import type { RunState, SimEvent } from '../../src/sim';
import { takeFoundBounty } from '../../src/sim/quests/bounties';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { bounties, CAGE, CARRY, choose, FOUNTAIN, hunt, killedTarget, LETTER, MOSSLINGS, of, records, seeks, setup, SHRINE, SNARES, sync, PUFFS, use, walkAndUse, WATER } from './bountyGiverSetup';

withoutClassAbilities();

const OLD = 'dungeon.old_delve';

describe('taking a giver’s bounty', () => {
  it('walks there, takes it without a slot, logs it and counts it in the status, record and results', () => {
    const { state, hero } = setup();
    expect(bounties(state)).toBeUndefined();
    expect(choose(state, hero)?.action).toBe('act.seek_bounty');
    // The trace names no bounty: the giver's is still secret.
    expect(choose(state, hero)?.detail).toBe('Go after a bounty: heading for a captive’s cage, 4 turns away');
    const events = walkAndUse(state);
    expect(of(events, 'bountyFound')).toMatchObject([{ actor: hero.id, encounter: CAGE, bounty: PUFFS, target: 4, reward: { trophies: 10 } }]);
    expect(of(events, 'bountiesTaken')).toEqual([]);
    expect(events.map((e) => describeEvent(e, () => 'Mira').text)).toContain(
      'The captive asks the party to pay back its captors, and slips away into the dark. Bounty: Clear the air (10 Trophies before Omens).',
    );
    expect(bounties(state)).toEqual([{ bounty: PUFFS, current: 0, target: 4, complete: false, found: true }]);
    expect(snapshot(state).domains.quests.bounties).toMatchObject([{ bounty: PUFFS, found: true, reward: { trophies: 10 } }]);
    expect(records(state)).toEqual([{ bounty: PUFFS, reward: { trophies: 10 }, complete: false }]);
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
    expect(of(events, 'bountyCompleted')).toMatchObject([{ bounty: PUFFS, actor: hero.id, reward: { trophies: 10 } }]);
    expect(records(state)).toEqual([{ bounty: PUFFS, reward: { trophies: 10 }, complete: true }]);
  });

  it('counts nothing that happened earlier in the step it was taken in', () => {
    for (const [bounty, event] of [
      [PUFFS, killedTarget],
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
      [PUFFS, true],
    ]);
    expect(records(state)?.map((b) => b.bounty)).toEqual(['bounty.delve_floor', PUFFS]);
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
    saved.version = 72;
    const loaded = deserialize(JSON.stringify(saved));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(loaded.config.bountyEncounters).toBeUndefined();
  });

  it.each([
    ['without Omens', 0, 10],
    ['with the Omen multiplier and not the Guild’s contract bonus', 1, 20],
  ] as const)('pays a finished one at risk, as a board bounty does: %s', (_, rewardBonus, paid) => {
    const mods = [{ key: 'test.mod', source: { id: 'bundle.test', label: 'Test' }, scope: 'party' as const, rewardBonus, contractBonus: 0.5 }];
    // The same kills, with a bounty that wants them and with one that doesn't.
    const [with_, without] = [PUFFS, MOSSLINGS].map((bounty) => {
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
