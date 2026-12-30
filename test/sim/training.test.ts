/**
 * Gear training (ETH-035): gear families and the ladder (class training, race aptitudes), the
 * derived `prop.training` (half the bonuses, drawbacks stay, Gifted +1, Unfit none), the true-versus-
 * known view of an unidentified item, and auto-equip with its held and trace text. Fixed seeds,
 * hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import {
  CLASSES,
  CLASS_KIND,
  CLASS_OUTRIDER,
  CLASS_VANGUARD,
  checkContent,
  checkKinds,
  GEAR_FAMILIES,
  GEAR_TYPE_INFO,
  GEAR_TYPES,
  defineItem,
  ITEMS,
  levelOf,
  proficiencyProblems,
  RACE_FENLING,
  RACE_HUMAN,
  RACE_KIND,
  RACE_STONEKIN,
  RACES,
  TACTICS,
  trainingLevel,
  untrainedLootProblems,
} from '../../src/content';
import type { ClassDef, ContentKind, GearFamily } from '../../src/content';
import { Registry } from '../../src/core';
import type { Def } from '../../src/core';
import {
  bestUpgrade,
  canSalvage,
  checkInvariants,
  chooseRule,
  compareGear,
  createRun,
  evaluateUpgrade,
  getEntity,
  getStat,
  gearBundleParts,
  gearStatsText,
  heldUpgradeNotes,
  itemTraining,
  positiveBonuses,
  snapshot,
  statTotals,
  weighGear,
  spawnMonster,
  statValue,
  trainingPenalty,
  trainingShortfall,
  trainingText,
  clampVitals,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, ItemInstance, RunState } from '../../src/sim';

const ROOM = ['#########', '#@......#', '#.......#', '#########'];
const HATCHET = 'item.iron_hatchet';
const CUDGEL = 'item.oak_cudgel';
const MAIL = 'item.riveted_mail';
const BOW = 'item.shortbow';
const SLING = 'item.sling';
const one = (def: string) => ({ def, qty: 1 });

function setup(classId: string, raceId = RACE_HUMAN.id, tactics: { range?: string } = {}): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [{ name: 'Brannoc', classId, raceId, tactics }], depth: 1, floorText: ROOM, monsters: false }, 3);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  // Bare-handed: the class kit is covered by classKit.test.ts.
  Reflect.deleteProperty(hero, 'inventory'); clampVitals(state, hero);
  return { state, hero };
}

/** The item's parts as `getStat` credits them to `stat`: label and value. */
const parts = (state: RunState, hero: ActorEntity, stat: 'damage' | 'accuracy' | 'armor' | 'evasion') =>
  getStat(state, hero, stat).parts.map((p) => `${p.source.label}: ${p.value}`);

describe('gear families', () => {
  it('give every weapon and body or shield type a family, and no helm, glove, boot or jewelry', () => {
    for (const type of GEAR_TYPES) {
      const info = GEAR_TYPE_INFO[type];
      const everyone = ['helm', 'gloves', 'boots', 'amulet', 'ring'].includes(type);
      expect(info.family === undefined, type).toBe(everyone);
    }
  });

  it('are all used by a gear type', () => {
    const used = new Set(GEAR_TYPES.map((t) => GEAR_TYPE_INFO[t].family));
    for (const f of GEAR_FAMILIES) expect(used.has(f), f).toBe(true);
  });

  it('are trained by at least one class for every weapon and armor the loot can place (content validation)', () => {
    expect(untrainedLootProblems(CLASSES.all())).toEqual([]);
    // A guild with no axe-trained class has a lootable axe nobody can use at full strength.
    const noAxes = CLASSES.all().map((c) => ({ proficiencies: c.proficiencies.filter((f) => f !== 'axe') }));
    expect(untrainedLootProblems(noAxes).join('\n')).toContain('no class is trained in axe, the family of lootable item "item.iron_hatchet"');
  });
});

describe('the ladder', () => {
  const level = (cls: string, race: string, family: GearFamily | undefined) => trainingLevel(cls, race, family).level;

  it('adds the class and race steps and clamps to Unfit..Gifted', () => {
    expect(levelOf([{ step: 0 }, { step: 1 }])).toBe(1);
    expect(levelOf([{ step: -1 }, { step: -1 }, { step: -1 }])).toBe(-2);
    expect(levelOf([{ step: 1 }, { step: 1 }])).toBe(1);
    expect(levelOf([])).toBe(0);
  });

  it('reads the shipped table: trained, untrained, gifted, poor and unfit', () => {
    expect(level(CLASS_VANGUARD.id, RACE_HUMAN.id, 'shield')).toBe(0);
    expect(level(CLASS_VANGUARD.id, RACE_HUMAN.id, 'axe')).toBe(-1);
    expect(level(CLASS_VANGUARD.id, RACE_STONEKIN.id, 'heavy')).toBe(1);
    expect(level(CLASS_VANGUARD.id, RACE_FENLING.id, 'heavy')).toBe(-1);
    expect(level(CLASS_OUTRIDER.id, RACE_FENLING.id, 'heavy')).toBe(-2);
    expect(level(CLASS_OUTRIDER.id, RACE_FENLING.id, 'bow')).toBe(1);
    expect(level(CLASS_VANGUARD.id, RACE_STONEKIN.id, 'bow')).toBe(-2);
    expect(level(CLASS_VANGUARD.id, RACE_FENLING.id, 'sling')).toBe(0);
    expect(level(CLASS_VANGUARD.id, RACE_HUMAN.id, undefined)).toBe(0);
  });

  it('names where each step comes from', () => {
    expect(trainingLevel(CLASS_OUTRIDER.id, RACE_FENLING.id, 'bow').parts.map((p) => p.label)).toEqual(['Outrider: trained', 'Fenling: gifted']);
  });
});

describe('validation', () => {
  function classProblems(def: ClassDef): string[] {
    const registry = new Registry<ClassDef & Def>('class');
    registry.register(def);
    const kind: ContentKind<ClassDef> = { ...CLASS_KIND, registry };
    return checkKinds([kind], [ITEMS, TACTICS]);
  }

  it('rejects a kit piece the class is not trained with, an empty or repeated list', () => {
    const bad = { ...CLASS_VANGUARD, proficiencies: ['blade'] } as ClassDef;
    expect(proficiencyProblems(bad).join('\n')).toContain('item.round_shield');
    expect(classProblems(bad).join('\n')).toContain('not trained in');
    expect(classProblems({ ...CLASS_VANGUARD, proficiencies: [] }).join('\n')).toContain('at least one gear family');
    expect(classProblems({ ...CLASS_VANGUARD, proficiencies: [...CLASS_VANGUARD.proficiencies, 'blade'] }).join('\n')).toContain('listed once');
  });

  it('runs the lootable-family check in checkContent (so validateContent catches it at load time), and it passes for the shipped classes', () => {
    expect(checkContent().filter((p) => p.includes('no class is trained in'))).toEqual([]);
    const some = untrainedLootProblems([{ proficiencies: ['blade'] }]);
    expect(some.length).toBeGreaterThan(1);
    expect(some).toContain('no class is trained in axe, the family of lootable item "item.iron_hatchet"');
  });

  it('rejects an unknown family and a bad aptitude value in a race', () => {
    const run = (aptitudes: unknown) => {
      const registry = new Registry<Def>('race');
      registry.register({ ...RACE_HUMAN, aptitudes } as unknown as Def);
      return checkKinds([{ ...RACE_KIND, registry } as unknown as ContentKind<Def>], []);
    };
    expect(run({ heavy: 1 })).toEqual([]);
    expect(run({ spear: 1 }).length).toBeGreaterThan(0);
    expect(run({ heavy: 2 }).length).toBeGreaterThan(0);
  });

  it('keeps every class kit, kit upgrade and trinket trained, for every class', () => {
    for (const c of CLASSES.all()) expect(proficiencyProblems(c), c.id).toEqual([]);
    expect(RACES.all().length).toBeGreaterThan(2);
  });
});

describe('what untrained gear gives', () => {
  it('halves a bonus, rounded down: a hatchet is +1 Damage for a Vanguard and +2 for a Reaver', () => {
    const v = setup(CLASS_VANGUARD.id);
    const r = setup('class.reaver');
    const bare = (s: { state: RunState; hero: ActorEntity }) => statValue(s.state, s.hero, 'damage');
    const vBare = bare(v);
    const rBare = bare(r);
    v.hero.inventory = { items: [], equipped: { mainHand: one(HATCHET) } };
    r.hero.inventory = { items: [], equipped: { mainHand: one(HATCHET) } };
    expect(statValue(v.state, v.hero, 'damage') - vBare).toBe(1);
    expect(statValue(r.state, r.hero, 'damage') - rBare).toBe(2);
    expect(parts(v.state, v.hero, 'damage').join('|')).toContain('Untrained with axes: -1');
  });

  it('leaves a +1 bonus at nothing, and the drawbacks in full', () => {
    const { state, hero } = setup(CLASS_OUTRIDER.id);
    const bare = statValue(state, hero, 'damage');
    hero.inventory = { items: [], equipped: { mainHand: one(CUDGEL) } };
    expect(statValue(state, hero, 'damage')).toBe(bare);
    const armor = statValue(state, hero, 'armor');
    const evasion = statValue(state, hero, 'evasion');
    hero.inventory = { items: [], equipped: { body: one(MAIL) } };
    expect(statValue(state, hero, 'armor') - armor).toBe(1);
    expect(statValue(state, hero, 'evasion') - evasion).toBe(-2);
  });

  it('penalizes only a stat whose net bonus is above zero: cursed and negative gear is never worse than its net', () => {
    // The untrained Outrider's cudgel is +1 Damage; a -1 enchantment nets it to nothing, and nothing is not penalized.
    const { state, hero } = setup(CLASS_OUTRIDER.id);
    const bare = statValue(state, hero, 'damage');
    hero.inventory = { items: [], equipped: { mainHand: { def: CUDGEL, qty: 1, enchant: -1 } } };
    expect(statValue(state, hero, 'damage')).toBe(bare);
    // Net -1 stays -1: the drawback in full.
    hero.inventory = { items: [], equipped: { mainHand: { def: CUDGEL, qty: 1, enchant: -2 } } };
    expect(statValue(state, hero, 'damage') - bare).toBe(-1);
    // A Vanguard's -2 hatchet (+2 base): net 0, never below bare hands.
    const v = setup(CLASS_VANGUARD.id);
    const vBare = statValue(v.state, v.hero, 'damage');
    v.hero.inventory = { items: [], equipped: { mainHand: { def: HATCHET, qty: 1, enchant: -2 } } };
    expect(statValue(v.state, v.hero, 'damage')).toBe(vBare);
    // Mail with -1 enchantment (+1 armor net): halved to nothing; its evasion drawback is untouched.
    const armor = statValue(state, hero, 'armor');
    const evasion = statValue(state, hero, 'evasion');
    hero.inventory = { items: [], equipped: { body: { def: MAIL, qty: 1, enchant: -1 } } };
    expect(statValue(state, hero, 'armor') - armor).toBe(0);
    expect(statValue(state, hero, 'evasion') - evasion).toBe(-2);
  });

  it('sums each stat before penalizing: positiveBonuses nets drawbacks into it, and Unfit takes only a positive net', () => {
    const hatchet = ITEMS.get(HATCHET);
    const minus2 = [{ bundle: { modifiers: [{ stat: 'damage', op: 'add', value: -2 }] } }] as const;
    expect([...positiveBonuses(minus2, hatchet)]).toEqual([]);
    const minus1 = [{ bundle: { modifiers: [{ stat: 'damage', op: 'add', value: -1 }, { stat: 'evasion', op: 'add', value: -1 }] } }] as const;
    expect([...positiveBonuses(minus1, hatchet)]).toEqual([['damage', 1]]);
    expect(trainingPenalty(-2, positiveBonuses(minus2, hatchet))).toEqual([]);
    expect(trainingPenalty(-2, positiveBonuses(minus1, hatchet))).toEqual([{ stat: 'damage', op: 'add', value: -1 }]);
    expect(trainingPenalty(0, new Map([['damage', 3]]))).toEqual([]);
    expect(trainingPenalty(1, new Map([['damage', 3]]))).toEqual([]);
  });

  it('gives nothing at all when Unfit: a Stonekin Vanguard with a bow', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_STONEKIN.id);
    hero.inventory = { items: [], equipped: { mainHand: one(BOW) } };
    // The bow's +2 Damage is cancelled in full by the Unfit part (Vanguard not trained, Stonekin poor).
    const damage = parts(state, hero, 'damage');
    expect(damage).toContain('Shortbow: 2');
    expect(damage).toContain('Unfit with bows: -2');
    const trained = setup(CLASS_OUTRIDER.id, RACE_HUMAN.id);
    trained.hero.inventory = { items: [], equipped: { mainHand: one(BOW) } };
    expect(parts(trained.state, trained.hero, 'damage')).toContain('Shortbow: 2');
    expect(parts(trained.state, trained.hero, 'damage').join('|')).not.toContain('nfit');
  });

  it('gives a Gifted wearer +1 Evasion with armor', () => {
    const plate = defineItem({
      id: 'item.test_plate',
      name: 'Test plate',
      description: 'A test breastplate.',
      hint: 'A test breastplate.',
      tags: [],
      glyph: { ch: '[', color: '#b8c4cf' },
      category: 'armor',
      weight: 20,
      value: 80,
      gear: { type: 'heavyArmor' },
      bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 3 }] },
    });
    const stone = setup(CLASS_VANGUARD.id, RACE_STONEKIN.id);
    const human = setup(CLASS_VANGUARD.id, RACE_HUMAN.id);
    stone.hero.inventory = { items: [], equipped: { body: one(plate.id) } };
    human.hero.inventory = { items: [], equipped: { body: one(plate.id) } };
    expect(parts(stone.state, stone.hero, 'evasion')).toContain('Gifted with heavy armor: 1');
    expect(parts(human.state, human.hero, 'evasion').join('|')).not.toContain('Gifted');
    expect(parts(stone.state, stone.hero, 'armor')).toContain('Test plate: 3');
  });

  it('gives a Gifted wearer +1 Accuracy with a weapon, and nothing to a neutral one', () => {
    const fen = setup(CLASS_OUTRIDER.id, RACE_FENLING.id);
    const hum = setup(CLASS_OUTRIDER.id, RACE_HUMAN.id);
    fen.hero.inventory = { items: [], equipped: { mainHand: one(BOW) } };
    hum.hero.inventory = { items: [], equipped: { mainHand: one(BOW) } };
    expect(parts(fen.state, fen.hero, 'accuracy').join('|')).toContain('Gifted with bows: 1');
    expect(parts(hum.state, hum.hero, 'accuracy').join('|')).not.toContain('Gifted');
  });

  it('never touches a monster, gear with no family, or weapon scaling', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id);
    hero.inventory = { items: [], equipped: { head: one('item.iron_cap') } };
    expect(parts(state, hero, 'armor').join('|')).not.toMatch(/ained|nfit|Gifted/);
    expect(trainingText(hero, one('item.iron_cap'))).toBeNull();
    // A monster has no class: no training, whatever it wields.
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 5, y: 2 });
    expect(itemTraining(rat, one(HATCHET))).toBeNull();
    expect(trainingText(rat, one(HATCHET))).toBeNull();
    // Weapon scaling is the same with training and without: only the training part differs.
    const hatchet = one(HATCHET);
    const withTraining = gearBundleParts(state, hero, hatchet);
    const without = gearBundleParts(state, hero, hatchet, false, true);
    expect(withTraining.length).toBe(without.length + 1);
    expect(withTraining.filter((p) => p.label !== 'Untrained with axes')).toEqual(without);
  });

  it('says what it does in words, on the snapshot and in the tooltip text', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_FENLING.id);
    expect(trainingText(hero, one(HATCHET))).toBe('Untrained with axes: half of each bonus (flat ones rounded down); drawbacks in full (Vanguard: not trained).');
    expect(trainingText(hero, one('item.round_shield'))).toBe('Trained with shields: full bonuses (Vanguard: trained).');
    hero.inventory = { items: [one(HATCHET)], equipped: { offHand: one('item.round_shield') } };
    const view = snapshot(state).domains.items.members[hero.id];
    expect(view?.items[0]?.training).toContain('Untrained with axes');
    expect(view?.equipped[0]?.training).toContain('Trained with shields');
  });
});

describe('the true view and the known view of an unidentified item', () => {
  it('halves the true bonuses in combat and only the known ones for the AI', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id);
    const bare = statValue(state, hero, 'damage');
    // A hatchet (+2) with a hidden +2 enchantment: the true bonus is +4, halved to +2.
    const hidden = { def: HATCHET, qty: 1, enchant: 2, identified: false as const };
    hero.inventory = { items: [], equipped: { mainHand: hidden } };
    expect(statValue(state, hero, 'damage') - bare).toBe(2);
    // The AI's view sees the def alone: +2, halved to +1.
    expect(gearStatsText(state, hero, hidden, true)).toBe('Damage +1');
    // Identifying never changes how hard it hits.
    hero.inventory = { items: [], equipped: { mainHand: { def: HATCHET, qty: 1, enchant: 2 } } };
    expect(statValue(state, hero, 'damage') - bare).toBe(2);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('shows the same known stats whatever is hidden', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id);
    const plain = { def: HATCHET, qty: 1, identified: false as const };
    const rich = { def: HATCHET, qty: 1, enchant: 3, blessing: 'blessed' as const, identified: false as const };
    expect(gearStatsText(state, hero, plain, true)).toBe(gearStatsText(state, hero, rich, true));
    expect(evaluateUpgrade(state, hero, plain).slot).toBe(evaluateUpgrade(state, hero, rich).slot);
  });
});

describe('secrecy with an untrained wearer', () => {
  // Hidden state of an unidentified Iron hatchet, for a Vanguard who is untrained with axes: none, cursed, -2 and +3.
  const variantsOf = (def: string): ItemInstance[] => [
    { def, qty: 1, identified: false },
    { def, qty: 1, enchant: -2, blessing: 'cursed', identified: false },
    { def, qty: 1, enchant: -2, identified: false },
    { def, qty: 1, enchant: 3, blessing: 'blessed', identified: false },
  ];
  const variants = variantsOf(HATCHET);
  const choose = (state: RunState, hero: ActorEntity) => {
    const c = chooseRule({ state, actor: hero as AiActor });
    return { action: c?.action ?? null, request: c?.request ?? null, detail: c?.detail ?? null };
  };

  it('looks the same to the AI: stats text, verdict with its training fields, and the chosen rule', () => {
    const seen = variants.map((variant) => {
      const { state, hero } = setup(CLASS_VANGUARD.id);
      hero.inventory = { items: [variant] };
      return { stats: gearStatsText(state, hero, variant, true), verdict: evaluateUpgrade(state, hero, variant), choice: choose(state, hero) };
    });
    expect(seen[0]?.verdict.held).toContain("isn't worth the risk");
    for (const s of seen) expect(s).toEqual(seen[0]);
  });

  it('looks the same when the untrained item is put on anyway: the training note and the gate carry no hidden number', () => {
    // A test greataxe's +6 is +3 for a Vanguard, enough to beat the unidentified-gear margin.
    const greataxe = defineItem({
      id: 'item.test_greataxe',
      name: 'Test greataxe',
      description: 'A test axe.',
      hint: 'A test axe.',
      tags: [],
      glyph: { ch: ')', color: '#b8c4cf' },
      category: 'weapon',
      weight: 8,
      value: 40,
      gear: { type: 'axe' },
      bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 6 }] },
    });
    const seen = variantsOf(greataxe.id).map((variant) => {
      const { state, hero } = setup(CLASS_VANGUARD.id);
      hero.inventory = { items: [variant] };
      return { verdict: evaluateUpgrade(state, hero, variant), choice: choose(state, hero) };
    });
    expect(seen[0]?.verdict.slot).toBe('mainHand');
    expect(seen[0]?.verdict.training).toBe('untrained with axes: half its bonuses');
    expect(seen[0]?.choice.action).toBe('act.equip_upgrade');
    for (const s of seen) expect(s).toEqual(seen[0]);
  });

  it('looks the same in the held-back note when a trained weapon is worn', () => {
    const seen = variants.map((variant) => {
      const { state, hero } = setup(CLASS_VANGUARD.id);
      hero.inventory = { items: [variant], equipped: { mainHand: one(CUDGEL) } };
      return { verdict: evaluateUpgrade(state, hero, variant), notes: heldUpgradeNotes(state, hero), choice: choose(state, hero) };
    });
    expect(seen[0]?.verdict.heldFor).toBe('training');
    for (const s of seen) expect(s).toEqual(seen[0]);
  });

  it('shows the same snapshot item view, tooltip text included', () => {
    const views = variants.map((variant) => {
      const { state, hero } = setup(CLASS_VANGUARD.id);
      hero.inventory = { items: [variant] };
      return snapshot(state).domains.items.members[hero.id]?.items[0];
    });
    expect(views[0]?.training).toContain('Untrained with axes');
    for (const v of views) expect(v).toEqual(views[0]);
  });

  it('still hits with the true numbers in combat, which the AI never sees', () => {
    const damage = variants.map((variant) => {
      const { state, hero } = setup(CLASS_VANGUARD.id);
      const bare = statValue(state, hero, 'damage');
      hero.inventory = { items: [], equipped: { mainHand: variant } };
      return statValue(state, hero, 'damage') - bare;
    });
    // Net +2 halved to +1; net -1 (cursed) stays -1 and net 0 stays 0 (a drawback is not punished twice); net +6 halved to +3.
    expect(damage).toEqual([1, -1, 0, 3]);
  });
});

describe('percentage bonuses (ETH-372)', () => {
  // No shipped gear that needs training gives Speed, so these are test breastplates. A Vanguard is trained with
  // heavy armor, a human Outrider untrained and a Fenling Outrider unfit.
  const speedPlate = (name: string, ...values: number[]) =>
    defineItem({
      id: `item.test_${name}`,
      name: `Test ${name}`,
      description: 'A test breastplate.',
      hint: 'A test breastplate.',
      tags: [],
      glyph: { ch: '[', color: '#b8c4cf' },
      category: 'armor',
      weight: 20,
      value: 80,
      gear: { type: 'heavyArmor' },
      bundle: { modifiers: values.map((value) => ({ stat: 'speed' as const, op: 'mul' as const, value })) },
    });
  const fleet = speedPlate('fleet', 1.04);
  const odd = speedPlate('odd', 1.03);
  const slow = speedPlate('slow', 0.9);
  const torn = speedPlate('torn', 1.2, 0.9);
  const spent = speedPlate('spent', 1.1, 0.8);

  const wearers = {
    trained: () => setup(CLASS_VANGUARD.id),
    untrained: () => setup(CLASS_OUTRIDER.id),
    unfit: () => setup(CLASS_OUTRIDER.id, RACE_FENLING.id),
  };
  /** What wearing `item` multiplies the wearer's Speed by. */
  const speedGain = (who: keyof typeof wearers, item: ItemInstance): number => {
    const { state, hero } = wearers[who]();
    const bare = getStat(state, hero, 'speed').raw;
    hero.inventory = { items: [], equipped: { body: item } };
    return getStat(state, hero, 'speed').raw / bare;
  };
  const speedParts = (who: keyof typeof wearers, item: ItemInstance): string[] => {
    const { state, hero } = wearers[who]();
    hero.inventory = { items: [], equipped: { body: item } };
    return getStat(state, hero, 'speed').parts.filter((p) => p.op === 'mul').map((p) => `${p.source.label}: ${p.op} ${Number(p.value.toFixed(4))}`);
  };

  it('keeps all of a Speed bonus when trained, half when untrained and none when unfit', () => {
    expect(speedGain('trained', one(fleet.id))).toBeCloseTo(1.04, 9);
    expect(speedGain('untrained', one(fleet.id))).toBeCloseTo(1.02, 9);
    expect(speedGain('unfit', one(fleet.id))).toBeCloseTo(1, 9);
    // No rounding: half of +3% is +1.5%.
    expect(speedGain('untrained', one(odd.id))).toBeCloseTo(1.015, 9);
  });

  it('keeps a Speed penalty in full, and multiplies a bonus and a penalty together before reducing', () => {
    for (const who of ['trained', 'untrained', 'unfit'] as const) {
      expect(speedGain(who, one(slow.id)), who).toBeCloseTo(0.9, 9);
      // ×1.1 and ×0.8 net ×0.88: a drawback, so nothing is taken.
      expect(speedGain(who, one(spent.id)), who).toBeCloseTo(0.88, 9);
    }
    // ×1.2 and ×0.9 net ×1.08.
    expect(speedGain('untrained', one(torn.id))).toBeCloseTo(1.04, 9);
    expect(speedGain('unfit', one(torn.id))).toBeCloseTo(1, 9);
  });

  it('names the training source on the Speed stat', () => {
    expect(speedParts('trained', one(fleet.id))).toEqual(['Test fleet: mul 1.04']);
    expect(speedParts('untrained', one(fleet.id))).toEqual(['Test fleet: mul 1.04', 'Untrained with heavy armor: mul 0.9808']);
    expect(speedParts('unfit', one(fleet.id))).toEqual(['Test fleet: mul 1.04', 'Unfit with heavy armor: mul 0.9615']);
    expect(speedParts('untrained', one(slow.id))).toEqual(['Test slow: mul 0.9']);
  });

  it('gives the AI and the stat text the number combat applies', () => {
    for (const [who, text] of [['trained', 'Speed ×1.03'], ['untrained', 'Speed ×1.015'], ['unfit', null]] as const) {
      const { state, hero } = wearers[who]();
      const item = one(odd.id);
      const applied = speedGain(who, item);
      expect(statTotals(state, hero, item, true)?.get('mul:speed'), who).toBeCloseTo(applied, 9);
      expect(gearStatsText(state, hero, item, true), who).toBe(text);
      const weighed = weighGear(state, hero, item, null, true);
      expect(weighed?.parts.find((p) => p.stat === 'speed')?.delta ?? 0, who).toBeCloseTo(applied - 1, 9);
      expect(compareGear(state, hero, item, null, true), who).toBe(who === 'unfit' ? 'same' : 'better');
    }
  });

  it('halves a hidden Speed bonus in combat and shows the AI and tooltip only the known one', () => {
    // Windstride II (×1.08) hidden on the ×1.04 plate: ×1.1232 in all, so an untrained wearer gets ×1.0616.
    const plain: ItemInstance = { def: fleet.id, qty: 1, identified: false };
    const fast: ItemInstance = { ...plain, enchantments: [{ id: 'enchant.windstride', level: 2 }] };
    expect(speedGain('untrained', plain)).toBeCloseTo(1.02, 9);
    expect(speedGain('untrained', fast)).toBeCloseTo(1.0616, 9);
    const views = [plain, fast].map((item) => {
      const { state, hero } = wearers.untrained();
      hero.inventory = { items: [item] };
      return {
        stats: gearStatsText(state, hero, item, true),
        speed: statTotals(state, hero, item, true)?.get('mul:speed'),
        verdict: evaluateUpgrade(state, hero, item),
        shown: snapshot(state).domains.items.members[hero.id]?.items[0],
      };
    });
    expect(views[0]?.stats).toBe('Speed ×1.02');
    expect(views[1]).toEqual(views[0]);
  });
});

describe('auto-equip', () => {
  const choose = (state: RunState, hero: ActorEntity) => chooseRule({ state, actor: hero as AiActor });

  it('keeps a trained weapon when the untrained one is no better after the penalty, and says why', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id);
    // Cudgel +1 Damage worn (trained); the hatchet's +2 is +1 for a Vanguard: the same, not better.
    hero.inventory = { items: [one(HATCHET)], equipped: { mainHand: one(CUDGEL) } };
    expect(bestUpgrade(state, hero)).toBeNull();
    const verdict = evaluateUpgrade(state, hero, one(HATCHET));
    expect(verdict.slot).toBeNull();
    // By its raw numbers (+2 against +1) the hatchet would be an upgrade, so the trace says why it is not taken.
    expect(verdict.heldFor).toBe('training');
    expect(verdict.held).toMatch(/^keeps its Oak cudgel: untrained with axes \(Vanguard: not trained\): the Iron hatchet gives Damage \+[\d.]+ here, not Damage \+[\d.]+$/);
    expect(verdict.training).toBeUndefined();
  });

  it('holds back an untrained item that is better by its raw numbers, with the numbers', () => {
    const { state, hero } = setup(CLASS_OUTRIDER.id);
    // The Outrider with a plain +1-damage staff... the cudgel is +1 Damage raw, nothing untrained.
    hero.inventory = { items: [one(CUDGEL)] };
    const verdict = evaluateUpgrade(state, hero, one(CUDGEL));
    expect(verdict.slot).toBeNull();
    expect(verdict.held).toBe('leaves the Oak cudgel in the pack: untrained with blunt weapons (Outrider: not trained): the Oak cudgel gives nothing here, not Damage +1');
    expect(heldUpgradeNotes(state, hero)).toEqual([verdict.held]);
    expect(verdict.training).toBeUndefined();
  });

  it('keeps a worn item that is better for this wearer than the candidate, and names it', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id);
    hero.inventory = { items: [one(HATCHET)], equipped: { mainHand: one(CUDGEL) } };
    expect(heldUpgradeNotes(state, hero)).toEqual([evaluateUpgrade(state, hero, one(HATCHET)).held]);
    expect(heldUpgradeNotes(state, hero)[0]).toContain('keeps its Oak cudgel');
  });

  it('compares the candidate as if trained against what the worn item really gives, training and all', () => {
    // A Fenling Outrider is Gifted with bows: a worn shortbow has +1 Accuracy its raw numbers lack.
    const { state, hero } = setup(CLASS_OUTRIDER.id, RACE_FENLING.id);
    const bow = one(BOW);
    expect(compareGear(state, hero, bow, bow, true)).toBe('same');
    expect(compareGear(state, hero, bow, bow, true, { a: true, b: true })).toBe('same');
    // The candidate as if trained (no Gifted bonus) is worse than the same bow really worn, and the other way round.
    expect(compareGear(state, hero, bow, bow, true, { a: true })).toBe('worse');
    expect(compareGear(state, hero, bow, bow, true, { b: true })).toBe('better');
  });

  it('words an Unfit or poor-aptitude shortfall with its real level and sources', () => {
    const stone = setup(CLASS_VANGUARD.id, RACE_STONEKIN.id);
    expect(trainingShortfall(stone.hero, one(BOW))).toBe('unfit with bows (Vanguard: not trained; Stonekin: poor)');
    // Class-trained, race-poor: Untrained, not "not trained".
    const rider = setup(CLASS_OUTRIDER.id, RACE_STONEKIN.id);
    expect(trainingShortfall(rider.hero, one(BOW))).toBe('untrained with bows (Outrider: trained; Stonekin: poor)');
    expect(trainingShortfall(rider.hero, one(SLING))).toBeNull();
  });

  it('names Unfit in the held note when the Range pick would swap to a bow the wearer cannot use at all', () => {
    // The Range pick wins over training, so a Back line Stonekin Vanguard does take the bow up, and the trace says Unfit.
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_STONEKIN.id, { range: 'tactic.back_line' });
    hero.inventory = { items: [one(BOW)], equipped: { mainHand: one(CUDGEL) } };
    expect(evaluateUpgrade(state, hero, one(BOW)).training).toBe('unfit with bows: no bonuses');
  });

  it('puts on an untrained item that is still clearly better, and the trace says it is untrained', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id);
    hero.inventory = { items: [one(HATCHET)] };
    const verdict = evaluateUpgrade(state, hero, one(HATCHET));
    expect(verdict.slot).toBe('mainHand');
    expect(verdict.training).toBe('untrained with axes: half its bonuses');
    expect(choose(state, hero)?.detail).toContain('untrained with axes: half its bonuses');
  });

  it('still salvages plain, identified untrained gear the wearer holds back, with the training reason kept for the trace', () => {
    const state = createRun({ party: [{ name: 'Brannoc', classId: CLASS_VANGUARD.id, raceId: RACE_HUMAN.id }], depth: 1, floorText: ROOM, monsters: false, salvage: true }, 3);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    hero.inventory = { items: [one(HATCHET)], equipped: { mainHand: one(CUDGEL) } };
    const verdict = evaluateUpgrade(state, hero, one(HATCHET));
    expect(verdict.held).toContain('keeps its Oak cudgel');
    expect(verdict.heldFor).toBe('training');
    expect(canSalvage(state, hero, one(HATCHET))).toBe(true);
    // A real hold (a cursed lock) is not salvaged away.
    hero.inventory = { items: [one(HATCHET)], equipped: { mainHand: { def: CUDGEL, qty: 1, blessing: 'cursed' } } };
    expect(evaluateUpgrade(state, hero, one(HATCHET)).heldFor).toBeUndefined();
    expect(canSalvage(state, hero, one(HATCHET))).toBe(false);
  });

  it('lets the Range pick win: a Back line Vanguard takes up an untrained sling and the trace says so', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_HUMAN.id, { range: 'tactic.back_line' });
    hero.inventory = { items: [one(SLING)], equipped: { mainHand: one(CUDGEL), offHand: one('item.round_shield') } };
    const choice = choose(state, hero);
    expect(choice?.action).toBe('act.wield_by_pick');
    expect(choice?.detail).toContain('Back line');
    expect(choice?.detail).toContain('untrained with slings');
  });

  it('prefers the trained one of two equal weapons, whatever their order in the pack', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id);
    // The hatchet's +2 is +1 for a Vanguard: the same as the cudgel's +1.
    hero.inventory = { items: [one(HATCHET), one(CUDGEL)] };
    expect(bestUpgrade(state, hero)?.item.def).toBe(CUDGEL);
    hero.inventory = { items: [one(CUDGEL), one(HATCHET)] };
    expect(bestUpgrade(state, hero)?.item.def).toBe(CUDGEL);
  });
});
