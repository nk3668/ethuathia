/** The Treasure Vault's chest (ETH-304): what it holds, how it is handed over, and what stays secret until then. */
import { describe, expect, it } from 'vitest';
import {
  AFFIXES,
  ARTIFACTS,
  baseEnchantmentFor,
  BONUS_SECTIONS,
  DUNGEON_OLD_DELVE,
  DUNGEON_UNDERFOLD,
  ENCOUNTER_KIND,
  ENCOUNTERS,
  isWeaponOrArmor,
  ITEMS,
  specialEnchantmentsFor,
} from '../../src/content';
import { DIRS_8 } from '../../src/core';
import { checkInvariants, deserialize, floorIdAt, isOverloaded, joinSection, moveEntity, perceiveParty, runOver, serialize, snapshot, stateHash, step, Terrain } from '../../src/sim';
import type { Command, RunState, SimEvent } from '../../src/sim';
import { makeArtifact } from '../../src/sim/items/artifact';
import { exclusiveDropFloor } from '../../src/sim/items/exclusive';
import type { ItemInstance } from '../../src/sim/items/instance';
import { addToInventory } from '../../src/sim/items/inventory';
import { storedLoot } from '../../src/sim/floors/encounterLoot';
import type { EncounterPart } from '../../src/sim/floors/encounters';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { noIdentify } from '../setup/noIdentify';
import {
  besideChest,
  buildDraft,
  CHEST,
  chestFeature,
  chestOf,
  config,
  D1,
  floorOf,
  member,
  onlyVault,
  sectionOf,
  SIDES,
  VAULT,
  vaultRun,
} from './treasureVaultSetup';

onlyVault();

type Draft = ReturnType<typeof buildDraft>;
const part = (draft: Draft) => chestFeature(draft).feature as EncounterPart;
const loot = (draft: Draft) => storedLoot(part(draft)) as ItemInstance;
const chestPart = (state: RunState) => chestOf(state).feature as EncounterPart;
const packOf = (state: RunState, i = 0) => member(state, i).inventory?.items ?? [];
const ofType = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

/** Has possessed member `i`, standing beside the chest, use it. */
function open(state: RunState, i = 0): SimEvent[] {
  const actor = member(state, i);
  const events = step(state, [{ type: 'possess', actor: actor.id }]);
  events.push(...step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'interact' } }]));
  for (let n = 0; n < 40 && chestPart(state).usesLeft !== 0; n++) events.push(...step(state, []));
  return events;
}

describe('what the chest holds', () => {
  it('is one unidentified, uncursed weapon or armor of the tier above plain loot', () => {
    let enchanted = 0;
    let specials = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const depth = 1 + (seed % 23);
      const item = loot(buildDraft({ seed, depth }));
      const def = ITEMS.get(item.def);
      expect(['weapon', 'armor']).toContain(def.category);
      expect([item.qty, item.identified, item.blessing === 'cursed']).toEqual([1, false, false]);
      // One floor deeper than the vault's own.
      expect(def.loot?.minDepth ?? 1).toBeLessThanOrEqual(depth + 1);
      if (item.artifact !== undefined) continue;
      const base = baseEnchantmentFor(def);
      if (base !== undefined) {
        expect(item.enchant ?? 0).toBeGreaterThanOrEqual(Math.min(2, base.maxLevel));
        enchanted++;
      }
      expect(item.affixes?.length ?? 0, `${item.def} at ${depth}`).toBeLessThanOrEqual(2);
      expect((item.affixes?.length ?? 0) > 0 || (item.enchant ?? 0) > 0, `${item.def} at ${depth} is magical`).toBe(true);
      for (const a of item.affixes ?? []) expect(AFFIXES.has(a.id)).toBe(true);
      if (depth + 1 >= 5 && specialEnchantmentsFor(def, depth + 1).length > 0) {
        expect(item.enchantments?.length, `${item.def} at ${depth}`).toBe(1);
        specials++;
      }
    }
    expect(enchanted).toBeGreaterThan(50);
    expect(specials).toBeGreaterThan(20);
  });

  it('holds only its own dungeon’s exclusive, only on that item’s drop floor, and never a claimed one', () => {
    const exclusives = ARTIFACTS.all().filter((a) => a.dungeon !== undefined);
    for (const dungeon of [DUNGEON_OLD_DELVE.id, DUNGEON_UNDERFOLD.id]) {
      let found = 0;
      let chances = 0;
      const own = exclusives.filter((a) => a.dungeon === dungeon);
      const gear = own.filter((a) => a.curseBargain === undefined && ['weapon', 'armor'].includes(ITEMS.get(a.base).category));
      for (const def of gear) {
        for (let seed = 1; seed <= 60; seed++) {
          const depth = exclusiveDropFloor(seed, def, [6, 12, 18]);
          // With legendaries on, so that every one of the dungeon's gear exclusives can roll (ETH-461).
          const item = loot(buildDraft({ seed, depth, dungeon, legendaries: true }));
          const got = item.artifact === undefined ? undefined : ARTIFACTS.get(item.artifact);
          expect(got?.curseBargain).toBeUndefined();
          // The rate is only that of one exclusive where no other shares the floor.
          if (gear.filter((a) => exclusiveDropFloor(seed, a, [6, 12, 18]) === depth).length === 1) {
            chances++;
            if (got?.id === def.id) found++;
          }
          if (got?.dungeon === undefined) continue;
          expect(got.dungeon).toBe(dungeon);
          expect(exclusiveDropFloor(seed, got, [6, 12, 18])).toBe(depth);
          expect(loot(buildDraft({ seed, depth, dungeon, claimed: [got.id], legendaries: true })).artifact).not.toBe(got.id);
        }
      }
      expect(chances).toBeGreaterThan(0);
      // Half the time on a drop floor.
      expect(found / chances).toBeGreaterThan(0.3);
      expect(found / chances).toBeLessThan(0.7);
    }
  });

  it('can put an exclusive on the main floor or the alternate at its drop depth, each about as often, and nowhere else (ETH-297)', () => {
    const gear = ARTIFACTS.all().filter((a) => a.dungeon === DUNGEON_UNDERFOLD.id && isWeaponOrArmor(ITEMS.get(a.base)));
    const found = [0, 0];
    let chances = 0;
    let apart = 0;
    for (const def of gear) {
      for (let seed = 1; seed <= 60; seed++) {
        const depth = exclusiveDropFloor(seed, def, [6, 12, 18]);
        const floors = [floorIdAt(depth), `${floorIdAt(depth)}b`];
        for (const floorId of floors) {
          for (const away of [depth - 1, depth + 1]) {
            expect(loot(buildDraft({ seed, depth: away, floorId, legendaries: true })).artifact).not.toBe(def.id);
          }
        }
        // The rate is only that of one exclusive where no other shares the floor.
        if (gear.filter((a) => exclusiveDropFloor(seed, a, [6, 12, 18]) === depth).length !== 1) continue;
        chances++;
        const [main, alternate] = floors.map((floorId) => loot(buildDraft({ seed, depth, floorId, legendaries: true })).artifact === def.id);
        if (main === true) found[0] = (found[0] as number) + 1;
        if (alternate === true) found[1] = (found[1] as number) + 1;
        if (main !== alternate) apart++;
      }
    }
    expect(chances).toBeGreaterThan(50);
    for (const count of found) {
      expect(count / chances).toBeGreaterThan(0.3);
      expect(count / chances).toBeLessThan(0.7);
    }
    // Each floor rolls from a stream of its own.
    expect(apart / chances).toBeGreaterThan(0.25);
  });

  it('never repeats a named artifact already carried on the floor', () => {
    let tried = 0;
    for (let seed = 1; seed <= 300 && tried < 10; seed++) {
      const first = loot(buildDraft({ seed, depth: 8 })).artifact;
      if (first === undefined) continue;
      tried++;
      expect(loot(buildDraft({ seed, depth: 8, claimed: [first] })).artifact).not.toBe(first);
    }
    expect(tried).toBeGreaterThan(0);
  });

  it('counts Prospector’s Eye', () => {
    const risk = { specialBonus: 1, enchantBonus: 1 } as unknown as Draft['risk'];
    let seen = 0;
    for (let seed = 1; seed <= 60; seed++) {
      // Below floor 5 the tier gives no special of its own, so one comes only from the loot roll.
      const item = loot(buildDraft({ seed, depth: 3, risk }));
      if (item.artifact !== undefined || specialEnchantmentsFor(ITEMS.get(item.def), 4).length === 0) continue;
      expect(item.enchantments?.length).toBe(1);
      seen++;
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('opening the chest', () => {
  it('puts the item in the opener’s pack and pays 6 Fragments, once', () => {
    for (const side of SIDES) {
      const state = vaultRun(config(), side);
      const { actor } = besideChest(state);
      noIdentify(state, actor);
      const item = structuredClone(storedLoot(chestPart(state)) as ItemInstance);
      const events = open(state);
      expect(packOf(state)).toContainEqual({ ...item, identifyTried: true });
      expect(ofType(events, 'encounterGranted')).toEqual([expect.objectContaining({ actor: actor.id, item: item.def, qty: 1 })]);
      expect(ofType(events, 'fragmentsAwarded')).toEqual([expect.objectContaining({ amount: 6, source: CHEST })]);
      expect(ofType(events, 'encounterSpent')).toHaveLength(1);
      expect([chestPart(state).usesLeft, storedLoot(chestPart(state))]).toEqual([0, undefined]);
      expect(checkInvariants(state)).toEqual([]);

      const again = step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'interact' } }]);
      for (let n = 0; n < 10; n++) again.push(...step(state, []));
      expect(ofType(again, 'encounterGranted')).toEqual([]);
      expect(ofType(again, 'fragmentsAwarded')).toEqual([]);
    }
  });

  it('still gives the item to an overloaded opener', () => {
    const state = vaultRun();
    noIdentify(state, besideChest(state).actor);
    const heavy = ITEMS.all().reduce((a, b) => (b.weight > a.weight ? b : a));
    for (let i = 0; i < 60; i++) addToInventory(member(state, 0), { def: heavy.id, qty: 1 });
    expect(isOverloaded(state, member(state, 0))).toBe(true);
    const item = structuredClone(storedLoot(chestPart(state)) as ItemInstance);
    const events = open(state);
    expect(ofType(events, 'encounterGranted')).toHaveLength(1);
    expect(packOf(state)).toContainEqual({ ...item, identifyTried: true });
    expect(checkInvariants(state)).toEqual([]);
  });

  it('pays once when two possessed members try in the same step', () => {
    const state = vaultRun();
    const { actor, chest } = besideChest(state);
    const other = member(state, 1);
    moveEntity(state, other.id, D1, { x: chest.pos.x + 1, y: chest.pos.y });
    perceiveParty(state);
    const events = step(state, [
      { type: 'possess', actor: actor.id },
      { type: 'possess', actor: other.id },
    ]);
    events.push(
      ...step(state, [
        { type: 'playerAction', actor: actor.id, action: { id: 'interact' } },
        { type: 'playerAction', actor: other.id, action: { id: 'interact' } },
      ]),
    );
    for (let n = 0; n < 40; n++) events.push(...step(state, []));
    expect(ofType(events, 'encounterGranted')).toHaveLength(1);
    expect(ofType(events, 'fragmentsAwarded')).toHaveLength(1);
    // Both did try: the second was turned away.
    const winner = ofType(events, 'encounterUsed')[0]?.actor;
    expect(ofType(events, 'actionFailed').filter((e) => e.action === 'interact')).toEqual([expect.objectContaining({ actor: winner === actor.id ? other.id : actor.id })]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('gives nothing more when the party comes back to the floor', () => {
    const state = charted(vaultRun());
    const events: SimEvent[] = [];
    const until = (done: () => boolean) => {
      for (let i = 0; i < 6000 && !done() && !runOver(state); i++) events.push(...step(state, []));
      expect(done()).toBe(true);
    };
    const back = () => ofType(events, 'tookStairs').some((e) => e.dir === 'up' && e.to === D1);
    until(() => ofType(events, 'encounterUsed').some((e) => e.encounter === CHEST));
    // Down to the bottom floor, then up through this one on the way out.
    until(back);
    const actor = member(state, 0);
    events.push(...step(state, [{ type: 'possess', actor: actor.id }]));
    const chest = chestOf(state);
    moveEntity(state, actor.id, D1, { x: chest.pos.x - 1, y: chest.pos.y });
    perceiveParty(state);
    events.push(...step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'interact' } }]));
    for (let n = 0; n < 40; n++) events.push(...step(state, []));
    expect(ofType(events, 'actionFailed').some((e) => e.actor === actor.id && e.action === 'interact')).toBe(true);
    expect(ofType(events, 'encounterUsed').filter((e) => e.encounter === CHEST)).toHaveLength(1);
    expect(ofType(events, 'encounterGranted')).toHaveLength(1);
    expect(ofType(events, 'fragmentsAwarded').filter((e) => e.source === CHEST)).toHaveLength(1);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('gives the same item after a reload, sealed or joined, and nothing after one following the use', () => {
    const state = vaultRun();
    const stored = () => structuredClone(sectionOf(state).stored?.features);
    const sealed = stored();
    expect(deserialize(serialize(state)).floors[D1]?.section?.stored?.features).toEqual(sealed);

    besideChest(state);
    const loaded = deserialize(serialize(state));
    expect(open(loaded)).toEqual(open(state));
    expect(stateHash(loaded)).toBe(stateHash(state));

    const after = deserialize(serialize(state));
    expect(chestPart(after).usesLeft).toBe(0);
    const events = step(after, [{ type: 'playerAction', actor: member(after, 0).id, action: { id: 'interact' } }]);
    for (let n = 0; n < 10; n++) events.push(...step(after, []));
    expect(ofType(events, 'encounterGranted')).toEqual([]);
  });

  it('shows nothing of its item before it is opened, and only the masked name after', () => {
    const artifact = ARTIFACTS.all().find((a) => a.dungeon === DUNGEON_OLD_DELVE.id && ITEMS.has(a.base)) ?? ARTIFACTS.all()[0];
    if (artifact === undefined) throw new Error('no artifact');
    const state = vaultRun();
    const seen: SimEvent[] = [];
    const leaks = () => {
      const shown = `${JSON.stringify(snapshot(state))} ${JSON.stringify(seen)} ${seen.map((e) => describeEvent(e, () => 'Someone').text).join(' ')}`;
      return [artifact.id, artifact.name, '"loot"'].filter((secret) => shown.includes(secret));
    };
    joinSection(state, D1);
    chestPart(state).data = { loot: makeArtifact(artifact) };
    const chest = chestOf(state);
    moveEntity(state, member(state, 0).id, D1, { x: chest.pos.x - 1, y: chest.pos.y });
    perceiveParty(state);
    noIdentify(state, member(state, 0));
    seen.push(...step(state, [{ type: 'possess', actor: member(state, 0).id }]));
    expect(leaks()).toEqual([]);

    seen.push(...open(state));
    expect(packOf(state).some((i) => i.artifact === artifact.id && i.identified === false)).toBe(true);
    expect(leaks().filter((s) => s !== artifact.id)).toEqual([]);
    expect(ofType(seen, 'encounterGranted')[0]?.name).toBe(ITEMS.get(artifact.base).name);
  });

  it('has an invariant for a part that lacks a good item', () => {
    const state = vaultRun();
    joinSection(state, D1);
    for (const bad of [undefined, { loot: { def: 'item.nothing', qty: 1 } }, { loot: { ...(storedLoot(chestPart(state)) as ItemInstance), blessing: 'cursed' } }]) {
      const good = chestPart(state).data;
      if (bad === undefined) delete chestPart(state).data;
      else chestPart(state).data = bad;
      expect(checkInvariants(state).join('; ')).toContain('holds');
      chestPart(state).data = good as Record<string, unknown>;
    }
    expect(checkInvariants(state)).toEqual([]);
  });

  it('needs a single use of any def with a loot outcome', () => {
    const def = ENCOUNTERS.get(CHEST);
    expect(ENCOUNTER_KIND.schema.safeParse(def).success).toBe(true);
    expect(ENCOUNTER_KIND.schema.safeParse({ ...def, uses: 2 }).success).toBe(false);
    expect(ENCOUNTER_KIND.schema.safeParse({ ...def, outcome: { kind: 'loot', tier: 4 } }).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// The AI's visit

/** A run whose party remembers the gate and the whole floor before anyone has moved. */
function charted(state: RunState): RunState {
  const lead = member(state, 0);
  const home = { ...lead.pos };
  moveEntity(state, lead.id, D1, sectionOf(state).approach);
  perceiveParty(state);
  moveEntity(state, lead.id, D1, home);
  const memory = state.memory[D1] as RunState['memory'][string];
  const { width, height, cells } = floorOf(state).terrain;
  cells.forEach((cell, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    const near = DIRS_8.concat({ x: 0, y: 0 }).some((d) => x + d.x >= 0 && y + d.y >= 0 && x + d.x < width && y + d.y < height && cells[(y + d.y) * width + x + d.x] !== Terrain.Wall);
    if (near) memory.terrain.cells[i] = cell + 1;
  });
  for (const e of Object.values(state.entities)) {
    if (e.floor === D1 && e.feature !== undefined) memory.features[e.pos.y * width + e.pos.x] = { def: e.def, feature: structuredClone(e.feature) };
  }
  return state;
}

describe('a visit to the vault', () => {
  it.each(SIDES)('opens the gate and the strongroom door and uses the chest, on the %s', (side) => {
    for (const stance of ['tactic.steady', 'tactic.cautious']) {
      const state = charted(vaultRun(config({ stance }), side));
      const events: SimEvent[] = [];
      for (let i = 0; i < 3000 && !runOver(state) && ofType(events, 'floorEntered').length === 0; i++) {
        events.push(...step(state, [] as Command[]));
        if (i % 50 === 0) expect(checkInvariants(state)).toEqual([]);
      }
      expect(ofType(events, 'gateOpened'), stance).toHaveLength(1);
      expect(ofType(events, 'encounterUsed').filter((e) => e.encounter === CHEST), stance).toHaveLength(1);
      expect(ofType(events, 'floorEntered'), stance).toHaveLength(1);
    }
  });

  it('stores eight sentries and a three-member patrol on the smallest generated floor', () => {
    const def = BONUS_SECTIONS.get(VAULT);
    expect(def.reward).toBe(CHEST);
    expect(def.size.small).toEqual({ w: 40, h: 18 });
    const state = vaultRun(config({ extra: { monsters: true } }));
    const stored = sectionOf(state).stored?.spawns ?? [];
    expect(stored.filter((s) => s.monster?.homeRoom !== undefined)).toHaveLength(8);
    expect(stored.filter((s) => s.monster?.patrol !== undefined)).toHaveLength(3);
  });
});
