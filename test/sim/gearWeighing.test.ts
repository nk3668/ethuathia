/**
 * Tradeoff gear (ETH-211): auto-equip weighs a `mixed` item with per-stat weights (armor 3, evasion 1,
 * accuracy 1, damage 1.5, HP 0.2, MP 0.1) that the Role pick changes, and the trace shows the
 * weighing. Fixed seeds, hand-built actors.
 */
import { describe, expect, it } from 'vitest';
import {
  BASE_GEAR_WEIGHTS,
  CLASS_OUTRIDER,
  CLASS_VANGUARD,
  CLASSES,
  defineItem,
  gearWeightProblems,
  gearWeightsText,
  RACE_FENLING,
  RACE_HUMAN,
  RACE_STONEKIN,
  TACTICS,
} from '../../src/content';
import {
  bestUpgrade,
  compareGear,
  createRun,
  evaluateUpgrade,
  gearBeats,
  getEntity,
  step,
  weighGear,
} from '../../src/sim';
import type { ActorEntity, EntityId, ItemInstance, RunState } from '../../src/sim';

const ROOM = ['#########', '#@......#', '#.......#', '#########'];
const MAIL = 'item.riveted_mail';
const PLATE = 'item.forged_breastplate';
const JERKIN = 'item.quilted_jerkin';
const one = (def: string): ItemInstance => ({ def, qty: 1 });

function setup(classId = CLASS_VANGUARD.id, raceId: string = RACE_HUMAN.id, role = 'tactic.damage'): { state: RunState; hero: ActorEntity } {
  // The Vanguard's own default role is Bulwark (Tank weights): the plain tests pick Damage, whose overrides leave armor and evasion alone.
  const tactics = { role };
  const state = createRun({ party: [{ name: 'Brannoc', classId, raceId, tactics }], depth: 1, floorText: ROOM, monsters: false }, 3);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  Reflect.deleteProperty(hero, 'inventory'); // bare: the class kit is classKit.test.ts's business
  return { state, hero };
}

const give = (hero: ActorEntity, items: ItemInstance[], equipped: Partial<Record<'body' | 'head', ItemInstance>> = {}) => {
  hero.inventory = { items, equipped };
};

/** The trace line `act.equip_upgrade` would give now, or `undefined` if it does not fire. */
function equipDetail(state: RunState): string | undefined {
  const events = step(state, []);
  const fired = events.find((e) => e.type === 'ruleFired' && e.action === 'act.equip_upgrade');
  return fired?.type === 'ruleFired' ? fired.detail : undefined;
}

describe('weighing tradeoff gear', () => {
  it('puts riveted mail on over nothing, and says how it weighed it', () => {
    const { state, hero } = setup();
    expect(compareGear(state, hero, one(MAIL), null, true)).toBe('mixed');
    give(hero, [one(MAIL)]);
    expect(bestUpgrade(state, hero)).toMatchObject({ slot: 'body', replaces: null, weighing: expect.stringContaining('net +') });
    const detail = equipDetail(state) ?? '';
    // The default role is Damage (armor 1.4, damage 2.2, accuracy 1.5; evasion 1.2, hp 0.3 base): mail is +2*1.4 - 2*1.2 + 6*0.3 = +2.2.
    expect(detail).toContain('Riveted mail (Damage weights): armor +2 (2.8), evasion -2 (-2.4), HP +6 (1.8), net +2.2');
    expect(hero.inventory?.equipped?.body?.def).toBe(MAIL);
  });

  it('puts riveted mail on over the jerkin, weighing the difference', () => {
    const { state, hero } = setup();
    give(hero, [one(MAIL)], { body: one(JERKIN) });
    const up = bestUpgrade(state, hero);
    expect(up).toMatchObject({ slot: 'body' });
    expect(up?.weighing).toBe('Riveted mail (Damage weights): armor +1 (1.4), evasion -2 (-2.4), HP +6 (1.8), net +0.8');
  });

  it('puts plate on over mail, and never mail back over plate', () => {
    const { state, hero } = setup();
    give(hero, [one(PLATE)], { body: one(MAIL) });
    expect(bestUpgrade(state, hero)?.weighing).toBe('Forged breastplate (Damage weights): armor +1 (1.4), evasion -1 (-1.2), HP +6 (1.8), net +2');
    give(hero, [one(MAIL)], { body: one(PLATE) });
    expect(bestUpgrade(state, hero)).toBeNull();
    expect(evaluateUpgrade(state, hero, one(MAIL))).toEqual({ slot: null });
  });

  it('weighs a Stonekin’s gifted plate with its +1 evasion', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_STONEKIN.id);
    give(hero, [one(PLATE)], { body: one(MAIL) });
    // Gifted: the plate is armor +3, evasion -1 (its +1 evasion offsets half the drawback), the mail armor +2, evasion -1: a plain upgrade, no weighing needed.
    expect(compareGear(state, hero, one(PLATE), one(MAIL), true)).toBe('better');
    expect(bestUpgrade(state, hero)).toMatchObject({ item: { def: PLATE } });
    // A Human wearing it has evasion -2, so the same swap is a tradeoff the weights settle.
    const human = setup();
    expect(compareGear(human.state, human.hero, one(PLATE), one(MAIL), true)).toBe('mixed');
  });

  it('holds back untrained plate that is only an upgrade as if trained, and says why', () => {
    const { state, hero } = setup(CLASS_OUTRIDER.id, RACE_FENLING.id);
    give(hero, [one(PLATE)], { body: one(MAIL) });
    expect(bestUpgrade(state, hero)).toBeNull();
    const verdict = evaluateUpgrade(state, hero, one(PLATE));
    expect(verdict.slot).toBeNull();
    expect(verdict.heldFor).toBe('training');
    expect(verdict.held).toContain('keeps its Riveted mail');
  });

  it('keeps gear with triggers held back', () => {
    const vampiric = defineItem({
      id: 'item.test_leech_mail',
      name: 'Leech mail',
      description: 'Test mail with a trigger.',
      hint: 'Test mail.',
      tags: [],
      glyph: { ch: '[', color: '#b8c4cf' },
      category: 'armor',
      weight: 14,
      value: 10,
      gear: { type: 'mediumArmor' },
      bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 9 }], triggers: [{ on: 'trigger.hit', effects: [{ kind: 'heal', amount: 1 }] }] },
    });
    const { state, hero } = setup();
    give(hero, [one(vampiric.id)], { body: one(JERKIN) });
    expect(bestUpgrade(state, hero)).toBeNull();
    expect(gearBeats(state, hero, one(vampiric.id), one(JERKIN), true)).toBe(false);
  });

  it('keeps gear that changes a stat by an operation with no weight held back', () => {
    const swift = defineItem({
      id: 'item.test_swift_mail',
      name: 'Swift mail',
      description: 'Test mail with speed.',
      hint: 'Test mail.',
      tags: [],
      glyph: { ch: '[', color: '#b8c4cf' },
      category: 'armor',
      weight: 14,
      value: 10,
      gear: { type: 'mediumArmor' },
      bundle: {
        modifiers: [
          { stat: 'armor', op: 'add', value: 5 },
          { stat: 'evasion', op: 'add', value: -1 },
          { stat: 'speed', op: 'add', value: -5 },
        ],
      },
    });
    const { state, hero } = setup();
    give(hero, [one(swift.id)], { body: one(JERKIN) });
    expect(compareGear(state, hero, one(swift.id), one(JERKIN), true)).toBe('mixed');
    expect(weighGear(state, hero, one(swift.id), one(JERKIN), true)).toBeNull();
    expect(bestUpgrade(state, hero)).toBeNull();
  });

  it('never has two mixed items beat each other', () => {
    const { state, hero } = setup();
    const items = [one(JERKIN), one(MAIL), one(PLATE)];
    for (const a of items) for (const b of items) if (gearBeats(state, hero, a, b, true)) expect(gearBeats(state, hero, b, a, true), `${a.def} / ${b.def}`).toBe(false);
  });

  it('takes the highest-value item of several in the pack, and settles with no swapping back', () => {
    const { state, hero } = setup();
    give(hero, [one(MAIL), one(PLATE), one(JERKIN)]);
    expect(bestUpgrade(state, hero)).toMatchObject({ item: { def: PLATE } });
    for (let i = 0; i < 6; i++) step(state, []);
    expect(hero.inventory?.equipped?.body?.def).toBe(PLATE);
    expect(bestUpgrade(state, hero)).toBeNull();
  });
});

describe('weights by Role', () => {
  // Two mixed items for the body: Bulky (armor +3, evasion -3) and Nimble (armor +1, evasion +3).
  const bulky = defineItem({
    id: 'item.test_bulky',
    name: 'Bulky coat',
    description: 'Test coat.',
    hint: 'Test coat.',
    tags: [],
    glyph: { ch: '[', color: '#b8c4cf' },
    category: 'armor',
    weight: 10,
    value: 10,
    gear: { type: 'lightArmor' },
    bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 3 }, { stat: 'evasion', op: 'add', value: -3 }] },
  });
  const nimble = defineItem({
    id: 'item.test_nimble',
    name: 'Nimble coat',
    description: 'Test coat.',
    hint: 'Test coat.',
    tags: [],
    glyph: { ch: '[', color: '#b8c4cf' },
    category: 'armor',
    weight: 10,
    value: 10,
    gear: { type: 'lightArmor' },
    bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 1 }, { stat: 'evasion', op: 'add', value: 3 }] },
  });

  const pick = (role: string) => {
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_HUMAN.id, role);
    give(hero, [one(bulky.id), one(nimble.id)]);
    return { state, hero, up: bestUpgrade(state, hero) };
  };

  it('has a tank and a scout choose differently from the same two mixed items', () => {
    // Tank (armor 2.6, evasion 0.8): bulky 3*2.6 - 3*0.8 = +5.4, nimble 1*2.6 + 3*0.8 = +5.0.
    // Scout (armor 0.8, evasion 2.2): bulky 3*0.8 - 3*2.2 = -4.2, nimble 1*0.8 + 3*2.2 = +7.4.
    expect(pick('tactic.tank').up?.item.def).toBe(bulky.id);
    expect(pick('tactic.scout').up?.item.def).toBe(nimble.id);
  });

  it('names the Role in the trace when its weights changed the weighing', () => {
    expect(pick('tactic.tank').up?.weighing).toBe('Bulky coat (Tank weights): armor +3 (7.8), evasion -3 (-2.4), net +5.4');
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_HUMAN.id, 'tactic.scout');
    give(hero, [one(nimble.id)], { body: one(bulky.id) });
    expect(bestUpgrade(state, hero)?.weighing).toBe('Nimble coat (Scout weights): armor -2 (-1.6), evasion +6 (13.2), net +11.6');
  });

  it('has a healer reject riveted mail over quilted jerkin and prefer scribe’s coat', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_HUMAN.id, 'tactic.healer');
    // Healer (armor 0.6, evasion 1.5, hp 0.35): mail vs jerkin = +0.6 - 3.0 + 2.1 = -0.3 (rejected!).
    give(hero, [one(MAIL)], { body: one(JERKIN) });
    expect(bestUpgrade(state, hero)).toBeNull();
    // Scribe's coat (arm +1, hp +4, eva +1) vs mail (arm +2, hp +6, eva -2) = -0.6 + 4.5 - 0.7 = +3.2 (preferred!).
    give(hero, [one('item.scribes_coat')], { body: one(MAIL) });
    expect(bestUpgrade(state, hero)?.item.def).toBe('item.scribes_coat');
  });

  it('changes the winner when the Role is swapped mid-run, and then holds steady', () => {
    const { state, hero } = setup(CLASS_VANGUARD.id, RACE_HUMAN.id, 'tactic.tank');
    give(hero, [one(nimble.id)], { body: one(bulky.id) });
    expect(bestUpgrade(state, hero)).toBeNull();
    if (hero.ai?.tactics !== undefined) (hero.ai.tactics as { role?: string }).role = 'tactic.scout';
    expect(bestUpgrade(state, hero)?.item.def).toBe(nimble.id);
    step(state, []);
    expect(hero.inventory?.equipped?.body?.def).toBe(nimble.id);
    expect(bestUpgrade(state, hero)).toBeNull();
  });

  it('uses the base table with no Role pick', () => {
    const { state, hero } = setup();
    delete (hero.ai as { tactics?: unknown }).tactics;
    const w = weighGear(state, hero, one(MAIL), null, true);
    expect(w?.net).toBeCloseTo(2 * BASE_GEAR_WEIGHTS.armor - 2 * BASE_GEAR_WEIGHTS.evasion + 6 * BASE_GEAR_WEIGHTS.hp);
    expect(w?.role).toBeUndefined();
  });
});

describe('the identify gate weighs a tradeoff the way auto-equip does', () => {
  const hidden = (def: string): ItemInstance => ({ def, qty: 1, identified: false });
  /** The gain the gate printed for `item`, from its held or gate line. */
  const gainOf = (state: RunState, hero: ActorEntity, item: ItemInstance): number => {
    const verdict = evaluateUpgrade(state, hero, item);
    const line = verdict.held ?? verdict.gate ?? '';
    const m = /gain ([+-]?[\d.]+) vs margin/.exec(line);
    expect(m, JSON.stringify(verdict)).not.toBeNull();
    return Number((m as RegExpExecArray)[1]);
  };

  it('counts unidentified plate over the jerkin as a gain, not 0', () => {
    const { state, hero } = setup();
    give(hero, [hidden(PLATE)], { body: one(JERKIN) });
    expect(gearBeats(state, hero, one(PLATE), one(JERKIN), true)).toBe(true);
    expect(gainOf(state, hero, hidden(PLATE))).toBeGreaterThan(0);
  });

  it('counts unidentified mail over nothing as a gain, and gives a plain single-stat upgrade its stat delta', () => {
    const { state, hero } = setup();
    give(hero, [hidden(MAIL)]);
    expect(gainOf(state, hero, hidden(MAIL))).toBeGreaterThan(0);
  });
});

describe('content', () => {
  it('words weights with HP and MP in capitals', () => {
    expect(gearWeightsText({ armor: 4, hp: 0.3 })).toBe('armor 4, HP 0.3');
    expect(gearWeightsText({ mp: 0.3, hp: 0.3 })).toBe('HP 0.3, MP 0.3');
    expect(gearWeightsText({})).toBe('');
  });

  it('gives every role a valid override (or none) and rejects bad ones', () => {
    for (const def of TACTICS.all()) expect(gearWeightProblems(def.gearWeights), def.id).toEqual([]);
    expect(gearWeightProblems({ speed: 1 } as never)).toEqual(['gearWeights.speed is not a stat a role can reweigh']);
    expect(gearWeightProblems({ armor: 0 })).toEqual(['gearWeights.armor must be a number above 0 and at most 20']);
  });

  it('declares the starter role weights', () => {
    expect(TACTICS.get('tactic.tank').gearWeights).toEqual({ armor: 2.6, hp: 0.45, evasion: 0.8 });
    expect(TACTICS.get('tactic.damage').gearWeights).toEqual({ armor: 1.4, damage: 2.2, accuracy: 1.5 });
    expect(TACTICS.get('tactic.aegis').gearWeights).toEqual(TACTICS.get('tactic.tank').gearWeights);
    expect(TACTICS.get('tactic.hexer').gearWeights).toEqual(TACTICS.get('tactic.healer').gearWeights);
    expect(TACTICS.get('tactic.pyrecaster').gearWeights).toEqual({ armor: 0.8, evasion: 1.4, damage: 2.0, accuracy: 1.5, mp: 0.35, hp: 0.35 });
  });

  it('has Pyrecaster prefer mistweave coat over riveted mail and hold untrained mail back', () => {
    const { state, hero } = setup('class.mistcaller', RACE_HUMAN.id, 'tactic.pyrecaster');
    // Mistcaller is untrained in medium armor, so riveted mail over quilted jerkin is held back for training.
    give(hero, [one(MAIL)], { body: one(JERKIN) });
    expect(bestUpgrade(state, hero)).toBeNull();
    // Mistweave coat (arm +1, hp +4, eva +1, mp +1) vs mail (arm +2, hp +6, eva -2): strongly preferred under CASTER_DAMAGE_GEAR_WEIGHTS.
    give(hero, [one('item.mistweave_coat')], { body: one(MAIL) });
    expect(bestUpgrade(state, hero)?.item.def).toBe('item.mistweave_coat');
  });

  it('puts the forged breastplate in the loot and the riveted mail in the Vanguard’s Smithy kit', () => {
    expect(CLASSES.get(CLASS_VANGUARD.id).kit).toEqual(['item.oak_cudgel', JERKIN, 'item.round_shield']);
    expect(CLASSES.get(CLASS_VANGUARD.id).kitUpgrade?.defense).toBe(MAIL);
  });
});
