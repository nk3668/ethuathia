/**
 * Family Codex and template fit (ETH-042): a family is found from its monsters' marks (so saves from
 * before families still show it), the monster behavior text only names spells the monster has, and
 * a template can fit a family by its key.
 */
import { describe, expect, it } from 'vitest';
import { MONSTER_TEMPLATES, MONSTERS, templateFits } from '../../src/content';
import { behaviorText } from '../../src/ui/codex/behaviorText';
import { codexEntry, entryMarks } from '../../src/ui/codex/registry';

describe('family discovery', () => {
  it('a family is found when a monster of it was found before, with no mark of its own', () => {
    const entry = codexEntry('family.bogkin');
    expect(entry).toBeDefined();
    expect(entryMarks(entry as NonNullable<typeof entry>, {})).toBeNull();
    expect(entryMarks(entry as NonNullable<typeof entry>, { 'monster.mire_toad': ['seen'] })).toEqual(['seen']);
    expect(entryMarks(entry as NonNullable<typeof entry>, { 'monster.gloam_rat': ['seen'] })).toBeNull();
  });
});

describe('monster behavior text', () => {
  it('names only the spells a monster has', () => {
    const toad = behaviorText(MONSTERS.get('monster.mire_toad')).toLowerCase();
    expect(toad).toContain('attacks from range');
    for (const phrase of ['hexes', 'blasts', 'shields', 'keeps its distance', 'mends', 'spurs']) expect(toad).not.toContain(phrase);
    const tender = behaviorText(MONSTERS.get('monster.moss_tender')).toLowerCase();
    expect(tender).toContain('mends hurt kin');
    expect(tender).toContain('spurs on kin');
    for (const phrase of ['attacks from range', 'hexes', 'blasts', 'shields', 'keeps its distance']) expect(tender).not.toContain(phrase);
    const cap = behaviorText(MONSTERS.get('monster.lantern_cap')).toLowerCase();
    expect(cap).toContain('hexes an adventurer from afar');
    expect(cap).toContain('keeps its distance');
    expect(cap).not.toContain('attacks from range');
  });
});

describe('a template that fits a family', () => {
  it('fits by family key as well as by tag', () => {
    const swift = { ...MONSTER_TEMPLATES.get('template.swift'), families: ['vermin'] };
    expect(templateFits(swift, MONSTERS.get('monster.gloam_rat'))).toBe(true);
    expect(templateFits(swift, MONSTERS.get('monster.sablewing_swarm'))).toBe(true);
    expect(templateFits(swift, MONSTERS.get('monster.mossling'))).toBe(false);
    expect(templateFits({ ...swift, families: ['beast'] }, MONSTERS.get('monster.gloam_rat'))).toBe(true);
  });
});