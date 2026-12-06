/**
 * Use-when conditions (ETH-037): the closed set of clauses an ability's `useWhen` is made of. It is
 * an OR of AND-groups; a group holds when every clause does. Each clause says why in a few words
 * for the AI trace ("3 targets are below 70% HP"). Nothing here changes the state.
 */
import { STATUSES } from '../../content';
import type { AbilityDef, Clause } from '../../content';
import { enemyKind, isHittingAlly } from '../combat/focus';
import { distance, hpPercent, visibleEnemies } from '../combat/rules';
import type { ActorEntity, Entity, RunState } from '../state';
import { statValue } from '../stats/getStat';
import type { ResolvedAbility } from './state';

/** What a clause is judged against. */
export interface UseCtx {
  state: RunState;
  caster: ActorEntity;
  def: AbilityDef;
  res: ResolvedAbility;
  /** Who the ability would affect (`affectedSet`). */
  affected: readonly ActorEntity[];
}

export interface Judged {
  ok: boolean;
  detail: string;
}

const NO: Judged = { ok: false, detail: '' };
const has = (e: Entity, status: string) => e.stats?.statuses.some((s) => s.status === status) === true;

/** True if applying `status` to `target` would take: it is not already on it and nothing it has blocks it. */
export function statusWouldLand(target: Entity, status: string): boolean {
  if (has(target, status)) return false;
  return !(STATUSES.get(status).blockedBy ?? []).some((b) => has(target, b));
}

function landing(def: AbilityDef, target: Entity): boolean {
  return def.effects.some(
    (e) =>
      (e.effect.kind === 'applyStatus' && e.effect.to !== 'self' && statusWouldLand(target, e.effect.status)) ||
      (e.effect.kind === 'createZone' &&
        e.effect.effects.some((z) => z.kind === 'applyStatus' && statusWouldLand(target, z.status))),
  );
}

function hitsAlly(ctx: UseCtx, foe: ActorEntity, allyBelow?: number): boolean {
  const { state, caster } = ctx;
  if (allyBelow === undefined) return isHittingAlly(state, caster, foe);
  return state.party.some((id) => {
    const ally = state.entities[id] as ActorEntity | undefined;
    return ally?.actor !== undefined && ally.actor.hp > 0 && ally.id !== caster.id && ally.floor === foe.floor && distance(ally.pos, foe.pos) <= 1 && hpPercent(state, ally) < allyBelow;
  });
}

function count(n: number, atLeast: number | undefined, atMost: number | undefined): boolean {
  return n >= (atLeast ?? 1) && (atMost === undefined || n <= atMost);
}

/** Whether one clause holds, and why. */
export function judgeClause(ctx: UseCtx, c: Clause): Judged {
  const { state, caster, def, res, affected } = ctx;
  const of = (pred: (e: ActorEntity) => boolean, atLeast: number | undefined, what: string): Judged => {
    const n = affected.filter(pred).length;
    return n >= (atLeast ?? 1) ? { ok: true, detail: `${n} ${what}` } : NO;
  };
  switch (c.kind) {
    case 'selfHpBelow':
      return hpPercent(state, caster) < c.percent ? { ok: true, detail: `own HP at ${Math.round(hpPercent(state, caster))}%` } : NO;
    case 'mpLeft':
      return caster.actor.mp - res.mp >= c.atLeast ? { ok: true, detail: `${caster.actor.mp - res.mp} MP left` } : NO;
    case 'foesInSight': {
      const n = visibleEnemies(state, caster).length;
      return count(n, c.atLeast ?? (c.atMost === undefined ? 1 : 0), c.atMost) ? { ok: true, detail: `${n} ${n === 1 ? 'foe' : 'foes'} in sight` } : NO;
    }
    case 'foesNear': {
      const n = visibleEnemies(state, caster).filter((e) => distance(e.pos, caster.pos) <= c.within).length;
      return count(n, c.atLeast ?? (c.atMost === undefined ? 1 : 0), c.atMost) ? { ok: true, detail: `${n} ${n === 1 ? 'foe' : 'foes'} within ${c.within}` } : NO;
    }
    case 'affectedAtLeast':
      return affected.length >= c.n ? { ok: true, detail: `${affected.length} in reach` } : NO;
    case 'hpBelow':
      return of((e) => hpPercent(state, e) < c.percent, c.atLeast, `below ${c.percent}% HP`);
    case 'lacksStatus':
      return of((e) => !has(e, c.status), c.atLeast, `without ${STATUSES.has(c.status) ? STATUSES.get(c.status).name : c.status}`);
    case 'statusWouldLand':
      return of((e) => landing(def, e), c.atLeast, 'not yet affected');
    case 'isCaster':
      return of((e) => enemyKind(e).caster, c.atLeast, 'casters');
    case 'isSelf':
      return affected.length > 0 && affected.every((e) => e.id === caster.id) ? { ok: true, detail: 'aimed at itself' } : NO;
    case 'hitsAlly':
      return of((e) => hitsAlly(ctx, e, c.allyBelow), c.atLeast, 'hitting an ally');
    case 'armorAtLeast':
      return of((e) => statValue(state, e, 'armor') >= c.armor, c.atLeast, `with armor ${c.armor}+`);
  }
}

/** Whether `def`'s use-when holds: some group has every clause holding. `detail` joins the clauses of the first such group. */
export function judgeUseWhen(ctx: UseCtx): Judged {
  for (const group of ctx.def.useWhen ?? []) {
    const parts: string[] = [];
    let ok = true;
    for (const clause of group) {
      const judged = judgeClause(ctx, clause);
      if (!judged.ok) {
        ok = false;
        break;
      }
      parts.push(judged.detail);
    }
    if (ok) return { ok: true, detail: parts.join(', ') };
  }
  return NO;
}
