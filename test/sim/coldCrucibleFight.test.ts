/** The party against the leashed Guardian (ETH-312): every one is a threat, and a waiting party goes to it. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, DUNGEONS } from '../../src/content';
import type { Pos } from '../../src/core';
import { createRun, statValue, step } from '../../src/sim';
import type { ActorEntity, RunState, SectionSide, SimEvent } from '../../src/sim';
import { monstersForDanger, spawnMonster } from '../../src/sim/combat/monsters';
import { isThreat } from '../../src/sim/combat/threat';
import { moveEntity, removeEntity } from '../../src/sim/entities';
import { guardianPool } from '../../src/sim/floors/coldCrucible';
import { act, ANVIL, config, crucibleRun, CRUCIBLE, D1, guardianOf, loneGuardian, member, monsterTurn, ofType, onlyCrucible, partyHome, planOf, possess, stageOf } from './coldCrucibleSetup';

afterEach(() => vi.restoreAllMocks());

/** A run played until the party is inside the hall with the Guardian alive, then cleared of everyone else's monsters. */
function inside(side: SectionSide): RunState {
  onlyCrucible();
  for (let seed = 1; seed < 400; seed++) {
    const state = createRun(config(), seed);
    const section = state.floors[D1]?.section;
    if (section?.type !== CRUCIBLE || section.side !== side) continue;
    for (let i = 0; i < 2000 && stageOf(state) !== 'inside'; i++) step(state, []);
    if (stageOf(state) !== 'inside' || guardianOf(state) === undefined || state.party.some((_, i) => member(state, i).actor.hp <= 0)) continue;
    for (const e of Object.values(state.entities)) if (e.floor === D1 && e.monster !== undefined && e.monster.guards === undefined) removeEntity(state, e.id);
    return state;
  }
  throw new Error('no seed found with the party inside the hall');
}

/** Swaps the Guardian for one of `def` with the same leash, standing at `pos`. */
function guardianAs(state: RunState, def: string, pos: Pos): ActorEntity {
  const old = guardianOf(state);
  const { homeRoom, leash, guards, overlay } = old.monster ?? {};
  removeEntity(state, old.id);
  return spawnMonster(state, def, D1, pos, overlay, { homeRoom, leash, guards }) as ActorEntity;
}

/** Puts the last member, possessed, at `throat` and the others, the lead among them, round the anvil. */
function split(state: RunState, throat: Pos, spots: readonly Pos[]) {
  // Parked first, so no move lands on a member still standing there.
  state.party.forEach((_, i) => moveEntity(state, member(state, i).id, D1, spots[i] as Pos));
  const lone = possess(state, state.party.length - 1);
  moveEntity(state, lone.id, D1, throat);
  return lone;
}

/** Plays `turns` of the possessed member's turns, keeping the party alive, until `done`. */
function watch(state: RunState, lone: ReturnType<typeof split>, turns: number, done: () => boolean): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < turns && !done(); i++) {
    for (let m = 0; m < state.party.length; m++) member(state, m).actor.hp = 200;
    events.push(...act(state, lone, { id: 'wait' }));
  }
  return events;
}

describe('the Guardian as a threat', () => {
  it.each([DUNGEON_OLD_DELVE.id, DUNGEON_UNDERFOLD.id])('counts every species %s can post, at every Danger', (dungeonId) => {
    onlyCrucible();
    const state = loneGuardian(crucibleRun());
    const old = guardianOf(state);
    const { homeRoom, leash, guards, overlay } = old.monster ?? {};
    const post = { ...old.pos };
    removeEntity(state, old.id);
    const species = new Set<string>();
    for (let danger = 1; danger <= 40; danger++) {
      for (const def of guardianPool(monstersForDanger(danger, DUNGEONS.get(dungeonId).ecology))) species.add(def.id);
    }
    expect(species.size).toBeGreaterThan(3);
    const harmless = [...species].filter((id) => {
      const spawned = spawnMonster(state, id, D1, post, overlay, { homeRoom, leash, guards });
      const threat = isThreat(state, spawned);
      removeEntity(state, spawned.id);
      return !threat;
    });
    expect(harmless).toEqual([]);
  });
});

describe('a party waiting at the locked anvil', () => {
  it.each(['right', 'below'] as const)('goes to fight a shelf beetle hitting a member in the throat (%s)', (side) => {
    const state = inside(side);
    const { hall, anvil } = planOf(state);
    const at = (depth: number): Pos => (side === 'right' ? { x: hall.x + depth, y: anvil.y } : { x: anvil.x, y: hall.y + depth });
    const guardian = guardianAs(state, 'monster.shelf_beetle', at(0));
    const lone = split(state, at(-1), [{ x: anvil.x + 1, y: anvil.y }, { x: anvil.x + 1, y: anvil.y + 1 }, { x: anvil.x, y: anvil.y + 1 }, { x: anvil.x + 1, y: anvil.y - 1 }]);
    const full = guardian.actor.hp;
    // About the walk from the anvil: well before stuck detection would drop the wait.
    watch(state, lone, 30, () => guardian.actor.hp < full);
    expect(guardian.actor.hp).toBeLessThan(full);
  });

  it('is not left waiting by a Guardian hiding from a member in the throat while others stand in the hall', () => {
    const state = inside('below');
    const { hall, anvil } = planOf(state);
    const guardian = guardianOf(state);
    moveEntity(state, guardian.id, D1, { x: hall.x + hall.w - 1, y: anvil.y });
    // The throat's last tile: as far as base sight reaches to the post.
    const lone = split(state, { x: anvil.x, y: hall.y - 1 }, [{ x: anvil.x - 1, y: anvil.y }, { x: anvil.x + 1, y: anvil.y }, { x: anvil.x, y: anvil.y + 1 }, { x: anvil.x - 1, y: anvil.y + 1 }]);
    const leash = guardian.monster?.leash;
    if (leash !== undefined) leash.coverUntil = state.turn + 6;
    const full = guardian.actor.hp;
    const events = watch(state, lone, 300, () => guardian.actor.hp < full);
    expect(ofType(events, 'sectionGivenUp')).toEqual([]);
    expect(guardian.actor.hp).toBeLessThan(full);
    expect(guardian.monster?.guards).toBe(ANVIL);
  });
});

// ETH-415: the Hanging side holds still anywhere else, but a posted one keeps the leash's way home.
describe('a Hanging side posted as the Guardian', () => {
  it.each(['right', 'below'] as const)('goes back to its post, unhurt (%s)', (side) => {
    onlyCrucible();
    const state = loneGuardian(crucibleRun(config(), 1, side));
    partyHome(state);
    const post = { ...guardianOf(state).pos };
    const guardian = guardianAs(state, 'monster.hanging_side', post);
    const { hall, anvil } = planOf(state);
    moveEntity(state, guardian.id, D1, side === 'right' ? { x: hall.x, y: anvil.y } : { x: anvil.x, y: hall.y });
    expect(guardian.pos).not.toEqual(post);
    for (let i = 0; i < 40; i++) monsterTurn(state, guardian);
    expect(guardian.pos).toEqual(post);
    expect(guardian.actor.hp).toBe(statValue(state, guardian, 'hp'));
  });

  it('is still fought when moved out of sight inside the section, and the party isn’t stalled', () => {
    const state = inside('below');
    const { hall, anvil } = planOf(state);
    const guardian = guardianAs(state, 'monster.hanging_side', { ...guardianOf(state).pos });
    moveEntity(state, guardian.id, D1, { x: hall.x + hall.w - 1, y: anvil.y });
    // Short sight round the anvil and in the throat, so nobody sees the corner it was moved to.
    const lone = split(state, { x: anvil.x, y: hall.y - 1 }, [{ x: anvil.x - 1, y: anvil.y }, { x: anvil.x + 1, y: anvil.y }, { x: anvil.x, y: anvil.y + 1 }, { x: anvil.x - 1, y: anvil.y + 1 }]);
    const full = guardian.actor.hp;
    const events = watch(state, lone, 300, () => guardian.actor.hp < full);
    expect(ofType(events, 'sectionGivenUp')).toEqual([]);
    expect(guardian.actor.hp).toBeLessThan(full);
  });
});
