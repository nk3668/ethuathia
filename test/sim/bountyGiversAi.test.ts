/**
 * Walking to a bounty giver (ETH-030): the two detour lengths, every limit, contract work, and that what a
 * giver holds is secret until it is used (docs/ARCHITECTURE.md §11.6). Fixed seeds, hand-built maps.
 */
import { describe, expect, it } from 'vitest';
import { BOUNTY_GIVER_IDS, CONTRACTS } from '../../src/content';
import { checkInvariants, getFloor, getMemory, moveEntity, placeItem, snapshot, spawnMonster, step, waitDecide } from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { getEntity } from '../../src/sim';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { bounties, CARRY, choose, corridor, giverOf, HERO, LETTER, MOSSLINGS, of, seeks, setup, PUFFS, walkAndUse, WATER, WIDTH } from './bountyGiverSetup';

withoutClassAbilities();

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
    const { state } = setup({ giver, bounty: giver === LETTER ? CARRY : PUFFS });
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
    'an enemy in sight': (state) => void spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 8, y: 1 }),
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
    const runs = [PUFFS, MOSSLINGS, WATER, 'bounty.found_delve_gold', 'bounty.found_delve_elite'].map((bounty) => {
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
    expect([first?.used, ...others.map((o) => o.used)]).toEqual([[PUFFS], [MOSSLINGS], [WATER], ['bounty.found_delve_gold'], ['bounty.found_delve_elite']]);
  });
});

/** Lets the party look around from x, then puts the adventurer back at the start. */
function see(state: RunState, hero: ActorEntity, x: number): void {
  moveEntity(state, hero.id, 'd1', { x, y: 1 });
  step(state, [], { decide: waitDecide });
  moveEntity(state, hero.id, 'd1', { x: 1, y: 1 });
}

describe('contract work comes first', () => {
  const relic = (CONTRACTS.get('contract.recover_relic').objective as { item: string }).item;

  it.each([false, true])('a seen relic beats a giver (habit %s)', (hunter) => {
    const { state, hero } = setup({ hunter, at: 8, config: { contracts: ['contract.recover_relic'] } });
    expect(seeks(state, hero)).toBe(true);
    placeItem(state, 'd1', { x: 20, y: 1 }, { def: relic, qty: 1 });
    see(state, hero, 17);
    expect(choose(state, hero)?.action).toBe('act.recover_contract_item');
  });

  it.each([false, true])('once the contract is done, no giver delays the way home (habit %s)', (hunter) => {
    const { state, hero } = setup({ hunter, at: 8, config: { contracts: ['contract.recover_relic'] } });
    hero.inventory = { items: [{ def: relic, qty: 1 }] } as never;
    step(state, [], { decide: waitDecide });
    expect(state.domains.quests.contracts[0]?.complete).toBe(true);
    expect(state.domains.run.leaving).toBeNull();
    expect(seeks(state, hero)).toBe(false);
  });

  it.each([false, true])('a seen slay foe beats a giver (habit %s)', (hunter) => {
    const contract = 'contract.slay_morrowless';
    const { state, hero } = setup({ hunter, at: 8, config: { contracts: [contract], monsters: true } });
    const foe = CONTRACTS.get(contract).foe?.monster as string;
    const target = spawnMonster(state, foe, 'd1', { x: 30, y: 1 }, undefined, { asleep: true }) as ActorEntity;
    const part = target.monster as NonNullable<ActorEntity['monster']>;
    part.sighted = true;
    part.post = { x: 30, y: 1 };
    expect(choose(state, hero)?.action).toBe('act.hunt_contract_foe');
  });
});

describe('a giver that can’t be had', () => {
  it('is left in an opened bonus section', () => {
    const { state, hero } = setup({ hunter: true, at: 8 });
    expect(seeks(state, hero)).toBe(true);
    (getFloor(state, 'd1') as unknown as { section: unknown }).section = { section: 'section.treasure_vault', area: { x: 5, y: 0, w: WIDTH - 5, h: 3 }, gate: { x: 4, y: 1 }, tunnel: [] };
    expect(seeks(state, hero)).toBe(false);
  });

  it('is not walked to with no way to it', () => {
    const { state, hero } = setup({ hunter: true, at: 8, floors: [corridor({ 4: '#' })] });
    expect(seeks(state, hero)).toBe(false);
    const events: SimEvent[] = [];
    for (let i = 0; i < 20; i++) events.push(...step(state, []));
    expect(of(events, 'bountyFound')).toEqual([]);
    expect(of(events, 'stuck')).toEqual([]);
  });
});

describe('two members and one giver', () => {
  it.each([false, true])('both make for it, one takes the bounty and neither goes back (habit %s)', (hunter) => {
    const mira = { ...HERO, tactics: { habits: hunter ? ['tactic.bounty_hunter'] : [] } };
    // Two rows, so neither stands in the other's way.
    const room = corridor();
    const floorText = [room[0] as string, room[1] as string, `#${'.'.repeat(WIDTH - 2)}#`, room[2] as string];
    const { state, hero } = setup({ hunter, at: 8, config: { floorText, party: [mira, { ...mira, name: 'Teo' }] } });
    const other = getEntity(state, state.party[1] as EntityId) as AiActor;
    moveEntity(state, other.id, 'd1', { x: 1, y: 2 });
    expect([seeks(state, hero), seeks(state, other)]).toEqual([true, true]);
    const events: SimEvent[] = [];
    for (let i = 0; i < 60; i++) events.push(...step(state, []));
    expect(of(events, 'encounterUsed')).toHaveLength(1);
    expect(of(events, 'bountyFound')).toHaveLength(1);
    expect(of(events, 'stuck')).toEqual([]);
    expect([seeks(state, hero), seeks(state, other)]).toEqual([false, false]);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('spore beds on the way (ETH-325)', () => {
  // A bed costs a path three plain steps, so it uses up two more of the detour.
  it.each([
    [false, 8, true],
    [false, 9, false],
    [true, 9, true],
  ] as const)('habit %s, a giver at x = %i behind one bed: walks %s', (hunter, at, walks) => {
    const { state, hero } = setup({ hunter, at, config: { floorText: corridor({ 4: '"' }) } });
    expect(seeks(state, hero)).toBe(walks);
  });
});
