/** The walking step of a section visit (ETH-376), shared by `sectionVisitRules.ts` and `sectionHunt.ts`. */
import { DIRS_8 } from '../../core';
import type { Pos } from '../../core';
import { followMap } from '../ai/navigate';
import type { AiCtx, Resolved } from '../ai/types';
import { blockFleeZone } from '../combat/zone';
import { zoneHold } from '../combat/zoneHold';
import { buildGoalMap, UNREACHABLE, turnsTo } from '../goalMap';
import type { PathGrid } from '../goalMap';

/** The tiles next to `pos` that the grid can stand on. */
export function besideTiles(paths: PathGrid, pos: Pos): Pos[] {
  return DIRS_8.map((d) => ({ x: pos.x + d.x, y: pos.y + d.y })).filter(
    (p) => p.x >= 0 && p.y >= 0 && p.x < paths.width && p.y < paths.height && (paths.cost[p.y * paths.width + p.x] as number) > 0,
  );
}

/** One step toward the nearest of `goals`, or `null` if there is none to take. */
export function walkTo(ctx: AiCtx, goals: readonly Pos[], paths: PathGrid, detail: (away: string) => string): Resolved | null {
  blockFleeZone(ctx, paths);
  const map = buildGoalMap(paths, goals);
  const cost = map.get(ctx.actor.pos.x, ctx.actor.pos.y);
  if (cost === UNREACHABLE) return null;
  const away = turnsTo(paths, map, ctx.actor.pos, cost);
  const walk = followMap(ctx, paths, map, detail(`${away} ${away === 1 ? 'turn' : 'turns'} away`));
  return zoneHold(ctx, walk) ?? walk;
}
