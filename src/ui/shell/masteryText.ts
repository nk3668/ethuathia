/**
 * Wording for Class Mastery (ETH-087): the run summary's line and its breakdown, and the help
 * text the Guild Hall and the Codex share. Pure, so it can be tested on its own.
 */
import { formatNumber } from '../../core';
import { CAPACITY_INFO, TRIAL_MASTERY } from '../../content';
import {
  MASTERY_BONUS_PER_DEPTH,
  MASTERY_BONUS_PER_OBJECTIVE,
  MASTERY_COMPANION_SHARE,
  MASTERY_SHARES,
} from '../../meta';
import type { ClassMasteryGain } from '../../meta';
import { contentName } from './text';

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** What Class Mastery is, in one paragraph, for tooltips and the Codex. */
export const MASTERY_HELP =
  'Each class has one guild-wide Mastery level, and every run adds XP to it for each class in the party: ' +
  `the XP its adventurers earned, the fallen included (the highest earner counts ${MASTERY_SHARES.map(percent).join(' / ')} ` +
  `for each further adventurer of the class, a temporary companion ${percent(MASTERY_COMPANION_SHARE)}), plus a run-end bonus ` +
  `of ${MASTERY_BONUS_PER_DEPTH} XP per floor reached and ${MASTERY_BONUS_PER_OBJECTIVE} per contract or bounty completed, ` +
  `and ${TRIAL_MASTERY} for beating a Trial Hall’s champion, all before any guild Mastery bonus. ` +
  'A wipe does not reduce it. Each level up to 40 gives one talent point, spent on class talent trees once Training Grounds opens in the Guild Hall; ' +
  'each level past 40 adds +1 max HP automatically. Adventurer levels reset every run, but Mastery does not.';

/** "Vanguard Mastery +1,240 XP · level 3 → 5" (or "level 3" when the level didn't change). */
export function masteryLine(gain: ClassMasteryGain): string {
  const level = gain.levelBefore === gain.levelAfter ? `level ${gain.levelAfter}` : `level ${gain.levelBefore} → ${gain.levelAfter}`;
  return `${contentName(gain.classId)} Mastery +${formatNumber(gain.xp)} XP · ${level}`;
}

/** The breakdown behind a line, one string per part: each member's XP × share, then the bonus terms. */
export function masteryBreakdown(gain: ClassMasteryGain): string[] {
  const members = gain.members.map(
    (m) =>
      `${m.name}${m.companion ? ' (companion)' : ''}: ${formatNumber(m.xp)} XP × ${percent(m.share)} = ${formatNumber(m.gained)}`,
  );
  const { bonus } = gain;
  // "(+30%)" sits on each term it applies to, so the product shown is the one the XP comes from.
  const boost = bonus.percent > 0 ? ` (+${bonus.percent}%)` : '';
  const label = CAPACITY_INFO.masteryBonus.name.replace(/\s*\(%\)$/, '');
  return [
    ...members,
    `Floors reached: ${bonus.depth} × ${MASTERY_BONUS_PER_DEPTH}${boost} = ${formatNumber(bonus.depthXp)}`,
    `Contracts and bounties completed: ${bonus.objectives} × ${MASTERY_BONUS_PER_OBJECTIVE}${boost} = ${formatNumber(bonus.objectiveXp)}`,
    ...(bonus.trial === undefined ? [] : [`Trial Hall champion beaten: ${formatNumber(bonus.trial)}${boost} = ${formatNumber(bonus.trialXp ?? 0)}`]),
    ...(bonus.percent > 0 ? [`${label}: +${bonus.percent}% on ${bonus.trial === undefined ? 'both' : 'all'} bonus terms above`] : []),
  ];
}
