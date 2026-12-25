/**
 * The Deepkin (ETH-315): six shared wanderers for the deep Underfold. Checks their shape against
 * DIFFICULTY_PHILOSOPHY section 8, that strata 6 and 7 always have a pool without a Danger cap, that the Old Delve
 * never draws them, and that their glyphs are in the bundled Greek font.
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, FAMILIES, MONSTERS, STRATA } from '../../src/content';
import { monstersForDanger } from '../../src/sim';
import { coveredCodePoints } from '../ui/fontCmap';

const IDS = ['monster.rust_tusk', 'monster.vault_shell', 'monster.cinder_gnats', 'monster.wickhound', 'monster.unraveller', 'monster.plinth_colossus'];
const GLYPHS = ['χ', 'β', 'κ', 'ω', 'Ξ', 'σ'];
const RESERVED = ['Σ', 'ι', 'Ψ', 'ρ', 'Φ', 'Π', 'Δ', 'Λ', 'μ', 'Y', 'R', 'j', 'z'];
const FONT_FILES = join(import.meta.dirname, '..', '..', 'node_modules', '@fontsource', 'jetbrains-mono', 'files');

describe('the Deepkin', () => {
  it('are six regular monsters in one family, none hand-placed', () => {
    expect(FAMILIES.get('family.deepkin').plural).toBe('Deepkin');
    for (const id of IDS) {
      const def = MONSTERS.get(id);
      expect(def.family, id).toBe('family.deepkin');
      expect(def.handPlaced, id).not.toBe(true);
      expect(def.hint?.length ?? 0, id).toBeGreaterThan(10);
      expect(def.description.length, id).toBeGreaterThan(60);
    }
    expect(MONSTERS.all().filter((m) => m.family === 'family.deepkin').map((m) => m.id)).toEqual(IDS);
  });

  it('start at Danger 15 or deeper, with explicit peaks, and cover 15 to 25 between them', () => {
    for (const id of IDS) {
      const { danger } = MONSTERS.get(id);
      expect(danger.min, id).toBeGreaterThanOrEqual(15);
      expect(danger.peak, id).toBeDefined();
    }
    for (let d = 15; d <= 25; d++) {
      const drawable = IDS.filter((id) => monstersForDanger(d).some((m) => m.id === id));
      expect(drawable.length, `Danger ${d}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('give only the Unraveller an ability, and the gnats a passive burn', () => {
    for (const id of IDS) {
      const def = MONSTERS.get(id);
      expect(def.abilities ?? [], id).toEqual(id === 'monster.unraveller' ? ['ability.m_unpicking_gaze'] : []);
    }
    expect(JSON.stringify(MONSTERS.get('monster.cinder_gnats').bundle)).toContain('status.burning');
    expect(MONSTERS.get('monster.cinder_gnats').sharesTile).toBe(true);
  });

  it('hit harder or stand tougher the deeper they start', () => {
    const hp = (id: string): number => MONSTERS.get(id).stats.hp;
    expect(hp('monster.plinth_colossus')).toBeGreaterThan(hp('monster.vault_shell'));
    expect(hp('monster.vault_shell')).toBeGreaterThan(hp('monster.rust_tusk'));
    expect(MONSTERS.get('monster.plinth_colossus').stats.damage).toBeGreaterThan(MONSTERS.get('monster.rust_tusk').stats.damage);
    expect(MONSTERS.get('monster.wickhound').stats.speed).toBeGreaterThanOrEqual(115);
    expect(MONSTERS.get('monster.vault_shell').stats.armor).toBeGreaterThanOrEqual(5);
  });

  it('use six unique Greek letters that no reserved or earlier glyph takes', () => {
    const letters = IDS.map((id) => MONSTERS.get(id).glyph.ch);
    expect(letters).toEqual(GLYPHS);
    const others = MONSTERS.all().filter((m) => !IDS.includes(m.id)).map((m) => m.glyph.ch);
    for (const ch of letters) {
      expect(others, ch).not.toContain(ch);
      expect(RESERVED, ch).not.toContain(ch);
    }
    expect(new Set(letters).size).toBe(6);
  });

  it('have every glyph in both bundled weights of the Greek font subset', () => {
    for (const weight of [400, 700]) {
      const covered = coveredCodePoints(join(FONT_FILES, `jetbrains-mono-greek-${weight}-normal.woff2`));
      for (const ch of GLYPHS) expect(covered.has(ch.codePointAt(0) as number), `${ch} at ${weight}`).toBe(true);
    }
  });
});

describe('the pools', () => {
  const grove = STRATA.get('stratum.petrified_grove');

  const fathoms = STRATA.get('stratum.black_fathoms');
  const court = STRATA.get('stratum.hollow_court');

  it('leave the Fathoms and the Court without a Danger cap, with the Deepkin at weight 0.3 (ETH-252, ETH-253)', () => {
    for (const s of [fathoms, court]) {
      expect(s.dangerCap, s.id).toBeUndefined();
      expect(s.ecology?.allowTags, s.id).toContain('deepkin');
      expect(s.ecology?.tagWeights?.deepkin, s.id).toBe(0.3);
    }
  });

  it('let the Deepkin into the Grove as a 0.3 edge family on an uncapped ecology', () => {
    expect(grove.dangerCap).toBeUndefined();
    expect(grove.ecology?.tagWeights?.deepkin).toBe(0.3);
    for (let d = 15; d <= 20; d++) expect(monstersForDanger(d, grove.ecology).length, `Grove at ${d}`).toBeGreaterThanOrEqual(3);
    const at17 = monstersForDanger(17, grove.ecology).map((m) => m.id);
    expect(at17).toEqual(expect.arrayContaining(['monster.rust_tusk', 'monster.cinder_gnats']));
  });

  it('give strata 6 and 7 at least 4 drawable monsters at every Danger they cover', () => {
    for (let d = 16; d <= 21; d++) expect(monstersForDanger(d, fathoms.ecology).length, `Fathoms at ${d}`).toBeGreaterThanOrEqual(4);
    for (let d = 19; d <= 25; d++) expect(monstersForDanger(d, court.ecology).length, `Court at ${d}`).toBeGreaterThanOrEqual(4);
  });

  it('keep the Deepmaw from being the only deep draw in the Fathoms', () => {
    for (let d = 19; d <= 21; d++) {
      const ids = monstersForDanger(d, fathoms.ecology).map((m) => m.id);
      expect(ids, `at ${d}`).toContain('monster.deepmaw');
      expect(ids.filter((id) => IDS.includes(id)).length, `at ${d}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('never put a Deepkin in an Old Delve stratum pool, at any Danger', () => {
    for (const ref of DUNGEON_OLD_DELVE.strata ?? []) {
      const stratum = STRATA.get(ref.stratum);
      for (let d = 1; d <= 30; d++) {
        const ids = monstersForDanger(d, stratum.ecology).map((m) => m.id);
        for (const id of IDS) expect(ids, `${stratum.id} at ${d}`).not.toContain(id);
      }
    }
    expect(DUNGEON_OLD_DELVE.ecology?.allowTags ?? []).not.toContain('deepkin');
  });

  it('are reachable only through Underfold strata', () => {
    const using = STRATA.all().filter((s) => s.ecology?.allowTags?.includes('deepkin')).map((s) => s.id);
    expect([...using].sort()).toEqual(['stratum.black_fathoms', 'stratum.hollow_court', 'stratum.pale_orchard', 'stratum.petrified_grove']);
    for (const s of using) expect((DUNGEON_UNDERFOLD.strata ?? []).some((r) => r.stratum === s || r.alternate === s)).toBe(true);
  });
});
