/**
 * The Wits identify roll on gear an encounter puts straight in a pack (ETH-385): the Treasure Vault's chest
 * (`loot`), a granted item (`item` to the pack), and the items it leaves on the ground, which still roll only
 * when picked up. The `test_identify_*` encounters exist only in this file.
 */
import { describe, expect, it } from 'vitest';
import { defineEncounter, ENCOUNTERS, FEATURE_FOUNTAIN, ITEMS } from '../../src/content';
import type { EncounterDef } from '../../src/content';
import { checkInvariants, createRun, getEntity, performAction, statValue, step, validateAction } from '../../src/sim';
import type { ActionRequest, ActorEntity, EntityId, RunState, SimEvent } from '../../src/sim';
import { storedLoot } from '../../src/sim/floors/encounterLoot';
import type { EncounterPart } from '../../src/sim/floors/encounters';
import type { ItemInstance } from '../../src/sim/items/instance';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { besideChest, chestOf, member, onlyVault, vaultRun } from './treasureVaultSetup';

onlyVault();

const HATCHET = 'item.iron_hatchet';
const DRAUGHT = 'item.mending_draught';
const ROOM = ['##########', '#@.......#', '#........#', '##########'];
/** Wits 40 puts the chance at its cap and 1 leaves it at a few percent; either way the roll draws. */
const KEEN = 40;
const DULL = 1;

function single(key: string, outcome: NonNullable<EncounterDef['outcome']>): EncounterDef {
  const id = `encounter.test_identify_${key}`;
  if (ENCOUNTERS.has(id)) return ENCOUNTERS.get(id);
  return defineEncounter({
    id,
    name: 'Chest',
    description: 'A test encounter that only these tests can find.',
    tags: [],
    feature: FEATURE_FOUNTAIN.id,
    verb: { base: 'open', present: 'opens', gerund: 'opening' },
    reach: 'on',
    uses: 'unlimited',
    outcome,
    ai: { desire: 0 },
  });
}

function setup(def: EncounterDef, wits: number): { state: RunState; hero: ActorEntity } {
  const party = [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }];
  const state = createRun({ party, floorText: ROOM, depth: 1, placedEncounters: [{ encounter: def.id, depth: 1, pos: { x: 1, y: 1 } }] }, 7);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  stock(hero);
  setWits(hero, wits);
  return { state, hero };
}

/** Replaces what is in the pack, leaving the worn kit on. */
function stock(actor: ActorEntity, ...items: ItemInstance[]): void {
  actor.inventory = { ...actor.inventory, items };
}

function setWits(actor: ActorEntity, wits: number): void {
  if (actor.stats === undefined) throw new Error('no stats');
  actor.stats.attributes = { ...actor.stats.attributes, wits };
}

function act(state: RunState, actor: ActorEntity, request: ActionRequest): SimEvent[] {
  const events: SimEvent[] = [];
  expect(validateAction(state, actor, request)).toBeNull();
  performAction(state, actor, request, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
  return events;
}

const types = (events: SimEvent[]) => events.map((e) => e.type);
const pack = (actor: ActorEntity) => actor.inventory?.items ?? [];
const said = (events: SimEvent[]) => events.map((e) => describeEvent(e, () => 'Mira').text);
const lootRng = (state: RunState) => structuredClone(state.rng.loot);

/** Has possessed member 0, beside the chest with `wits`, open it. */
function openChest(wits: number) {
  const state = vaultRun();
  const { actor } = besideChest(state);
  setWits(actor, wits);
  const item = structuredClone(storedLoot(chestOf(state).feature as EncounterPart) as ItemInstance);
  const events = step(state, [{ type: 'possess', actor: actor.id }]);
  const before = lootRng(state);
  events.push(...step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'interact' } }]));
  for (let n = 0; n < 40 && (chestOf(state).feature as EncounterPart).usesLeft !== 0; n++) events.push(...step(state, []));
  const told = events.filter((e) => e.type === 'encounterGranted' || e.type === 'itemIdentified');
  return { state, actor: member(state, 0), item, told, before };
}

describe('the vault chest', () => {
  it('announces the masked item, then identifies it for the opener', () => {
    const { state, actor, item, told, before } = openChest(KEEN);
    expect(types(told)).toEqual(['encounterGranted', 'itemIdentified']);
    expect(told[0]).toMatchObject({ actor: actor.id, item: item.def, qty: 1 });
    expect(told[1]).toMatchObject({ actor: actor.id, item: item.def, method: 'wits' });
    const known: ItemInstance = { ...item };
    delete known.identified;
    expect(pack(actor)).toContainEqual(known);
    expect(state.rng.loot).not.toEqual(before);
    const [granted, identified] = said(told);
    const masked = (told[0] as Extract<SimEvent, { type: 'encounterGranted' }>).name as string;
    expect(granted).toContain(masked);
    expect(identified).toContain(`Mira identifies ${masked} as `);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('uses the item’s one roll when it fails', () => {
    const { state, actor, item, told, before } = openChest(DULL);
    expect(statValue(state, actor, 'identify')).toBeGreaterThan(0);
    expect(types(told)).toEqual(['encounterGranted']);
    expect(pack(actor)).toContainEqual({ ...item, identifyTried: true });
    expect(state.rng.loot).not.toEqual(before);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('an item granted to the pack', () => {
  const def = () => single('pack', { kind: 'item', item: HATCHET });

  it('rolls after it is announced', () => {
    const { state, hero } = setup(def(), KEEN);
    const events = act(state, hero, { id: 'interact' });
    expect(types(events)).toEqual(['encounterUsed', 'encounterGranted', 'itemIdentified']);
    expect(events[1]).toMatchObject({ item: HATCHET });
    expect(pack(hero)).toEqual([{ def: HATCHET, qty: 1 }]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is not rolled again after dropping and picking it up', () => {
    const { state, hero } = setup(def(), DULL);
    expect(types(act(state, hero, { id: 'interact' }))).toEqual(['encounterUsed', 'encounterGranted']);
    expect(pack(hero)[0]).toMatchObject({ identified: false, identifyTried: true });

    setWits(hero, KEEN);
    const before = lootRng(state);
    act(state, hero, { id: 'drop', index: 0 });
    expect(types(act(state, hero, { id: 'pickup' }))).not.toContain('itemIdentified');
    expect(pack(hero)[0]?.identified).toBe(false);
    expect(state.rng.loot).toEqual(before);
  });

  it('joins a stack of the same potion once identified', () => {
    const { state, hero } = setup(single('potion', { kind: 'item', item: DRAUGHT }), KEEN);
    stock(hero, { def: DRAUGHT, qty: 1 });
    expect(ITEMS.get(DRAUGHT).category).toBe('potion');
    expect(types(act(state, hero, { id: 'interact' }))).toContain('itemIdentified');
    expect(pack(hero)).toEqual([expect.objectContaining({ def: DRAUGHT, qty: 2 })]);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('an item left on the ground', () => {
  it.each(['floor', 'beside'] as const)('is not rolled by the encounter (%s)', (to) => {
    const { state, hero } = setup(single(to, { kind: 'item', item: HATCHET, to }), KEEN);
    const before = lootRng(state);
    expect(types(act(state, hero, { id: 'interact' }))).toEqual(['encounterUsed', 'encounterGranted']);
    const left = Object.values(state.entities).find((e) => e.item?.def === HATCHET);
    expect(left?.item).toMatchObject({ identified: false });
    expect(left?.item?.identifyTried).toBeUndefined();
    expect(state.rng.loot).toEqual(before);
  });

  it('is rolled when picked up', () => {
    const { state, hero } = setup(single('floor', { kind: 'item', item: HATCHET, to: 'floor' }), KEEN);
    act(state, hero, { id: 'interact' });
    expect(types(act(state, hero, { id: 'pickup' }))).toEqual(['pickedUp', 'itemIdentified']);
    expect(pack(hero)).toEqual([{ def: HATCHET, qty: 1 }]);
  });
});
