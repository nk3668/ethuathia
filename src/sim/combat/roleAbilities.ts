/**
 * What the monster role rule actions share (ETH-228, ETH-042): picking the best ready ability of a
 * tag and kind through the ability engine, saying why none is ready, and the `cast` request for a
 * choice. The kind (`isBoltAbility`, `isHexAbility`, ...) is a predicate from the content, so
 * no action knows an ability by name.
 */
import type { AbilityDef, AbilityTag } from '../../content';
import { candidatesOf, chooseBest } from '../abilities/candidates';
import type { Candidate } from '../abilities/candidates';
import { castBlocker } from '../abilities/cast';
import { abilitiesOf, resolveAbility } from '../abilities/state';
import type { AiCtx } from '../ai/types';
import type { ActorEntity } from '../state';

/** Any ability. */
const anyAbility = (): boolean => true;

/**
 * The best ready ability of the actor with `tag` that `kind` accepts, through the ability engine:
 * off cooldown, paid for, not silenced, in reach with a target, and whose use-when holds. `null` when
 * there is none, so the rule falls through to the next.
 */
export function readyAbility(ctx: AiCtx, tag: AbilityTag, kind: (a: AbilityDef) => boolean = anyAbility): Candidate | null {
  return chooseBest(ctx, candidatesOf(ctx, tag).filter((c) => kind(c.def)), false);
}

/** The actor's abilities with `tag` that `kind` accepts and that can't be cast now (the engine's reason each), best first. */
function blockedAbilities(ctx: AiCtx, tag: AbilityTag, kind: (a: AbilityDef) => boolean): { def: AbilityDef; mp: number; why: string }[] {
  const out: { def: AbilityDef; mp: number; why: string }[] = [];
  for (const def of abilitiesOf(ctx.actor)) {
    if (!def.abilityTags.includes(tag) || !kind(def)) continue;
    const res = resolveAbility(ctx.state, ctx.actor, def);
    const why = castBlocker(ctx.actor, def, res, ctx.state);
    if (why !== null) out.push({ def, mp: res.mp, why });
  }
  // The one the engine would have chosen (`chooseBest`): the biggest heal, then the cheapest, then by id.
  const healed = (d: AbilityDef): number => d.effects.reduce((n, e) => n + (e.effect.kind === 'heal' ? e.effect.amount : 0), 0);
  return out.sort((a, b) => healed(b.def) - healed(a.def) || a.mp - b.mp || (a.def.id < b.def.id ? -1 : 1));
}

/** Why the actor's abilities with `tag` (of `kind`) can't be used now (out of MP, recovering, silenced), for the trace; `null` with no such ability. */
export function blockedReason(ctx: AiCtx, tag: AbilityTag, kind: (a: AbilityDef) => boolean = anyAbility): string | null {
  return blockedAbilities(ctx, tag, kind)[0]?.why ?? null;
}

/** True when some ability of `kind` (with `tag`) is waiting out its cooldown, not short of MP or silenced. */
export function recoveringFromCooldown(ctx: AiCtx, tag: AbilityTag, kind: (a: AbilityDef) => boolean): boolean {
  return blockedAbilities(ctx, tag, kind).some((b) => b.why.includes('is recovering'));
}

/** The `cast` request for a chosen candidate. */
export function castOf(best: Candidate): { id: 'cast'; ability: string; target: number } {
  return { id: 'cast', ability: best.def.id, target: (best.primary as ActorEntity).id };
}
