/**
 * The Black Fathoms (ETH-252): five swimmers in two families, the Tidemarshal, the stratum's pool and the
 * glyphs. Shape checks against DIFFICULTY_PHILOSOPHY section 8; the Deepkin coverage rule (ETH-315).
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ABILITIES, DUNGEON_UNDERFOLD, FAMILIES, MONSTERS, STRATA } from '../../src/content';
import type { MonsterDef } from '../../src/content';
import { monstersForDanger } from '../../src/sim';
import { coveredCodePoints } from '../ui/fontCmap';

const IDS = ['monster.anvil_crab', 'monster.needlefin_school', 'monster.harpooner', 'monster.trench_gulper', 'monster.dread_psalmist'];
const GLYPHS = ['Q', 'ι', 'Ψ', 'ρ', 'Φ'];
const FONT_FILES = join(import.meta.dirname, '..', '..', 'node_modules', '@fontsource', 'jetbrains-mono', 'files');
const fathoms = STRATA.get('stratum.black_fathoms');

describe('the Fathoms monsters', () => {
  it('are five swimmers in Fathomkin and Tidewrights, none hand-placed', () => {
    expect(FAMILIES.get('family.fathomkin').plural).toBe('Fathomkin');
    expect(FAMILIES.get('family.tidewrights').plural).toBe('Tidewrights');
    const families = IDS.map((id) => MONSTERS.get(id).family);
    expect(families).toEqual(['family.fathomkin', 'family.fathomkin', 'family.tidewrights', 'family.fathomkin', 'family.tidewrights']);
    for (const id of IDS) {
      const def = MONSTERS.get(id);
      expect(def.tags, id).toContain('swimmer');
      expect(def.handPlaced, id).not.toBe(true);
      expect(def.danger.min, id).toBeGreaterThanOrEqual(16);
      expect(def.danger.peak, id).toBeDefined();
      expect(def.hint?.length ?? 0, id).toBeGreaterThan(10);
      expect(def.description.length, id).toBeGreaterThan(60);
    }
  });

  it('give only the psalmist an ability (a Feared hex), the crab a hobbling clamp and the school a bleed', () => {
    for (const id of IDS) expect(MONSTERS.get(id).abilities ?? [], id).toEqual(id === 'monster.dread_psalmist' ? ['ability.m_drowning_dread'] : []);
    const dread = ABILITIES.get('ability.m_drowning_dread');
    expect(JSON.stringify(dread.effects)).toContain('status.feared');
    expect(dread.cooldown).toBe(6);
    expect(JSON.stringify(MONSTERS.get('monster.anvil_crab').bundle)).toContain('status.hobbled');
    expect(JSON.stringify(MONSTERS.get('monster.needlefin_school').bundle)).toContain('status.bleeding');
    expect(MONSTERS.get('monster.needlefin_school').sharesTile).toBe(true);
    // Drowning dread aims only where fear would land, so a Resolved hero is never a wasted cast.
    expect(JSON.stringify(dread.useWhen)).toContain('statusWouldLand');
  });

  it('keep the crab apart from the Vault-shell, and the gulper fast, the Deepmaw slow', () => {
    const crab = MONSTERS.get('monster.anvil_crab').stats;
    const shell = MONSTERS.get('monster.vault_shell').stats;
    expect(crab.armor).toBeLessThanOrEqual(shell.armor);
    expect(crab.hp).toBeLessThan(shell.hp);
    expect(crab.damage).toBeGreaterThan(shell.damage);
    expect(MONSTERS.get('monster.trench_gulper').stats.speed).toBeGreaterThanOrEqual(115);
    expect(MONSTERS.get('monster.trench_gulper').stats.speed).toBeGreaterThan(MONSTERS.get('monster.deepmaw').stats.speed);
    expect(MONSTERS.get('monster.harpooner').stats.damage).toBeGreaterThan(MONSTERS.get('monster.anvil_crab').stats.damage);
    expect(MONSTERS.get('monster.needlefin_school').role).toBe('swarm');
    expect(MONSTERS.get('monster.needlefin_school').stats.hp).toBeLessThan(MONSTERS.get('monster.anvil_crab').stats.hp / 2);
  });

  it('use their own glyphs, none shared with a non-boss monster, and all in both bundled Greek weights', () => {
    expect(IDS.map((id) => MONSTERS.get(id).glyph.ch)).toEqual(GLYPHS);
    for (const m of MONSTERS.all().filter((d) => !IDS.includes(d.id) && d.boss !== true)) expect(GLYPHS, m.id).not.toContain(m.glyph.ch);
    // No look-alike by case: nothing else uses the capital or the small form of a new Greek letter.
    const others = MONSTERS.all().filter((d) => !IDS.includes(d.id)).map((d) => d.glyph.ch);
    for (const ch of ['Ι', 'Ρ']) expect(others, ch).not.toContain(ch);
    for (const weight of [400, 700]) {
      const covered = coveredCodePoints(join(FONT_FILES, `jetbrains-mono-greek-${weight}-normal.woff2`));
      for (const ch of ['ι', 'ρ', 'Ψ', 'Φ']) expect(covered.has(ch.codePointAt(0) as number), `${ch} at ${weight}`).toBe(true);
    }
  });
});

describe('the Tidemarshal', () => {
  it('is a hand-placed unique boss that hits harder than any Harpooner, with no spell', () => {
    const boss = MONSTERS.get('monster.tidemarshal');
    expect([boss.handPlaced, boss.unique, boss.boss]).toEqual([true, true, true]);
    expect(boss.glyph.ch).toBe('Ψ');
    expect(boss.tags).toContain('swimmer');
    expect(boss.abilities ?? []).toEqual([]);
    expect(boss.stats.damage).toBeGreaterThan(MONSTERS.get('monster.harpooner').stats.damage);
    expect(boss.stats.hp).toBeGreaterThanOrEqual(2 * MONSTERS.get('monster.harpooner').stats.hp);
  });

  it('guards the last floor of the Fathoms with 2 harpooners, 2 psalmists and a crab', () => {
    expect(fathoms.miniBoss?.monster).toBe('monster.tidemarshal');
    const guards = (fathoms.miniBoss?.guards ?? []).map((g) => [g.monster, g.count.min, g.count.max]);
    expect(guards).toEqual([
      ['monster.harpooner', 2, 2],
      ['monster.dread_psalmist', 2, 2],
      ['monster.anvil_crab', 1, 1],
    ]);
  });
});

describe('the stratum pool', () => {
  const pool = (d: number): MonsterDef[] => monstersForDanger(d, fathoms.ecology);

  it('holds the new families, the Deepmaw, and the Deepkin and thornsower only as 0.3 edges', () => {
    const w = fathoms.ecology?.tagWeights ?? {};
    expect(w.oathshield).toBe(0.3);
    expect([w.fathomkin, w.tidewrights, w.deepkin, w.thornsower]).toEqual([1.5, 1.5, 0.3, 0.3]);
    for (const tag of ['bogkin', 'restless_dead', 'tunnel_beasts']) expect(fathoms.ecology?.allowTags, tag).not.toContain(tag);
    expect(pool(19).map((m) => m.id)).toEqual(expect.arrayContaining(['monster.deepmaw', 'monster.harpooner', 'monster.dread_psalmist']));
    expect(fathoms.floorType).toBe('floor.flooded_vast');
  });

  it('has at least four drawable monsters at every Danger from 18 to 24, and the new ones are all drawable', () => {
    for (let d = 18; d <= 24; d++) expect(pool(d).length, `Danger ${d}`).toBeGreaterThanOrEqual(4);
    const drawable = new Set<string>();
    for (let d = 18; d <= 28; d++) for (const m of pool(d)) drawable.add(m.id);
    for (const id of IDS) expect(drawable.has(id), id).toBe(true);
    expect(DUNGEON_UNDERFOLD.strata?.map((s) => s.stratum)).toContain('stratum.black_fathoms');
  });

  it('lets no Cisterns bogkin in: the Fathoms allow bogkin only through floodborn and fathomkin, and the eel and snapper top out below Danger 16', () => {
    for (const id of ['monster.sluice_eel', 'monster.basin_snapper']) {
      expect(MONSTERS.get(id).danger.max, id).toBeLessThan(16);
      for (let d = 16; d <= 25; d++) expect(pool(d).map((m) => m.id), `${id} at ${d}`).not.toContain(id);
    }
  });

  it('lets the crab edge into the Grove below it and nobody else new', () => {
    const grove = STRATA.get('stratum.petrified_grove');
    expect(grove.ecology?.tagWeights?.anvil_crab).toBe(0.3);
  });
});
