/** The Guardian's leash (ETH-312): nothing it does of its own carries it out of the forge hall. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MONSTERS } from '../../src/content';
import type { Pos } from '../../src/core';
import { checkInvariants, deserialize, moveEntity, serialize } from '../../src/sim';
import type { ActorEntity, AiActor, RunState } from '../../src/sim';
import { monsterAiRules } from '../../src/sim/combat/monsters';
import { LEASH_COVER_TURNS } from '../../src/sim/combat/leash';
import { inRoom } from '../../src/sim/combat/leashBounds';
import { stepBlocker } from '../../src/sim/coreActions';
import { applyStatus } from '../../src/sim/stats/statuses';
import { crucibleRun, config, D1, guardianOf, loneGuardian, member, monsterTurn, onlyCrucible, partyHome, place, planOf } from './coldCrucibleSetup';

afterEach(() => vi.restoreAllMocks());

const silent = (): undefined => undefined;

/** A joined run entered from the right, with the Guardian alone and the party far off. */
function set(): { state: RunState; guardian: ActorEntity; room: NonNullable<NonNullable<ActorEntity['monster']>['homeRoom']>; row: number } {
  onlyCrucible();
  const state = loneGuardian(crucibleRun(config(), 1, 'right'));
  partyHome(state);
  const guardian = guardianOf(state);
  return { state, guardian, room: planOf(state).hall, row: planOf(state).anvil.y };
}

/** The first party member alone at `pos`, kept alive. */
function lure(state: RunState, pos: Pos): ActorEntity {
  const actor = place(state, 0, pos);
  actor.actor.hp = 500;
  return actor;
}

/** Takes `turns` turns and returns where the Guardian stood after each. */
function watch(state: RunState, guardian: ActorEntity, turns: number): Pos[] {
  const seen: Pos[] = [];
  for (let i = 0; i < turns; i++) {
    monsterTurn(state, guardian);
    for (const id of state.party) {
      const e = state.entities[id];
      if (e?.actor !== undefined && e.actor.hp > 0) e.actor.hp = 500;
    }
    seen.push({ ...guardian.pos });
  }
  return seen;
}

describe('the leashed Guardian', () => {
  it('stands on its post with nothing to fight', () => {
    const { state, guardian } = set();
    const post = { ...guardian.pos };
    expect(watch(state, guardian, 10).every((p) => p.x === post.x && p.y === post.y)).toBe(true);
  });

  it('closes on a foe inside the hall and strikes it', () => {
    const { state, guardian } = set();
    const foe = lure(state, { x: guardian.pos.x - 4, y: guardian.pos.y });
    watch(state, guardian, 12);
    expect(Math.max(Math.abs(foe.pos.x - guardian.pos.x), Math.abs(foe.pos.y - guardian.pos.y))).toBe(1);
  });

  it('never steps out after a foe that backs away down the throat, and keeps its wounds', () => {
    const { state, guardian, room, row } = set();
    moveEntity(state, guardian.id, D1, { x: room.x + 3, y: row });
    lure(state, { x: room.x + 1, y: row });
    guardian.actor.hp -= 20;
    const hp = guardian.actor.hp;
    watch(state, guardian, 3);
    lure(state, { x: room.x - 3, y: row });
    expect(watch(state, guardian, 30).filter((p) => !inRoom(p, room))).toEqual([]);
    expect(guardian.actor.hp).toBe(hp);
    expect(checkInvariants(state).filter((problem) => problem.includes('monster'))).toEqual([]);
  });

  it('takes cover from a foe in the throat, stays there without flickering, and goes back once it is gone', () => {
    const { state, guardian, room, row } = set();
    moveEntity(state, guardian.id, D1, { x: room.x + 3, y: row });
    lure(state, { x: room.x - 3, y: row });
    const path = watch(state, guardian, 60);
    expect(path.filter((p) => !inRoom(p, room))).toEqual([]);
    // Once it settles it does not move again.
    const settled = path.slice(30);
    expect(new Set(settled.map((p) => `${p.x},${p.y}`)).size).toBe(1);
    expect(settled[0]).not.toEqual({ x: room.x + 3, y: row });

    const loaded = deserialize(serialize(state));
    expect(guardianOf(loaded).monster?.leash).toEqual(guardian.monster?.leash);

    partyHome(state);
    const back = watch(state, guardian, LEASH_COVER_TURNS + 40);
    expect(back.at(-1)).toEqual(guardian.monster?.leash?.post);
  });

  it('does not follow its taunter out', () => {
    const { state, guardian, room, row } = set();
    moveEntity(state, guardian.id, D1, { x: room.x + 2, y: row });
    const foe = lure(state, { x: room.x - 2, y: row });
    applyStatus(state, guardian, 'status.taunted', 12, silent, 1, false, foe);
    expect(watch(state, guardian, 10).filter((p) => !inRoom(p, room))).toEqual([]);
  });

  it('does not flee out of the hall in fear', () => {
    const { state, guardian, room, row } = set();
    moveEntity(state, guardian.id, D1, { x: room.x, y: row });
    const foe = lure(state, { x: room.x + 2, y: row });
    applyStatus(state, guardian, 'status.feared', 8, silent, 1, false, foe);
    expect(watch(state, guardian, 8).filter((p) => !inRoom(p, room))).toEqual([]);
  });

  it('can be shoved out, and walks straight back', () => {
    const { state, guardian, room, row } = set();
    moveEntity(state, guardian.id, D1, { x: room.x, y: row });
    const west = { x: -1, y: 0 };
    expect(stepBlocker(state, D1, guardian.pos, west)).toBe('It will not leave its hall');
    expect(stepBlocker(state, D1, guardian.pos, west, true)).toBeNull();
    moveEntity(state, guardian.id, D1, { x: room.x - 2, y: row });
    monsterTurn(state, guardian);
    monsterTurn(state, guardian);
    monsterTurn(state, guardian);
    expect(inRoom(guardian.pos, room)).toBe(true);
  });

  it('leaves the rules of a monster with a home room and no leash as they were', () => {
    const { state, guardian, room, row } = set();
    moveEntity(state, guardian.id, D1, { x: room.x, y: row });
    delete guardian.monster?.leash;
    (guardian as AiActor).ai.rules = monsterAiRules(MONSTERS.get(guardian.def), guardian.monster as NonNullable<typeof guardian.monster>);
    expect(stepBlocker(state, D1, guardian.pos, { x: -1, y: 0 })).toBeNull();
    const foe = lure(state, { x: room.x - 3, y: row });
    watch(state, guardian, 6);
    expect(inRoom(guardian.pos, room)).toBe(false);
    expect(foe.actor?.hp).toBeGreaterThan(0);
    expect(member(state, 0).id).toBe(foe.id);
  });
});
