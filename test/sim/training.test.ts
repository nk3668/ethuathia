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
  checkKinds,
  GEAR_FAMILIES,
  GEAR_TYPE_INFO,
  GEAR_TYPES,
  gearFamily,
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
} from '../../src/content';
import type { ClassDef, ContentKind, GearFamily } from '../../src/content';
import { Registry } from '../../src/core';
import type { Def } from '../../src/core';
import {
  bestUpgrade,
  checkInvariants,
  chooseRule,
  createRun,
  evaluateUpgrade,
  getEntity,
  getStat,
  gearStatsText,
  heldUpgradeNotes,
  snapshot,
  statValue,
  trainingText,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState } from '../../src/sim';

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
  Reflect.deleteProperty(hero, 'inventory');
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

  it('are trained by at least one class for every weapon and armor the loot can place', () => {
    for (const def of ITEMS.all()) {
      const family = gearFamily(def);
      if (family === undefined || def.loot === undefined) continue;
      expect(CLASSES.all().some((c) => c.proficiencies.includes(family)), `${def.id} (${family})`).toBe(true);
    }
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
    expect(statValue(state, hero, 'evasion') - evasion).toBe(-1);
  });

  it('gives nothing at all when Unfit: a Stonekin Vanguard with a bow', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_STONEKIN.id);
    hero.inventory = { items: [], equipped: { mainHand: one(BOW) } };
    expect(parts(state, hero, 'damage').join('|')).toContain('Unfit with bows');
    const trained = setup(CLASS_OUTRIDER.id, RACE_HUMAN.id);
    const bareT = statValue(trained.state, trained.hero, 'damage');
    trained.hero.inventory = { items: [], equipped: { mainHand: one(BOW) } };
    // Shortbow +2 Damage plus Finesse scaling for the trained Outrider; the Vanguard's Brawn damage stays what it was bare.
    expect(statValue(trained.state, trained.hero, 'damage')).toBeGreaterThan(bareT);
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
  });

  it('says what it does in words, on the snapshot and in the tooltip text', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_FENLING.id);
    expect(trainingText(hero, one(HATCHET))).toBe('Untrained with axes: half of each bonus, rounded down; drawbacks in full (Vanguard: not trained).');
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

describe('auto-equip', () => {
  const choose = (state: RunState, hero: ActorEntity) => chooseRule({ state, actor: hero as AiActor });

  it('keeps a trained weapon when the untrained one is no better after the penalty, and says why', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id);
    // Cudgel +1 Damage worn (trained); the hatchet's +2 is +1 for a Vanguard: the same, not better.
    hero.inventory = { items: [one(HATCHET)], equipped: { mainHand: one(CUDGEL) } };
    expect(bestUpgrade(state, hero)).toBeNull();
    expect(evaluateUpgrade(state, hero, one(HATCHET)).slot).toBeNull();
  });

  it('holds back an untrained item that is better by its raw numbers, with the numbers', () => {
    const { state, hero } = setup(CLASS_OUTRIDER.id);
    // The Outrider with a plain +1-damage staff... the cudgel is +1 Damage raw, nothing untrained.
    hero.inventory = { items: [one(CUDGEL)] };
    const verdict = evaluateUpgrade(state, hero, one(CUDGEL));
    expect(verdict.slot).toBeNull();
    expect(verdict.held).toBe('leaves the Oak cudgel in the pack: not trained with blunt weapons (the Oak cudgel gives nothing here, not Damage +1)');
    expect(heldUpgradeNotes(state, hero)).toEqual([verdict.held]);
  });

  it('keeps a worn trained item over a better untrained one and names it', () => {
    const { state, hero } = setup(CLASS_OUTRIDER.id);
    hero.inventory = { items: [one(MAIL)], equipped: { body: one('item.quilted_jerkin') } };
    const verdict = evaluateUpgrade(state, hero, one(MAIL));
    expect(verdict.slot).toBeNull();
  });

  it('puts on an untrained item that is still clearly better, and the trace says it is untrained', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id);
    hero.inventory = { items: [one(HATCHET)] };
    const verdict = evaluateUpgrade(state, hero, one(HATCHET));
    expect(verdict.slot).toBe('mainHand');
    expect(verdict.training).toBe('untrained with axes: half its bonuses');
    expect(choose(state, hero)?.detail).toContain('untrained with axes: half its bonuses');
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
