/**
 * Content checks for ETH-105 cursed modifiers: unique Latin Extended-A glyphs, bundled
 * JetBrains Mono font coverage (400 and 700), encounter shape, and stance rule helpers.
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BLACK_WELL_WEIGHT,
  CURSED_MODIFIER_ENCOUNTER_IDS,
  CURSED_MODIFIER_LIST,
  curseEntryOf,
  curseRuleText,
  ENCOUNTERS,
  FEATURES,
  ITEMS,
  MONSTERS,
  TERRAIN,
  TRAPS,
} from '../../src/content';
import { coveredCodePoints } from '../ui/fontCmap';

const FONT_FILES = join(import.meta.dirname, '..', '..', 'node_modules', '@fontsource', 'jetbrains-mono', 'files');

const CURSED_FEATURES = [
  'feature.black_well',
  'feature.cracked_mirror',
  'feature.latching_arch',
  'feature.mourning_censer',
  'feature.gilded_scales',
  'feature.snuffed_lantern',
  'feature.rusted_handbell',
] as const;

describe('ETH-105 cursed modifier content', () => {
  it('registers 7 encounters with unique glyphs, uses: 1, hints, and descriptions', () => {
    expect(CURSED_MODIFIER_ENCOUNTER_IDS).toHaveLength(7);
    expect(CURSED_MODIFIER_LIST).toHaveLength(6);

    const rareWeight = CURSED_MODIFIER_LIST.reduce((sum, c) => sum + c.weight, 0);
    expect(BLACK_WELL_WEIGHT).toBe(110);
    expect(rareWeight).toBe(90);

    for (const id of CURSED_MODIFIER_ENCOUNTER_IDS) {
      const def = ENCOUNTERS.get(id);
      expect(def.uses, id).toBe(1);
      expect(def.reach, id).toBe('adjacent');
      expect(def.tags, id).toContain('cursed_modifier');
      expect(def.ai?.desire, id).toBe(0);
      expect(def.description.length, id).toBeGreaterThan(20);
      expect(FEATURES.get(def.feature).hint?.length ?? 0, id).toBeGreaterThan(10);
    }

    const cursedGlyphs: string[] = [];
    for (const id of CURSED_FEATURES) {
      const ready = FEATURES.get(id).states?.ready;
      const spent = FEATURES.get(id).states?.spent;
      expect(ready?.ch, id).toBeDefined();
      expect(spent?.ch, id).toBeDefined();
      if (ready !== undefined) cursedGlyphs.push(ready.ch);
      if (spent !== undefined) cursedGlyphs.push(spent.ch);
    }
    expect(new Set(cursedGlyphs).size).toBe(14);

    const otherGlyphs = new Set<string>();
    for (const t of TERRAIN.all()) otherGlyphs.add(t.glyph.ch);
    for (const f of FEATURES.all()) {
      if ((CURSED_FEATURES as readonly string[]).includes(f.id)) continue;
      otherGlyphs.add(f.glyph.ch);
      for (const s of Object.values(f.states ?? {})) otherGlyphs.add(s.ch);
    }
    for (const m of MONSTERS.all()) otherGlyphs.add(m.glyph.ch);
    for (const i of ITEMS.all()) otherGlyphs.add(i.glyph.ch);
    for (const t of TRAPS.all()) {
      otherGlyphs.add(t.glyph.ch);
      otherGlyphs.add(t.states.armed.ch);
      otherGlyphs.add(t.states.spent.ch);
    }
    for (const ch of cursedGlyphs) expect(otherGlyphs.has(ch), `glyph collision: ${ch}`).toBe(false);
  });

  it('has every cursed feature glyph in both bundled weights of JetBrains Mono Latin Extended', () => {
    const glyphs = CURSED_FEATURES.flatMap((id) => {
      const ready = FEATURES.get(id).states?.ready;
      const spent = FEATURES.get(id).states?.spent;
      return [...(ready === undefined ? [] : [ready.ch]), ...(spent === undefined ? [] : [spent.ch])];
    });
    expect(glyphs).toHaveLength(14);
    for (const weight of [400, 700]) {
      const covered = coveredCodePoints(join(FONT_FILES, `jetbrains-mono-latin-ext-${weight}-normal.woff2`));
      for (const ch of glyphs) {
        const cp = ch.codePointAt(0) ?? -1;
        expect(covered.has(cp), `${ch} (U+${cp.toString(16)}) at weight ${weight}`).toBe(true);
      }
    }
  });

  it('maps every party stance to its approved cursed-bargain rule', () => {
    expect(curseEntryOf('tactic.reckless')).toBe('always');
    expect(curseEntryOf('tactic.plunder')).toBe('healthy');
    expect(curseEntryOf('tactic.steady')).toBe('never');
    expect(curseEntryOf('tactic.cautious')).toBe('never');
    expect(curseEntryOf('tactic.delve')).toBe('never');
    expect(curseEntryOf('tactic.fall_back')).toBe('never');
    expect(curseRuleText('tactic.reckless')).toContain('Always accepts');
    expect(curseRuleText('tactic.plunder')).toContain('70%');
    expect(curseRuleText('tactic.steady')).toContain('Leaves unanswered');
  });
});
