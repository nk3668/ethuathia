import { describe, expect, it } from 'vitest';
import { BONUS_SECTIONS } from '../../src/content';
import { runSeed } from '../../tools/headless/runner';
import { TEST_SECTION_ID } from '../../tools/testSection';

// A file of its own (ETH-302): the registry here starts without the test section.
describe('the headless --test-section option', () => {
  it('registers the test section and builds one', () => {
    // One floor, so it is the one that gets the section; the hash covers it.
    const options = { depth: 1, cap: 20 };
    expect(BONUS_SECTIONS.has(TEST_SECTION_ID)).toBe(false);
    const plain = runSeed(1, options);
    expect(BONUS_SECTIONS.has(TEST_SECTION_ID)).toBe(false);
    const flagged = runSeed(1, { ...options, testSection: true });
    expect(BONUS_SECTIONS.has(TEST_SECTION_ID)).toBe(true);
    expect(flagged.hash).not.toBe(plain.hash);
  });
});
