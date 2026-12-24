/**
 * What the party does about a section's reward that is locked while a monster keeps it (ETH-312): it
 * gathers at it, where the keeper's post is, and fights what it sees. Nothing here reads where the
 * keeper is. The waits are idle, so waiting stuck detection bounds them. Keeps no state.
 */
import type { BonusSectionDef, EncounterDef } from '../../content';
import { aiPathGrid } from '../ai/navigate';
import type { AiActor, AiCtx, Resolved, RuleSkipped } from '../ai/types';
import { lockReason } from './encounterLock';
import { gatheringAt, names } from './rules';
import { visitStage } from './sectionBar';
import { huntForSection, threatsInSight } from './sectionHunt';
import { rememberedRewardAt } from './sectionVerdict';
import { besideTiles, walkTo } from './sectionWalk';

/** What `ctx.actor` does about the locked reward of `section`, or `undefined` while nothing keeps it shut. */
export function holdLocked(ctx: AiCtx, lead: AiActor, section: BonusSectionDef, reward: EncounterDef): Resolved | RuleSkipped | null | undefined {
  const { state, actor } = ctx;
  const floorId = actor.floor;
  const locked = lockReason(state, reward);
  if (locked === null) return undefined;
  if (visitStage(state, floorId) !== 'inside') return null;
  const name = reward.name.toLowerCase();
  const why = `${locked.charAt(0).toLowerCase()}${locked.slice(1)}`;
  const tell = (step: Resolved): Resolved => ({ ...step, detail: `${step.detail}; ${why}` });
  const wait = (detail: string): Resolved => tell({ request: { id: 'wait' }, detail, idle: true });
  if (threatsInSight(state, floorId).length > 0) {
    const hunt = huntForSection(ctx, lead, section.name, `${reward.verb.gerund} the ${name}`);
    return hunt === null ? wait('an enemy is in sight') : tell(hunt);
  }
  const at = rememberedRewardAt(state, floorId, section, false);
  if (at === null) return null;
  const { gathered, missing } = gatheringAt(state, floorId, at);
  if (!gathered.some((g) => g.id === actor.id)) {
    const paths = aiPathGrid(ctx);
    const step = walkTo(ctx, besideTiles(paths, at), paths, (away) => `gathering at the ${name}, ${away}`);
    return step === null ? wait(`can’t get to the ${name} yet`) : tell(step);
  }
  const awaited = missing.filter((m) => m.ai?.possessed !== true);
  return wait(awaited.length > 0 ? `waiting at the ${name} for ${names(awaited)}` : `waiting at the ${name}`);
}
