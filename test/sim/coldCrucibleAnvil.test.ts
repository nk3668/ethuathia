/** The Quench Anvil (ETH-312): its lock, what each tempering raises and says, and which the AI takes. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ARTIFACTS, baseEnchantmentFor, ITEMS } from '../../src/content';
import type { EquipSlot, ItemDef } from '../../src/content';
import { deserialize, serialize, snapshot } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { moveEntity, removeEntity } from '../../src/sim/entities';
import { ensureFloor } from '../../src/sim/floors/dungeon';
import { pickChoice } from '../../src/sim/floors/encounters';
import { lockReason } from '../../src/sim/floors/encounterLock';
import { temperChoice } from '../../src/sim/floors/temper';
import type { ItemInstance } from '../../src/sim/items/instance';
import { FLOORS_LOG_TEXT } from '../../src/ui/shell/logText/floors';
import { act, anvilDef, anvilOf, config, crucibleRun, D1, guardianOf, kill, loneGuardian, member, ofType, onlyCrucible, partyAt, perceive, possess } from './coldCrucibleSetup';

afterEach(() => vi.restoreAllMocks());

const LOCKED = 'The quench anvil is locked while its Guardian lives';

const gear = (test: (def: ItemDef) => boolean): ItemDef => {
  const def = ITEMS.all().find((d) => d.gear !== undefined && test(d) && baseEnchantmentFor(d) !== undefined);
  if (def === undefined) throw new Error('no such gear');
  return def;
};
const weapon = () => gear((d) => d.gear?.type === 'sword');
const body = () => gear((d) => d.gear?.type === 'mediumArmor');
const shield = () => gear((d) => d.gear?.type === 'shield');
const max = (def: ItemDef): number => baseEnchantmentFor(def)?.maxLevel ?? 0;

/** The party at the anvil, the Guardian dead, member 0 possessed and wearing exactly `equipped`. */
function ready(equipped: Partial<Record<EquipSlot, ItemInstance>>, state: RunState = loneGuardian()) {
  const guardian = guardianOf(state);
  kill(state, guardian);
  partyAt(state, { ...guardian.pos });
  const actor = possess(state);
  actor.inventory = { items: actor.inventory?.items ?? [], equipped };
  return { state, actor };
}

const temper = (state: RunState, actor: ActorEntity, choice: 'weapons' | 'armor'): SimEvent[] => act(state, actor as never, { id: 'interact', choice });
const mine = (events: SimEvent[], actor: ActorEntity) => ofType(events, 'tempered').filter((e) => e.actor === actor.id);
const worn = (actor: ActorEntity, slot: EquipSlot) => actor.inventory?.equipped?.[slot];

describe('the locked anvil', () => {
  it('refuses, and says so in the choice, the tooltip’s flag and the reason', () => {
    onlyCrucible();
    const state = loneGuardian();
    const guardian = guardianOf(state);
    partyAt(state, { ...guardian.pos });
    const actor = member(state, 0);
    expect(lockReason(state, anvilDef())).toBe(LOCKED);
    expect(pickChoice(state, actor, anvilDef(), 'weapons')).toBe(LOCKED);
    expect(snapshot(state).floor.features.find((f) => f.def === 'feature.quench_anvil')?.locked).toBe(true);
    possess(state);
    const events = act(state, actor, { id: 'interact', choice: 'weapons' });
    expect(ofType(events, 'encounterUsed')).toEqual([]);
    expect(anvilOf(state).feature).toMatchObject({ used: 0 });
    expect(lockReason(deserialize(serialize(state)), anvilDef())).toBe(LOCKED);
  });

  it.each([
    ['an adventurer’s blow', (state: RunState) => kill(state, guardianOf(state), member(state, 0))],
    ['nobody at all', (state: RunState) => kill(state, guardianOf(state))],
    ['a status', (state: RunState) => kill(state, guardianOf(state), null, 'status.burning')],
    [
      'a blow outside its hall',
      (state: RunState) => {
        const stairs = Object.values(state.entities).find((e) => e.floor === D1 && e.feature?.kind === 'stairs');
        moveEntity(state, guardianOf(state).id, D1, { ...(stairs as { pos: { x: number; y: number } }).pos });
        kill(state, guardianOf(state), member(state, 0));
      },
    ],
    ['removal', (state: RunState) => removeEntity(state, guardianOf(state).id)],
  ])('opens when the Guardian dies by %s', (_name, end) => {
    onlyCrucible();
    const state = loneGuardian();
    end(state);
    expect(lockReason(state, anvilDef())).toBeNull();
    expect(lockReason(deserialize(serialize(state)), anvilDef())).toBeNull();
  });

  it('is never locked in a run without monsters', () => {
    onlyCrucible();
    const base = config();
    const state = crucibleRun({ ...base, monsters: false });
    loneGuardian(state);
    expect(guardianOf(state)).toBeUndefined();
    expect(lockReason(state, anvilDef())).toBeNull();
  });
});

describe('tempering', () => {
  it('a possessed player can deliberately temper a kept bargain', () => {
    onlyCrucible();
    const { state, actor } = ready({ mainHand: { def: weapon().id, qty: 1, blessing: 'cursed', chosen: 'keep',
      enchantments: [{ id: 'enchant.wild_swing', level: 1 }] } });
    expect(mine(temper(state, actor, 'weapons'), actor)).toHaveLength(1);
    expect(worn(actor, 'mainHand')?.blessing).toBeUndefined();
    expect(worn(actor, 'mainHand')?.enchant).toBe(1);
  });

  it.each([
    ['a plain weapon', weapon, 'weapons', 'mainHand'],
    ['plain body armor', body, 'armor', 'body'],
    ['a shield, with no body armor', shield, 'armor', 'offHand'],
  ] as const)('raises %s one rank and says so', (_name, pick, choice, slot) => {
    onlyCrucible();
    const def = pick();
    const { state, actor } = ready({ [slot]: { def: def.id, qty: 1 } });
    const events = temper(state, actor, choice);
    expect(worn(actor, slot)?.enchant).toBe(1);
    const [event] = mine(events, actor);
    expect(event).toMatchObject({ item: def.id, enchant: 1 });
    expect(event?.name).toContain('+1');
    const line = FLOORS_LOG_TEXT.tempered.text?.(event as never, () => 'Ada');
    expect(JSON.stringify(line)).toContain(event?.name);
  });

  it('takes the shield once the body armor is at the cap', () => {
    onlyCrucible();
    const { state, actor } = ready({ body: { def: body().id, qty: 1, enchant: max(body()) }, offHand: { def: shield().id, qty: 1 } });
    temper(state, actor, 'armor');
    expect([worn(actor, 'body')?.enchant, worn(actor, 'offHand')?.enchant]).toEqual([max(body()), 1]);
  });

  it('raises another worn piece when its own slot is capped or empty', () => {
    onlyCrucible();
    const { state, actor } = ready({ body: { def: body().id, qty: 1 } });
    temper(state, actor, 'weapons');
    expect(worn(actor, 'body')?.enchant).toBe(1);
  });

  it('turns a -1 piece plain, deleting the field', () => {
    onlyCrucible();
    const { state, actor } = ready({ mainHand: { def: weapon().id, qty: 1, enchant: -1 } });
    const events = temper(state, actor, 'weapons');
    expect(worn(actor, 'mainHand')).not.toHaveProperty('enchant');
    expect(mine(events, actor)[0]?.enchant).toBe(0);
  });

  it('identifies and uncurses the piece it raises', () => {
    onlyCrucible();
    const { state, actor } = ready({ mainHand: { def: weapon().id, qty: 1, enchant: -1, blessing: 'cursed', identified: false } });
    const events = temper(state, actor, 'weapons');
    expect(worn(actor, 'mainHand')).not.toHaveProperty('blessing');
    expect(worn(actor, 'mainHand')).not.toHaveProperty('identified');
    expect(ofType(events, 'itemUncursed').map((e) => e.actor)).toContain(actor.id);
    expect(ofType(events, 'itemIdentified').map((e) => e.actor)).toContain(actor.id);
  });

  it('raises an artifact like any piece, and names it', () => {
    onlyCrucible();
    const artifact = ARTIFACTS.get('artifact.emberbrand');
    const { state, actor } = ready({ mainHand: { def: artifact.base, qty: 1, artifact: artifact.id, identified: false } });
    const before = worn(actor, 'mainHand')?.enchant ?? 0;
    const events = temper(state, actor, 'weapons');
    expect(worn(actor, 'mainHand')).toMatchObject({ artifact: artifact.id, enchant: before + 1 });
    expect(worn(actor, 'mainHand')).not.toHaveProperty('identified');
    expect(mine(events, actor)[0]?.name).toContain(artifact.name);
  });

  it('salvages gold by depth when nothing can be raised, still identifying and uncursing what is worn', () => {
    onlyCrucible();
    const full: ItemInstance = { def: weapon().id, qty: 1, enchant: max(weapon()), blessing: 'cursed' };
    const { state, actor } = ready({ mainHand: full });
    const gold = state.domains.items.gold;
    const events = temper(state, actor, 'weapons');
    const salvaged = ofType(events, 'temperSalvaged');
    expect(salvaged.find((e) => e.actor === actor.id)?.gold).toBe(5);
    expect(state.domains.items.gold - gold).toBe(salvaged.reduce((sum, e) => sum + e.gold, 0));
    expect(worn(actor, 'mainHand')).toEqual({ def: weapon().id, qty: 1, enchant: max(weapon()) });
  });

  it('pays 10 Fragments once, and is spent', () => {
    onlyCrucible();
    const { state, actor } = ready({ mainHand: { def: weapon().id, qty: 1 } });
    const events = temper(state, actor, 'weapons');
    expect(ofType(events, 'fragmentsAwarded').map((e) => e.amount)).toEqual([10]);
    expect(ofType(temper(state, actor, 'armor'), 'encounterUsed')).toEqual([]);
    expect(worn(actor, 'mainHand')?.enchant).toBe(1);
    const loaded = deserialize(serialize(state));
    expect(anvilOf(loaded).feature).toMatchObject({ used: 1 });
  });

  it('reaches the living on the floor only', () => {
    onlyCrucible();
    const state = loneGuardian();
    const [, down, away] = state.party.map((_, i) => member(state, i));
    if (down === undefined || away === undefined) throw new Error('the party is too small');
    const own = () => ({ items: [], equipped: { mainHand: { def: weapon().id, qty: 1 } } });
    down.inventory = own();
    away.inventory = own();
    const { actor } = ready({ mainHand: { def: weapon().id, qty: 1 } }, state);
    down.actor.hp = 0;
    ensureFloor(state, 'd2');
    moveEntity(state, away.id, 'd2', Object.values(state.entities).find((e) => e.floor === 'd2' && e.feature?.kind === 'stairs')?.pos ?? { x: 1, y: 1 });
    const events = temper(state, actor, 'weapons');
    const reached = [...ofType(events, 'tempered'), ...ofType(events, 'temperSalvaged')].map((e) => e.actor);
    expect(reached).not.toContain(down.id);
    expect(reached).not.toContain(away.id);
    expect(worn(down, 'mainHand')?.enchant).toBeUndefined();
    expect(worn(away, 'mainHand')?.enchant).toBeUndefined();
  });
});

describe('the AI’s choice', () => {
  const choose = (stance: string, equipped: Partial<Record<EquipSlot, ItemInstance>>) => {
    onlyCrucible();
    const state = loneGuardian(crucibleRun(config({ stance })));
    state.party.forEach((_, i) => {
      member(state, i).inventory = { items: [], equipped: structuredClone(equipped) };
    });
    perceive(state);
    return temperChoice(state, member(state, 0), anvilDef());
  };
  const both = () => ({ mainHand: { def: weapon().id, qty: 1 }, body: { def: body().id, qty: 1 } });

  it.each([
    ['tactic.cautious', 'armor'],
    ['tactic.steady', 'weapons'],
    ['tactic.plunder', 'weapons'],
    ['tactic.reckless', 'weapons'],
  ])('%s takes %s', (stance, id) => {
    expect(choose(stance, both())?.id).toBe(id);
  });

  it('switches when its own would raise nobody’s and says why', () => {
    const choice = choose('tactic.steady', { mainHand: { def: weapon().id, qty: 1, enchant: max(weapon()) }, body: { def: body().id, qty: 1 } });
    expect(choice?.id).toBe('armor');
    expect(choice?.why).toContain('raise nothing');
  });

  it('does not switch on what an unidentified piece hides', () => {
    expect(choose('tactic.steady', { mainHand: { def: weapon().id, qty: 1, enchant: max(weapon()), identified: false }, body: { def: body().id, qty: 1 } })?.id).toBe('weapons');
  });
});
