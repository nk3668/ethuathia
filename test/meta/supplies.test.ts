/**
 * Town supplies meta & Prepare tests (ETH-173): buying Calling salt in Guild Hall (gated on
 * Training Grounds), save-safe loading & clamping, packing on Prepare (single source of truth,
 * cap-to-0 when unused, Rematch), deducting on startRun, settling/returning/banking/overflow sale
 * on exit, wipe & fallen-carrier loss, log wording, and history records.
 */
import { describe, expect, it } from 'vitest';
import { ITEM_CALLING_SALT, TOWN_SUPPLIES } from '../../src/content';
import type { TownSupplyDef } from '../../src/content';
import {
  applyRunResult,
  buildRunConfig,
  buySupply,
  canBuySupply,
  checkProfile,
  checkRunConfig,
  completeRunChoices,
  decodeSave,
  deductSupplies,
  defaultRunChoices,
  effectivePackCount,
  encodeSave,
  masteryXpForLevel,
  newProfile,
  partyNeedsReagent,
  plannedPartyMembers,
  runRecord,
  setRecordTalents,
  SAVE_FORMAT,
  startRun,
  suppliesUnlocked,
  supplyRoomFor,
  supplyStock,
} from '../../src/meta';
import type { Profile } from '../../src/meta';
import {
  addToInventory,
  createRun,
  itemSale,
  newItem,
  newKitItem,
  runResult,
  settleRun,
  settleSupplies,
} from '../../src/sim';
import type { RunResult, SimEvent } from '../../src/sim';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { reportFromRecord, suppliesOf } from '../../src/ui/shell/runSummaryText';

const CALL_BACK_TALENTS = {
  'talent.lorekeeper_renew': 1,
  'talent.lorekeeper_gentle_hands': 3,
  'talent.lorekeeper_hale': 3,
  'talent.lorekeeper_sanctuary_ward': 1,
  'talent.lorekeeper_wide_circle': 2,
  'talent.lorekeeper_swift_mending': 3,
  'talent.lorekeeper_patient_healer': 2,
  'talent.lorekeeper_serene': 3,
  'talent.lorekeeper_triage': 1,
  'talent.lorekeeper_bulwark_of_faith': 3,
  'talent.lorekeeper_call_back': 1,
};

function profileWithTrophies(trophies: number): Profile {
  const p = newProfile();
  return { ...p, currencies: { ...p.currencies, trophies } };
}

function profileWithTraining(trophies: number): Profile {
  const p = profileWithTrophies(trophies);
  return { ...p, upgrades: { ...p.upgrades, owned: ['upgrade.training_grounds'] } };
}

function exitResult(
  outcome: 'victory' | 'retreat' | 'wipe',
  counts: { returned?: number; banked?: number; sold?: number; lost?: number },
): RunResult {
  const map = (n: number | undefined) => (n !== undefined && n > 0 ? { [ITEM_CALLING_SALT.id]: n } : {});
  const supplies = {
    returned: map(counts.returned),
    banked: map(counts.banked),
    sold: map(counts.sold),
    lost: map(counts.lost),
  };
  const nonEmpty =
    Object.keys(supplies.returned).length > 0 ||
    Object.keys(supplies.banked).length > 0 ||
    Object.keys(supplies.sold).length > 0 ||
    Object.keys(supplies.lost).length > 0;
  return {
    outcome,
    atRisk: {},
    lost: {},
    turns: 10,
    deepestDepth: 3,
    extras: {
      ...(nonEmpty ? { 'run.supplies': supplies } : {}),
    },
  };
}

describe('Guild Hall supplies & Prepare packing (ETH-173)', () => {
  it('gates Guild Hall buying on Training Grounds (or existing stock)', () => {
    const fresh = profileWithTrophies(500);
    expect(suppliesUnlocked(fresh)).toBe(false);
    expect(canBuySupply(fresh, ITEM_CALLING_SALT.id)).toEqual({
      ok: false,
      reason: 'Unlock Training Grounds in the Guild Hall first.',
    });
    expect(() => buySupply(fresh, ITEM_CALLING_SALT.id)).toThrow(/Training Grounds/);

    const unlocked = profileWithTraining(500);
    expect(suppliesUnlocked(unlocked)).toBe(true);
    expect(canBuySupply(unlocked, ITEM_CALLING_SALT.id)).toEqual({ ok: true });

    const legacyStock: Profile = { ...fresh, supplies: { stock: { [ITEM_CALLING_SALT.id]: 1 } } };
    expect(suppliesUnlocked(legacyStock)).toBe(true);
  });

  it('buys Calling salt for 150 Trophies up to maxStock 10', () => {
    const def = TOWN_SUPPLIES[0] as TownSupplyDef;
    let p = profileWithTraining(149);
    expect(canBuySupply(p, ITEM_CALLING_SALT.id).ok).toBe(false);
    expect(() => buySupply(p, ITEM_CALLING_SALT.id)).toThrow();

    p = profileWithTraining(def.maxStock * 150 + 50);
    for (let i = 0; i < def.maxStock; i++) {
      expect(canBuySupply(p, ITEM_CALLING_SALT.id)).toEqual({ ok: true });
      p = buySupply(p, ITEM_CALLING_SALT.id);
    }
    expect(supplyStock(p, ITEM_CALLING_SALT.id)).toBe(def.maxStock);
    expect(p.currencies.trophies).toBe(50);
    expect(canBuySupply(p, ITEM_CALLING_SALT.id)).toEqual({ ok: false, reason: `Pantry is full (${def.maxStock}/${def.maxStock}).` });
    expect(checkProfile(p)).toEqual([]);
  });

  it('closes the pantry while a run is active, so returned and banked packets always have room', () => {
    const p = profileWithTraining(2000);
    expect(canBuySupply(p, ITEM_CALLING_SALT.id, { runActive: false })).toEqual({ ok: true });
    const closed = canBuySupply(p, ITEM_CALLING_SALT.id, { runActive: true });
    expect(closed.ok).toBe(false);
    expect(() => buySupply(p, ITEM_CALLING_SALT.id, { runActive: true })).toThrow();
    expect(supplyStock(p, ITEM_CALLING_SALT.id)).toBe(0);
    // Between runs the same stock-and-pack arithmetic holds: stock 5, pack 1, return 1 and bank 3 all fit.
    let q = p;
    for (let i = 0; i < 5; i++) q = buySupply(q, ITEM_CALLING_SALT.id);
    const after = applyRunResult({ ...q, supplies: deductSupplies(q.supplies, [{ item: ITEM_CALLING_SALT.id, qty: 1 }]) }, exitResult('victory', { returned: 1, banked: 3 }));
    expect(supplyStock(after, ITEM_CALLING_SALT.id)).toBe(8);
  });
  it('auto-defaults to packing 1 when stock > 0 and a Lorekeeper has Call Back, caps to 0 when unused, and deducts on startRun', () => {
    let p = buySupply(buySupply(profileWithTraining(500), ITEM_CALLING_SALT.id), ITEM_CALLING_SALT.id);
    p = {
      ...p,
      upgrades: { ...p.upgrades, owned: ['upgrade.training_grounds', 'upgrade.lorekeeper_training'] },
      mastery: { classes: { 'class.lorekeeper': { xp: masteryXpForLevel(25), runs: 5 } } },
    };
    const choices = defaultRunChoices();

    // Without Call Back -> auto-pack is 0 and explicit pack count is capped to 0.
    const vanguardSlots = [{ classId: 'class.vanguard', raceId: 'race.human' }];
    expect(partyNeedsReagent(vanguardSlots, ITEM_CALLING_SALT.id)).toBe(false);
    expect(effectivePackCount(p, choices.supplies, vanguardSlots, ITEM_CALLING_SALT.id)).toBe(0);
    expect(effectivePackCount(p, { pack: { [ITEM_CALLING_SALT.id]: 2 } }, vanguardSlots, ITEM_CALLING_SALT.id)).toBe(0);
    const vanguardExplicit = completeRunChoices({
      party: { slots: vanguardSlots },
      supplies: { pack: { [ITEM_CALLING_SALT.id]: 2 } },
    });
    expect(buildRunConfig(p, vanguardExplicit, 1).townSupplies).toBeUndefined();

    // With Call Back -> auto-pack is 1.
    const loreSlots = [{ classId: 'class.lorekeeper', raceId: 'race.human', talents: CALL_BACK_TALENTS }];
    expect(partyNeedsReagent(loreSlots, ITEM_CALLING_SALT.id)).toBe(true);
    expect(effectivePackCount(p, choices.supplies, loreSlots, ITEM_CALLING_SALT.id)).toBe(1);

    const loreChoices = { ...choices, party: { ...choices.party, slots: loreSlots } };
    const cfg = buildRunConfig(p, loreChoices, 1);
    expect(cfg.townSupplies).toEqual([{ item: ITEM_CALLING_SALT.id, qty: 1 }]);
    expect(cfg.supplyRoom).toEqual({ [ITEM_CALLING_SALT.id]: 9 });

    const started = startRun(p, loreChoices, 1);
    expect(supplyStock(started.profile, ITEM_CALLING_SALT.id)).toBe(1);
    expect(started.config.townSupplies).toEqual([{ item: ITEM_CALLING_SALT.id, qty: 1 }]);

    // Explicit 0 overrides auto-default.
    const zeroChoices = { ...loreChoices, supplies: { pack: { [ITEM_CALLING_SALT.id]: 0 } } };
    expect(buildRunConfig(p, zeroChoices, 1).townSupplies).toBeUndefined();

    // T0 (empty pantry) omits supplyRoom.
    expect(buildRunConfig(newProfile(), choices, 1).supplyRoom).toBeUndefined();
    expect(supplyRoomFor(newProfile(), [])).toEqual({});
  });

  it('does not pack for random recruits rolling Call Back, and packs the same on Rematch', () => {
    let p = buySupply(buySupply(profileWithTraining(500), ITEM_CALLING_SALT.id), ITEM_CALLING_SALT.id);
    p = {
      ...p,
      upgrades: { ...p.upgrades, owned: ['upgrade.training_grounds', 'upgrade.lorekeeper_training'] },
      mastery: { classes: { 'class.lorekeeper': { xp: masteryXpForLevel(25), runs: 5 } } },
    };
    const choices = defaultRunChoices();
    // Find a seed where random slot 0 rolls a Lorekeeper with Call Back.
    let callBackSeed = -1;
    for (let seed = 1; seed <= 500; seed++) {
      const cfg = buildRunConfig(p, choices, seed);
      if (cfg.party[0]?.classId === 'class.lorekeeper' && (cfg.party[0]?.talents?.['talent.lorekeeper_call_back'] ?? 0) > 0) {
        callBackSeed = seed;
        break;
      }
    }
    expect(callBackSeed).toBeGreaterThan(0);

    // Prepare shows 0 (random slot has classId: null), so buildRunConfig and startRun pack/deduct 0.
    expect(plannedPartyMembers(p, choices.party.slots)).toEqual([{ classId: null }]);
    const firstBuilt = buildRunConfig(p, choices, callBackSeed);
    expect(firstBuilt.townSupplies).toBeUndefined();
    const firstRun = startRun(p, choices, callBackSeed);
    expect(firstRun.config.townSupplies).toBeUndefined();
    expect(supplyStock(firstRun.profile, ITEM_CALLING_SALT.id)).toBe(2);

    // Rematch packs what the first run packed (none): a random recruit's Call Back never counts.
    const rematch = startRun(firstRun.profile, choices, callBackSeed, firstRun.config);
    expect(rematch.config.party[0]?.classId).toBe('class.lorekeeper');
    expect(rematch.config.townSupplies).toBeUndefined();
    expect(rematch.config.supplyRoom).toEqual(firstRun.config.supplyRoom);
    expect(supplyStock(rematch.profile, ITEM_CALLING_SALT.id)).toBe(2);
  });

  it('on Rematch a chosen slot whose Call Back talents come from its record still auto-packs', () => {
    let p = buySupply(buySupply(profileWithTraining(500), ITEM_CALLING_SALT.id), ITEM_CALLING_SALT.id);
    p = {
      ...p,
      upgrades: { ...p.upgrades, owned: ['upgrade.training_grounds', 'upgrade.lorekeeper_training'] },
      mastery: { classes: { 'class.lorekeeper': { xp: masteryXpForLevel(25), runs: 5 } } },
    };
    const choices = completeRunChoices({ party: { slots: [{ classId: 'class.lorekeeper', raceId: 'race.human' }] } });
    const first = startRun(p, choices, 7);
    expect(first.config.townSupplies).toBeUndefined();
    const recordId = first.config.party[0]?.recordId as string;
    const withBuild: Profile = {
      ...first.profile,
      adventurers: setRecordTalents(first.profile.adventurers, recordId, CALL_BACK_TALENTS),
    };
    const rematch = startRun(withBuild, choices, 7, first.config);
    expect(rematch.config.party[0]?.recordId).toBe(recordId);
    expect(rematch.config.townSupplies).toEqual([{ item: ITEM_CALLING_SALT.id, qty: 1 }]);
    expect(rematch.config.supplyRoom).toEqual({ [ITEM_CALLING_SALT.id]: 9 });
    expect(supplyStock(rematch.profile, ITEM_CALLING_SALT.id)).toBe(1);
  });

  it('validates supplyRoom bounds in checkRunConfig', () => {
    const cfg = buildRunConfig(profileWithTraining(0), defaultRunChoices(), 1);
    expect(checkRunConfig({ ...cfg, supplyRoom: { [ITEM_CALLING_SALT.id]: 10 } })).toEqual([]);
    expect(checkRunConfig({ ...cfg, supplyRoom: { [ITEM_CALLING_SALT.id]: 11 } }).length).toBeGreaterThan(0);
    expect(checkRunConfig({ ...cfg, supplyRoom: { 'item.unknown_supply': 1 } }).length).toBeGreaterThan(0);
  });

  it('returns unused town supplies and banks dungeon finds on victory/retreat up to cap, and loses on wipe', () => {
    let p = buySupply(profileWithTraining(500), ITEM_CALLING_SALT.id);
    p = applyRunResult(p, exitResult('victory', { returned: 1, banked: 2 }));
    expect(supplyStock(p, ITEM_CALLING_SALT.id)).toBe(4);

    // Clamps at maxStock (10).
    p = applyRunResult(p, exitResult('retreat', { returned: 5, banked: 5 }));
    expect(supplyStock(p, ITEM_CALLING_SALT.id)).toBe(10);

    // Wipe adds nothing.
    const beforeWipe = supplyStock(p, ITEM_CALLING_SALT.id);
    p = applyRunResult(p, exitResult('wipe', { lost: 2 }));
    expect(supplyStock(p, ITEM_CALLING_SALT.id)).toBe(beforeWipe);
  });

  it('settles overflow for Trophies (stock 10 + 3 found -> +30; stock 9 + 3 found -> 1 banked + 20 Trophies), fallen loss, wipe, log, and history', () => {
    const baseCfg = buildRunConfig(profileWithTraining(0), defaultRunChoices(), 1);

    // Stock 10 + 3 found on victory -> supplyRoom 0 -> 3 sold for +30 Trophies, stock stays 10.
    let fullProfile = profileWithTraining(2000);
    for (let i = 0; i < 10; i++) fullProfile = buySupply(fullProfile, ITEM_CALLING_SALT.id);
    const fullState = createRun({ ...baseCfg, supplyRoom: { [ITEM_CALLING_SALT.id]: 0 } }, 1);
    const fullHero = fullState.entities[fullState.party[0] as number] as NonNullable<typeof fullState.entities[number]>;
    addToInventory(fullHero, { ...newItem(ITEM_CALLING_SALT.id), qty: 3 });

    expect(settleSupplies(fullState, 'victory')).toEqual({
      returned: {},
      banked: {},
      sold: { [ITEM_CALLING_SALT.id]: 3 },
      lost: {},
    });
    const fullSale = itemSale(fullState, 'victory');
    expect(fullSale.items).toBe(3);
    expect(fullSale.trophies).toBe(30);

    fullState.domains.run.end = { outcome: 'victory', turn: 10, cause: 'Won.', depth: 3 };
    const fullRes = runResult(fullState);
    expect(fullRes.converted?.trophies).toBe(30);
    fullProfile = applyRunResult(fullProfile, fullRes);
    expect(supplyStock(fullProfile, ITEM_CALLING_SALT.id)).toBe(10);
    expect(fullProfile.history.recent[0]?.supplies).toEqual({
      returned: {},
      banked: {},
      sold: { [ITEM_CALLING_SALT.id]: 3 },
      lost: {},
    });

    // Stock 9 + 3 found -> supplyRoom 1 -> 1 banked to 10, 2 sold for +20 Trophies.
    let nineProfile = profileWithTraining(2000);
    for (let i = 0; i < 9; i++) nineProfile = buySupply(nineProfile, ITEM_CALLING_SALT.id);
    const nineState = createRun({ ...baseCfg, supplyRoom: { [ITEM_CALLING_SALT.id]: 1 } }, 2);
    const nineHero = nineState.entities[nineState.party[0] as number] as NonNullable<typeof nineState.entities[number]>;
    addToInventory(nineHero, { ...newItem(ITEM_CALLING_SALT.id), qty: 3 });

    expect(settleSupplies(nineState, 'victory')).toEqual({
      returned: {},
      banked: { [ITEM_CALLING_SALT.id]: 1 },
      sold: { [ITEM_CALLING_SALT.id]: 2 },
      lost: {},
    });
    expect(itemSale(nineState, 'victory').trophies).toBe(20);
    nineState.domains.run.end = { outcome: 'victory', turn: 10, cause: 'Won.', depth: 3 };
    nineProfile = applyRunResult(nineProfile, runResult(nineState));
    expect(supplyStock(nineProfile, ITEM_CALLING_SALT.id)).toBe(10);

    // Fallen carrier on retreat: fallen member's salt goes into lost, living member's kit salt returns.
    const duoProfile = {
      ...profileWithTraining(0),
      upgrades: { ...profileWithTraining(0).upgrades, owned: ['upgrade.training_grounds', 'upgrade.second_berth'] },
    };
    const duoCfg = buildRunConfig(duoProfile, defaultRunChoices(), 3);
    const duoState = createRun({ ...duoCfg, supplyRoom: { [ITEM_CALLING_SALT.id]: 8 } }, 3);
    const living = duoState.entities[duoState.party[0] as number] as NonNullable<typeof duoState.entities[number]>;
    const fallen = duoState.entities[duoState.party[1] as number] as NonNullable<typeof duoState.entities[number]>;
    addToInventory(living, { ...newKitItem(ITEM_CALLING_SALT.id), qty: 1 });
    addToInventory(fallen, { ...newItem(ITEM_CALLING_SALT.id), qty: 2 });
    if (fallen.actor !== undefined) fallen.actor.hp = 0;

    expect(settleSupplies(duoState, 'retreat')).toEqual({
      returned: { [ITEM_CALLING_SALT.id]: 1 },
      banked: {},
      sold: {},
      lost: { [ITEM_CALLING_SALT.id]: 2 },
    });

    // Wipe emits suppliesSettled and log wording formats returned, banked, overflow sold, and lost with Codex mentions.
    const wipeState = createRun(baseCfg, 4);
    const wipeHero = wipeState.entities[wipeState.party[0] as number] as NonNullable<typeof wipeState.entities[number]>;
    addToInventory(wipeHero, { ...newKitItem(ITEM_CALLING_SALT.id), qty: 1 });
    if (wipeHero.actor !== undefined) wipeHero.actor.hp = 0;
    const emitted: SimEvent[] = [];
    settleRun(wipeState, [], 0, (e) => emitted.push({ ...e, turn: wipeState.turn } as SimEvent));
    const settledEvent = emitted.find((e) => e.type === 'suppliesSettled');
    expect(settledEvent).toBeDefined();
    if (settledEvent?.type === 'suppliesSettled') {
      expect(settledEvent.lost).toEqual({ [ITEM_CALLING_SALT.id]: 1 });
      expect(settledEvent.wipe).toBe(true);
      const described = describeEvent(settledEvent, () => '?');
      expect(described.category).toBe('system');
      expect(described.text).toBe('Supplies: 1 calling salt lost in the wipe.');
      expect(described.parts).toContainEqual({ ref: ITEM_CALLING_SALT.id, label: 'calling salt' });
    }

    const mixedLine = describeEvent(
      {
        type: 'suppliesSettled',
        turn: 12,
        returned: { [ITEM_CALLING_SALT.id]: 1 },
        banked: { [ITEM_CALLING_SALT.id]: 2 },
        sold: { [ITEM_CALLING_SALT.id]: 3 },
        lost: { [ITEM_CALLING_SALT.id]: 1 },
        wipe: false,
      },
      () => '?',
    );
    expect(mixedLine.text).toBe(
      'Supplies: 1 calling salt returned to the pantry, 2 calling salt banked to the pantry, 3 calling salt overflow sold for Trophies, 1 calling salt lost with the fallen.',
    );

    // RunRecord -> reportFromRecord -> suppliesOf round-trip.
    const rec = runRecord(1, fullRes);
    expect(rec.supplies).toEqual({
      returned: {},
      banked: {},
      sold: { [ITEM_CALLING_SALT.id]: 3 },
      lost: {},
    });
    expect(suppliesOf(reportFromRecord(rec))).toEqual(rec.supplies);
  });

  it('round-trips through encodeSave/decodeSave, keeps unknown ids, clamps over-cap stock on read/deduct, and loads older saves', () => {
    const p = buySupply(profileWithTraining(300), ITEM_CALLING_SALT.id);
    const saved = encodeSave(p, 1000);
    const decoded = decodeSave(saved);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) expect(supplyStock(decoded.profile, ITEM_CALLING_SALT.id)).toBe(1);

    // Save with unknown supply id + over-cap count (11) succeeds and clamps on read/deduct.
    const futureRaw = JSON.parse(saved) as { format: string; version: number; savedAt: number; slices: Record<string, { version: number; data: unknown }> };
    futureRaw.slices.supplies = {
      version: 1,
      data: {
        stock: {
          [ITEM_CALLING_SALT.id]: 11,
          'item.future_reagent': 4,
        },
      },
    };
    const futureDecoded = decodeSave(JSON.stringify(futureRaw));
    expect(futureDecoded.ok).toBe(true);
    if (futureDecoded.ok) {
      expect(supplyStock(futureDecoded.profile, ITEM_CALLING_SALT.id)).toBe(10);
      expect(supplyStock(futureDecoded.profile, 'item.future_reagent')).toBe(0);
      const deducted = deductSupplies(futureDecoded.profile.supplies, [{ item: ITEM_CALLING_SALT.id, qty: 2 }]);
      expect(deducted.stock[ITEM_CALLING_SALT.id]).toBe(8);
    }

    const oldRaw = JSON.parse(saved) as { slices: Record<string, unknown> };
    delete oldRaw.slices.supplies;
    const oldDecoded = decodeSave(JSON.stringify(oldRaw));
    expect(oldDecoded.ok).toBe(true);
    if (oldDecoded.ok) expect(supplyStock(oldDecoded.profile, ITEM_CALLING_SALT.id)).toBe(0);
    expect(SAVE_FORMAT).toBeTruthy();
  });
});
