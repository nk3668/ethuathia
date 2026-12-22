/**
 * The drop planner (ETH-362): an overloaded adventurer sheds what is worth least for its weight and nothing that would
 * still fit, every rule picks the same entry, and it never takes back what it just dropped to get within Carry. A change
 * of weapon kind for the Range pick is judged by weight at pickup. Hand-built floors, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/content';
import {
  carryLimit,
  carryWeight,
  checkInvariants,
  clampVitals,
  createRun,
  droppableIndices,
  equippedIn,
  equipSlotOf,
  evaluateUpgrade,
  getEntity,
  HANDOVER_SWAP_CAP,
  itemsAt,
  nextSurplus,
  placeItem,
  RULE_ACTIONS,
  runStashPass,
  STASH_SHARE,
  stashItems,
  step,
  takeFromInventory,
  unitValue,
  wantsItem,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, ItemInstance, RunConfig, RunState, SimEvent } from '../../src/sim';
import { Rng } from '../../src/core';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ALLY = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const CORRIDOR = ['#############', '#@..........#', '#############'];
const SALT = 'item.calling_salt';
const DRAUGHT = 'item.mending_draught';
const BISCUIT = 'item.trail_biscuit';
const JERKY = 'item.peppered_jerky';
const JERKIN = 'item.quilted_jerkin';
const MAIL = 'item.riveted_mail';
const PLATE = 'item.forged_breastplate';
const CAP = 'item.iron_cap';
const HATCHET = 'item.iron_hatchet';
const CUDGEL = 'item.oak_cudgel';
const SWORD = 'item.arming_sword';
const SLING = 'item.sling';
const BOW = 'item.shortbow';
const BACK = 'tactic.back_line';
const FRONT = 'tactic.front_line';

const one = (def: string): ItemInstance => ({ def, qty: 1 });

function bare(state: RunState, i = 0): ActorEntity {
  const hero = getEntity(state, state.party[i] as EntityId) as ActorEntity;
  Reflect.deleteProperty(hero, 'inventory');
  clampVitals(state, hero);
  hero.inventory = { items: [], equipped: {} };
  return hero;
}

function setup(config: Partial<RunConfig> = {}, party = [HERO]): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party, depth: 1, floorText: CORRIDOR, monsters: false, ...config }, 1);
  return { state, hero: bare(state) };
}

const rangePick = (hero: ActorEntity, id: string): void => void ((hero as AiActor).ai.tactics = { ...(hero as AiActor).ai.tactics, range: id } as AiActor['ai']['tactics']);

/** Adds as many single `def`s to the pack as fit within Carry. */
function fill(state: RunState, hero: ActorEntity, def: string): void {
  const weight = ITEMS.get(def).weight;
  while (carryWeight(state, hero) + weight <= carryLimit(state, hero)) hero.inventory?.items.push(one(def));
}

function run(state: RunState, turns: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < turns; i++) {
    events.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return events;
}

const moves = (events: readonly SimEvent[]): string[] =>
  events.flatMap((e) => (e.type === 'dropped' || e.type === 'pickedUp' || e.type === 'equipped' ? [`${e.type} ${e.item}`] : []));

describe('the ETH-337 reproduction', () => {
  it('does not drop something it picks straight back up when it lightens its pack', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(BISCUIT), one(JERKIN)], equipped: { body: one(MAIL) } };
    // Reagents weigh something and are never dropped.
    fill(state, hero, SALT);
    hero.inventory.items.push(one(SALT), one(SALT), one(JERKY));
    expect(carryWeight(state, hero)).toBeGreaterThan(carryLimit(state, hero));
    const events = run(state, 12);
    const dropped = events.flatMap((e) => (e.type === 'dropped' ? [e.item] : []));
    const taken = events.flatMap((e) => (e.type === 'pickedUp' ? [e.item] : []));
    expect(taken.filter((id) => dropped.includes(id)), moves(events).join(', ')).toEqual([]);
  });
});

describe('value per weight', () => {
  it('sheds a heavy, dearer item before a light, cheap one', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(MAIL), one(BISCUIT)], equipped: { body: one(PLATE) } };
    fill(state, hero, SALT);
    hero.inventory.items.push(one(SALT));
    expect(unitValue(state, one(MAIL))).toBeGreaterThan(unitValue(state, one(BISCUIT)));
    expect(nextSurplus(state, hero)).toEqual({ index: 0, qty: 1 });
  });

  it('takes only as many of a stack as have to go, and gives back what still fits', () => {
    const { state, hero } = setup();
    const limit = carryLimit(state, hero);
    hero.inventory = { items: [{ def: SALT, qty: limit - 3 }, { def: DRAUGHT, qty: 5 }] };
    expect(nextSurplus(state, hero)).toEqual({ index: 1, qty: 2 });
    // The biscuits go first for their ratio, but one jerkin makes room for them all.
    hero.inventory = { items: [{ def: SALT, qty: limit - 10 }, { def: BISCUIT, qty: 3 }, one(JERKIN)], equipped: { body: one(PLATE) } };
    expect(nextSurplus(state, hero)).toEqual({ index: 2, qty: 1 });
  });

  it('is the one choice of the drop, salvage, stash and hand-over rules, the stairs pass and wantsItem', () => {
    const { state, hero } = setup({ salvage: true, handover: HANDOVER_SWAP_CAP, stash: STASH_SHARE }, [HERO, ALLY]);
    const ally = bare(state, 1);
    ally.inventory = { items: [], equipped: { head: one(CAP), body: one(PLATE) } };
    hero.inventory = { items: [one(CAP), one(MAIL), one(BISCUIT)], equipped: { head: one(CAP), body: one(PLATE) } };
    fill(state, hero, SALT);
    hero.inventory.items.push(one(SALT));
    const next = nextSurplus(state, hero);
    expect(next).toEqual({ index: 1, qty: 1 });
    const request = (id: string) => RULE_ACTIONS.get(id).resolve({ state, actor: hero as AiActor } as never, {} as never);
    expect(request('act.drop_lowest')).toMatchObject({ request: { id: 'drop', ...next }, detail: 'dropping a Riveted mail, worth least for its weight' });
    expect(request('act.salvage_lowest')).toMatchObject({ request: { id: 'salvage', index: 1 } });
    expect(request('act.stash_deposit_surplus')).toMatchObject({ request: { id: 'stash', ...next } });
    expect(request('act.hand_over_surplus')).toMatchObject({ request: { id: 'give', to: ally.id, ...next } });
    expect(wantsItem(state, hero, one(MAIL))).toBe(false);
    runStashPass(state, 'd1', () => undefined, new Map());
    expect(stashItems(state).map((i) => i.def)).toEqual([MAIL]);
  });
});

/** Every turn of this party member's pack being shed, on copies: the units dropped, in order. */
function shed(state: RunState, hero: ActorEntity, each: (dropped: ItemInstance) => void): ItemInstance[] {
  const out: ItemInstance[] = [];
  for (let next = nextSurplus(state, hero); next !== null; next = nextSurplus(state, hero)) {
    const taken = takeFromInventory(hero, next.index, next.qty, state);
    out.push(taken);
    each(taken);
  }
  return out;
}

/** The approved rule, one unit at a time: the reference `nextSurplus` must agree with. Returns how many of each entry go. */
function reference(state: RunState, hero: ActorEntity): number[] {
  const pack = hero.inventory?.items ?? [];
  const droppable = new Set(droppableIndices(hero));
  const units = pack.flatMap((item, index) =>
    droppable.has(index) ? Array.from({ length: item.qty }, () => ({ index, kept: item.chosen === 'keep', value: unitValue(state, item), weight: ITEMS.get(item.def).weight })) : [],
  );
  units.sort((a, b) => Number(a.kept) - Number(b.kept) || a.value * b.weight - b.value * a.weight || b.index - a.index);
  let weight = carryWeight(state, hero);
  const limit = carryLimit(state, hero);
  const taken: typeof units = [];
  for (const u of units) {
    if (weight <= limit) break;
    taken.push(u);
    weight -= u.weight;
  }
  const gone = pack.map(() => 0);
  for (const u of taken.reverse()) {
    if (weight + u.weight <= limit) weight += u.weight;
    else gone[u.index] = (gone[u.index] as number) + 1;
  }
  return gone;
}

describe('the drop planner over random packs', () => {
  const POOL = [
    DRAUGHT, 'item.quickstep_tonic', 'item.scroll_of_identify', BISCUIT, JERKY, 'item.field_ration', 'item.bent_nail', SALT,
    'item.ember_reliquary', HATCHET, CUDGEL, SWORD, 'item.skinning_knife', SLING, BOW, JERKIN, MAIL, PLATE, CAP, 'item.grip_gloves', 'item.round_shield',
  ];
  const MAIN = [HATCHET, CUDGEL, SWORD, SLING, BOW];

  it('agrees with the rule, drops a minimal set, protects what it must and never wants a dropped item back', () => {
    const { state, hero } = setup();
    const rng = Rng.seeded(362);
    const seen = { overloaded: 0, upgrades: 0, swaps: 0, kept: 0 };
    for (let trial = 0; trial < 1500; trial++) {
      const items: ItemInstance[] = Array.from({ length: rng.int(1, 12) }, () => {
        const def = ITEMS.get(rng.pick(POOL));
        const stacks = def.category === 'potion' || def.category === 'food' || def.category === 'scroll' || def.category === 'reagent';
        const gear = def.category === 'weapon' || def.category === 'armor';
        return {
          def: def.id,
          qty: stacks ? rng.int(1, 5) : 1,
          ...(gear && rng.chance(0.15) ? { kit: true as const } : {}),
          ...(gear && rng.chance(0.15) ? { chosen: 'keep' as const } : {}),
          ...(gear && rng.chance(0.15) ? { enchant: rng.int(1, 3) } : {}),
          ...(gear && rng.chance(0.1) ? { identified: false as const } : {}),
        };
      });
      const equipped = {
        ...(rng.chance(0.8) ? { mainHand: one(rng.pick(MAIN)) } : {}),
        ...(rng.chance(0.5) ? { body: one(rng.pick([JERKIN, MAIL, PLATE])) } : {}),
      };
      hero.inventory = { items, equipped };
      rangePick(hero, rng.chance(0.5) ? BACK : FRONT);
      const label = `trial ${trial}: ${JSON.stringify(hero.inventory)}`;
      const before = items.map((i) => ({ ...i }));
      const droppable = new Set(droppableIndices(hero));
      const expected = reference(state, hero);
      if (carryWeight(state, hero) > carryLimit(state, hero)) seen.overloaded++;

      const got = before.map(() => 0);
      const entries = [...items];
      // A dropped item is refused unless the overloaded equip rule would now put it on (e.g. the weapon it lost to is gone).
      const refused = (dropped: ItemInstance): void => {
        const upgrade = equipSlotOf(evaluateUpgrade(state, hero, dropped), false) !== null;
        if (upgrade) seen.upgrades++;
        if (evaluateUpgrade(state, hero, dropped).swap !== undefined) seen.swaps++;
        if (upgrade || ITEMS.get(dropped.def).weight === 0) return;
        expect(wantsItem(state, hero, dropped), `${label} takes back ${dropped.def}`).toBe(false);
      };
      const stacksLeft = (): void => {
        entries.forEach((entry, i) => (got[i] = (before[i] as ItemInstance).qty - (hero.inventory?.items.includes(entry) ? entry.qty : 0)));
      };
      const dropped = shed(state, hero, refused);
      stacksLeft();
      expect(got, label).toEqual(expected);
      // Refused still once everything has gone, not only at the moment of dropping.
      dropped.forEach(refused);

      // Minimal: with everything shed the pack fits (or nothing is left to shed), and no one unit would fit back.
      const weight = carryWeight(state, hero);
      const limit = carryLimit(state, hero);
      if (weight > limit) expect(droppableIndices(hero), label).toEqual([]);
      else for (const d of dropped) expect(weight + ITEMS.get(d.def).weight, label).toBeGreaterThan(limit);

      got.forEach((n, i) => {
        if (n > 0) expect(droppable.has(i), `${label} dropped protected entry ${i}`).toBe(true);
      });
      if (got.some((n, i) => n > 0 && before[i]?.chosen === 'keep')) {
        seen.kept++;
        // A kept item goes only when shedding everything else would not be enough (what that leaves room for stays).
        let rest = before.reduce((sum, b) => sum + ITEMS.get(b.def).weight * b.qty, 0);
        for (const i of droppable) if (before[i]?.chosen !== 'keep') rest -= ITEMS.get((before[i] as ItemInstance).def).weight * (before[i] as ItemInstance).qty;
        expect(rest, `${label} dropped a kept item early`).toBeGreaterThan(limit);
      }
    }
    // The packs really reach the cases.
    for (const [name, n] of Object.entries(seen)) expect(n, name).toBeGreaterThan(20);
  });
});

describe('a change of weapon kind while loaded', () => {
  const LOOPS = [
    { range: BACK, worn: HATCHET, found: SLING },
    { range: BACK, worn: HATCHET, found: BOW },
    { range: FRONT, worn: SLING, found: HATCHET },
    { range: FRONT, worn: SLING, found: CUDGEL },
  ];

  it.each(LOOPS.flatMap((c) => [DRAUGHT, SALT].map((filler) => ({ ...c, filler }))))(
    'leaves a $found it would only drop again ($range, $worn worn, pack of $filler)',
    ({ range, worn, found, filler }) => {
      const { state, hero } = setup();
      rangePick(hero, range);
      hero.inventory = { items: [], equipped: { mainHand: one(worn) } };
      fill(state, hero, filler);
      placeItem(state, 'd1', hero.pos, one(found));
      expect(wantsItem(state, hero, one(found))).toBe(false);
      expect(moves(run(state, 10))).toEqual([]);
    },
  );

  it('still takes it when the pack has room', () => {
    const { state, hero } = setup();
    rangePick(hero, BACK);
    hero.inventory = { items: [], equipped: { mainHand: one(HATCHET) } };
    placeItem(state, 'd1', hero.pos, one(SLING));
    expect(moves(run(state, 4))).toEqual([`pickedUp ${SLING}`, `equipped ${SLING}`]);
  });

  /** A pack full of spare jerkins (worth less for their weight than a sling) with a sling underfoot. */
  function loaded(hatchet: ItemInstance): { state: RunState; hero: ActorEntity } {
    const { state, hero } = setup();
    rangePick(hero, BACK);
    hero.inventory = { items: [], equipped: { mainHand: hatchet, body: one(PLATE) } };
    fill(state, hero, JERKIN);
    fill(state, hero, SALT);
    placeItem(state, 'd1', hero.pos, one(SLING));
    return { state, hero };
  }

  it.each<[string, ItemInstance]>([
    ['the old weapon', one(HATCHET)],
    ['an old kit weapon, now a protected spare', { ...one(HATCHET), kit: true }],
  ])('drops something else, wields it and takes nothing back, with %s in the pack', (_, hatchet) => {
    const { state, hero } = loaded({ ...hatchet });
    expect(wantsItem(state, hero, one(SLING))).toBe(true);
    const events = run(state, 12);
    expect(moves(events).slice(0, 3)).toEqual([`pickedUp ${SLING}`, `dropped ${JERKIN}`, `equipped ${SLING}`]);
    expect(events.flatMap((e) => (e.type === 'pickedUp' ? [e.item] : []))).toEqual([SLING]);
    expect(equippedIn(hero, 'mainHand')?.def).toBe(SLING);
    expect(hero.inventory?.items.some((i) => i.def === HATCHET)).toBe(true);
    expect(carryWeight(state, hero)).toBeLessThanOrEqual(carryLimit(state, hero));
    expect(moves(run(state, 8))).toEqual([]);
    expect(itemsAt(state, 'd1', hero.pos).some((e) => e.item.def === SLING)).toBe(false);
  });

  it('settles, without taking the old weapon back, when the swap itself frees room', () => {
    const { state, hero } = setup();
    rangePick(hero, BACK);
    hero.inventory = { items: [], equipped: { mainHand: one(HATCHET) } };
    fill(state, hero, BISCUIT);
    placeItem(state, 'd1', hero.pos, one(SLING));
    const events = run(state, 12);
    expect(events.flatMap((e) => (e.type === 'pickedUp' ? [e.item] : []))).not.toContain(HATCHET);
    expect(equippedIn(hero, 'mainHand')?.def).toBe(SLING);
    expect(moves(run(state, 8))).toEqual([]);
  });
});
