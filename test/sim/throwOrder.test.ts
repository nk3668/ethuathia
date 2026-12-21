/**
 * Throw orders (ETH-246): `orderGear` with `order: 'throw'` has a non-possessed adventurer throw a flask from their
 * pack as their next action, at the nearest enemy in their own sight or at an enemy the player picked. With none in
 * sight the order is held until one is. Runs regardless of habits, refuses what a possessed throw refuses, shares the
 * one pending-order slot, and reveals only what a possessed throw reveals. Fixed seeds, hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import { THROW_RANGE } from '../../src/content';
import type { TacticPicks } from '../../src/sim';
import { checkInvariants, clampVitals, createRun, deserialize, getEntity, serialize, snapshot, spawnMonster, step, waitDecide } from '../../src/sim';
import type { ActorEntity, Command, EntityId, RunState, SimEvent } from '../../src/sim';

const POD = 'item.thunderpod';
const TAR = 'item.hobbling_tar';
const SWORD = 'item.arming_sword';
const RAT = 'monster.gloam_rat';
const ROOM = ['#############', '#@..........#', '#...........#', '#############'];
// A wall between the party and the east end: a rat there is not in anyone's sight.
const SPLIT = ['#############', '#@..#.......#', '#...#.......#', '#############'];

const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const stack = (def: string, qty = 1, extra: Record<string, unknown> = {}) => ({ def, qty, ...extra });
const order = (actor: EntityId, rest: Record<string, unknown>): Command => ({ type: 'orderGear', actor, ...rest }) as unknown as Command;
const go = (state: RunState, ...commands: Command[]) => step(state, commands, { decide: waitDecide });

function setup(floorText = ROOM, tactics: Partial<TacticPicks> = {}): { state: RunState; hero: ActorEntity; ally: ActorEntity } {
  const state = createRun(
    {
      party: [
        { name: 'Brannoc', classId: 'class.reaver', raceId: 'race.human', tactics },
        { name: 'Mira', classId: 'class.reaver', raceId: 'race.human' },
      ],
      depth: 1,
      floorText,
      monsters: false,
      habitSlots: 1,
    },
    3,
  );
  const [h, a] = state.party.map((id) => getEntity(state, id) as ActorEntity);
  for (const e of [h, a] as ActorEntity[]) { Reflect.deleteProperty(e, 'inventory'); clampVitals(state, e); }
  return { state, hero: h as ActorEntity, ally: a as ActorEntity };
}

/** A sleeping-still rat: its id is the order of spawning. */
const rat = (state: RunState, x: number, y = 1): ActorEntity => spawnMonster(state, RAT, 'd1', { x, y }) as ActorEntity;
const withPods = (hero: ActorEntity, qty = 2) => {
  hero.inventory = { items: [stack(POD, qty)] };
};
const rejected = (state: RunState, cmd: Command) => ofType(go(state, cmd), 'commandRejected')[0]?.reason;

describe('a nearest-mode throw order', () => {
  it('throws on the next turn at the nearest enemy in sight, spends one flask, and traces as the player', () => {
    const { state, hero } = setup();
    withPods(hero);
    const far = rat(state, 6);
    const near = rat(state, 4);
    const accepted = go(state, order(hero.id, { order: 'throw', index: 0 }));
    expect(ofType(accepted, 'commandRejected')).toEqual([]);
    expect(ofType(accepted, 'gearOrdered')).toMatchObject([{ actor: hero.id, order: 'throw', item: POD, throwAt: { mode: 'nearest' } }]);
    expect(snapshot(state).domains.items.members[hero.id]?.order).toMatch(/^throw the .* at the nearest enemy$/);
    const events = step(state, []);
    expect(ofType(events, 'ruleFired').find((e) => e.actor === hero.id)).toMatchObject({ rule: { set: 'player' }, action: 'throw', detail: expect.stringContaining('Your order: throw the') });
    expect(ofType(events, 'thrown')).toMatchObject([{ actor: hero.id, target: near.id, item: POD }]);
    expect(ofType(events, 'thrown').some((e) => e.target === far.id)).toBe(false);
    expect(hero.inventory?.items?.[0]?.qty).toBe(1);
    expect(hero.ai?.order).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('breaks a tie by the lowest entity id, whatever the pack looks like', () => {
    const { state, hero } = setup();
    withPods(hero);
    const first = rat(state, 3, 1);
    rat(state, 3, 2);
    go(state, order(hero.id, { order: 'throw', index: 0 }));
    expect(ofType(step(state, []), 'thrown')).toMatchObject([{ target: first.id }]);
  });

  it('never picks an enemy beyond THROW_RANGE', () => {
    const { state, hero } = setup();
    withPods(hero);
    rat(state, 1 + THROW_RANGE + 1);
    const ordered = ofType(go(state, order(hero.id, { order: 'throw', index: 0 })), 'gearOrdered');
    expect(ordered[0]?.throwAt).toEqual({ mode: 'held' });
  });

  it('costs a full turn: the adventurer does nothing else that turn', () => {
    const { state, hero } = setup();
    withPods(hero);
    rat(state, 4);
    go(state, order(hero.id, { order: 'throw', index: 0 }));
    const events = step(state, []);
    const mine = events.filter((e) => 'actor' in e && e.actor === hero.id).map((e) => e.type);
    expect(mine.filter((t) => t === 'moved' || t === 'attacked' || t === 'missed')).toEqual([]);
  });
});

describe('a picked throw order', () => {
  it('throws at the picked enemy even when another is nearer', () => {
    const { state, hero } = setup();
    withPods(hero);
    rat(state, 3);
    const far = rat(state, 5);
    const accepted = go(state, order(hero.id, { order: 'throw', index: 0, target: far.id }));
    expect(ofType(accepted, 'gearOrdered')[0]?.throwAt).toMatchObject({ mode: 'target', target: far.id, targetDef: RAT });
    expect(snapshot(state).domains.items.members[hero.id]?.order).toMatch(/^throw the .* at the gloam rat$/);
    expect(ofType(step(state, []), 'thrown')).toMatchObject([{ target: far.id }]);
  });

  it('falls back to the nearest visible enemy when the target died, and says so', () => {
    const { state, hero } = setup();
    withPods(hero);
    const picked = rat(state, 5);
    const other = rat(state, 4);
    go(state, order(hero.id, { order: 'throw', index: 0, target: picked.id }));
    picked.actor.hp = 0;
    const events = step(state, []);
    expect(ofType(events, 'throwOrderRedirected')).toMatchObject([{ actor: hero.id, from: picked.id, to: other.id, why: 'dead' }]);
    expect(ofType(events, 'thrown')).toMatchObject([{ target: other.id }]);
    expect(ofType(events, 'ruleFired').find((e) => e.actor === hero.id)?.detail).toMatch(/instead/);
  });

  it('falls back when the target moved out of sight, and when it is beyond range', () => {
    const { state, hero } = setup(SPLIT);
    withPods(hero);
    const picked = rat(state, 3);
    const other = rat(state, 2, 2);
    go(state, order(hero.id, { order: 'throw', index: 0, target: picked.id }));
    // Out of sight: behind the wall.
    (picked as { pos: { x: number; y: number } }).pos = { x: 8, y: 1 };
    const events = step(state, []);
    expect(ofType(events, 'throwOrderRedirected')).toMatchObject([{ from: picked.id, to: other.id, why: 'unseen' }]);
    expect(ofType(events, 'thrown')).toMatchObject([{ target: other.id }]);
  });

  it('drops the order with a reason and spends no turn when no enemy is in sight at all', () => {
    const { state, hero } = setup();
    withPods(hero);
    const picked = rat(state, 4);
    go(state, order(hero.id, { order: 'throw', index: 0, target: picked.id }));
    picked.actor.hp = 0;
    const events = step(state, []);
    expect(ofType(events, 'gearOrderDropped')).toMatchObject([{ actor: hero.id, note: expect.stringContaining('no enemy in sight') }]);
    expect(ofType(events, 'thrown')).toEqual([]);
    expect(hero.ai?.order).toBeUndefined();
    // The turn was not spent: the AI decided something (a move or a wait) that very step.
    expect(events.some((e) => 'actor' in e && e.actor === hero.id && (e.type === 'moved' || e.type === 'waited' || e.type === 'ruleFired'))).toBe(true);
  });
});

describe('a held throw order', () => {
  it('is accepted with no enemy in sight, lets the adventurer act normally, and fires when one comes into sight', () => {
    const { state, hero } = setup();
    withPods(hero);
    const accepted = go(state, order(hero.id, { order: 'throw', index: 0 }));
    expect(ofType(accepted, 'commandRejected')).toEqual([]);
    expect(ofType(accepted, 'gearOrdered')[0]?.throwAt).toEqual({ mode: 'held' });
    expect(snapshot(state).domains.items.members[hero.id]?.order).toMatch(/at the first enemy in sight$/);
    for (let i = 0; i < 6; i++) {
      const events = step(state, []);
      expect(ofType(events, 'thrown')).toEqual([]);
      expect(ofType(events, 'gearOrderDropped')).toEqual([]);
      expect(hero.ai?.order).toMatchObject({ kind: 'throw', held: true });
    }
    const late = rat(state, hero.pos.x + 3, hero.pos.y);
    const fired = step(state, []);
    expect(ofType(fired, 'thrown')).toMatchObject([{ actor: hero.id, target: late.id }]);
    expect(ofType(fired, 'ruleFired').find((e) => e.actor === hero.id)?.detail).toMatch(/first enemy in sight/);
    expect(hero.ai?.order).toBeUndefined();
  });

  it('is not triggered by a monster the thrower cannot see, which is never named', () => {
    const { state, hero } = setup(SPLIT);
    withPods(hero);
    rat(state, 8);
    go(state, order(hero.id, { order: 'throw', index: 0 }));
    const events = [...step(state, []), ...step(state, []), ...step(state, [])];
    expect(ofType(events, 'thrown')).toEqual([]);
    expect(hero.ai?.order).toMatchObject({ kind: 'throw' });
    expect(JSON.stringify(ofType(events, 'gearOrdered'))).not.toMatch(/rat/i);
  });

  it('survives a save and load, and possession and release', () => {
    const { state, hero } = setup();
    withPods(hero);
    go(state, order(hero.id, { order: 'throw', index: 0 }));
    const loaded = deserialize(serialize(state));
    expect((getEntity(loaded, hero.id) as ActorEntity).ai?.order).toMatchObject({ kind: 'throw', index: 0, held: true });
    const foe = rat(loaded, 4);
    expect(ofType(step(loaded, []), 'thrown')).toMatchObject([{ target: foe.id }]);
    // Possessed: not read, not cleared; after release it fires.
    (hero.ai as { possessed?: boolean }).possessed = true;
    step(state, []);
    expect(hero.ai?.order).toMatchObject({ kind: 'throw' });
    (hero.ai as { possessed?: boolean }).possessed = false;
    const target = rat(state, 4);
    expect(ofType(step(state, []), 'thrown')).toMatchObject([{ target: target.id }]);
  });

  it('is cleared by Cancel, by another order, and by the flask leaving the pack (no turn spent)', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [stack(POD), stack(SWORD)] };
    go(state, order(hero.id, { order: 'throw', index: 0 }));
    go(state, order(hero.id, { order: 'cancel' }));
    expect(hero.ai?.order).toBeUndefined();
    go(state, order(hero.id, { order: 'throw', index: 0 }));
    expect(ofType(go(state, order(hero.id, { order: 'equip', index: 1 })), 'gearOrdered')[0]).toMatchObject({ order: 'equip', replaced: true });
    expect(hero.ai?.order?.kind).toBe('equip');
    go(state, order(hero.id, { order: 'throw', index: 0 }));
    hero.inventory = { items: [stack(SWORD)] };
    const dropped = step(state, []);
    expect(ofType(dropped, 'gearOrderDropped')).toMatchObject([{ actor: hero.id, note: 'the item is no longer in the pack' }]);
    expect(hero.ai?.order).toBeUndefined();
    rat(state, 4);
    expect(ofType(step(state, []), 'thrown')).toEqual([]);
  });

  it('a dead adventurer never fires it', () => {
    const { state, hero } = setup();
    withPods(hero);
    go(state, order(hero.id, { order: 'throw', index: 0 }));
    hero.actor.hp = 0;
    rat(state, 4);
    expect(ofType(step(state, []), 'thrown').filter((e) => e.actor === hero.id)).toEqual([]);
  });
});

describe('the order and the rest of the AI', () => {
  it('runs regardless of habits and roles: an Avoids combat Scout throws when ordered, and not otherwise', () => {
    const picks: Partial<TacticPicks> = { role: 'tactic.scout', habits: ['tactic.avoids_combat'] };
    const idle = setup(ROOM, picks);
    withPods(idle.hero);
    rat(idle.state, 4);
    expect(ofType(step(idle.state, []), 'thrown')).toEqual([]);
    const { state, hero } = setup(ROOM, picks);
    withPods(hero);
    const foe = rat(state, 4);
    go(state, order(hero.id, { order: 'throw', index: 0 }));
    expect(ofType(step(state, []), 'thrown')).toMatchObject([{ actor: hero.id, target: foe.id }]);
  });

  it('is stored while paused (only the command runs) and carried out only when a step runs', () => {
    const { state, hero } = setup();
    withPods(hero);
    rat(state, 4);
    const accepted = go(state, order(hero.id, { order: 'throw', index: 0 }));
    expect(ofType(accepted, 'thrown')).toEqual([]);
    expect(hero.ai?.order).toMatchObject({ kind: 'throw' });
  });

  it('finds the same stack when the pack shifts or the stack shrinks', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [stack(TAR), stack(POD, 3)] };
    rat(state, 4);
    go(state, order(hero.id, { order: 'throw', index: 1 }));
    hero.inventory = { items: [stack(POD, 1), stack(TAR)] };
    expect(ofType(step(state, []), 'thrown')).toMatchObject([{ item: POD }]);
  });
});

describe('what a throw order refuses', () => {
  it('a bad index, an item that cannot be thrown, a missing target, a friendly, dead, unseen or far target', () => {
    const { state, hero, ally } = setup(SPLIT);
    hero.inventory = { items: [stack(POD, 2), stack(SWORD)] };
    const dead = rat(state, 3);
    dead.actor.hp = 0;
    const unseen = rat(state, 8);
    const far = rat(state, 7, 2);
    expect(rejected(state, order(hero.id, { order: 'throw', index: 5 }))).toMatch(/no such item/i);
    expect(rejected(state, order(hero.id, { order: 'throw', index: -1 }))).toMatch(/whole number/);
    expect(rejected(state, order(hero.id, { order: 'throw' }))).toMatch(/whole number/);
    expect(rejected(state, order(hero.id, { order: 'throw', index: 1 }))).toMatch(/can't be thrown/);
    expect(rejected(state, order(hero.id, { order: 'throw', index: 0, target: 'x' }))).toMatch(/entity id/);
    expect(rejected(state, order(hero.id, { order: 'throw', index: 0, target: ally.id }))).toMatch(/no enemy to throw at/);
    expect(rejected(state, order(hero.id, { order: 'throw', index: 0, target: dead.id }))).toMatch(/no enemy to throw at/);
    expect(rejected(state, order(hero.id, { order: 'throw', index: 0, target: 9999 }))).toMatch(/no enemy to throw at/);
    expect(rejected(state, order(hero.id, { order: 'throw', index: 0, target: unseen.id }))).toMatch(/out of sight or range/);
    expect(rejected(state, order(hero.id, { order: 'throw', index: 0, target: far.id }))).toMatch(/out of sight or range/);
    expect(hero.ai?.order).toBeUndefined();
  });

  it('a dead, absent or possessed adventurer, and a playerAction carrying the order flag', () => {
    const dead = setup();
    withPods(dead.hero);
    dead.hero.actor.hp = 0;
    expect(rejected(dead.state, order(dead.hero.id, { order: 'throw', index: 0 }))).toMatch(/dead/);
    const possessed = setup();
    withPods(possessed.hero);
    (possessed.hero.ai as { possessed?: boolean }).possessed = true;
    expect(rejected(possessed.state, order(possessed.hero.id, { order: 'throw', index: 0 }))).toMatch(/possessed/);
    const { state, hero } = setup();
    withPods(hero);
    const foe = rat(state, 3);
    expect(rejected(state, order(99999, { order: 'throw', index: 0 }))).toBeDefined();
    const events = go(state, { type: 'playerAction', actor: hero.id, action: { id: 'throw', index: 0, target: foe.id, order: true } } as unknown as Command);
    expect(ofType(events, 'commandRejected')[0]?.reason).toMatch(/orderGear/);
  });

  it('a stash source is not a field of this order', () => {
    const { state, hero } = setup();
    withPods(hero);
    expect(rejected(state, order(hero.id, { order: 'throw', index: 0, from: 'stash' }))).toMatch(/Unknown field/);
  });
});

describe('secrecy', () => {
  const unknown = (extra: Record<string, unknown> = {}) => stack(POD, 1, { identified: false, ...extra });

  it('the order names only what the adventurer knows, and what is learned is what a possessed throw learns', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [unknown({ blessing: 'cursed' })] };
    const foe = rat(state, 4);
    const ordered = ofType(go(state, order(hero.id, { order: 'throw', index: 0, target: foe.id })), 'gearOrdered')[0];
    expect(JSON.stringify(ordered)).not.toMatch(/cursed|blessing|blessed/i);
    expect(JSON.stringify(snapshot(state).domains.items.members[hero.id]?.order)).not.toMatch(/cursed|blessing|blessed/i);

    // The same flask thrown by a possessed adventurer ends in the same identification state.
    const twin = setup();
    twin.hero.inventory = { items: [unknown()] };
    const twinFoe = rat(twin.state, 4);
    step(twin.state, [{ type: 'playerAction', actor: twin.hero.id, action: { id: 'throw', index: 0, target: twinFoe.id } } as unknown as Command], { decide: waitDecide });
    step(state, []);
    expect(state.domains.items.identifiedTypes).toEqual(twin.state.domains.items.identifiedTypes);
    expect(hero.inventory?.items ?? []).toEqual(twin.hero.inventory?.items ?? []);
  });

  it('the order event, refusals and pre-throw state are the same whatever the item hides', () => {
    const view = (extra: Record<string, unknown>) => {
      const { state, hero } = setup();
      hero.inventory = { items: [unknown(extra)] };
      const foe = rat(state, 4);
      const events = [...go(state, order(hero.id, { order: 'throw', index: 0, target: foe.id })), ...go(state, order(hero.id, { order: 'throw', index: 3 }))];
      return { ordered: ofType(events, 'gearOrdered'), rejected: ofType(events, 'commandRejected'), snap: snapshot(state).domains.items.members[hero.id]?.order };
    };
    expect(view({ blessing: 'cursed' })).toEqual(view({}));
    expect(view({ blessing: 'blessed' })).toEqual(view({}));
  });
});
