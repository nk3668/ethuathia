/** The wording a bonus section's reward needs (ETH-383): monsters stirring, an encounter's own item grants and the general refusal. */
import { describe, expect, it } from 'vitest';
import { defineEncounter, ENCOUNTER_KIND, FEATURE_CACHE, ITEM_MENDING_DRAUGHT, sectionRuleText } from '../../src/content';
import { discoveriesOf } from '../../src/sim';
import type { SimEvent } from '../../src/sim';
import { describe as describeEvent, partsText } from '../../src/ui/shell/text';

const base = {
  name: 'Keepers',
  description: 'Keepers who leave something behind for a party.',
  tags: ['test'],
  feature: FEATURE_CACHE.id,
  reach: 'adjacent' as const,
  uses: 1,
  outcome: { kind: 'gold' as const, amount: 1 },
  verb: { base: 'greet', present: 'greets', gerund: 'greeting' },
};
const PLAIN = defineEncounter({ ...base, id: 'encounter.test_plain_keepers' });
const WORDED = defineEncounter({ ...base, id: 'encounter.test_worded_keepers', grantText: 'The keepers leave {item}.' });

const nameOf = () => 'Mira';
const event = (rest: Record<string, unknown>) => ({ turn: 1, actor: 1, feature: 2, floor: 'd1', pos: { x: 1, y: 1 }, ...rest }) as unknown as SimEvent;
const line = (e: SimEvent) => partsText(describeEvent(e, nameOf).parts ?? []) || describeEvent(e, nameOf).text;
const grant = (encounter: string, rest: Record<string, unknown> = {}) =>
  event({ type: 'encounterGranted', encounter, item: ITEM_MENDING_DRAUGHT.id, name: 'mending draught', qty: 2, ...rest });

describe('an encounter’s own item grants', () => {
  it('are worded by its grantText, and by the usual line without one', () => {
    expect(line(grant(WORDED.id))).toBe('The keepers leave a mending draught ×2.');
    expect(line(grant(WORDED.id, { qty: 1 }))).toBe('The keepers leave a mending draught.');
    expect(line(grant(PLAIN.id))).toBe('Mira finds mending draught ×2 in the keepers.');
  });

  it('keep a masked name masked and unlinked', () => {
    const masked = grant(WORDED.id, { name: 'amber potion', identified: false, qty: 1 });
    expect(line(masked)).toBe('The keepers leave an amber potion.');
    expect((describeEvent(masked, nameOf).parts ?? []).filter((p) => typeof p !== 'string')).toEqual([]);
    expect(discoveriesOf(masked)).toEqual([]);
  });

  it('need the item’s place named once', () => {
    for (const grantText of ['The keepers leave something.', '{item} and {item}', '{thing}']) {
      expect(ENCOUNTER_KIND.schema.safeParse({ ...WORDED, grantText }).success, grantText).toBe(false);
    }
    expect(ENCOUNTER_KIND.schema.safeParse(WORDED).success).toBe(true);
  });
});

describe('monsters stirred up by an encounter', () => {
  const spawned = event({ type: 'encounterSpawned', encounter: PLAIN.id, count: 2 });

  it('are logged without saying what they are, and teach the Codex nothing', () => {
    expect(line(spawned)).toBe('Something stirs near the keepers.');
    expect(discoveriesOf(spawned)).toEqual([]);
  });
});

describe('the stances’ Codex text', () => {
  it('says what each does once the reward is claimed, and nothing of it for one that stays out', () => {
    expect(sectionRuleText('tactic.steady')).toContain('it explores the rest');
    expect(sectionRuleText('tactic.reckless')).toContain('leaves the rest unexplored');
    expect(sectionRuleText('tactic.delve')).not.toContain('reward');
  });
});
