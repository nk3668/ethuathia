/**
 * The identify gate measures an unidentified piece fairly (ETH-361): its known gain is the larger of
 * the wearer's role weighing and the normal weighing, so a role that values armor does not refuse
 * strong gear that gives none.
 */
import { describe, expect, it } from 'vitest';
import { BASE_GEAR_WEIGHTS, baseEnchantmentFor, CLASS_VANGUARD, CLASSES, defineClass, defineItem, EQUIP_SLOTS, GEAR_FAMILIES, gearSlots, ITEMS, RACE_HUMAN } from '../../src/content';
import type { EquipSlot, ItemDef } from '../../src/content';
import { bestWieldSwap, createRun, evaluateUpgrade, getEntity, hiddenGearMargin, upgradeSlot } from '../../src/sim';
import { gearNeedMove } from '../../src/sim/items/handover';
import type { ActorEntity, EntityId, ItemInstance, RunState } from '../../src/sim';

const ROOM = ['#########', '#@......#', '#.......#', '#########'];
const DUSK = 'item.dusk_treads';
const SOFT = 'item.soft_boots';
const ROOTSOLE = 'item.rootsole_boots';
const JERKIN = 'item.quilted_jerkin';
const BAND = 'item.copper_band';
const unidentified = (def: string, extra: Partial<ItemInstance> = {}): ItemInstance => ({ def, qty: 1, identified: false, ...extra });

/** A lone adventurer of `classId` with its default picks, wearing only `worn`, on floor `depth`. */
function setup(classId: string, depth: number, worn: Record<string, ItemInstance> = {}): { state: RunState; hero: ActorEntity } {
  const party = [{ name: 'Brannoc', classId, raceId: 'race.human' }];
  const state = createRun({ party, depth: 2, floorTexts: [ROOM, ROOM], monsters: false }, 5);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  const node = state.dungeon.nodes[hero.floor];
  if (node === undefined) throw new Error('no floor node');
  node.depth = depth;
  hero.inventory = { items: [], equipped: { ...worn } };
  return { state, hero };
}

function verdictFor(classId: string, depth: number, item: ItemInstance, worn: Record<string, ItemInstance> = {}) {
  const { state, hero } = setup(classId, depth, worn);
  // A ring or amulet shows its stats only once its type is known; without that it is not an upgrade to anyone.
  state.domains.items.identifiedTypes.push(item.def);
  hero.inventory?.items.push(item);
  return evaluateUpgrade(state, hero, item);
}

/** The ordinary loot bases of `slot` that start dropping deepest (an artifact is a property on a base, not a base). */
function deepestBases(slot: EquipSlot): ItemDef[] {
  const bases = ITEMS.all().filter((d) => d.loot !== undefined && gearSlots(d).includes(slot));
  const deepest = Math.max(...bases.map((d) => d.loot?.minDepth ?? 1));
  return bases.filter((d) => (d.loot?.minDepth ?? 1) === deepest);
}

/** Bases a class's default role is meant to refuse into an empty slot, keyed `<class id> <item id>`, each with why. None today. */
const GATE_EXCEPTIONS: Readonly<Record<string, string>> = {};

describe('deep evasion gear passes the identify gate (ETH-361)', () => {
  const classes = CLASSES.all().map((c) => c.id);

  it.each(classes)('%s puts unidentified Dusk treads on bare feet and over Soft boots at floor 19', (classId) => {
    for (const worn of [{}, { feet: { def: SOFT, qty: 1 } }] as Record<string, ItemInstance>[]) {
      const verdict = verdictFor(classId, 19, unidentified(DUSK), worn);
      expect(verdict.held).toBeUndefined();
      expect(verdict.slot).toBe('feet');
      expect(verdict.gate).toMatch(/^unidentified, but (normal-weight )?gain /);
    }
  });
});

describe('the deepest bases pass the identify gate into an empty slot (ETH-361)', () => {
  const cases = EQUIP_SLOTS.flatMap((slot) => CLASSES.all().map((c) => [slot, c.id] as const));

  it.each(cases)('%s, %s', (slot, classId) => {
    const bases = deepestBases(slot);
    expect(bases.length).toBeGreaterThan(0);
    // The second ring slot is reached only with the first one taken.
    const worn: Record<string, ItemInstance> = slot === 'ring2' ? { ring1: { def: BAND, qty: 1 } } : {};
    for (const def of bases) {
      if (GATE_EXCEPTIONS[`${classId} ${def.id}`] !== undefined) continue;
      // Floor 19, and the deepest floor of either dungeon, where the margin is widest.
      for (const depth of [19, 25]) {
        const verdict = verdictFor(classId, depth, unidentified(def.id), worn);
        expect(verdict.held, `${def.id} at floor ${depth}`).toBeUndefined();
        expect(verdict.slot, `${def.id} at floor ${depth}`).toBe(slot);
        expect(verdict.gate, `${def.id} at floor ${depth}`).toMatch(/^unidentified, but (normal-weight )?gain /);
      }
    }
  });
});

describe('the gain the gate measures (ETH-361)', () => {
  const vanguard = CLASS_VANGUARD.id;
  const margin = hiddenGearMargin(ITEMS.get(DUSK), 19).margin;
  const wearing = (def: string | null): Record<string, ItemInstance> => (def === null ? {} : { feet: { def, qty: 1 } });
  /** Dusk treads over `worn`, worked out by hand at the normal weights, in points of the boots' +1 Armor. */
  const byNormalWeights = (worn: string | null): number => {
    const stat = (def: string | null, name: string) => (def === null ? 0 : (ITEMS.get(def).bundle?.modifiers?.find((m) => m.stat === name)?.value ?? 0));
    const net = (['evasion', 'hp'] as const).reduce((n, name) => n + (stat(DUSK, name) - stat(worn, name)) * BASE_GEAR_WEIGHTS[name], 0);
    const point = baseEnchantmentFor(ITEMS.get(DUSK))?.bundle.modifiers?.[0]?.value ?? 0;
    return net / (point * BASE_GEAR_WEIGHTS.armor);
  };

  it.each([
    ['bare feet', null, '+3.67'],
    ['Soft boots', SOFT, '+3'],
    ['Rootsole boots', ROOTSOLE, '+1.67'],
  ] as const)('gives a Vanguard over %s the gain the normal weights make it', (_, worn, gain) => {
    expect(Number(byNormalWeights(worn).toFixed(2))).toBe(Number(gain));
    const verdict = verdictFor(vanguard, 19, unidentified(DUSK), wearing(worn));
    expect(verdict.gate ?? verdict.held).toContain(`normal-weight gain ${gain} vs margin ${Number(margin.toFixed(2))} (`);
  });

  it('still refuses Dusk treads over Rootsole boots for a Vanguard', () => {
    expect(byNormalWeights(ROOTSOLE)).toBeLessThan(margin);
    const verdict = verdictFor(vanguard, 19, unidentified(DUSK), wearing(ROOTSOLE));
    expect(verdict.slot).toBeNull();
    expect(verdict.held).toContain("isn't worth the risk");
  });

  it.each([null, SOFT, ROOTSOLE])('never reads hidden properties when the normal weights count (wearing %s)', (worn) => {
    const hidden: Partial<ItemInstance>[] = [
      {},
      { enchant: 5, blessing: 'blessed' },
      { enchant: -2, blessing: 'cursed' },
      { affixes: [{ id: 'affix.fleet', roll: 1 }, { id: 'affix.hardy', roll: 3 }] },
      { enchantments: [{ id: 'enchant.windstride', level: 2 }] },
    ];
    const verdicts = hidden.map((extra) => verdictFor(vanguard, 19, unidentified(DUSK, extra), wearing(worn)));
    expect(verdicts[0]?.gate ?? verdicts[0]?.held).toContain('normal-weight gain');
    for (const v of verdicts) expect(v).toEqual(verdicts[0]);
  });

  it.each(CLASSES.all().map((c) => c.id))('%s measures a change to the base stat alone the same under both weights', (classId) => {
    // Plain +1 armor is one point of the armor enchantment whatever armor is worth, so the line stays the role's own.
    const verdict = verdictFor(classId, 19, unidentified(JERKIN));
    expect(verdict.held).toContain('gain +1 vs margin');
    expect(verdict.held).not.toContain('normal-weight');
  });
});

describe('untrained and unidentified gear goes only into an empty slot (ETH-364)', () => {
  const vanguard = CLASS_VANGUARD.id;
  const CUDGEL = 'item.oak_cudgel';
  const HATCHET = 'item.iron_hatchet';
  const axe = defineItem({
    id: 'item.test_364_greataxe',
    name: 'Test greataxe',
    description: 'A test axe.',
    hint: 'A test axe.',
    tags: [],
    glyph: { ch: ')', color: '#b8c4cf' },
    category: 'weapon',
    weight: 8,
    value: 40,
    gear: { type: 'axe' },
    bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 12 }] },
  }).id;
  const sling = defineItem({ ...ITEMS.get('item.sling'), id: 'item.test_364_sling', name: 'Test sling', bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 12 }] } }).id;
  const trainedClass = defineClass({ ...CLASS_VANGUARD, id: 'class.test_364_trained', name: 'All trained', proficiencies: [...GEAR_FAMILIES], tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] } }).id;

  const wielding = (): Record<string, ItemInstance> => ({ mainHand: { def: CUDGEL, qty: 1 } });
  function backLine(worn: Record<string, ItemInstance>, items: ItemInstance[]) {
    const state = createRun({ party: [{ name: 'Brannoc', classId: vanguard, raceId: RACE_HUMAN.id, tactics: { range: 'tactic.back_line' } }], depth: 1, floorText: ROOM, monsters: false }, 5);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    hero.inventory = { items, equipped: { ...worn } };
    return { state, hero };
  }

  it('puts a piece that passes the gate into an empty slot', () => {
    const verdict = verdictFor(vanguard, 1, unidentified(axe));
    expect(verdict.slot).toBe('mainHand');
    expect(verdict.gate).toMatch(/^unidentified, but /);
    expect(verdict.training).toBe('untrained with axes: half its bonuses');
  });

  it('keeps a piece that fails the gate out of an empty slot', () => {
    const verdict = verdictFor(vanguard, 1, unidentified(HATCHET));
    expect(verdict.slot).toBeNull();
    expect(verdict.held).toContain("isn't worth the risk");
  });

  it('never replaces a worn piece, however large the gain, and says why', () => {
    const verdict = verdictFor(vanguard, 1, unidentified(axe), wielding());
    expect(verdict.slot).toBeNull();
    expect(verdict.held).toBe('keeps its Oak cudgel: untrained with axes (Vanguard: not trained), and the unidentified Test greataxe only goes into an empty slot');
    expect(verdict.heldFor).toBeUndefined();
  });

  it('judges it as before once identified, and for a trained wearer', () => {
    expect(verdictFor(vanguard, 1, { def: axe, qty: 1 }, wielding()).slot).toBe('mainHand');
    const trained = verdictFor(trainedClass, 1, unidentified(axe), wielding());
    expect(trained.slot).toBe('mainHand');
    expect(trained.gate).toMatch(/^unidentified, but /);
  });

  it('holds the Range pick’s swap to another weapon kind too', () => {
    const { state, hero } = backLine(wielding(), [unidentified(sling)]);
    const verdict = evaluateUpgrade(state, hero, unidentified(sling));
    expect(verdict.slot).toBeNull();
    expect(verdict.held).toContain('only goes into an empty slot');
    expect(bestWieldSwap(state, hero)).toBeNull();
    // An empty hand takes it.
    const bare = backLine({}, [unidentified(sling)]);
    expect(evaluateUpgrade(bare.state, bare.hero, unidentified(sling)).slot).toBe('mainHand');
  });

  it('does not let a held ranged weapon block a melee upgrade', () => {
    const sword: ItemInstance = { def: axe, qty: 1 };
    const { state, hero } = backLine(wielding(), [unidentified(sling), sword]);
    expect(upgradeSlot(state, hero, sword)).toBe('mainHand');
  });

  it('can still hand the held piece to a trained ally', () => {
    const party = [vanguard, trainedClass].map((classId, i) => ({ name: `M${i}`, classId, raceId: RACE_HUMAN.id }));
    const state = createRun({ party, depth: 1, floorText: ROOM, monsters: false }, 5);
    const [giver, ally] = state.party.map((id) => getEntity(state, id) as ActorEntity) as [ActorEntity, ActorEntity];
    giver.inventory = { items: [unidentified(axe)], equipped: wielding() };
    ally.inventory = { items: [], equipped: wielding() };
    expect(gearNeedMove(state, giver, [ally], 0, new Set(), () => true)?.target.id).toBe(ally.id);
  });

  it('gives the same verdict whatever the item hides', () => {
    for (const worn of [{}, wielding()] as Record<string, ItemInstance>[]) {
      const plain = verdictFor(vanguard, 1, unidentified(axe), worn);
      for (const extra of [{ enchant: -3, blessing: 'cursed' }, { enchant: 3, blessing: 'blessed' }] as Partial<ItemInstance>[]) {
        expect(verdictFor(vanguard, 1, unidentified(axe, extra), worn)).toEqual(plain);
      }
    }
  });
});
