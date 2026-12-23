/** Where the Codex says a named artifact is found (ETH-045, ETH-294, ETH-304). */
import { describe, expect, it } from 'vitest';
import { ARTIFACTS, BONUS_SECTIONS, isWeaponOrArmor, ITEMS } from '../../src/content';
import type { ArtifactDef } from '../../src/content';
import renderer from '../../src/ui/codex/renderers/artifact';

const found = (def: ArtifactDef) => String(renderer.fields?.(def).find((f) => f.label === 'Found')?.value);
const chestBase = (def: ArtifactDef) => isWeaponOrArmor(ITEMS.get(def.base));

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
    }
  });
});
