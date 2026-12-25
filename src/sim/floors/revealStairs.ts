/**
 * Showing the party the way down (ETH-201, Lay of the Land): the `revealStairs` effect and the
 * `trigger.floor_entered` trigger kind it is fired from.
 *
 * The effect writes into the party's memory of the holder's floor only the tiles of the stairs down,
 * as `perceive` would record a seen tile (terrain and feature). Nothing else becomes known: no item,
 * trap, monster or neighbouring tile, so it leaks nothing hidden (docs/ARCHITECTURE.md §11.6).
 */
import { clonePlain } from '../../core';
import type { Pos } from '../../core';
import { getMemory } from '../perception';
import { getEntity, getFloor } from '../entities';
import type { Entity, RunState } from '../state';
import type { EffectHandler, TriggerKindDef } from '../stats/types';
import { announceSigns, signsUnread } from './forkSigns';
import { isRouteStairs } from './route';

export const TRIGGER_FLOOR_ENTERED: TriggerKindDef = {
  id: 'trigger.floor_entered',
  name: 'Floor entered',
  description: 'When the holder arrives on a floor, by the stairs or at the start of the run, after it has arrived.',
  tags: [],
};

/** Writes one staircase into the party's memory, unless it is there already. */
function revealOne(state: RunState, floorId: string, stairs: Entity): Pos | null {
  if (stairs.feature === undefined) return null;
  const memory = getMemory(state, floorId);
  const { width, cells } = getFloor(state, floorId).terrain;
  const i = stairs.pos.y * width + stairs.pos.x;
  if (memory.terrain.cells[i] !== 0 && memory.features[i] !== undefined) return null;
  // On a survey's map already (ETH-307): nothing to add.
  if (memory.mapped?.features[i] !== undefined) return null;
  memory.terrain.cells[i] = (cells[i] as number) + 1;
  memory.features[i] = { def: stairs.def, feature: clonePlain(stairs.feature) };
  return { x: stairs.pos.x, y: stairs.pos.y };
}

/**
 * Remembers the stairs down of `floorId` for the party, both of them on an unsettled fork (ETH-297).
 * Returns where the first newly shown one is (the planned staircase when both are new: the usual one, unless
 * scouting has read the signs), or `null` when there are none (the bottom floor) or the party already remembers them.
 */
export function revealStairsDown(state: RunState, floorId: string): Pos | null {
  const down = getFloor(state, floorId)
    .entities.map((id) => getEntity(state, id))
    .filter((e) => e.feature?.kind === 'stairs' && e.feature.dir === 'down');
  const onRoute = (e: Entity) => (e.feature !== undefined && isRouteStairs(state, floorId, e.feature) ? 0 : 1);
  let shown: Pos | null = null;
  for (const stairs of down.sort((a, b) => onRoute(a) - onRoute(b))) {
    const pos = revealOne(state, floorId, stairs);
    shown ??= pos;
  }
  return shown;
}

export const EFFECT_REVEAL_STAIRS: EffectHandler<'revealStairs'> = {
  kind: 'revealStairs',
  run(ctx, target: Entity) {
    const unread = signsUnread(ctx.state, target.floor);
    const pos = revealStairsDown(ctx.state, target.floor);
    if (pos === null) return;
    ctx.emit({ type: 'stairsRevealed', actor: target.id, floor: target.floor, pos, source: ctx.source });
    // Stairs marked this way count as seen, so their signs are read (ETH-413).
    if (unread) announceSigns(ctx.state, target.floor, target.id, ctx.emit);
  },
};
