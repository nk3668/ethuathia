/**
 * Use-when conditions (ETH-037): the closed set of clauses an ability's `useWhen` is made of. It is
 * an OR of AND-groups; a group holds when every clause does. Each clause says why in a few words
 * for the AI trace ("3 targets are below 70% HP"). Nothing here changes the state.
 */
import { STATUSES, TACTICS } from '../../content';
import type { AbilityDef, Clause } from '../../content';
import type { DecisionCache } from '../ai/types';
import { conditionalFor } from '../combat/conditional';
import { enemyKind, isHittingAlly } from '../combat/focus';
import { adjacentEnemies, distance, hpPercent, visibleEnemies } from '../combat/rules';
import { afterArmor, BASE_BLOW } from '../combat/strike';
import type { ActorEntity, Entity, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { abilitiesOf } from './state';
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

function isAllyHealer(e: ActorEntity): boolean {
  const roleId = e.ai?.tactics?.role;
  if (roleId !== undefined && TACTICS.has(roleId) && (TACTICS.get(roleId).rows ?? []).some((r) => r.action.id === 'act.tend_ally')) {
    return true;
  }
  return abilitiesOf(e).some((a) => (a.target === 'ally' || a.target === 'alliesAround') && a.abilityTags.includes('heal'));
}

function expectedNormalBlow(state: RunState, caster: ActorEntity, target: ActorEntity): number {
  const bonus = conditionalFor(state, caster, target, 'damage');
  const avgRoll = Math.max(1, Math.ceil((1 + BASE_BLOW) / 2) + statValue(state, caster, 'damage') + bonus.add);
  const raw = bonus.mul === 1 ? avgRoll : Math.max(1, Math.round(avgRoll * bonus.mul));
  return afterArmor(raw, statValue(state, target, 'armor'));
}

function isHittingEntity(foe: ActorEntity, target: ActorEntity): boolean {
  return (
    distance(foe.pos, target.pos) <= 1 ||
    (foe.ai?.memory.intent?.action === 'act.attack_adjacent' && foe.ai.memory.intent.goal?.x === target.pos.x && foe.ai.memory.intent.goal?.y === target.pos.y)
  );
}

function isFightingFoe(ally: ActorEntity, foe: ActorEntity): boolean {
  const intent = ally.ai?.memory.intent;
  return (
    distance(foe.pos, ally.pos) <= 1 ||
    ((intent?.action === 'act.attack_adjacent' || intent?.action === 'act.shoot_ranged') && intent.goal?.x === foe.pos.x && intent.goal?.y === foe.pos.y)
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
    case 'hpBelow':
      return of((e) => hpPercent(state, e) < c.percent, c.atLeast, `below ${c.percent}% HP`);
    case 'lacksStatus': {
      const cap = res.statusMaxStacks ?? 1;
      const name = STATUSES.has(c.status) ? STATUSES.get(c.status).name : c.status;
      return of((e) => (e.stats?.statuses.filter((s) => s.status === c.status).length ?? 0) < cap, c.atLeast, cap > 1 ? `below ${cap} stacks of ${name}` : `without ${name}`);
    }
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
    case 'allyBeingHit': {
      const foes = visibleEnemies(state, caster, ctx.cache);
      return of((e) => (c.percent === undefined || hpPercent(state, e) < c.percent) && foes.some((f) => isHittingEntity(f, e)), c.atLeast, c.percent === undefined ? 'being hit' : `below ${c.percent}% HP and being hit`);
    }
    case 'fightingFoeBelow': {
      const lowFoes = visibleEnemies(state, caster, ctx.cache).filter((f) => hpPercent(state, f) < c.percent);
      return lowFoes.length === 0 ? NO : of((e) => lowFoes.some((f) => isFightingFoe(e, f)), c.atLeast, `fighting a foe below ${c.percent}% HP`);
    }
    case 'isHealerWithAllyBelow': {
      const someoneBelow = state.party.some((id) => {
        const m = state.entities[id] as ActorEntity | undefined;
        return m?.actor !== undefined && m.actor.hp > 0 && m.floor === caster.floor && hpPercent(state, m) < c.percent;
      });
      return !someoneBelow ? NO : of((e) => isAllyHealer(e), c.atLeast, `healers with an ally below ${c.percent}% HP`);
    }
    case 'survivesNormalBlow':
      return of((e) => e.actor.hp > expectedNormalBlow(state, caster, e), c.atLeast, 'surviving a normal blow');
    case 'isStrongestAdjacent': {
      const adj = adjacentEnemies(state, caster);
      if (adj.length === 0) return NO;
      const maxHp = Math.max(...adj.map((e) => e.actor.hp));
      return of((e) => distance(e.pos, caster.pos) === 1 && e.actor.hp >= maxHp, c.atLeast, 'strongest adjacent');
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
        case 'fightingFoeBelow':
        case 'isHealerWithAllyBelow':
        case 'survivesNormalBlow':
        case 'isStrongestAdjacent':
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
