/** The walking step of a section visit (ETH-376), shared by `sectionVisit.ts` and `sectionHunt.ts`. */
import type { Pos } from '../../core';
import { followMap } from '../ai/navigate';
import type { AiCtx, Resolved } from '../ai/types';
import { blockFleeZone } from '../combat/zone';
import { zoneHold } from '../combat/zoneHold';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import type { PathGrid } from '../goalMap';

/** One step toward the nearest of `goals`, or `null` if there is none to take. */
export function walkTo(ctx: AiCtx, goals: readonly Pos[], paths: PathGrid, detail: (away: string) => string): Resolved | null {
  blockFleeZone(ctx, paths);
  const map = buildGoalMap(paths, goals);
  const cost = map.get(ctx.actor.pos.x, ctx.actor.pos.y);
  if (cost === UNREACHABLE) return null;
  const walk = followMap(ctx, paths, map, detail(`${cost} ${cost === 1 ? 'turn' : 'turns'} away`));
  return zoneHold(ctx, walk) ?? walk;
}
