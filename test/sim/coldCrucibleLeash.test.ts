/** The Guardian's leash (ETH-312): nothing it does of its own carries it out of the forge hall. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MONSTERS } from '../../src/content';
import { Grid } from '../../src/core';
import type { Pos } from '../../src/core';
import { checkInvariants, deserialize, getFloor, moveEntity, serialize, Terrain } from '../../src/sim';
import type { ActorEntity, AiActor, RunState, SectionSide, SimEvent } from '../../src/sim';
import { EFFECT_PUSH_BACK } from '../../src/sim/abilities/pushBack';
import { monsterAiRules, spawnMonster } from '../../src/sim/combat/monsters';
import { LEASH_COVER_TURNS } from '../../src/sim/combat/leash';
import { inRoom } from '../../src/sim/combat/leashBounds';
import { stepBlocker } from '../../src/sim/coreActions';
import { applyStatus } from '../../src/sim/stats/statuses';
import { crucibleRun, config, D1, guardianOf, loneGuardian, member, monsterTurn, onlyCrucible, partyHome, place, planOf } from './coldCrucibleSetup';

afterEach(() => vi.restoreAllMocks());

const silent = (): undefined => undefined;

/** A joined run entered from `side`, with the Guardian alone and the party far off. */
function set(side: SectionSide) {
  onlyCrucible();
  const state = loneGuardian(crucibleRun(config(), 1, side));
  partyHome(state);
  const guardian = guardianOf(state);
  const room = planOf(state).hall;
  const { anvil } = planOf(state);
  /** `depth` tiles into the hall along the throat's line; below 0 is in the throat. */
  const at = (depth: number): Pos => (side === 'right' ? { x: room.x + depth, y: anvil.y } : { x: anvil.x, y: room.y + depth });
  const out: Pos = side === 'right' ? { x: -1, y: 0 } : { x: 0, y: -1 };
  return { state, guardian, room, at, out };
}

/** The first party member alone at `pos`, kept alive. */
function lure(state: RunState, pos: Pos): ActorEntity {
  const actor = place(state, 0, pos);
  actor.actor.hp = 500;
  return actor;
}

/** The blows the Guardian strikes at `foe` over `turns` turns, hit or miss. */
function hits(state: RunState, guardian: ActorEntity, foe: ActorEntity, turns: number): number {
  const events: SimEvent[] = [];
  for (let i = 0; i < turns; i++) {
    monsterTurn(state, guardian, events);
    foe.actor.hp = 500;
  }
  return events.filter((e) => (e.type === 'attacked' || e.type === 'missed') && 'target' in e && e.target === foe.id).length;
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

describe('the leashed Guardian under fire with a foe it cannot see in its hall', () => {
  it('leaves its post to find that foe rather than stand in the line', () => {
    const { state, guardian, room, at } = set('below');
    const post = { ...guardian.pos };
    const shooter = lure(state, at(-2));
    // Sharper eyes than the Guardian's, so it is shot at from where it can't see.
    (shooter.stats as { base: Record<string, number> }).base.sight = 14;
    const hidden = place(state, 1, { x: room.x + room.w - 1, y: planOf(state).anvil.y });
    watch(state, guardian, 40);
    expect(guardian.pos).not.toEqual(post);
    expect(inRoom(guardian.pos, room)).toBe(true);
    expect(Math.max(Math.abs(hidden.pos.x - guardian.pos.x), Math.abs(hidden.pos.y - guardian.pos.y))).toBe(1);
    expect(shooter.id).not.toBe(hidden.id);
  });
});

describe.each(['right', 'below'] as const)('the leashed Guardian, entered from the %s', (side) => {
  it('stands on its post with nothing to fight', () => {
    const { state, guardian } = set(side);
    const post = { ...guardian.pos };
    expect(watch(state, guardian, 10).every((p) => p.x === post.x && p.y === post.y)).toBe(true);
  });

  it('closes on a foe inside the hall and strikes it', () => {
    const { state, guardian } = set(side);
    const foe = lure(state, side === 'right' ? { x: guardian.pos.x - 4, y: guardian.pos.y } : { x: guardian.pos.x, y: guardian.pos.y - 4 });
    watch(state, guardian, 12);
    expect(Math.max(Math.abs(foe.pos.x - guardian.pos.x), Math.abs(foe.pos.y - guardian.pos.y))).toBe(1);
  });

  it('never steps out after a foe that backs away down the throat, and keeps its wounds', () => {
    const { state, guardian, room, at } = set(side);
    moveEntity(state, guardian.id, D1, at(3));
    lure(state, at(1));
    guardian.actor.hp -= 20;
    const hp = guardian.actor.hp;
    watch(state, guardian, 3);
    lure(state, at(-3));
    expect(watch(state, guardian, 30).filter((p) => !inRoom(p, room))).toEqual([]);
    expect(guardian.actor.hp).toBe(hp);
    expect(checkInvariants(state).filter((problem) => problem.includes('monster'))).toEqual([]);
  });

  it('takes cover from a foe in the throat, stays there without flickering, and goes back once it is gone', () => {
    const { state, guardian, room, at } = set(side);
    moveEntity(state, guardian.id, D1, at(3));
    lure(state, at(-3));
    const path = watch(state, guardian, 60);
    expect(path.filter((p) => !inRoom(p, room))).toEqual([]);
    // Once it settles it does not move again.
    const settled = path.slice(30);
    expect(new Set(settled.map((p) => `${p.x},${p.y}`)).size).toBe(1);
    expect(settled[0]).not.toEqual(at(3));

    const loaded = deserialize(serialize(state));
    expect(guardianOf(loaded).monster?.leash).toEqual(guardian.monster?.leash);

    partyHome(state);
    const back = watch(state, guardian, LEASH_COVER_TURNS + 40);
    expect(back.at(-1)).toEqual(guardian.monster?.leash?.post);
  });

  it('does not follow its taunter out', () => {
    const { state, guardian, room, at } = set(side);
    moveEntity(state, guardian.id, D1, at(2));
    const foe = lure(state, at(-2));
    applyStatus(state, guardian, 'status.taunted', 12, silent, 1, false, foe);
    expect(watch(state, guardian, 10).filter((p) => !inRoom(p, room))).toEqual([]);
  });

  it('does not flee out of the hall in fear', () => {
    const { state, guardian, room, at } = set(side);
    moveEntity(state, guardian.id, D1, at(0));
    const foe = lure(state, at(2));
    applyStatus(state, guardian, 'status.feared', 8, silent, 1, false, foe);
    expect(watch(state, guardian, 8).filter((p) => !inRoom(p, room))).toEqual([]);
  });

  /** The Guardian shoved from the hall's edge two tiles down the throat by the real effect. */
  function shoved() {
    const set_ = set(side);
    const { state, guardian, at, out } = set_;
    moveEntity(state, guardian.id, D1, at(0));
    const pusher = lure(state, at(1));
    expect(stepBlocker(state, D1, guardian.pos, out)).toBe('It will not leave its hall');
    EFFECT_PUSH_BACK.run({ state, emit: silent, other: pusher.id, self: guardian.id, pos: at(1), potency: 1, source: 'test' } as never, guardian, { kind: 'pushBack', tiles: 2 });
    expect(guardian.pos).toEqual(at(-2));
    return set_;
  }

  it('can be shoved out, and walks straight back', () => {
    const { state, guardian, room } = shoved();
    partyHome(state);
    watch(state, guardian, 3);
    expect(inRoom(guardian.pos, room)).toBe(true);
  });

  it('strikes a foe that holds its way home', () => {
    const { state, guardian, at } = shoved();
    const foe = lure(state, at(-1));
    expect(hits(state, guardian, foe, 20)).toBeGreaterThan(0);
  });

  it('strikes a foe beside it while an ally holds its way home', () => {
    const { state, guardian, at } = shoved();
    spawnMonster(state, 'monster.shelf_beetle', D1, at(-1));
    const foe = lure(state, at(-3));
    expect(hits(state, guardian, foe, 20)).toBeGreaterThan(0);
  });

  it('strikes a foe beside it with no way home at all', () => {
    const { state, guardian, at } = shoved();
    Grid.wrap(getFloor(state, D1).terrain).set(at(-1).x, at(-1).y, Terrain.Wall);
    const foe = lure(state, at(-3));
    expect(hits(state, guardian, foe, 20)).toBeGreaterThan(0);
  });

  it('leaves the rules of a monster with a home room and no leash as they were', () => {
    const { state, guardian, room, at, out } = set(side);
    moveEntity(state, guardian.id, D1, at(0));
    delete guardian.monster?.leash;
    (guardian as AiActor).ai.rules = monsterAiRules(MONSTERS.get(guardian.def), guardian.monster as NonNullable<typeof guardian.monster>);
    expect(stepBlocker(state, D1, guardian.pos, out)).toBeNull();
    const foe = lure(state, at(-3));
    watch(state, guardian, 6);
    expect(inRoom(guardian.pos, room)).toBe(false);
    expect(member(state, 0).id).toBe(foe.id);
  });
});
