/**
 * The `restoreMp` and `cutCooldowns` effects (ETH-203): Clarity and Moment of Clarity. Both are
 * ordinary effects run through `runEffect`, so potency scales them like every other amount. A cut
 * only shortens a cooldown, so the bound `cooldownCap` and the invariant `combat.abilities` hold.
 */
import { statValue } from '../stats/getStat';
import type { EffectHandler } from '../stats/types';

const scaled = (n: number, potency: number): number => Math.max(1, Math.round(n * potency));

export const EFFECT_RESTORE_MP: EffectHandler<'restoreMp'> = {
  kind: 'restoreMp',
  run(ctx, target, effect) {
    const actor = target.actor;
    if (actor === undefined) return;
    const max = statValue(ctx.state, target, 'mp');
    const gained = Math.min(scaled(effect.amount, ctx.potency), max - actor.mp);
    if (gained <= 0) return;
    actor.mp += gained;
    // At full MP the regen clock must not run (the combat.abilities invariant), and an off-turn ally never reaches regenMp.
    if (actor.mp >= max) delete actor.mpClock;
    ctx.emit({ type: 'mpRestored', actor: target.id, actorDef: target.def, amount: gained, source: ctx.source });
  },
};

export const EFFECT_CUT_COOLDOWNS: EffectHandler<'cutCooldowns'> = {
  kind: 'cutCooldowns',
  run(ctx, target, effect) {
    const cooldowns = target.actor?.cooldowns;
    if (cooldowns === undefined) return;
    const cut = scaled(effect.turns, ctx.potency);
    for (const [id, left] of Object.entries(cooldowns)) {
      // The ability doing the cutting never cuts itself.
      if (id === ctx.source) continue;
      const now = Math.max(0, left - cut);
      if (now === 0) Reflect.deleteProperty(cooldowns, id);
      else cooldowns[id] = now;
      ctx.emit({ type: 'cooldownCut', actor: target.id, actorDef: target.def, ability: id, turns: left - now, left: now, source: ctx.source });
    }
    if (Object.keys(cooldowns).length === 0) delete target.actor?.cooldowns;
  },
};
