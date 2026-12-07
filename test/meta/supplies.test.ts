/**
 * Town supplies meta & Prepare tests (ETH-173): buying Calling salt in Guild Hall, packing on
 * Prepare (auto-default & explicit clamp), deducting on startRun, returning/banking on victory or
 * retreat, wipe loss, and save backward compatibility.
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
  decodeSave,
  defaultRunChoices,
  effectivePackCount,
  encodeSave,
  masteryXpForLevel,
  newProfile,
  partyNeedsReagent,
  startRun,
  supplyStock,
} from '../../src/meta';
import type { Profile } from '../../src/meta';
import type { RunResult } from '../../src/sim';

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

function exitResult(outcome: 'victory' | 'retreat' | 'wipe', returned: number, found: number): RunResult {
  const supplies =
    returned > 0 || found > 0
      ? {
          ...(returned > 0 ? { returned: { [ITEM_CALLING_SALT.id]: returned } } : {}),
          ...(found > 0 ? { found: { [ITEM_CALLING_SALT.id]: found } } : {}),
        }
      : undefined;
  return {
    outcome,
    atRisk: {},
    lost: {},
    turns: 10,
    deepestDepth: 3,
    extras: {
      ...(supplies === undefined ? {} : { 'run.supplies': supplies }),
    },
  };
}

describe('Guild Hall supplies & Prepare packing (ETH-173)', () => {
  it('buys Calling salt for 150 Trophies up to maxStock 10', () => {
    const def = TOWN_SUPPLIES[0] as TownSupplyDef;
    let p = profileWithTrophies(149);
    expect(canBuySupply(p, ITEM_CALLING_SALT.id).ok).toBe(false);
    expect(() => buySupply(p, ITEM_CALLING_SALT.id)).toThrow();

    p = profileWithTrophies(def.maxStock * 150 + 50);
    for (let i = 0; i < def.maxStock; i++) {
      expect(canBuySupply(p, ITEM_CALLING_SALT.id)).toEqual({ ok: true });
      p = buySupply(p, ITEM_CALLING_SALT.id);
    }
    expect(supplyStock(p, ITEM_CALLING_SALT.id)).toBe(def.maxStock);
    expect(p.currencies.trophies).toBe(50);
    expect(canBuySupply(p, ITEM_CALLING_SALT.id)).toEqual({ ok: false, reason: `Pantry is full (${def.maxStock}/${def.maxStock}).` });
    expect(checkProfile(p)).toEqual([]);
  });

  it('auto-defaults to packing 1 when stock > 0 and a Lorekeeper has Call Back, and deducts on startRun', () => {
    let p = buySupply(buySupply(profileWithTrophies(500), ITEM_CALLING_SALT.id), ITEM_CALLING_SALT.id);
    p = {
      ...p,
      upgrades: { ...p.upgrades, owned: ['upgrade.training_grounds', 'upgrade.lorekeeper_training'] },
      mastery: { classes: { 'class.lorekeeper': { xp: masteryXpForLevel(25), runs: 5 } } },
    };
    const choices = defaultRunChoices();

    // Without Call Back -> auto-pack is 0.
    const vanguardSlots = [{ classId: 'class.vanguard', raceId: 'race.human' }];
    expect(partyNeedsReagent(vanguardSlots, ITEM_CALLING_SALT.id)).toBe(false);
    expect(effectivePackCount(p, choices.supplies, vanguardSlots, ITEM_CALLING_SALT.id)).toBe(0);

    // With Call Back -> auto-pack is 1.
    const loreSlots = [{ classId: 'class.lorekeeper', raceId: 'race.human', talents: CALL_BACK_TALENTS }];
    expect(partyNeedsReagent(loreSlots, ITEM_CALLING_SALT.id)).toBe(true);
    expect(effectivePackCount(p, choices.supplies, loreSlots, ITEM_CALLING_SALT.id)).toBe(1);

    const loreChoices = { ...choices, party: { ...choices.party, slots: loreSlots } };
    const cfg = buildRunConfig(p, loreChoices, 1);
    expect(cfg.townSupplies).toEqual([{ item: ITEM_CALLING_SALT.id, qty: 1 }]);

    const started = startRun(p, loreChoices, 1);
    expect(supplyStock(started.profile, ITEM_CALLING_SALT.id)).toBe(1);
    expect(started.config.townSupplies).toEqual([{ item: ITEM_CALLING_SALT.id, qty: 1 }]);

    // Explicit 0 overrides auto-default.
    const zeroChoices = { ...loreChoices, supplies: { pack: { [ITEM_CALLING_SALT.id]: 0 } } };
    expect(buildRunConfig(p, zeroChoices, 1).townSupplies).toBeUndefined();
  });

  it('returns unused town supplies and banks dungeon finds on victory/retreat up to cap, and loses on wipe', () => {
    let p = buySupply(profileWithTrophies(500), ITEM_CALLING_SALT.id);
    p = applyRunResult(p, exitResult('victory', 1, 2));
    expect(supplyStock(p, ITEM_CALLING_SALT.id)).toBe(4);

    // Clamps at maxStock (10).
    p = applyRunResult(p, exitResult('retreat', 5, 5));
    expect(supplyStock(p, ITEM_CALLING_SALT.id)).toBe(10);

    // Wipe adds nothing.
    const beforeWipe = supplyStock(p, ITEM_CALLING_SALT.id);
    p = applyRunResult(p, exitResult('wipe', 2, 2));
    expect(supplyStock(p, ITEM_CALLING_SALT.id)).toBe(beforeWipe);
  });

  it('round-trips through encodeSave/decodeSave and auto-initializes on older saves missing supplies', () => {
    const p = buySupply(profileWithTrophies(300), ITEM_CALLING_SALT.id);
    const saved = encodeSave(p, 1000);
    const decoded = decodeSave(saved);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) expect(supplyStock(decoded.profile, ITEM_CALLING_SALT.id)).toBe(1);

    const raw = JSON.parse(saved) as { slices: Record<string, unknown> };
    delete raw.slices.supplies;
    const oldDecoded = decodeSave(JSON.stringify(raw));
    expect(oldDecoded.ok).toBe(true);
    if (oldDecoded.ok) expect(supplyStock(oldDecoded.profile, ITEM_CALLING_SALT.id)).toBe(0);
  });
});
