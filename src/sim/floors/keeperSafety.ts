import { STATUSES } from '../../content';
import type { Effect } from '../../content';
import type { EffectCtx } from '../stats/types';
import { DEFS } from '../state';
import type { Entity, Faction } from '../state';

export function harmsKeeper(effect: Effect): boolean {
  switch (effect.kind) {
    case 'damage':
    case 'pushBack':
    case 'pull':
      return true;
    case 'applyStatus':
      return STATUSES.get(effect.status).harmful;
    case 'removeStatus':
      return effect.which === 'helpful' || effect.statuses?.some((id) => !STATUSES.get(id).harmful) === true;
    default:
      return false;
  }
}

export function blocksKeeperHarm(ctx: EffectCtx, target: Entity, effect: Effect): boolean {
  if (target.groveKeeper === undefined || !harmsKeeper(effect)) return false;
  const status = ctx.status?.by;
  const by = status?.shover ?? (ctx.origin === undefined ? ctx.self : ctx.origin.actor);
  return ctx.sourceFaction === 'party' || status?.def === DEFS.adventurer ||
    (by !== null && (ctx.state.party.includes(by) || ctx.state.entities[by]?.actor?.faction === 'party'));
}

/** Spells and the cursor agree about whether a protected keeper will receive any zone effects. */
export function zoneCanAffectKeeper(faction: Faction, effects: readonly Effect[]): boolean {
  return faction !== 'party' || effects.some((effect) => !harmsKeeper(effect));
}
