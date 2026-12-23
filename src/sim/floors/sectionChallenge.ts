/**
 * When the AI answers a challenge (ETH-308): a section reward that calls a fight
 * (`BonusSectionDef.challenge`). The stance's entry rule must still hold and nobody may be below the
 * HP they flee at, or the party declines and the trace says why; then the party gathers at it, with no
 * threat in sight. A possessed adventurer uses it whenever the player likes. Keeps no state.
 */
import type { BonusSectionDef, EncounterDef } from '../../content';
import { fleeBelowOf } from '../ai/stanceParams';
import { aiPathGrid, nameOf } from '../ai/navigate';
import type { AiActor, AiCtx, Resolved, RuleSkipped } from '../ai/types';
import { hpPercent } from '../combat/rules';
import type { RunState } from '../state';
import { gatheringAt, names, partyOnFloor } from './rules';
import { visitStage } from './sectionBar';
import { huntForSection, threatsInSight } from './sectionHunt';
import { rememberedRewardAt, sectionVerdict } from './sectionVerdict';
import { besideTiles, walkTo } from './sectionWalk';

/** Why `lead`'s party will not answer `section`'s challenge now, or `null`. Always `null` for a section with none. */
export function strikeDecline(state: RunState, lead: AiActor, section: BonusSectionDef): string | null {
  if (section.challenge !== true) return null;
  const verdict = sectionVerdict(state, lead, section);
  if (!verdict.enter) return verdict.reason;
  for (const m of partyOnFloor(state, lead.floor)) {
    if (m.ai === undefined) continue;
    const line = fleeBelowOf(m as AiActor);
    if (hpPercent(state, m as AiActor) < line) return `${nameOf(m)} is below the ${line}% HP at which they flee`;
  }
  return null;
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
  const declined = strikeDecline(state, lead, section);
  if (declined !== null) return { skipped: `not ${using} (${declined})` };
  // Once the visit is over the challenge is left alone, on the way out too.
  if (visitStage(state, floorId) !== 'inside') return null;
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
