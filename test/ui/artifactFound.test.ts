/** Where the Codex says a named artifact is found (ETH-045, ETH-294, ETH-304). */
import { describe, expect, it } from 'vitest';
import { ARTIFACTS, BONUS_SECTIONS, CONTRACTS, eliteLootText, eliteLootTier, exclusiveCarryChance, isWeaponOrArmor, ITEMS, MINI_BOSS_LOOT_TIER, MONSTER_TEMPLATES, MONSTERS } from '../../src/content';
import type { ArtifactDef } from '../../src/content';
import { FOE_LOOT_TIER } from '../../src/sim';
import renderer from '../../src/ui/codex/renderers/artifact';
import monsterRenderer from '../../src/ui/codex/renderers/monster';
import templateRenderer from '../../src/ui/codex/renderers/template';

const found = (def: ArtifactDef) => String(renderer.fields?.(def).find((f) => f.label === 'Found')?.value);
const foundHint = (def: ArtifactDef) => String(renderer.fields?.(def).find((f) => f.label === 'Found')?.hint);
const chestBase = (def: ArtifactDef) => def.curseBargain === undefined && isWeaponOrArmor(ITEMS.get(def.base));

describe('an artifact’s Codex entry', () => {
  it('names the strongroom chest for every weapon or armor the chest can give, and for no other', () => {
    for (const def of ARTIFACTS.all()) {
      expect(found(def).includes('strongroom'), def.id).toBe(chestBase(def) && (def.weight > 0 || def.dungeon !== undefined));
    }
    for (const exclusive of [true, false]) {
      for (const arms of [true, false]) {
        expect(ARTIFACTS.all().some((d) => (d.dungeon !== undefined) === exclusive && chestBase(d) === arms && (exclusive || d.weight > 0))).toBe(true);
      }
    }
  });

  it('gives each source of a shared artifact', () => {
    expect(found(ARTIFACTS.get('artifact.carrion_crown'))).toBe('floors 5 to 8, in a guarded cache, on an elite or stratum mini-boss, or in the chest of a guarded strongroom');
    expect(found(ARTIFACTS.get('artifact.ethans_apology'))).toBe('floor 2 or deeper, carried by one rare foe only');
  });

  it('names no section type', () => {
    for (const def of ARTIFACTS.all()) {
      for (const section of BONUS_SECTIONS.all()) expect(found(def)).not.toContain(section.name);
      for (const section of BONUS_SECTIONS.all()) expect(foundHint(def)).not.toContain(section.name);
    }
  });

  it('explains conditional drops and separate exclusive rolls without leaking names or hidden floors (ETH-341)', () => {
    const exclusives = ARTIFACTS.all().filter((d) => d.dungeon !== undefined);
    const sharedWeapon = ARTIFACTS.get('artifact.emberbrand');
    const sharedJewelry = ARTIFACTS.get('artifact.hollowgrace');
    const rare = ARTIFACTS.get('artifact.ethans_apology');
    const exclusiveWeapon = ARTIFACTS.get('artifact.shiftbell');
    const exclusiveJewelry = ARTIFACTS.get('artifact.pickwrights_eye');

    expect(foundHint(sharedWeapon)).toMatch(/tier 2\+ elites, contract foes, and stratum mini-bosses, plus guarded strongroom chests/);
    expect(foundHint(sharedWeapon)).toMatch(/separate dungeon-exclusive roll can replace it/);
    expect(foundHint(sharedJewelry)).not.toMatch(/strongroom/);
    expect(foundHint(rare)).toMatch(/Never in a cache, chest, or ordinary drop/);
    expect(foundHint(exclusiveWeapon)).toMatch(/Rolled separately/);
    expect(foundHint(exclusiveWeapon)).toMatch(/even if an elite misses its ordinary carry roll/);
    expect(foundHint(exclusiveWeapon)).toMatch(/guarded strongroom chests/);
    expect(foundHint(exclusiveJewelry)).not.toMatch(/strongroom/);

    for (const tier of [1, 2, 3]) {
      const row = eliteLootTier(tier);
      const text = eliteLootText(tier);
      expect(row).toBeDefined();
      expect(text).toContain(`${Math.round(exclusiveCarryChance(tier) * 100)}%`);
      expect(text).toMatch(/Separate roll:/);
      if (tier === 1 || tier === 2) expect(text).toMatch(/even if the ordinary roll misses/);
      if (row && row.artifactChance > 0) expect(text).toContain(`${Math.round(row.artifactChance * 100)}% to roll a shared named artifact instead`);
      if (row && row.secondFromDepth !== undefined) expect(text).toContain(`2 from floor ${row.secondFromDepth - row.extraDepth}`);
      if (row && row.specialFromDepth !== undefined) expect(text).toContain(`from floor ${row.specialFromDepth - row.extraDepth}`);
      for (const ex of exclusives) expect(text).not.toContain(ex.name);
    }
    expect(eliteLootText(FOE_LOOT_TIER, { exclusive: false })).not.toMatch(/Separate roll:|dungeon exclusive/);

    const miniBoss = MONSTERS.all().find((m) => m.unique === true && m.rare === undefined && m.section === undefined && !CONTRACTS.all().some((c) => c.foe?.monster === m.id));
    const contractFoe = MONSTERS.all().find((m) => m.unique === true && CONTRACTS.all().some((c) => c.foe?.monster === m.id));
    const eliteTemplate = MONSTER_TEMPLATES.all().find((t) => t.lootTier === 2);
    expect(miniBoss && contractFoe && eliteTemplate).toBeTruthy();

    const bossField = miniBoss && monsterRenderer.fields?.(miniBoss).find((f) => f.label === 'Better loot');
    const foeField = contractFoe && monsterRenderer.fields?.(contractFoe).find((f) => f.label === 'Better loot');
    const templateField = eliteTemplate && templateRenderer.fields?.(eliteTemplate).find((f) => f.label === 'Better loot');
    expect(String(bossField?.value)).toBe(`Tier ${MINI_BOSS_LOOT_TIER}: ${eliteLootText(MINI_BOSS_LOOT_TIER)}`);
    expect(String(foeField?.value)).toBe(`Tier ${FOE_LOOT_TIER}: ${eliteLootText(FOE_LOOT_TIER, { exclusive: false })}`);
    expect(String(templateField?.hint)).toMatch(/never roll shared or dungeon-exclusive artifacts/);
    for (const ex of exclusives) {
      expect(String(bossField?.value) + String(bossField?.hint)).not.toContain(ex.name);
      expect(String(foeField?.value) + String(foeField?.hint)).not.toContain(ex.name);
      expect(String(templateField?.value) + String(templateField?.hint)).not.toContain(ex.name);
    }
  });
});
