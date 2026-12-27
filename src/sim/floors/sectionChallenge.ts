/**
 * When the AI answers a challenge (ETH-308): a section reward that calls a fight
 * (`BonusSectionDef.challenge`). The stance's entry rule must still hold and nobody may be below the
 * HP they flee at, or the party declines and the trace says why; then the party gathers at it, with no
 * threat in sight. A possessed adventurer uses it whenever the player likes. Keeps no state.
 */
import { ENCOUNTERS, MONSTERS, sectionEntryOf } from '../../content';
import type { BonusSectionDef, EncounterDef } from '../../content';
import { fleeBelowOf, stanceOf } from '../ai/stanceParams';
import { aiPathGrid, nameOf } from '../ai/navigate';
import type { AiActor, AiCtx, Resolved, RuleSkipped } from '../ai/types';
import { hpPercent } from '../combat/rules';
import { promptAnswer, promptId } from '../prompts/answers';
import type { RunState } from '../state';
import { gatheringAt, names, partyOnFloor } from './rules';
import { visitStage } from './sectionBar';
import { huntForSection, threatsInSight } from './sectionHunt';
import { rememberedRewardAt, sectionVerdict } from './sectionVerdict';
import { besideTiles, walkTo } from './sectionWalk';

export interface Decline {
  reason: string;
  /** The same without HP readings or names, for the trace: it stays the same while HP moves, so it logs once. */
  brief: string;
}

/**
 * Why `lead`'s party will not answer `section`'s challenge now, or `null`. Always `null` for a section with none.
 * The player's answer at the stone (ETH-226) stands in for the stance's entry rule, never for the flee line;
 * `unanswered` asks what happens without it. "Go in" at the Reach speaks for the stone only under a stance
 * that never goes in, which has no rule of its own to apply there.
 */
export function strikeDecline(state: RunState, lead: AiActor, section: BonusSectionDef, unanswered = false): Decline | null {
  if (section.challenge !== true) return null;
  const answer = unanswered ? undefined : promptAnswer(state, promptId('reward', lead.floor));
  if (answer === 'leave') return { reason: 'your choice', brief: 'your choice' };
  if (answer !== 'strike') {
    const verdict = sectionVerdict(state, lead, section, sectionEntryOf(stanceOf(lead)) !== 'never');
    if (!verdict.enter) return { reason: verdict.reason, brief: verdict.brief ?? verdict.reason };
  }
  for (const m of partyOnFloor(state, lead.floor)) {
    if (m.ai === undefined) continue;
    const line = fleeBelowOf(m as AiActor);
    if (hpPercent(state, m as AiActor) < line) return { reason: `${nameOf(m)} is below the ${line}% HP at which they flee`, brief: 'someone is below the HP they flee at' };
  }
  return null;
}

/** What `section`'s challenge calls, as a text would name it: "the trial champion". */
export function challengerOf(section: BonusSectionDef): string {
  const { outcome } = ENCOUNTERS.get(section.reward);
  return outcome?.kind === 'spawn' ? `the ${MONSTERS.get(outcome.monster).name.toLowerCase()}` : 'what it called';
}

/**
 * What `ctx.actor` does before using `reward`, the challenge of `section`, which the party remembers
 * unused: a skip reason or `null` while it won't be used, a step or a wait while the party isn't ready,
 * and `undefined` once it is, to go and use it.
 */
export function holdStrike(ctx: AiCtx, lead: AiActor, section: BonusSectionDef, reward: EncounterDef): Resolved | RuleSkipped | null | undefined {
  const { state, actor } = ctx;
  const floorId = actor.floor;
  const name = reward.name.toLowerCase();
  const using = `${reward.verb.gerund} the ${name}`;
  // Once the visit is over the challenge is left alone, and nothing more is said about it.
  if (visitStage(state, floorId) !== 'inside') return null;
  const declined = strikeDecline(state, lead, section);
  if (declined !== null) return { skipped: `not ${using} (${declined.brief})` };
  const wait = (detail: string): Resolved => ({ request: { id: 'wait' }, detail, idle: true });
  if (threatsInSight(state, floorId).length > 0) {
    return huntForSection(ctx, lead, name, using) ?? wait(`an enemy is in sight, not ${using} yet`);
  }
  const stone = rememberedRewardAt(state, floorId, section, false);
  if (stone === null) return null;
  const { gathered, missing } = gatheringAt(state, floorId, stone);
  if (!gathered.some((g) => g.id === actor.id)) {
    const paths = aiPathGrid(ctx);
    return walkTo(ctx, besideTiles(paths, stone), paths, (away) => `gathering at the ${name}, ${away}`) ?? wait(`can’t get to the ${name} yet`);
  }
  const awaited = missing.filter((m) => m.ai?.possessed !== true);
  return awaited.length > 0 ? wait(`waiting at the ${name} for ${names(awaited)}`) : undefined;
}
