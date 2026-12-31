/**
 * The `pull` effect (ETH-415), the mirror of `pushBack`: moves the target toward the other party of the event,
 * one tile at a time, and stops beside them or at the first tile it can't enter: a wall, a closed door, a
 * doorway taken diagonally (`stepBlocker`) or another actor (`blockerAt`). A rooted target holds. No damage.
 */
import type { Pos } from '../../core';
import type { EffectHandler } from '../stats/types';
import { immobilizingStatus } from '../stats/statuses';
import { namesOf } from '../combat/overlay';
import { distance } from '../combat/rules';
import { stepBlocker } from '../coreActions';
import { blockerAt, getFloor, moveEntity } from '../entities';
import { partyVisible, perceive } from '../perception';
import type { FloorId, RunState } from '../state';
import { scorchOnVent } from '../vents';
import { drowseOnBed } from '../sporeBeds';
import { springOnShove } from '../traps/spring';

const sign = (n: number): -1 | 0 | 1 => (n > 0 ? 1 : n < 0 ? -1 : 0);

function partySees(state: RunState, floor: FloorId, pos: Pos): boolean {
  const { width } = getFloor(state, floor).terrain;
  return partyVisible(state, floor).cells[pos.y * width + pos.x] === 1;
}

export const EFFECT_PULL: EffectHandler<'pull'> = {
  kind: 'pull',
  run(ctx, target, effect) {
    const { state, emit } = ctx;
    const originId = (effect.to ?? 'self') === 'self' ? ctx.other : ctx.self;
    const origin = originId === undefined ? undefined : state.entities[originId];
    if (origin === undefined || origin.floor !== target.floor || origin.id === target.id) return;
    if (immobilizingStatus(target) !== null) return;
    const to: Pos = origin.pos;
    const wanted = Math.max(1, Math.round(effect.tiles * ctx.potency));
    const from = { x: target.pos.x, y: target.pos.y };
    // Check puller sight before dragging, so a pull from outside sight doesn't spoil the puller before `monsterSighted` (ETH-441).
    const sawOrigin = partySees(state, origin.floor, origin.pos);
    const sawFrom = state.party.includes(target.id) || partySees(state, target.floor, from);
    let moved = 0;
    while (moved < wanted && distance(target.pos, to) > 1) {
      // Aimed again at each step, so a long drag closes in on the puller instead of running past.
      const dir = { x: sign(to.x - target.pos.x), y: sign(to.y - target.pos.y) };
      if (stepBlocker(state, target.floor, target.pos, dir, true) !== null) break;
      const next = { x: target.pos.x + dir.x, y: target.pos.y + dir.y };
      if (blockerAt(state, target, target.floor, next) !== undefined) break;
      const at = { x: target.pos.x, y: target.pos.y };
      moveEntity(state, target.id, target.floor, next);
      scorchOnVent(state, target, ctx.emit, at);
      drowseOnBed(state, target, ctx.emit, at);
      moved++;
      // A trap on the way goes off (ETH-046): a snare holds them there, and a killing one ends the drag.
      springOnShove(state, target, ctx.emit, ctx.self);
      if ((target.actor?.hp ?? 0) <= 0 || immobilizingStatus(target) !== null) break;
    }
    const sawTo = state.party.includes(target.id) || partySees(state, target.floor, target.pos);
    const sawTarget = sawFrom || sawTo;
    const named = [...(sawTarget ? [target] : []), ...(sawOrigin ? [origin] : [])];
    emit({
      type: 'pulled', actor: target.id, actorDef: target.def, by: origin.id, ...(sawOrigin ? { byDef: origin.def } : {}), from, to: { x: target.pos.x, y: target.pos.y },
      tiles: moved, floor: target.floor, source: ctx.source, ...namesOf(...named),
      ...(!sawOrigin && !sawTarget ? { visible: false as const } : {}),
    });
    if (moved > 0 && state.party.includes(target.id) && state.entities[target.id] !== undefined && (target.actor?.hp ?? 0) > 0) {
      perceive(state, target.id, emit);
    }
  },
};
