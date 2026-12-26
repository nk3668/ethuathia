/**
 * Food buffs (ETH-054): meals grant a short buff of one effect type; the same type renews instead of
 * stacking, different types stack; the baseline eats the best meal before a tough foe, and never
 * penalises not eating. Fixed seeds, hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import {
  ITEM_BITTERROOT_CHEW,
  ITEM_FIELD_RATION,
  ITEM_HONEY_CAKE,
  ITEM_HUNTERS_FEAST,
  ITEM_MARROW_PIE,
  ITEM_PEPPERED_JERKY,
  ITEM_SAFFRON_FLATBREAD,
  ITEMS,
  STATUS_REGENERATING,
  STATUSES,
} from '../../src/content';
import type { ItemDef } from '../../src/content';
import { buildRunConfig, defaultRunChoices, newProfile } from '../../src/meta';
import { addToInventory, applyStatus, checkGame, checkInvariants, createRun, getEntity, getFloor, getMemory, spawnMonster, statValue, step } from '../../src/sim';
import type { ActorEntity, AiActor, RunState, SimEvent, SimEventBody } from '../../src/sim';
import { lootTable } from '../../src/sim/items/loot';
import { foodAddsNothing } from '../../src/sim/items/foodState';
import { toughReason } from '../../src/sim/items/foodRules';
import { sourcesByTag } from '../../src/sim/ai/abilities';
import { STATS_LOG_TEXT } from '../../src/ui/shell/logText/stats';

const FOODS: ItemDef[] = [ITEM_PEPPERED_JERKY, ITEM_MARROW_PIE, ITEM_BITTERROOT_CHEW, ITEM_SAFFRON_FLATBREAD, ITEM_HONEY_CAKE, ITEM_HUNTERS_FEAST];
const W = 40;
const wall = '#'.repeat(W);
const HALL = [wall, `#${'.'.repeat(9)}@${'.'.repeat(W - 12)}#`, wall];
const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };

function hall(): { state: RunState; hero: AiActor } {
  const config = { ...buildRunConfig(newProfile(), defaultRunChoices(), 1), party: [HERO], floorText: HALL, depth: 1, monsters: false };
  const state = createRun(config, 1);
  const hero = getEntity(state, state.party[0] as number) as AiActor;
  const cells = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < cells.length; i++) memory[i] = (cells[i] as number) + 1;
  return { state, hero };
}

const fired = (events: SimEvent[], hero: ActorEntity) => events.filter((e): e is Extract<SimEvent, { type: 'ruleFired' }> => e.type === 'ruleFired' && e.actor === hero.id);
const status = (e: ActorEntity, id: string) => e.stats?.statuses.find((s) => s.status === id);
const count = (e: ActorEntity, def: string) => (e.inventory?.items ?? []).filter((i) => i.def === def).reduce((n, i) => n + i.qty, 0);

/** A tough foe that stands still, `x` tiles along the hall. */
function placeFoe(state: RunState, x: number, def = 'monster.delver_pickman'): AiActor {
  const foe = spawnMonster(state, def, 'd1', { x, y: 1 }) as AiActor;
  foe.ai.rules = [];
  delete foe.ai.tactics;
  return foe;
}

describe('food content', () => {
  it('every meal is a known buff food whose statuses exist, and the game content checks out', () => {
    for (const def of FOODS) {
      expect(def.category).toBe('food');
      expect(def.abilityTags).toContain('buff');
      for (const e of def.bundle?.effects ?? []) {
        expect(e.kind).toBe('applyStatus');
        if (e.kind === 'applyStatus') expect(STATUSES.has(e.status)).toBe(true);
      }
      expect(ITEMS.get(def.id)).toBe(def);
    }
    expect(checkGame()).toEqual([]);
  });

  it('is found as loot from its first depth and never shallower', () => {
    for (const def of FOODS) {
      const from = def.loot?.minDepth ?? 1;
      expect(lootTable(from).map((d) => d.id)).toContain(def.id);
      if (from > 1) expect(lootTable(from - 1).map((d) => d.id)).not.toContain(def.id);
    }
  });

  it('every food-buff status tooltip says how stacking works', () => {
    for (const s of ['status.hearty', 'status.thick_skinned', 'status.steady_nerved', 'status.light_footed']) {
      expect(STATUSES.get(s).description).toMatch(/different kinds stack/);
    }
  });
});

describe('stacking by effect type', () => {
  it('different types stack; the same type renews to the longer time and the stronger potency', () => {
    const { state, hero } = hall();
    const emit = (): void => undefined;
    applyStatus(state, hero, 'status.hearty', 30, emit, 2);
    applyStatus(state, hero, 'status.thick_skinned', 30, emit, 1);
    expect(hero.stats?.statuses.map((s) => s.status)).toEqual(['status.hearty', 'status.thick_skinned']);
    const damage = statValue(state, hero, 'damage');
    // A weaker, longer meal of the same type renews the time but never lowers the strength.
    applyStatus(state, hero, 'status.hearty', 60, emit, 1);
    expect(status(hero, 'status.hearty')).toMatchObject({ remaining: 60, potency: 2 });
    expect(statValue(state, hero, 'damage')).toBe(damage);
    // A stronger, shorter one raises the strength and keeps the longer time.
    applyStatus(state, hero, 'status.thick_skinned', 10, emit, 3);
    expect(status(hero, 'status.thick_skinned')).toMatchObject({ remaining: 30, potency: 3 });
    expect(hero.stats?.statuses).toHaveLength(2);
  });

  it('a honey cake out-regenerates a ration and a ration afterwards does not weaken it', () => {
    const { state, hero } = hall();
    const emit = (): void => undefined;
    applyStatus(state, hero, STATUS_REGENERATING.id, 8, emit, 2);
    applyStatus(state, hero, STATUS_REGENERATING.id, 10, emit, 1);
    expect(status(hero, STATUS_REGENERATING.id)).toMatchObject({ remaining: 10, potency: 2 });
  });

  it('renewing logs "again, refreshed"', () => {
    const { state, hero } = hall();
    const events: SimEventBody[] = [];
    const emit = (e: SimEventBody) => void events.push(e);
    applyStatus(state, hero, 'status.hearty', 30, emit);
    applyStatus(state, hero, 'status.hearty', 30, emit);
    const lines = events.filter((e) => e.type === 'statusApplied').map((e) => STATS_LOG_TEXT.statusApplied.text(e as never, () => 'Brannoc'));
    expect(String(lines[0])).toContain('is Hearty');
    expect(String(lines[1])).toContain('again, refreshed');
  });
});

describe('eating before a tough fight', () => {
  it('eats the stronger of two meals when a tough foe is in sight but not adjacent', () => {
    const { state, hero } = hall();
    placeFoe(state, 16);
    addToInventory(hero, { def: ITEM_PEPPERED_JERKY.id, qty: 1 });
    addToInventory(hero, { def: ITEM_HUNTERS_FEAST.id, qty: 1 });
    const events = step(state, []);
    const f = fired(events, hero)[0];
    expect(f?.action).toBe('act.eat_best_food');
    expect(f?.detail).toMatch(/eating a hunter’s feast/i);
    expect(count(hero, ITEM_HUNTERS_FEAST.id)).toBe(0);
    expect(status(hero, 'status.hearty')).toMatchObject({ potency: 2 });
    expect(status(hero, 'status.thick_skinned')).toBeDefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('then eats the other kind of meal, and renews nothing it already has', () => {
    const { state, hero } = hall();
    placeFoe(state, 16);
    addToInventory(hero, { def: ITEM_HUNTERS_FEAST.id, qty: 1 });
    addToInventory(hero, { def: ITEM_PEPPERED_JERKY.id, qty: 1 });
    addToInventory(hero, { def: ITEM_SAFFRON_FLATBREAD.id, qty: 1 });
    step(state, []);
    const second = fired(step(state, []), hero)[0];
    expect(second?.action).toBe('act.eat_best_food');
    expect(count(hero, ITEM_SAFFRON_FLATBREAD.id)).toBe(0);
    // Hearty (x2, 60 turns) and Thick-skinned are running: the jerky would add nothing.
    expect(count(hero, ITEM_PEPPERED_JERKY.id)).toBe(1);
    expect(fired(step(state, []), hero)[0]?.action).not.toBe('act.eat_best_food');
  });

  it('eats a meal of a running type once its buff is about to run out', () => {
    const { state, hero } = hall();
    placeFoe(state, 16);
    addToInventory(hero, { def: ITEM_PEPPERED_JERKY.id, qty: 1 });
    applyStatus(state, hero, 'status.hearty', 40, (): void => undefined);
    expect(foodAddsNothing(state, hero, ITEM_PEPPERED_JERKY)).toBe(true);
    expect(fired(step(state, []), hero)[0]?.action).not.toBe('act.eat_best_food');
    expect(count(hero, ITEM_PEPPERED_JERKY.id)).toBe(1);
    const running = status(hero, 'status.hearty');
    if (running === undefined) throw new Error('not Hearty');
    running.remaining = 3;
    expect(fired(step(state, []), hero)[0]?.action).toBe('act.eat_best_food');
    expect(status(hero, 'status.hearty')?.remaining).toBeGreaterThan(50);
  });

  it('does not eat for a weak foe, an adjacent foe, or no foe', () => {
    for (const [def, x] of [
      ['monster.pit_badger', 16],
      ['monster.delver_pickman', 11],
      [null, 0],
    ] as const) {
      const { state, hero } = hall();
      if (def !== null) placeFoe(state, x, def);
      addToInventory(hero, { def: ITEM_PEPPERED_JERKY.id, qty: 1 });
      expect(fired(step(state, []), hero)[0]?.action).not.toBe('act.eat_best_food');
      expect(count(hero, ITEM_PEPPERED_JERKY.id)).toBe(1);
    }
  });

  it('never eats a ration or a biscuit before a fight (they are not buff meals)', () => {
    const { state, hero } = hall();
    placeFoe(state, 16);
    addToInventory(hero, { def: ITEM_FIELD_RATION.id, qty: 1 });
    expect(fired(step(state, []), hero)[0]?.action).not.toBe('act.eat_best_food');
    expect(count(hero, ITEM_FIELD_RATION.id)).toBe(1);
  });

  it('judges toughness against the floor: the same foe is routine on a deeper floor', () => {
    const { state, hero } = hall();
    const foe = placeFoe(state, 16);
    expect(toughReason(state, hero, foe)).toMatch(/Danger 1/);
    // The pickman peaks at Danger 6; on a floor of Danger 5 it is under the margin.
    getFloor(state, 'd1').depth = 5;
    expect(toughReason(state, hero, foe)).toBeNull();
    addToInventory(hero, { def: ITEM_PEPPERED_JERKY.id, qty: 1 });
    expect(fired(step(state, []), hero)[0]?.action).not.toBe('act.eat_best_food');
    expect(count(hero, ITEM_PEPPERED_JERKY.id)).toBe(1);
  });

  it('any tag-based buff use (a Healer buffing first) skips a meal whose buff is already running', () => {
    const { state, hero } = hall();
    const ctx = { state, actor: hero };
    addToInventory(hero, { def: ITEM_PEPPERED_JERKY.id, qty: 1 });
    const meals = () => sourcesByTag(ctx, 'buff', undefined, (_i, d) => d.category === 'food').length;
    expect(meals()).toBe(1);
    applyStatus(state, hero, 'status.hearty', 40, (): void => undefined);
    expect(meals()).toBe(0);
    const running = status(hero, 'status.hearty');
    if (running === undefined) throw new Error('not Hearty');
    running.remaining = 3;
    expect(meals()).toBe(1);
    // Without a filter too: the resolver never offers the redundant meal.
    running.remaining = 40;
    expect(sourcesByTag(ctx, 'buff').filter((s) => s.kind === 'item')).toHaveLength(0);
  });
});

describe('no penalty for not eating', () => {
  it('carrying food and never eating it changes no stat and starts no status', () => {
    const plain = hall();
    const fed = hall();
    for (const def of FOODS) addToInventory(fed.hero, { def: def.id, qty: 1 });
    for (let i = 0; i < 40; i++) {
      step(plain.state, []);
      step(fed.state, []);
    }
    expect(fed.hero.stats?.statuses ?? []).toEqual([]);
    for (const stat of ['hp', 'damage', 'armor', 'evasion', 'speed', 'accuracy'] as const) {
      expect(statValue(fed.state, fed.hero, stat)).toBe(statValue(plain.state, plain.hero, stat));
    }
    expect(fed.hero.actor.hp).toBe(plain.hero.actor.hp);
  });
});
