/**
 * The `pushBack` effect (ETH-037): moves the target straight away from the other party of the
 * event, one tile at a time, and stops at the first tile it can't enter: a wall, the map's edge, a
 * closed door, a doorway taken diagonally (`stepBlocker`) or another actor (`blockerAt`). No damage.
 */
import type { Pos } from '../../core';
import type { EffectHandler } from '../stats/types';
import { immobilizingStatus } from '../stats/statuses';
import { namesOf } from '../combat/overlay';
import { stepBlocker } from '../coreActions';
import { blockerAt, moveEntity } from '../entities';
import { perceive } from '../perception';
import { scorchOnVent } from '../vents';
import { drowseOnBed } from '../sporeBeds';
import { springOnShove } from '../traps/spring';

const sign = (n: number): -1 | 0 | 1 => (n > 0 ? 1 : n < 0 ? -1 : 0);

export const EFFECT_PUSH_BACK: EffectHandler<'pushBack'> = {
  kind: 'pushBack',
  run(ctx, target, effect) {
    const { state, emit } = ctx;
    let originPos: Pos;
    if (ctx.pos !== undefined) {
      originPos = ctx.pos;
    } else {
      const toSelf = (effect.to ?? 'self') === 'self';
      const originId = toSelf ? ctx.other : ctx.self;
      const origin = originId === undefined ? undefined : state.entities[originId];
      if (origin === undefined || origin.floor !== target.floor || origin.id === target.id) return;
      originPos = origin.pos;
    }
    // A rooted target holds its ground (ETH-199): no push, no event.
    if (immobilizingStatus(target) !== null) return;
    const dir = { x: sign(target.pos.x - originPos.x), y: sign(target.pos.y - originPos.y) };
    if (dir.x === 0 && dir.y === 0) return;
    const wanted = Math.max(1, Math.round(effect.tiles * ctx.potency));
    const from = { x: target.pos.x, y: target.pos.y };
    let moved = 0;
    while (moved < wanted) {
      if (stepBlocker(state, target.floor, target.pos, dir, true) !== null) break;
      const to = { x: target.pos.x + dir.x, y: target.pos.y + dir.y };
      if (blockerAt(state, target, target.floor, to) !== undefined) break;
      const at = { x: target.pos.x, y: target.pos.y };
      moveEntity(state, target.id, target.floor, to);
      scorchOnVent(state, target, ctx.emit, at);
      drowseOnBed(state, target, ctx.emit, at);
      moved++;
      // A trap on the way goes off (ETH-046): a snare holds them there, and a killing one ends the shove.
      springOnShove(state, target, ctx.emit, ctx.self);
      if ((target.actor?.hp ?? 0) <= 0 || immobilizingStatus(target) !== null) break;
    }
    emit({ type: 'pushedBack', actor: target.id, actorDef: target.def, from, to: { x: target.pos.x, y: target.pos.y }, tiles: moved, floor: target.floor, source: ctx.source, ...namesOf(target) });
    if (moved > 0 && state.party.includes(target.id) && state.entities[target.id] !== undefined && (target.actor?.hp ?? 0) > 0) {
      perceive(state, target.id, emit);
    }
  },
};
