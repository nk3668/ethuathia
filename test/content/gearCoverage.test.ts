/** Every change gear makes to a stat has a weight (ETH-363), and the content check fails when one does not. */
import { describe, expect, it } from 'vitest';
import { checkContent, defineItem, gearWeightCoverageProblems } from '../../src/content';

describe('gear weight coverage', () => {
  it('passes on the shipped content', () => {
    expect(gearWeightCoverageProblems()).toEqual([]);
  });

  it('names a stat with no weight, a weighed stat changed the wrong way and a conditional bonus', () => {
    const problems = gearWeightCoverageProblems([
      {
        id: 'item.test',
        bundle: {
          modifiers: [
            { stat: 'stealth', op: 'add', value: 1 },
            { stat: 'speed', op: 'add', value: 5 },
            { stat: 'armor', op: 'mul', value: 1.1 },
            { stat: 'speed', op: 'mul', value: 1.1 },
          ],
          conditional: [{ stat: 'damage', op: 'add', value: 1, when: [{ kind: 'hpBelow', pct: 50 }] }],
        },
      },
    ]);
    expect(problems.map((p) => p.replace(/ has no gear weight.*/, ''))).toEqual(['item.test: add stealth', 'item.test: add speed', 'item.test: mul armor', 'item.test: a conditional damage bonus']);
  });

  it('is part of the content check, which fails on such a gear item', () => {
    defineItem({
      id: 'item.test_unweighed',
      name: 'Sneaking boots',
      description: 'Test boots with an unweighed stat.',
      hint: 'Test boots.',
      tags: [],
      glyph: { ch: '[', color: '#b8c4cf' },
      category: 'armor',
      weight: 3,
      value: 10,
      gear: { type: 'boots' },
      bundle: { modifiers: [{ stat: 'stealth', op: 'add', value: 1 }] },
    });
    expect(checkContent().filter((p) => p.startsWith('gear weights:'))).toEqual(['gear weights: item.test_unweighed: add stealth has no gear weight (content/gearWeights.ts)']);
  });
});
