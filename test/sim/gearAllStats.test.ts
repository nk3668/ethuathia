/**
 * Every stat gear changes has a weight (ETH-363): carry, speed, sight, status resistance and healing
 * received join the weighing, so gear without triggers always compares, and no set of items cycles.
 * Fixed seeds, hand-built actors.
 */
import { describe, expect, it } from 'vitest';
import { AFFIXES, ARTIFACTS, CLASS_OUTRIDER, CLASS_VANGUARD, ENCHANTMENTS, gearSlots, ITEMS, RACE_FENLING, RACE_HUMAN, TACTICS } from '../../src/content';
import type { ItemDef } from '../../src/content';
import { Rng } from '../../src/core';
import { bestUpgrade, carryLimit, carryWeight, checkInvariants, createRun, evaluateUpgrade, gearBeats, getEntity, isOverloaded, step, weighGear } from '../../src/sim';
import type { ActorEntity, EntityId, ItemInstance, RunState, SimEvent } from '../../src/sim';

const ROOM = ['#########', '#@......#', '#.......#', '#########'];
const DUSK = 'item.dusk_treads';
const SOFT = 'item.soft_boots';

/** A lone adventurer. `role` is set past the class restriction: only its gear weights matter here. */
function setup(classId: string = CLASS_VANGUARD.id, raceId: string = RACE_HUMAN.id, role?: string): { state: RunState; hero: ActorEntity } {
  const party = [{ name: 'Brannoc', classId, raceId }];
  const state = createRun({ party, depth: 1, floorText: ROOM, monsters: false }, 3);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  hero.inventory = { items: [], equipped: {} };
  if (role !== undefined && hero.ai?.tactics !== undefined) (hero.ai.tactics as { role?: string }).role = role;
  return { state, hero };
}

const boots = (def: string, ...ids: string[]): ItemInstance => ({ def, qty: 1, ...(ids.length === 0 ? {} : { enchantments: ids.map((id) => ({ id, level: 1 })) }) });

/** The trace line `act.equip_upgrade` gives on the next step. */
function equipDetail(state: RunState): string {
  const fired = step(state, []).find((e) => e.type === 'ruleFired' && e.action === 'act.equip_upgrade');
  return fired?.type === 'ruleFired' ? (fired.detail ?? '') : '';
}

describe('gear that changes a once-unweighed stat (ETH-363)', () => {
  it.each([
    ['Bearing', 'enchant.bearing', 'carry -4 (-0.6)'],
    ['Windstride', 'enchant.windstride', 'speed -4% (-1.2)'],
  ])('puts identified Dusk treads on over Soft boots with %s, and says why', (_, enchantment, part) => {
    const { state, hero } = setup();
    hero.inventory = { items: [boots(DUSK)], equipped: { feet: boots(SOFT, enchantment) } };
    expect(bestUpgrade(state, hero)).toMatchObject({ slot: 'feet', item: { def: DUSK } });
    expect(equipDetail(state)).toContain(part);
    expect(hero.inventory?.equipped?.feet?.def).toBe(DUSK);
    for (let i = 0; i < 4; i++) step(state, []);
    expect(hero.inventory?.equipped?.feet?.def).toBe(DUSK);
    expect(bestUpgrade(state, hero)).toBeNull();
  });

  it('sheds what no longer fits once the treads replace the Carry boots, and takes none of it back', () => {
    const { state, hero } = setup();
    const worn = {
      feet: boots(SOFT, 'enchant.bearing'),
      body: boots('item.forged_breastplate'),
      head: boots('item.iron_cap'),
      mainHand: boots('item.arming_sword'),
    };
    const spares = ['item.quilted_jerkin', 'item.iron_hatchet', 'item.oak_cudgel', 'item.iron_cap'].map((def) => boots(def));
    hero.inventory = { items: [boots(DUSK), ...spares, { def: 'item.trail_biscuit', qty: 2 }], equipped: worn };
    const before = carryLimit(state, hero);
    // Within Carry with the boots on, over it without their +4.
    expect(carryWeight(state, hero)).toBe(before);

    const events: SimEvent[] = [];
    for (let i = 0; i < 20; i++) {
      events.push(...step(state, []));
      expect(checkInvariants(state), `turn ${i}`).toEqual([]);
    }
    const moves = events.flatMap((e) => (e.type === 'equipped' || e.type === 'dropped' || e.type === 'pickedUp' || e.type === 'itemSalvaged' ? [`${e.type} ${e.item}`] : []));
    expect(carryLimit(state, hero)).toBe(before - 4);
    expect(isOverloaded(state, hero)).toBe(false);
    // The treads go on once; what is shed afterwards stays shed.
    expect(moves[0]).toBe(`equipped ${DUSK}`);
    expect(moves.filter((m) => m.startsWith('equipped'))).toEqual([`equipped ${DUSK}`]);
    expect(moves.filter((m) => m.startsWith('pickedUp'))).toEqual([]);
    expect(moves.slice(1).length, moves.join(', ')).toBeGreaterThan(0);
    expect(hero.inventory?.equipped?.feet?.def).toBe(DUSK);
  });

  it('names every new stat in the weighing, percentages as percentages', () => {
    const { state, hero } = setup();
    const worn = boots(SOFT, 'enchant.bearing', 'enchant.windstride', 'enchant.farsight', 'enchant.warding', 'enchant.mending_hands');
    hero.inventory = { items: [boots(DUSK)], equipped: { feet: worn } };
    const parts = weighGear(state, hero, boots(DUSK), worn, true)?.parts.filter((p) => !['armor', 'evasion', 'hp'].includes(p.stat)) ?? [];
    expect(parts.map((p) => [p.stat, Number(p.value.toFixed(2))])).toEqual([
      ['carry', -0.6],
      ['speed', -1.2],
      ['sight', -0.5],
      ['statusResist', -0.5],
      ['healingReceived', -0.6],
    ]);
    const line = evaluateUpgrade(state, hero, boots(DUSK)).weighing ?? '';
    for (const text of ['carry -4 (-0.6)', 'speed -4% (-1.2)', 'sight -1 (-0.5)', 'status resistance -10% (-0.5)', 'healing received -1 (-0.6)']) expect(line).toContain(text);
  });

  it('weighs speed as the difference of the two multipliers, both ways', () => {
    const { state, hero } = setup();
    const fast: ItemInstance = { def: SOFT, qty: 1, enchantments: [{ id: 'enchant.windstride', level: 2 }] };
    const slower = boots(SOFT, 'enchant.windstride');
    expect(weighGear(state, hero, fast, slower)?.net).toBeCloseTo(1.2);
    expect(weighGear(state, hero, slower, fast)?.net).toBeCloseTo(-1.2);
  });

  it('never reads the hidden stats of unidentified gear', () => {
    const extras: Partial<ItemInstance>[] = [
      {},
      { enchantments: [{ id: 'enchant.windstride', level: 2 }] },
      { enchantments: [{ id: 'enchant.bearing', level: 2 }, { id: 'enchant.farsight', level: 2 }] },
      { affixes: [{ id: 'affix.resolute', roll: 3 }], enchantments: [{ id: 'enchant.mending_hands', level: 2 }] },
    ];
    for (const side of ['candidate', 'worn'] as const) {
      const verdicts = extras.map((extra) => {
        const { state, hero } = setup();
        const dusk: ItemInstance = { def: DUSK, qty: 1, ...(side === 'candidate' ? { identified: false, ...extra } : {}) };
        const worn: ItemInstance = { def: SOFT, qty: 1, ...(side === 'worn' ? { identified: false, ...extra } : {}) };
        hero.inventory = { items: [dusk], equipped: { feet: worn } };
        return evaluateUpgrade(state, hero, dusk);
      });
      expect(verdicts[0]?.slot, side).toBe('feet');
      for (const v of verdicts) expect(v, side).toEqual(verdicts[0]);
    }
  });
});

/** A random identified or unidentified piece on one of `bases`, with any mix of what an item can roll. */
function randomPiece(rng: Rng, bases: readonly ItemDef[]): ItemInstance {
  const item: ItemInstance = { def: rng.pick(bases).id, qty: 1 };
  if (rng.chance(0.3)) item.enchant = rng.pick([-2, -1, 1, 2, 3]);
  if (rng.chance(0.2)) item.blessing = rng.pick(['blessed', 'cursed'] as const);
  const specials = ENCHANTMENTS.all().filter((e) => e.kind === 'special');
  const enchantments = rng.shuffle([...specials]).slice(0, rng.pick([0, 0, 1, 2, 3])).map((e) => ({ id: e.id, level: rng.int(e.minLevel, e.maxLevel) }));
  if (enchantments.length > 0) item.enchantments = enchantments;
  if (rng.chance(0.35)) item.affixes = [{ id: rng.pick(AFFIXES.all()).id, roll: rng.int(1, 3) }];
  const artifacts = ARTIFACTS.all().filter((a) => a.base === item.def);
  if (artifacts.length > 0 && rng.chance(0.3)) item.artifact = rng.pick(artifacts).id;
  if (rng.chance(0.15)) item.identified = false;
  return item;
}

/** True if the "beats" edges among `items` contain a cycle of any length. */
function hasCycle(items: readonly ItemInstance[], beats: (a: ItemInstance, b: ItemInstance) => boolean): boolean {
  let left = [...items];
  while (left.length > 0) {
    const unbeaten = left.filter((a) => !left.some((b) => b !== a && beats(b, a)));
    if (unbeaten.length === 0) return true;
    left = left.filter((a) => !unbeaten.includes(a));
  }
  return false;
}

describe('no set of items cycles (ETH-363, seeded)', () => {
  const slots = ['mainHand', 'offHand', 'body', 'head', 'hands', 'feet', 'neck', 'ring1'] as const;
  const roles = [undefined, ...TACTICS.all().filter((t) => t.axis === 'role' && t.gearWeights !== undefined).map((t) => t.id)];
  const wearers = [
    [CLASS_VANGUARD.id, RACE_HUMAN.id],
    [CLASS_OUTRIDER.id, RACE_FENLING.id],
    ['class.mistcaller', RACE_HUMAN.id],
  ] as const;
  const basesFor = (slot: (typeof slots)[number]) => ITEMS.all().filter((d) => d.gear !== undefined && gearSlots(d).includes(slot));

  it('has no cycle of any length among random sets of one slot', () => {
    const rng = Rng.seeded(363);
    for (let round = 0; round < 400; round++) {
      const slot = rng.pick(slots);
      const [classId, raceId] = rng.pick(wearers);
      const { state, hero } = setup(classId, raceId, rng.pick(roles));
      // Few bases per set, so ties and near-ties come up often.
      const bases = rng.shuffle([...basesFor(slot)]).slice(0, 3);
      const items = Array.from({ length: 10 }, () => randomPiece(rng, bases));
      expect(hasCycle(items, (a, b) => gearBeats(state, hero, a, b, true)), `round ${round}: ${JSON.stringify(items)}`).toBe(false);
    }
  });

  it('settles when it keeps equipping from a random pack', () => {
    const rng = Rng.seeded(364);
    for (let round = 0; round < 150; round++) {
      const [classId, raceId] = rng.pick(wearers);
      const { state, hero } = setup(classId, raceId, rng.pick(roles));
      const slot = rng.pick(['body', 'head', 'hands', 'feet', 'ring1'] as const);
      const pack = Array.from({ length: 8 }, () => randomPiece(rng, basesFor(slot)));
      const inventory = { items: [...pack], equipped: {} as Partial<Record<string, ItemInstance>> };
      hero.inventory = inventory;
      let swaps = 0;
      for (let up = bestUpgrade(state, hero); up !== null; up = bestUpgrade(state, hero)) {
        const worn = inventory.equipped[up.slot];
        inventory.items.splice(up.index, 1, ...(worn === undefined ? [] : [worn]));
        inventory.equipped[up.slot] = up.item;
        // Each piece goes on at most once per slot it fits.
        expect(++swaps, `round ${round}: ${JSON.stringify(pack)}`).toBeLessThanOrEqual(2 * pack.length);
      }
    }
  });
});
