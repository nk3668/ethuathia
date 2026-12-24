import { describe, expect, it } from 'vitest';
import { BONUS_SECTION_CHANCE, BONUS_SECTIONS } from '../../src/content';
import { parseSimArgs } from '../../tools/headless/args';
import { buildHeadlessConfig, sectionPlacementText } from '../../tools/headless/config';
import { runSeed } from '../../tools/headless/runner';
import { registerTestSection, TEST_SECTION_ID } from '../../tools/testSection';
import { hideShippedSections } from '../onlyTestSections';

// A file of its own (ETH-302): the registry here starts without the test section.
describe('the headless --test-section option', () => {
  it('registers the test section and builds one', () => {
    hideShippedSections(); // Or the one floor could get a shipped type, with or without the flag.
    // One floor, so it is the one that gets the section; the hash covers it. It covers the config too, so both runs
    // force every type (ETH-406): only a built section may tell them apart.
    const options = { depth: 1, cap: 20, bonusSections: 'all' as const };
    expect(BONUS_SECTIONS.has(TEST_SECTION_ID)).toBe(false);
    const plain = runSeed(1, options);
    expect(BONUS_SECTIONS.has(TEST_SECTION_ID)).toBe(false);
    const flagged = runSeed(1, { ...options, testSection: true });
    expect(BONUS_SECTIONS.has(TEST_SECTION_ID)).toBe(true);
    expect(flagged.hash).not.toBe(plain.hash);
  });
});

describe('the headless --bonus-sections and --open-sections options (ETH-383)', () => {
  it('reads them, and refuses another mode', () => {
    expect(parseSimArgs([])).toMatchObject({ bonusSections: null, openSections: false });
    expect(parseSimArgs(['--bonus-sections', 'none', '--open-sections'])).toMatchObject({ bonusSections: 'none', openSections: true });
    expect(() => parseSimArgs(['--bonus-sections', 'some'])).toThrow('--bonus-sections must be all or none');
  });

  it('switches sections off, and gives the guild the chart of every live type but not the test one', () => {
    registerTestSection();
    expect(buildHeadlessConfig({ bonusSections: 'none' }).bonusSections).toBe('none');
    // By default the game's live chance (ETH-406), but every type with the test section, which has to be there.
    expect(buildHeadlessConfig().bonusSections).toEqual({ chance: BONUS_SECTION_CHANCE });
    expect(buildHeadlessConfig({ testSection: true })).not.toHaveProperty('bonusSections');
    expect(buildHeadlessConfig({ testSection: true, bonusSections: 'none' }).bonusSections).toBe('none');
    expect(buildHeadlessConfig({ bonusSections: 'all' }).bonusSections).toBe('all');
    expect(sectionPlacementText({ bonusSections: null })).toBe('the live 40% chance per type');
    expect(sectionPlacementText({ bonusSections: null, testSection: true })).toBe('every type');
    const live = BONUS_SECTIONS.all().map((d) => d.id).filter((id) => id !== TEST_SECTION_ID);
    expect(buildHeadlessConfig({ openSections: true }).openSections ?? []).toEqual(live);
    expect(buildHeadlessConfig({ openSections: true, openTestSection: true }).openSections).toEqual([...live, TEST_SECTION_ID]);
  });
});
