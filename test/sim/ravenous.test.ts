/**
 * The Ravenous Omen (ETH-053): food lasts and heals less, for a bigger reward multiplier. Fixed
 * seeds, hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import {
  GUILD_HALL_TIER_TWO_ROW,
  ITEM_BITTERROOT_CHEW,
  ITEM_FIELD_RATION,
  ITEM_HONEY_CAKE,
  ITEM_HUNTERS_FEAST,
  ITEM_MARROW_PIE,
  ITEM_MENDING_DRAUGHT,
  ITEM_PEPPERED_JERKY,
  ITEM_SAFFRON_FLATBREAD,
  ITEM_SCROLL_OF_RENEWAL,
  ITEM_TRAIL_BISCUIT,
  ITEMS,
  OMEN_RAVENOUS,
  OMENS,
  STATUS_REGENERATING,
  UPGRADE_RAVENOUS,
  UPGRADES,
} from '../../src/content';
import type { ItemDef, OmenSelection } from '../../src/content';
import { availableOmens, buildRunConfig, defaultRunChoices, newProfile } from '../../src/meta';
import { addToInventory, applyStatus, checkGame, createRun, getEntity, getFloor, getMemory, snapshot, spawnMonster, statValue, step, waitDecide } from '../../src/sim';
import type { AiActor, ItemInstance, RunState, SimEvent } from '../../src/sim';
import { bestByTag } from '../../src/sim/ai/abilities';
import { ACT_USE_ABILITY } from '../../src/sim/ai/tacticActions';
import { foodAddsNothing, foodWorth } from '../../src/sim/items/foodState';
import { ACT_EAT_BEST_FOOD } from '../../src/sim/items/foodRules';
import { mealNote } from '../../src/sim/items/mealNotes';
import { RAVENOUS_RANKS } from '../../src/sim/stats/omenEffects';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const W = 40;
const wall = '#'.repeat(W);
const HALL = [wall, `#${'.'.repeat(9)}@${'.'.repeat(W - 12)}#`, wall];
const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };

const ravenous = (rank: number): OmenSelection[] => (rank === 0 ? [] : [{ id: OMEN_RAVENOUS.id, rank }]);

function hall(rank: number): { state: RunState; hero: AiActor } {
  const config = { ...buildRunConfig(newProfile(), defaultRunChoices(), 1), party: [HERO], floorText: HALL, depth: 1, monsters: false, omens: ravenous(rank) };
  const state = createRun(config, 1);
  const hero = getEntity(state, state.party[0] as number) as AiActor;
  const cells = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < cells.length; i++) memory[i] = (cells[i] as number) + 1;
  if (hero.inventory !== undefined) hero.inventory.items = [];
  return { state, hero };
}

const status = (e: AiActor, id: string) => e.stats?.statuses.find((s) => s.status === id);
const count = (e: AiActor, def: string) => (e.inventory?.items ?? []).filter((i) => i.def === def).reduce((n, i) => n + i.qty, 0);
const emit = (): void => undefined;

/** Has the hero eat or drink one of `def` as the player's own action, and returns the events. */
function eat(state: RunState, hero: AiActor, def: ItemDef, blessing?: ItemInstance['blessing']): SimEvent[] {
  addToInventory(hero, { def: def.id, qty: 1, ...(blessing === undefined ? {} : { blessing }) });
  const index = (hero.inventory?.items ?? []).findIndex((i) => i.def === def.id);
  return step(
    state,
    [
      { type: 'possess', actor: hero.id },
      { type: 'playerAction', actor: hero.id, action: { id: 'use', index } },
    ],
    { decide: waitDecide },
  );
}

/** What eating `def` leaves on the hero: each status as `id potency x turns`, counted as it was applied. */
function applied(rank: number, def: ItemDef, blessing?: ItemInstance['blessing']): string[] {
  const { state, hero } = hall(rank);
  return eat(state, hero, def, blessing).flatMap((e) =>
    e.type === 'statusApplied' && e.actor === hero.id ? [`${e.status.replace('status.', '')} ${status(hero, e.status)?.potency ?? 1} x ${e.turns}`] : [],
  );
}

describe('Ravenous content', () => {
  it('has two ranks paying +5% and +10%, each a tunable value', () => {
    expect(OMENS.get(OMEN_RAVENOUS.id).ranks.map((r) => r.reward)).toEqual([0.05, 0.1]);
    expect(RAVENOUS_RANKS).toEqual([{ scale: 0.5 }, { scale: 0.25, maxPotency: 1 }]);
    expect(checkGame()).toEqual([]);
  });

  it('is unlocked by a Guild Hall node in row 2, column 4, for 300 Renown with no prerequisite', () => {
    expect(UPGRADE_RAVENOUS).toMatchObject({ tier: 2, column: 4, cost: { renown: 300 }, requires: [] });
    expect(UPGRADE_RAVENOUS.tier).toBeLessThan(GUILD_HALL_TIER_TWO_ROW);
    const others = UPGRADES.all().filter((u) => u.building === UPGRADE_RAVENOUS.building && u.tier === 2 && u.column === 4);
    expect(others.map((u) => u.id)).toEqual([UPGRADE_RAVENOUS.id]);
    const fresh = newProfile();
    expect(availableOmens(fresh).map((o) => o.id)).not.toContain(OMEN_RAVENOUS.id);
    const owned = { ...fresh, upgrades: { ...fresh.upgrades, owned: [...fresh.upgrades.owned, UPGRADE_RAVENOUS.id] } };
    expect(availableOmens(owned).map((o) => o.id)).toContain(OMEN_RAVENOUS.id);
  });
});

describe('what a meal gives at each rank', () => {
  it('buff meals run 60, 30 and 15 turns', () => {
    for (const def of [ITEM_PEPPERED_JERKY, ITEM_MARROW_PIE, ITEM_BITTERROOT_CHEW, ITEM_SAFFRON_FLATBREAD]) {
      const id = (def.bundle?.effects?.[0] as { status: string }).status.replace('status.', '');
      for (const [rank, turns] of [[0, 60], [1, 30], [2, 15]] as const) expect(applied(rank, def)).toEqual([`${id} 1 x ${turns}`]);
    }
  });

  it('a field ration regenerates for 10, 5 and 3 turns', () => {
    for (const [rank, turns] of [[0, 10], [1, 5], [2, 3]] as const) expect(applied(rank, ITEM_FIELD_RATION)).toEqual([`regenerating 1 x ${turns}`]);
  });

  it('a honey cake is 2 HP x 8, 2 x 4 and 1 x 2', () => {
    expect([0, 1, 2].map((r) => applied(r, ITEM_HONEY_CAKE))).toEqual([['regenerating 2 x 8'], ['regenerating 2 x 4'], ['regenerating 1 x 2']]);
  });

  it('a hunter’s feast loses time at rank 1, and its double strength at rank 2', () => {
    expect([0, 1, 2].map((r) => applied(r, ITEM_HUNTERS_FEAST))).toEqual([
      ['hearty 2 x 60', 'thick_skinned 1 x 60'],
      ['hearty 2 x 30', 'thick_skinned 1 x 30'],
      ['hearty 1 x 15', 'thick_skinned 1 x 15'],
    ]);
  });

  it('a trail biscuit heals 2, 1 and 1 HP', () => {
    for (const [rank, hp] of [[0, 2], [1, 1], [2, 1]] as const) {
      const { state, hero } = hall(rank);
      hero.actor.hp = 5;
      const healed = eat(state, hero, ITEM_TRAIL_BISCUIT).find((e) => e.type === 'healed' && e.source === ITEM_TRAIL_BISCUIT.id);
      expect(healed).toMatchObject({ amount: hp });
    }
  });

  it('blessed and cursed food multiply with the Omen, rounding once', () => {
    // 10 turns x 1.5 x 0.25 = 3.75 (rounding twice would give 5 or 4 by order); x 0.5 x 0.25 = 1.25.
    expect(applied(2, ITEM_FIELD_RATION, 'blessed')).toEqual(['regenerating 1 x 4']);
    expect(applied(2, ITEM_FIELD_RATION, 'cursed')).toEqual(['regenerating 1 x 1']);
    expect(applied(1, ITEM_PEPPERED_JERKY, 'blessed')).toEqual(['hearty 1 x 45']);
    expect(applied(1, ITEM_PEPPERED_JERKY, 'cursed')).toEqual(['hearty 1 x 15']);
    expect(applied(0, ITEM_PEPPERED_JERKY, 'blessed')).toEqual(['hearty 1 x 90']);
  });

  it('leaves potions alone', () => {
    const healed = [0, 2].map((rank) => {
      const { state, hero } = hall(rank);
      hero.actor.hp = 1;
      return eat(state, hero, ITEM_MENDING_DRAUGHT).filter((e) => e.type === 'healed' || e.type === 'statusApplied').map((e) => ('amount' in e ? e.amount : e.turns));
    });
    expect(healed[0]).not.toEqual([]);
    expect(healed[1]).toEqual(healed[0]);
  });
});

describe('the AI with shortened food', () => {
  it('values a meal by what it gives in this run', () => {
    const worth = [0, 1, 2].map((rank) => {
      const { state, hero } = hall(rank);
      return [foodWorth(state, hero, ITEM_HUNTERS_FEAST), foodWorth(state, hero, ITEM_HONEY_CAKE)];
    });
    expect(worth).toEqual([[180, 16], [90, 8], [30, 2]]);
  });

  it('offers a heal at what it heals in this run', () => {
    for (const [rank, how] of [[0, 'heals 2'], [1, 'heals 1']] as const) {
      const { state, hero } = hall(rank);
      hero.actor.hp = 1;
      addToInventory(hero, { def: ITEM_TRAIL_BISCUIT.id, qty: 1 });
      expect(bestByTag({ state, actor: hero }, 'heal')?.reason).toContain(how);
    }
  });

  it('eats a second ration only once the shortened one has nearly run out', () => {
    // With the Omen off a ration is renewed with 4 turns or fewer left; shortened ones with 2, then 1.
    for (const [rank, most] of [[0, 4], [1, 2], [2, 1]] as const) {
      const { state, hero } = hall(rank);
      addToInventory(hero, { def: ITEM_FIELD_RATION.id, qty: 10 });
      const left: number[] = [];
      for (let i = 0; i < 40; i++) {
        hero.actor.hp = 5; // Kept hurt, so only the running meal can stop it eating.
        const before = status(hero, STATUS_REGENERATING.id)?.remaining ?? 0;
        const events = step(state, []);
        if (events.some((e) => e.type === 'ruleFired' && e.action === 'act.eat_ration')) left.push(before);
      }
      expect(left[0]).toBe(0);
      expect(left.length).toBeGreaterThan(2);
      expect(Math.max(...left.slice(1))).toBeLessThanOrEqual(most);
    }
  });

  it('waits out Regenerating from another source for as long as it has plenty left', () => {
    const { state, hero } = hall(2);
    hero.actor.hp = 5;
    addToInventory(hero, { def: ITEM_FIELD_RATION.id, qty: 3 });
    applyStatus(state, hero, STATUS_REGENERATING.id, 30, emit);
    for (let i = 0; i < 20; i++) step(state, []);
    expect(count(hero, ITEM_FIELD_RATION.id)).toBe(3);
  });

  it('does not renew a shortened buff meal early, and does when it is nearly gone', () => {
    const { state, hero } = hall(2);
    addToInventory(hero, { def: ITEM_PEPPERED_JERKY.id, qty: 1 });
    const meal = () => ACT_EAT_BEST_FOOD.resolve({ state, actor: hero }, {});
    applyStatus(state, hero, 'status.hearty', 2, emit);
    expect(foodAddsNothing(state, hero, ITEM_PEPPERED_JERKY)).toBe(true);
    expect(meal()).toBeNull();
    (status(hero, 'status.hearty') as { remaining: number }).remaining = 1;
    expect(meal()).toMatchObject({ request: { id: 'use' } });
  });

  it('counts a running buff against the shortened meal’s strength', () => {
    const { state, hero } = hall(2);
    // A ration is running. At full strength a honey cake would add something; capped at 1 HP a turn it would not.
    applyStatus(state, hero, STATUS_REGENERATING.id, 10, emit, 1);
    expect(foodAddsNothing(state, hero, ITEM_HONEY_CAKE)).toBe(true);
    const full = hall(1);
    applyStatus(full.state, full.hero, STATUS_REGENERATING.id, 10, emit, 1);
    expect(foodAddsNothing(full.state, full.hero, ITEM_HONEY_CAKE)).toBe(false);
    applyStatus(state, hero, 'status.hearty', 10, emit, 1);
    applyStatus(state, hero, 'status.thick_skinned', 10, emit, 1);
    expect(foodAddsNothing(state, hero, ITEM_HUNTERS_FEAST)).toBe(true);
  });

  it('keeps the margin for other heal-over-time sources, and shrinks it for food only', () => {
    const uses = (rank: number, def: ItemDef, remaining: number) => {
      const { state, hero } = hall(rank);
      addToInventory(hero, { def: def.id, qty: 1 });
      applyStatus(state, hero, STATUS_REGENERATING.id, remaining, emit);
      return !('skipped' in (ACT_USE_ABILITY.resolve({ state, actor: hero }, { tag: 'heal' }) as object));
    };
    expect([uses(0, ITEM_FIELD_RATION, 4), uses(0, ITEM_FIELD_RATION, 5)]).toEqual([true, false]);
    expect([uses(1, ITEM_FIELD_RATION, 2), uses(1, ITEM_FIELD_RATION, 3)]).toEqual([true, false]);
    expect([uses(2, ITEM_FIELD_RATION, 1), uses(2, ITEM_FIELD_RATION, 2)]).toEqual([true, false]);
    expect(uses(2, ITEM_TRAIL_BISCUIT, 30)).toBe(true);
    // A Scroll of renewal is not food: its margin stays at 5 under the Omen.
    expect([uses(2, ITEM_SCROLL_OF_RENEWAL, 4), uses(2, ITEM_SCROLL_OF_RENEWAL, 5)]).toEqual([true, false]);
  });

  /** Turns of the last cake still to run at each cake eaten after the first, over 20 turns. */
  const cakesLeft = (rank: number, foe: boolean) => {
    const { state, hero } = hall(rank);
    addToInventory(hero, { def: ITEM_HONEY_CAKE.id, qty: 10 });
    const enemy = foe ? (spawnMonster(state, 'monster.delver_pickman', 'd1', { x: hero.pos.x + 8, y: 1 }) as AiActor) : undefined;
    if (enemy !== undefined) {
      enemy.ai.rules = [];
      delete enemy.ai.tactics;
    }
    const start = { ...hero.pos };
    const held = enemy === undefined ? undefined : { ...enemy.pos };
    const left: number[] = [];
    for (let i = 0; i < 20; i++) {
      // Both held where they are, so the foe stays 8 tiles off.
      hero.pos = { ...start };
      if (enemy !== undefined) enemy.pos = { ...(held as { x: number; y: number }) };
      hero.actor.hp = foe ? statValue(state, hero, 'hp') : 5;
      const before = status(hero, STATUS_REGENERATING.id)?.remaining ?? 0;
      const had = count(hero, ITEM_HONEY_CAKE.id);
      step(state, []);
      if (count(hero, ITEM_HONEY_CAKE.id) < had) left.push(before);
    }
    expect(left.length).toBeGreaterThan(2);
    return [...new Set(left.slice(1))];
  };

  it('never eats a honey cake with most of the last one unused, before a fight or when hurt', () => {
    // Before a tough fight: 5 of 8 turns left with the Omen off, then 1 of 4, and none of 2.
    expect([0, 1, 2].map((r) => cakesLeft(r, true))).toEqual([[5], [1], [0]]);
    // Hurt and calm, by the ration rule: 4 of 8 with the Omen off, then 1 of 4, and none of 2.
    expect([0, 1, 2].map((r) => cakesLeft(r, false))).toEqual([[4], [1], [0]]);
  });

  it('will not use a honey cake by the heal tactic while the last one still runs at rank 2', () => {
    const uses = (rank: number, remaining: number) => {
      const { state, hero } = hall(rank);
      addToInventory(hero, { def: ITEM_HONEY_CAKE.id, qty: 1 });
      applyStatus(state, hero, STATUS_REGENERATING.id, remaining, emit);
      return !('skipped' in (ACT_USE_ABILITY.resolve({ state, actor: hero }, { tag: 'heal' }) as object));
    };
    expect([uses(2, 1), uses(1, 1), uses(1, 2), uses(0, 4), uses(0, 5)]).toEqual([false, true, false, true, false]);
  });
});

describe('what the player is told', () => {
  const notes = (rank: number) => snapshot(hall(rank).state).domains.items.mealNotes;

  it('gives a meal that heals and buffs both in one sentence', () => {
    const effects = [...(ITEM_HONEY_CAKE.bundle?.effects ?? []), ...(ITEM_TRAIL_BISCUIT.bundle?.effects ?? [])];
    const def: ItemDef = { ...ITEM_HONEY_CAKE, bundle: { ...ITEM_HONEY_CAKE.bundle, effects } };
    expect(mealNote(hall(1).state, def)).toBe('Under Ravenous, it heals 1 HP and gives Regenerating (2 HP a turn) for 4 turns.');
  });

  it('has no meal line without the Omen', () => {
    expect(notes(0)).toBeUndefined();
  });

  it('words each rank with the numbers in force', () => {
    const [one, two] = OMENS.get(OMEN_RAVENOUS.id).ranks.map((r) => r.text);
    for (const part of ['30 turns instead of 60', '5 turns instead of 10', 'honey cake for 4 instead of 8', '1 HP instead of 2']) expect(one).toContain(part);
    for (const part of ['15 turns', 'for 3 turns', 'for 2 at 1 HP a turn', 'biscuit heals 1 HP', '+1 damage instead of +2']) expect(two).toContain(part);
  });

  it('says what each meal gives at each rank, matching the table', () => {
    const line = (body: string) => `Under Ravenous, it ${body}.`;
    expect(notes(1)).toMatchObject({
      [ITEM_FIELD_RATION.id]: line('gives Regenerating (1 HP a turn) for 5 turns'),
      [ITEM_HONEY_CAKE.id]: line('gives Regenerating (2 HP a turn) for 4 turns'),
      [ITEM_TRAIL_BISCUIT.id]: line('heals 1 HP'),
      [ITEM_HUNTERS_FEAST.id]: line('gives Hearty (Damage +2) for 30 turns and Thick-skinned (Armor +1) for 30 turns'),
    });
    expect(notes(2)).toMatchObject({
      [ITEM_FIELD_RATION.id]: line('gives Regenerating (1 HP a turn) for 3 turns'),
      [ITEM_HONEY_CAKE.id]: line('gives Regenerating (1 HP a turn) for 2 turns'),
      [ITEM_TRAIL_BISCUIT.id]: line('heals 1 HP'),
      [ITEM_PEPPERED_JERKY.id]: line('gives Hearty (Damage +1) for 15 turns'),
      [ITEM_HUNTERS_FEAST.id]: line('gives Hearty (Damage +1) for 15 turns and Thick-skinned (Armor +1) for 15 turns'),
    });
    const food = ITEMS.all().filter((d) => d.category === 'food');
    expect(Object.keys(notes(2) ?? {}).sort()).toEqual(food.map((d) => d.id).sort());
  });
});
