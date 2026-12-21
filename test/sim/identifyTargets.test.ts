/**
 * Which item a Scroll of Identify is read on (ETH-155): gear worn or wearable first (by
 * `hiddenGearMargin`), then consumables of unknown type, then of known type, then gear nobody
 * here can wear, and never another Identify stack. Gear first (a habit) reads on gear only. The
 * choice is made from what the party knows only (docs/ARCHITECTURE.md section 11.6).
 */
import { describe, expect, it } from 'vitest';
import {
  CLASS_VANGUARD,
  defineClass,
  ENCHANT_KEEN,
  GEAR_FAMILIES,
  HABIT_GEAR_FIRST,
  ITEM_SCROLL_OF_IDENTIFY,
  ITEMS,
  TACTICS,
} from '../../src/content';
import {
  checkInvariants,
  chooseRule,
  createRun,
  getEntity,
  hiddenGearMargin,
  identifyCandidates,
  STASH_SHARE,
  stashItems,
  step,
  waitDecide,
  clampVitals,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, ItemInstance, RunState, SimEvent } from '../../src/sim';

defineClass({ ...CLASS_VANGUARD, id: 'class.id_trained', name: 'Trained', proficiencies: [...GEAR_FAMILIES], tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] } });
defineClass({ ...CLASS_VANGUARD, id: 'class.id_untrained', name: 'Untrained', proficiencies: [], tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] } });
defineClass({ ...CLASS_VANGUARD, id: 'class.id_sword_only', name: 'SwordOnly', proficiencies: ['blade'], tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] } });
defineClass({ ...CLASS_VANGUARD, id: 'class.id_axe_only', name: 'AxeOnly', proficiencies: ['axe'], tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] } });

const SCROLL = ITEM_SCROLL_OF_IDENTIFY.id;
const SWORD = 'item.arming_sword';
const HATCHET = 'item.iron_hatchet';
const JERKIN = 'item.quilted_jerkin';
const CAP = 'item.iron_cap';
const DRAUGHT = 'item.mending_draught';
const TONIC = 'item.quickstep_tonic';
const RENEWAL = 'item.scroll_of_renewal';
const ROOM = ['#########', '#@......#', '#.......#', '#########'];

function setup(classId = 'class.id_trained', habits: string[] = [], depth = 2): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [{ name: 'Brannoc', classId, raceId: 'race.human', tactics: { habits } }], depth, floorTexts: [ROOM, ROOM], monsters: false }, 5);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  state.domains.items.identifiedTypes.push(SCROLL);
  return { state, hero };
}

const hidden = (def: string, qty = 1): ItemInstance => ({ def, qty, identified: false });
const choose = (state: RunState, hero: ActorEntity) => chooseRule({ state, actor: hero as AiActor });
const targets = (state: RunState, hero: ActorEntity) => identifyCandidates(state, hero).map((t) => `${t.item.def}:${t.reason}`);

describe('identify target order (ETH-155)', () => {
  it('ranks worn gear, then pack gear by margin, then unknown-type, then known-type consumables', () => {
    const { state, hero } = setup();
    state.domains.items.identifiedTypes.push(TONIC);
    hero.inventory = {
      items: [hidden(TONIC, 2), hidden(DRAUGHT), hidden(JERKIN), hidden(SWORD)],
      equipped: { head: hidden(CAP) },
    };
    clampVitals(state, hero);
    const list = targets(state, hero);
    expect(list[0]).toBe(`${CAP}:worn`);
    expect(list.slice(1, 3).sort()).toEqual([`${JERKIN}:wearable`, `${SWORD}:wearable`].sort());
    expect(list.slice(3)).toEqual([`${DRAUGHT}:unknownType`, `${TONIC}:knownType`]);
  });

  it('orders pack gear by hidden margin, highest first', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [hidden(JERKIN), hidden(SWORD)] };
    clampVitals(state, hero);
    const depth = state.dungeon.nodes[hero.floor]?.depth ?? 1;
    const first = identifyCandidates(state, hero)[0]?.item.def as string;
    const margins = new Map([JERKIN, SWORD].map((id) => [id, hiddenGearMargin(ITEMS.get(id), depth).margin]));
    const best = [...margins.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    expect(first).toBe(best);
  });

  it('never targets another Identify stack while any other target exists, and the action does not read for it alone', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [{ def: SCROLL, qty: 1 }, hidden(SCROLL, 3)] };
    clampVitals(state, hero);
    expect(targets(state, hero)).toEqual([]);
    expect(identifyCandidates(state, hero, { includeIdentifyStacks: true }).map((t) => t.reason)).toEqual(['identifyStack']);
    expect(choose(state, hero)?.action).not.toBe('act.use_identify');
    hero.inventory = { items: [{ def: SCROLL, qty: 1 }, hidden(SCROLL, 3), hidden(DRAUGHT)] };
    clampVitals(state, hero);
    expect(targets(state, hero)).toEqual([`${DRAUGHT}:unknownType`]);
    expect(choose(state, hero)?.action).toBe('act.use_identify');
  });

  it('ranks gear the actor cannot wear after consumables', () => {
    const { state, hero } = setup('class.id_untrained');
    hero.inventory = { items: [hidden(SWORD), hidden(DRAUGHT)] };
    clampVitals(state, hero);
    const list = targets(state, hero);
    expect(list).toEqual([`${DRAUGHT}:unknownType`, `${SWORD}:unwearable`]);
  });

  it('names the target and why in the trace, and the effect hits that item', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [{ def: SCROLL, qty: 2 }, hidden(DRAUGHT), hidden(SWORD)] };
    clampVitals(state, hero);
    const choice = choose(state, hero);
    expect(choice?.action).toBe('act.use_identify');
    expect(choice?.detail).toMatch(/reading a Scroll of identify on the Arming sword: it may be worth wearing$/);
    const events = step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'use', index: 0 } }], { decide: waitDecide });
    const named = events.filter((e): e is Extract<SimEvent, { type: 'itemIdentified' }> => e.type === 'itemIdentified');
    expect(named.map((e) => e.item)).toContain(SWORD);
    expect(hero.inventory?.items.find((i) => i.def === DRAUGHT)?.identified).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('chooses the same whatever an unidentified item hides', () => {
    const variants: ItemInstance[] = [
      { def: SWORD, qty: 1, identified: false },
      { def: SWORD, qty: 1, identified: false, enchant: 2, blessing: 'blessed' },
      { def: SWORD, qty: 1, identified: false, enchant: -2, blessing: 'cursed' },
    ];
    const potions: ItemInstance[] = [
      { def: DRAUGHT, qty: 3, identified: false },
      { def: DRAUGHT, qty: 3, identified: false, blessing: 'cursed' },
      { def: DRAUGHT, qty: 3, identified: false, mix: { plain: 1, blessed: 1, cursed: 1 } },
    ];
    const verdicts: string[] = [];
    for (const [i, sword] of variants.entries()) {
      const { state, hero } = setup();
      hero.inventory = { items: [{ def: SCROLL, qty: 1 }, potions[i] as ItemInstance, sword, hidden(JERKIN)] };
      clampVitals(state, hero);
      verdicts.push(`${targets(state, hero).join(',')}|${choose(state, hero)?.detail}`);
    }
    for (const v of verdicts) expect(v).toEqual(verdicts[0]);
  });
});

describe('Gear first (ETH-155)', () => {
  it('is a habit that the Library grants', () => {
    expect(TACTICS.get(HABIT_GEAR_FIRST.id).axis).toBe('habit');
    expect(TACTICS.get(HABIT_GEAR_FIRST.id).params?.identifyGearOnly).toBe(1);
  });

  it('reads on gear before anything else, and says which habit', () => {
    const { state, hero } = setup('class.id_trained', [HABIT_GEAR_FIRST.id]);
    hero.inventory = { items: [{ def: SCROLL, qty: 1 }, hidden(DRAUGHT), hidden(SWORD)] };
    clampVitals(state, hero);
    const choice = choose(state, hero);
    expect(choice?.action).toBe('act.use_identify');
    expect(choice?.detail).toContain('(Gear first)');
    expect(choice?.detail).toContain('worth wearing');
  });

  it('keeps the scrolls when only consumables are unidentified, where the baseline would read', () => {
    const habitual = setup('class.id_trained', [HABIT_GEAR_FIRST.id]);
    habitual.hero.inventory = { items: [{ def: SCROLL, qty: 1 }, hidden(DRAUGHT, 2)] };
    const kept = choose(habitual.state, habitual.hero);
    expect(kept?.action).not.toBe('act.use_identify');
    expect(kept?.skipped?.join(' ')).toContain('Gear first: nothing unidentified to wear, keeping the scrolls');
    const plain = setup();
    plain.hero.inventory = { items: [{ def: SCROLL, qty: 1 }, hidden(DRAUGHT, 2)] };
    expect(choose(plain.state, plain.hero)?.action).toBe('act.use_identify');
  });

  it('says nothing about the scrolls when there is nothing to identify at all', () => {
    const { state, hero } = setup('class.id_trained', [HABIT_GEAR_FIRST.id]);
    hero.inventory = { items: [{ def: SCROLL, qty: 1 }] };
    clampVitals(state, hero);
    expect(choose(state, hero)?.skipped?.join(' ') ?? '').not.toContain('Gear first');
  });

  it('still names the consumables on a blessed (read-everything) scroll', () => {
    const { state, hero } = setup('class.id_trained', [HABIT_GEAR_FIRST.id]);
    hero.inventory = { items: [{ def: SCROLL, qty: 1, blessing: 'blessed' }, hidden(DRAUGHT), hidden(SWORD)] };
    clampVitals(state, hero);
    step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'use', index: 0 } }], { decide: waitDecide });
    expect(hero.inventory?.items.find((i) => i.def === DRAUGHT)?.identified).not.toBe(false);
    expect(hero.inventory?.items.find((i) => i.def === SWORD)?.identified).not.toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('without the habit the order is the baseline order', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [{ def: SCROLL, qty: 1 }, hidden(RENEWAL), hidden(SWORD)] };
    clampVitals(state, hero);
    expect(targets(state, hero)[0]).toBe(`${SWORD}:wearable`);
  });
});

describe('party stash gear targeting (ETH-275)', () => {
  function stashSetup(
    party: { name: string; classId: string; raceId: string; tactics?: { habits?: string[] } }[] = [
      { name: 'Brannoc', classId: 'class.id_trained', raceId: 'race.human' },
    ],
    stash: number | null = STASH_SHARE,
    depth = 2,
  ) {
    const state = createRun({ party, depth, floorTexts: [ROOM, ROOM], monsters: false, ...(stash === null ? {} : { stash }) }, 5);
    const members = state.party.map((id) => getEntity(state, id) as ActorEntity);
    state.domains.items.identifiedTypes.push(SCROLL);
    return { state, hero: members[0] as ActorEntity, members };
  }

  it('ignores the stash when Quartermaster’s Cache is unowned', () => {
    const { state, hero } = stashSetup([{ name: 'Brannoc', classId: 'class.id_trained', raceId: 'race.human' }], null);
    state.domains.items.stash = [hidden(SWORD)];
    hero.inventory = { items: [{ def: SCROLL, qty: 1 }] };
    clampVitals(state, hero);
    expect(targets(state, hero)).toEqual([]);
    expect(choose(state, hero)?.action).not.toBe('act.use_identify');
  });

  it('ranks own worn/pack items before stash gear, skips stash potions, and orders stash gear by wearable/margin/actor-fit', () => {
    const { state, hero } = stashSetup([
      { name: 'Brannoc', classId: 'class.id_sword_only', raceId: 'race.human' },
      { name: 'Mira', classId: 'class.id_axe_only', raceId: 'race.human' },
    ]);
    state.domains.items.identifiedTypes.push(TONIC);
    hero.inventory = { items: [{ def: SCROLL, qty: 1 }, hidden(SCROLL, 2), hidden(DRAUGHT), hidden(TONIC), hidden(JERKIN)] };
    clampVitals(state, hero);
    // Stash holds: potion (never targeted), unwearable armor (JERKIN), ally-only HATCHET (first), actor-wearable SWORD (second, equal margin).
    expect(hiddenGearMargin(ITEMS.get(HATCHET), 2).margin).toBe(hiddenGearMargin(ITEMS.get(SWORD), 2).margin);
    state.domains.items.stash = [hidden(DRAUGHT), hidden(JERKIN), hidden(HATCHET), hidden(SWORD)];
    expect(targets(state, hero)).toEqual([
      `${DRAUGHT}:unknownType`,
      `${TONIC}:knownType`,
      `${JERKIN}:unwearable`,
      `${SWORD}:stashWearable`,
      `${HATCHET}:stashWearable`,
      `${JERKIN}:stashUnwearable`,
    ]);
    // Another Identify stack remains strictly last (after stash items) when explicitly requested.
    const withStacks = identifyCandidates(state, hero, { includeIdentifyStacks: true }).map((t) => `${t.item.def}:${t.reason}`);
    expect(withStacks.at(-1)).toBe(`${SCROLL}:identifyStack`);
  });

  it('with Gear first habit, targets stashWearable ahead of pack consumables and skips stashUnwearable', () => {
    const { state, hero } = stashSetup([
      { name: 'Brannoc', classId: 'class.id_sword_only', raceId: 'race.human', tactics: { habits: [HABIT_GEAR_FIRST.id] } },
    ]);
    hero.inventory = { items: [{ def: SCROLL, qty: 1 }, hidden(DRAUGHT)] };
    clampVitals(state, hero);
    state.domains.items.stash = [hidden(SWORD), hidden(JERKIN)];

    const choice = choose(state, hero);
    expect(choice?.action).toBe('act.use_identify');
    expect(choice?.rule.option).toBe(HABIT_GEAR_FIRST.id);
    expect(choice?.detail).toContain('in the party stash and may be worth wearing');
    expect(choice?.detail).toContain('(Gear first)');

    // When only pack consumables and stashUnwearable remain, Gear first keeps the scroll.
    state.domains.items.stash = [hidden(JERKIN)];
    const kept = choose(state, hero);
    expect(kept?.action).not.toBe('act.use_identify');
    expect(kept?.skipped?.join(' ')).toContain('Gear first: nothing unidentified to wear, keeping the scrolls');
  });

  it('identifies stash gear in place for both normal and blessed Scrolls of Identify without moving items to pack', () => {
    const { state, hero } = stashSetup();
    hero.inventory = { items: [{ def: SCROLL, qty: 1 }] };
    clampVitals(state, hero);
    state.domains.items.stash = [hidden(SWORD)];
    const choice = choose(state, hero);
    expect(choice?.detail).toMatch(/reading a Scroll of identify on the Arming sword: it sits in the party stash and may be worth wearing$/);

    const events = step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'use', index: 0 } }], { decide: waitDecide });
    const identified = events.filter((e): e is Extract<SimEvent, { type: 'itemIdentified' }> => e.type === 'itemIdentified');
    expect(identified.map((e) => e.item)).toEqual([SWORD]);
    expect(stashItems(state)[0]?.identified).toBeUndefined();
    expect(hero.inventory.items).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);

    // Blessed Scroll of Identify names both pack and stash gear cleanly.
    const blessed = stashSetup();
    blessed.hero.inventory = { items: [{ def: SCROLL, qty: 1, blessing: 'blessed' }, hidden(DRAUGHT)] };
    clampVitals(blessed.state, blessed.hero);
    blessed.state.domains.items.stash = [hidden(SWORD), hidden(CAP)];
    const bEvents = step(blessed.state, [{ type: 'playerAction', actor: blessed.hero.id, action: { id: 'use', index: 0 } }], { decide: waitDecide });
    const bIds = bEvents.filter((e): e is Extract<SimEvent, { type: 'itemIdentified' }> => e.type === 'itemIdentified').map((e) => e.item);
    expect(bIds).toEqual([DRAUGHT, SWORD, CAP]);
    expect(stashItems(blessed.state).every((i) => i.identified === undefined)).toBe(true);
    expect(checkInvariants(blessed.state)).toEqual([]);
  });

  it('chooses identical stash identify targets whatever hidden properties the stash items carry (§11.6)', () => {
    const variants: ItemInstance[] = [
      { def: SWORD, qty: 1, identified: false },
      { def: SWORD, qty: 1, identified: false, enchant: 3, blessing: 'blessed' },
      { def: SWORD, qty: 1, identified: false, enchant: -2, blessing: 'cursed' },
      { def: SWORD, qty: 1, identified: false, enchantments: [{ id: ENCHANT_KEEN.id, level: 2 }] },
      { def: SWORD, qty: 1, identified: false, affixes: [{ id: 'affix.brutal', roll: 2 }] },
      { def: SWORD, qty: 1, identified: false, artifact: 'artifact.emberbrand' },
    ];
    const verdicts = variants.map((variant) => {
      const { state, hero } = stashSetup();
      hero.inventory = { items: [{ def: SCROLL, qty: 1 }] };
      clampVitals(state, hero);
      state.domains.items.stash = [structuredClone(variant), hidden(JERKIN)];
      return `${targets(state, hero).join(',')}|${choose(state, hero)?.detail}`;
    });
    for (const v of verdicts) expect(v).toEqual(verdicts[0]);
  });
});
