/**
 * Use orders (ETH-244): `orderGear` with `order: 'use'` drinks a potion or reads a scroll from an adventurer's pack
 * as their next action, without possessing them. Runs regardless of habits, refuses what a possessed use refuses,
 * shares the one pending-order slot, and reveals only what a possessed use reveals. Fixed seeds, hand-built floor.
 */
import { describe, expect, it } from 'vitest';
import { CLASS_VANGUARD, defineClass, GEAR_FAMILIES } from '../../src/content';
import { checkInvariants, createRun, deserialize, getEntity, serialize, snapshot, step, waitDecide,
  clampVitals,
} from '../../src/sim';
import type { ActorEntity, Command, EntityId, RunState, SimEvent } from '../../src/sim';

defineClass({ ...CLASS_VANGUARD, id: 'class.test_user', name: 'User', proficiencies: [...GEAR_FAMILIES], tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] } });
const HERO = { name: 'Brannoc', classId: 'class.test_user', raceId: 'race.human' };
const ALLY = { name: 'Mira', classId: 'class.test_user', raceId: 'race.human' };
const DRAUGHT = 'item.mending_draught';
const TONIC = 'item.quickstep_tonic';
const SWORD = 'item.arming_sword';
const ROOM = ['#########', '#@......#', '#.......#', '#########'];

const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

function setup(hp?: number, race = 'race.human'): { state: RunState; hero: ActorEntity; ally: ActorEntity } {
  const state = createRun({ party: [{ ...HERO, raceId: race }, ALLY], depth: 1, floorText: ROOM, monsters: false }, 3);
  const [h, a] = state.party.map((id) => getEntity(state, id as EntityId) as ActorEntity);
  for (const e of [h, a] as ActorEntity[]) { Reflect.deleteProperty(e, 'inventory'); clampVitals(state, e); }
  if (hp !== undefined) (h as ActorEntity).actor.hp = hp;
  return { state, hero: h as ActorEntity, ally: a as ActorEntity };
}

const order = (actor: EntityId, rest: Record<string, unknown>): Command => ({ type: 'orderGear', actor, ...rest }) as unknown as Command;
const go = (state: RunState, ...commands: Command[]) => step(state, commands, { decide: waitDecide });
const stack = (def: string, qty = 1, extra: Record<string, unknown> = {}) => ({ def, qty, ...extra });

describe('a use order', () => {
  it('runs on the next turn, spends it, uses up one, and traces as the player', () => {
    const { state, hero } = setup();
    hero.actor.hp = Math.max(1, hero.actor.hp - 8);
    const before = hero.actor.hp;
    hero.inventory = { items: [stack(DRAUGHT, 3)] };
    const accepted = go(state, order(hero.id, { order: 'use', index: 0 }));
    expect(ofType(accepted, 'commandRejected')).toEqual([]);
    expect(ofType(accepted, 'gearOrdered')).toMatchObject([{ actor: hero.id, order: 'use', item: DRAUGHT }]);
    expect(snapshot(state).domains.items.members[hero.id]?.order).toMatch(/^use the /);
    const events = step(state, []);
    expect(ofType(events, 'ruleFired').find((e) => e.actor === hero.id)).toMatchObject({ rule: { set: 'player' }, action: 'use', detail: expect.stringContaining('Your order: use the') });
    expect(ofType(events, 'used')).toMatchObject([{ actor: hero.id, item: DRAUGHT }]);
    expect(hero.actor.hp).toBeGreaterThan(before);
    expect(hero.inventory?.items?.[0]?.qty).toBe(2);
    expect(hero.ai?.order).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('runs whatever the habits say: at full HP, where the AI would never quaff', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [stack(DRAUGHT)] };
    hero.ai?.rules.splice(0);
    // Without an order the baseline does not drink at full HP.
    const idle = step(state, []);
    expect(ofType(idle, 'used')).toEqual([]);
    go(state, order(hero.id, { order: 'use', index: 0 }));
    expect(ofType(step(state, []), 'used')).toHaveLength(1);
    expect(hero.inventory?.items ?? []).toEqual([]);
  });

  it('is stored while nothing steps, survives a stun and a save and load', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [stack(DRAUGHT)] };
    go(state, order(hero.id, { order: 'use', index: 0 }));
    const loaded = deserialize(serialize(state));
    expect((getEntity(loaded, hero.id) as ActorEntity).ai?.order).toMatchObject({ kind: 'use', index: 0 });
    expect(ofType(step(loaded, []), 'used')).toHaveLength(1);
    // A stun that drops the queued action leaves the order standing.
    (hero.actor as { queued?: unknown }).queued = undefined;
    expect(hero.ai?.order).toMatchObject({ kind: 'use' });
  });

  it('replaces an earlier order of another kind, and cancel drops it', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [stack(DRAUGHT), stack(SWORD)] };
    go(state, order(hero.id, { order: 'equip', index: 1 }));
    expect(ofType(go(state, order(hero.id, { order: 'use', index: 0 })), 'gearOrdered')[0]).toMatchObject({ order: 'use', replaced: true });
    expect(hero.ai?.order?.kind).toBe('use');
    expect(ofType(go(state, order(hero.id, { order: 'equip', index: 1 })), 'gearOrdered')[0]?.replaced).toBe(true);
    go(state, order(hero.id, { order: 'use', index: 0 }));
    go(state, order(hero.id, { order: 'cancel' }));
    expect(hero.ai?.order).toBeUndefined();
    expect(ofType(step(state, []), 'used')).toEqual([]);
  });

  it('still runs when the stack changed size before the turn (one used by an ally, another merged in)', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [stack(DRAUGHT, 3)] };
    go(state, order(hero.id, { order: 'use', index: 0 }));
    expect(snapshot(state).domains.items.members[hero.id]?.order).toMatch(/^use the /);
    (hero.inventory?.items?.[0] as { qty: number }).qty = 4;
    expect(ofType(step(state, []), 'gearOrderDropped')).toEqual([]);
    expect(hero.inventory?.items?.[0]?.qty).toBe(3);
    go(state, order(hero.id, { order: 'use', index: 0 }));
    (hero.inventory?.items?.[0] as { qty: number }).qty = 1;
    expect(ofType(step(state, []), 'used')).toHaveLength(1);
  });

  it('finds the same stack when the pack shifts, and drops the order when it is gone, without spending the turn', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [stack(TONIC), stack(DRAUGHT)] };
    go(state, order(hero.id, { order: 'use', index: 1 }));
    hero.inventory = { items: [stack(DRAUGHT), stack(TONIC)] };
    expect(ofType(step(state, []), 'used')).toMatchObject([{ item: DRAUGHT }]);
    go(state, order(hero.id, { order: 'use', index: 0 }));
    hero.inventory = { items: [] };
    const events = step(state, []);
    expect(ofType(events, 'gearOrderDropped')).toMatchObject([{ actor: hero.id, note: expect.stringContaining('no longer') }]);
    expect(ofType(events, 'used')).toEqual([]);
    expect(hero.ai?.order).toBeUndefined();
  });
});

describe('what a use order refuses', () => {
  const rejected = (state: RunState, cmd: Command) => ofType(go(state, cmd), 'commandRejected')[0]?.reason;

  it('a bad index, a thrown flask, an item with no use, a dead or possessed adventurer', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [stack(DRAUGHT), stack(SWORD), stack('item.thunderpod')] };
    expect(rejected(state, order(hero.id, { order: 'use', index: 2 }))).toMatch(/thrown at an enemy/);
    expect(rejected(state, order(hero.id, { order: 'use', index: 5 }))).toMatch(/no such item/i);
    expect(rejected(state, order(hero.id, { order: 'use', index: -1 }))).toMatch(/whole number/);
    expect(rejected(state, order(hero.id, { order: 'use' }))).toMatch(/whole number/);
    expect(rejected(state, order(hero.id, { order: 'use', index: 1 }))).toMatch(/can't be used/);
    expect(hero.ai?.order).toBeUndefined();
    const dead = setup();
    dead.hero.inventory = { items: [stack(DRAUGHT)] };
    dead.hero.actor.hp = 0;
    expect(rejected(dead.state, order(dead.hero.id, { order: 'use', index: 0 }))).toMatch(/dead/);
    const possessed = setup();
    possessed.hero.inventory = { items: [stack(DRAUGHT)] };
    (possessed.hero.ai as { possessed?: boolean }).possessed = true;
    expect(rejected(possessed.state, order(possessed.hero.id, { order: 'use', index: 0 }))).toMatch(/possessed/);
  });

  it('a known healing potion for a race that refuses them', () => {
    const { state, hero } = setup(undefined, 'race.briarfolk');
    hero.inventory = { items: [stack(DRAUGHT)] };
    expect(rejected(state, order(hero.id, { order: 'use', index: 0 }))).toMatch(/cannot drink healing potions/);
    expect(hero.ai?.order).toBeUndefined();
  });

  it('an unknown healing potion is ordered for that race (nothing is known to refuse it), then wasted when tasted', () => {
    const { state, hero } = setup(undefined, 'race.briarfolk');
    hero.inventory = { items: [stack(DRAUGHT, 1, { identified: false })] };
    expect(rejected(state, order(hero.id, { order: 'use', index: 0 }))).toBeUndefined();
    expect(ofType(step(state, []), 'potionIneffective')).toHaveLength(1);
  });

  it('an order is dropped when the type became known and refused by the turn, without spending the turn', () => {
    const { state, hero } = setup(undefined, 'race.briarfolk');
    hero.inventory = { items: [stack(DRAUGHT, 1, { identified: false })] };
    go(state, order(hero.id, { order: 'use', index: 0 }));
    state.domains.items.identifiedTypes.push(DRAUGHT);
    const events = step(state, []);
    expect(ofType(events, 'gearOrderDropped')).toMatchObject([{ note: expect.stringMatching(/cannot drink/) }]);
    expect(ofType(events, 'used')).toEqual([]);
  });

  it('refuses a playerAction that carries the order flag', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [stack(DRAUGHT)] };
    const events = go(state, { type: 'playerAction', actor: hero.id, action: { id: 'use', index: 0, order: true } } as unknown as Command);
    expect(ofType(events, 'commandRejected')[0]?.reason).toMatch(/orderGear/);
  });
});

describe('secrecy', () => {
  const unknown = (extra: Record<string, unknown> = {}) => stack(DRAUGHT, 1, { identified: false, ...extra });

  it('an unidentified potion is ordered by appearance, with no def id, and its type is learned only when used', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [unknown()] };
    const accepted = go(state, order(hero.id, { order: 'use', index: 0 }));
    const ordered = ofType(accepted, 'gearOrdered')[0];
    expect(ordered?.item).toBeUndefined();
    expect(JSON.stringify(ordered)).not.toMatch(/mending|draught/i);
    expect(JSON.stringify(snapshot(state).domains.items.members[hero.id]?.order)).not.toMatch(/mending|draught/i);
    expect(state.domains.items.identifiedTypes).not.toContain(DRAUGHT);
    const events = step(state, []);
    expect(ofType(events, 'used')).toHaveLength(1);
    expect(state.domains.items.identifiedTypes).toContain(DRAUGHT);
  });

  it('the order event and the pre-use state are the same whatever the item hides', () => {
    const view = (extra: Record<string, unknown>) => {
      const { state, hero } = setup();
      hero.inventory = { items: [unknown(extra)] };
      const events = go(state, order(hero.id, { order: 'use', index: 0 }));
      return { ordered: ofType(events, 'gearOrdered'), rejected: ofType(events, 'commandRejected'), snap: snapshot(state).domains.items.members[hero.id] };
    };
    expect(view({ blessing: 'cursed' })).toEqual(view({}));
    expect(view({ blessing: 'blessed' })).toEqual(view({}));
  });
});
