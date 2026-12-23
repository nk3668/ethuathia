/** The Trial Hall's Mastery (ETH-308): a run-end bonus once per class, kept through a wipe. */
import { describe, expect, it } from 'vitest';
import { applyRunResult, classMastery, masteryShares, newProfile } from '../../src/meta';
import type { MasteryShare } from '../../src/meta';
import { emptyRunResult } from '../../src/sim';
import type { RunResult } from '../../src/sim';
import { masteryBreakdown, MASTERY_HELP } from '../../src/ui/shell/masteryText';

const CLASSES = ['class.vanguard', 'class.vanguard', 'class.lorekeeper'] as const;

function run(outcome: RunResult['outcome'], trialMastery?: number): RunResult {
  return {
    ...emptyRunResult(outcome),
    deepestDepth: 2,
    extras: {
      'run.party': CLASSES.map((classId, i) => ({ actor: i + 1, name: `M${i + 1}`, classId, raceId: 'race.human' })),
      'track.xp': { byActor: {}, byClass: {}, ...(trialMastery === undefined ? {} : { trialMastery }) },
    },
  };
}

describe('a Trial Hall’s Mastery', () => {
  it.each(['victory', 'wipe'] as const)('is added once to each class in the party after a %s', (outcome) => {
    const without = masteryShares(run(outcome));
    const withIt = masteryShares(run(outcome, 75));
    expect(withIt.map((s) => s.classId)).toEqual(['class.vanguard', 'class.lorekeeper']);
    expect(withIt.map((s, i) => s.xp - (without[i]?.xp ?? 0))).toEqual([75, 75]);
    const banked = applyRunResult(newProfile(), run(outcome, 75));
    expect(classMastery(banked.mastery, 'class.vanguard').xp).toBe((without[0]?.xp ?? 0) + 75);
    expect(without[0]?.bonus).not.toHaveProperty('trialXp');
  });

  it('is enlarged by Field Instructors like the rest of the bonus, and shown in the breakdown', () => {
    const [gain] = masteryShares(run('wipe', 75), 30);
    expect(gain?.bonus).toMatchObject({ trial: 75, trialXp: 98, percent: 30, total: 65 + 98 });
    const lines = masteryBreakdown({ ...(gain as MasteryShare), levelBefore: 0, levelAfter: 1 });
    expect(lines).toContain('Trial Hall champion beaten: 75 (+30%) = 98');
    expect(lines.at(-1)).toContain('on all bonus terms above');
    expect(MASTERY_HELP).toContain('75 for beating a Trial Hall’s champion, all before any guild Mastery bonus');
  });
});
