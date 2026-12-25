/**
 * Use-when conditions (ETH-037): the closed set of clauses an ability's `useWhen` is made of. It is
 * an OR of AND-groups; a group holds when every clause does. Each clause says why in a few words
 * for the AI trace ("3 targets are below 70% HP"). Nothing here changes the state.
 */
import { STATUSES } from '../../content';
import type { AbilityDef, Clause } from '../../content';
import type { DecisionCache } from '../ai/types';
import { enemyHits, enemyKind, isHittingAlly } from '../combat/focus';
import { visibleAllies } from '../combat/roles';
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
  /** Per-decision scratch cache (`ETH-219`). */
  cache?: DecisionCache;
  /** The target of an `enemy` or `ally` ability; a `splashOnly` effect does not reach it (ETH-202). */
  primary?: ActorEntity;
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

function landing(def: AbilityDef, target: Entity, res?: ResolvedAbility, primary?: Entity): boolean {
  const extra = res?.extraEffects ?? [];
  const extraZone = res?.extraZoneEffects ?? [];
  return [...def.effects, ...extra].some(
    (e) =>
      !(e.splashOnly === true && target.id === primary?.id) &&
      ((e.effect.kind === 'applyStatus' && e.effect.to !== 'self' && statusWouldLand(target, e.effect.status)) ||
        (e.effect.kind === 'createZone' &&
          [...e.effect.effects, ...extraZone].some((z) => z.kind === 'applyStatus' && statusWouldLand(target, z.status)))),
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

/**
 * How far from the caster the ability wants no foe (`foesNear` with `atMost: 0`), or 0 when it
 * has no such condition. Taken over every group: an ability with a group lacking the clause
 * needs no quiet. Lets a walk to a cast spot use the same radius the cast itself checks.
 */
export function quietRadius(def: AbilityDef): number {
  const groups = def.useWhen ?? [];
  if (groups.length === 0) return 0;
  return Math.min(
    ...groups.map((group) =>
      group.reduce((r, c) => (c.kind === 'foesNear' && c.atMost === 0 ? Math.max(r, c.within) : r), 0),
    ),
  );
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
      const n = visibleEnemies(state, caster, ctx.cache).length;
      return count(n, c.atLeast ?? (c.atMost === undefined ? 1 : 0), c.atMost) ? { ok: true, detail: `${n} ${n === 1 ? 'foe' : 'foes'} in sight` } : NO;
    }
    case 'foesNear': {
      const n = visibleEnemies(state, caster, ctx.cache).filter((e) => distance(e.pos, caster.pos) <= c.within).length;
      return count(n, c.atLeast ?? (c.atMost === undefined ? 1 : 0), c.atMost) ? { ok: true, detail: `${n} ${n === 1 ? 'foe' : 'foes'} within ${c.within}` } : NO;
    }
    case 'affectedAtLeast':
      return affected.length >= c.n ? { ok: true, detail: `${affected.length} in reach` } : NO;
    case 'hpBelow': {
      const percent = Math.min(100, c.percent + res.hpBelowAdd);
      return of((e) => hpPercent(state, e) < percent, c.atLeast, `below ${percent}% HP`);
    }
    case 'lacksStatus':
      return of((e) => !has(e, c.status), c.atLeast, `without ${STATUSES.has(c.status) ? STATUSES.get(c.status).name : c.status}`);
    case 'statusWouldLand':
      return of(
        (e) => (c.status !== undefined ? statusWouldLand(e, c.status) : landing(def, e, res, ctx.primary)),
        c.atLeast,
        c.status !== undefined ? `open to ${STATUSES.has(c.status) ? STATUSES.get(c.status).name : c.status}` : 'not yet affected',
      );
    case 'isCaster':
      return of((e) => enemyKind(e).caster, c.atLeast, 'casters');
    case 'isSelf':
      return affected.length > 0 && affected.every((e) => e.id === caster.id) ? { ok: true, detail: 'aimed at itself' } : NO;
    case 'hitsAlly':
      return of((e) => hitsAlly(ctx, e, c.allyBelow), c.atLeast, 'hitting an ally');
    case 'armorAtLeast':
      return of((e) => statValue(state, e, 'armor') >= c.armor, c.atLeast, `with armor ${c.armor}+`);
    case 'allyBeingHit': {
      const foes = visibleEnemies(state, caster, ctx.cache);
      return of(
        (e) => (c.percent === undefined || hpPercent(state, e) < c.percent) && foes.some((f) => distance(f.pos, e.pos) <= 1),
        c.atLeast,
        c.percent === undefined ? 'being hit' : `below ${c.percent}% HP and being hit`,
      );
    }
    case 'selfMpBelow': {
      const max = Math.max(1, statValue(state, caster, 'mp'));
      const pct = (caster.actor.mp / max) * 100;
      return pct < c.percent ? { ok: true, detail: `own MP at ${Math.round(pct)}%` } : NO;
    }
    case 'hasStatus':
      return of((e) => c.statuses.some((s) => has(e, s)), c.atLeast, 'with a status to strip');
    case 'engaged': {
      const foes = visibleEnemies(state, caster, ctx.cache);
      return of((e) => foes.some((foe) => enemyHits(foe, e)), c.atLeast, 'being hit');
    }
    case 'abilitiesRecovering': {
      const n = affected.reduce((sum, e) => sum + Object.keys(e.actor.cooldowns ?? {}).filter((id) => id !== def.id).length, 0);
      return n >= c.atLeast ? { ok: true, detail: `${n} abilities recovering` } : NO;
    }
    case 'fartherThan':
      return of((e) => distance(e.pos, caster.pos) > c.tiles, c.atLeast, `more than ${c.tiles} away`);
    case 'partyHpBelow': {
      const n = visibleAllies(state, caster, ctx.cache).filter((a) => hpPercent(state, a) < c.percent).length;
      return n >= (c.atLeast ?? 1) ? { ok: true, detail: `${n} ${n === 1 ? 'ally' : 'allies'} below ${c.percent}% HP` } : NO;
    }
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

/**
 * Fast upper-bound pre-check (`ETH-219`): true when at least one `useWhen` AND-group could hold
 * for some non-empty subset of `pool`. Lets `candidatesOf` skip tile enumeration on calm turns.
 */
export function canEverPassUseWhen(ctx: Omit<UseCtx, 'affected'>, pool: readonly ActorEntity[]): boolean {
  if (pool.length === 0) return false;
  const fullCtx: UseCtx = { ...ctx, affected: pool };
  for (const group of ctx.def.useWhen ?? []) {
    let ok = true;
    for (const clause of group) {
      let clauseOk: boolean;
      switch (clause.kind) {
        case 'selfHpBelow':
        case 'mpLeft':
        case 'foesInSight':
        case 'foesNear':
        case 'affectedAtLeast':
        case 'hpBelow':
        case 'lacksStatus':
        case 'statusWouldLand':
        case 'isCaster':
        case 'hitsAlly':
        case 'armorAtLeast':
        case 'allyBeingHit':
        case 'selfMpBelow':
        case 'hasStatus':
        case 'engaged':
        case 'abilitiesRecovering':
        case 'partyHpBelow':
        case 'fartherThan':
          clauseOk = judgeClause(fullCtx, clause).ok;
          break;
        case 'isSelf':
          clauseOk = pool.some((e) => e.id === ctx.caster.id);
          break;
      }
      if (!clauseOk) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}
