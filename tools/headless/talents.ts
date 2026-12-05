/**
 * Fielding talent builds in a headless run (ETH-088): applies `--talents` specs to each party
 * member after tactics setup, leaving `AdventurerConfig` untouched when `--talents` is omitted so
 * baseline runs without the flag hash identically.
 */
import { MASTERY_TALENT_CAP, rollRecruitBuild, talentBuildProblems } from '../../src/content';
import { Rng } from '../../src/core';
import { masteryOverflowLevels, masteryPoints, RECRUIT_TALENTS_STREAM } from '../../src/meta';
import type { AdventurerConfig } from '../../src/sim';
import { parseTalents } from './tacticsArgs';

/** Applies `--talents` specs to `party`. Throws, naming the adventurer, when a member's build is invalid. */
export function setupTalents(party: readonly AdventurerConfig[], options: { talents?: string }, seed = 0): AdventurerConfig[] {
  const specs = parseTalents(options.talents);
  if (specs === null) return [...party];
  if (specs.length > 1 && specs.length !== party.length) {
    throw new Error(`--talents names ${specs.length} builds, so the party must have ${specs.length} members, not ${party.length}`);
  }

  return party.map((member, i): AdventurerConfig => {
    const spec = specs.length === 1 ? specs[0] : specs[i];
    if (spec === undefined) throw new Error(`Missing talent spec for ${member.name}`);
    const base: AdventurerConfig = { ...member };
    delete base.talents;
    delete base.masteryOverflow;

    if (spec.kind === 'none') return base;
    if (spec.kind === 'random') {
      const budget = masteryPoints(spec.level);
      const overflow = masteryOverflowLevels(spec.level);
      // The same function and stream as a random recruit's roll (`fillParty`), so a build here is the one Prepare would give.
      const ranks = budget > 0 ? rollRecruitBuild(member.classId, budget, Rng.seeded(seed, `${RECRUIT_TALENTS_STREAM}/${i}`)) : {};
      return {
        ...base,
        ...(Object.keys(ranks).length > 0 ? { talents: ranks } : {}),
        ...(overflow > 0 ? { masteryOverflow: overflow } : {}),
      };
    }

    const problems = talentBuildProblems(member.classId, spec.ranks, MASTERY_TALENT_CAP);
    if (problems.length > 0) {
      throw new Error(`${member.name}'s talents can't be played: ${problems.join('; ')}`);
    }
    return {
      ...base,
      ...(Object.keys(spec.ranks).length > 0 ? { talents: { ...spec.ranks } } : {}),
    };
  });
}
