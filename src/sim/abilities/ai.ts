/**
 * The baseline's use of abilities (ETH-037): `act.cast_ability`, the one rule that lets an
 * adventurer with no tactics use what its class gave it. It weighs every ability that qualifies
 * (`candidatesOf`) and takes the best (`chooseBest`: heal, buff, control, debuff, damage, then
 * power). While the adventurer is running (`fleeingNow`) only `heal` and `escape` abilities count:
 * a heal comes before the flight, an attack does not.
 *
 * It says nothing (`null`) for an adventurer with no abilities, so classes without them play as
 * they always did.
 */
import type { Pos } from '../../core';
import type { AbilityDef, AbilityTag } from '../../content';
import { aiPathGrid, followMap, nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, ConditionDef, Resolved, RuleActionDef } from '../ai/types';
import { isRallying } from '../combat/rally';
import { adjacentEnemies, distance, fleeingNow, visibleEnemies } from '../combat/rules';
import { getFloor, inFloorBounds } from '../entities';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import type { Grid } from '../../core';
import type { PathGrid } from '../goalMap';
import { canSee } from '../perception';
import type { ActorEntity, RunState } from '../state';
import { candidateText, candidatesOf, chooseBest } from './candidates';
import type { Candidate } from './candidates';
import { castBlocker } from './cast';
import { findReviveSpot } from './reviveEffects';
import { abilitiesOf, resolveAbility } from './state';
import type { ResolvedAbility } from './state';
import { fallenAlliesOnFloor } from './targets';
import { judgeUseWhen, quietRadius } from './useWhen';

const OFFENSIVE_TAGS: ReadonlySet<AbilityTag> = new Set(['damage', 'debuff', 'control']);

/** While rallying, `act.cast_ability` only uses non-offensive survival abilities (heals, revives, escapes). */
function isRallySurvivalCast(c: Candidate): boolean {
  return (
    c.def.abilityTags.some((t) => t === 'heal' || t === 'escape') &&
    !c.def.abilityTags.some((t) => OFFENSIVE_TAGS.has(t)) &&
    c.def.target !== 'enemy' &&
    c.def.target !== 'enemiesAround'
  );
}

export const ACT_CAST_ABILITY = defineRuleAction({
  id: 'act.cast_ability',
  name: 'Cast',
  description:
    'Use the best class ability that fits right now: one that is off cooldown, paid for, in reach and whose own condition holds. ' +
    'Heals come first, then buffs, controls, debuffs and attacks. While running away only heals and escapes are used. ' +
    'With no ability that fits, the next rule decides.',
  // Casting in place is the point: stuck detection must not drop it.
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    if (actor.actor.faction !== 'party' || actor.adventurer?.abilities === undefined) return null;
    let candidates = candidatesOf(ctx);
    if (fleeingNow(state, actor)) candidates = candidates.filter((c) => c.def.abilityTags.some((t) => t === 'heal' || t === 'escape'));
    else if (isRallying(actor)) candidates = candidates.filter(isRallySurvivalCast);
    const best = chooseBest(ctx, candidates, true);
    if (best === null) return null;
    const { def, primary, pos } = best;
    const goal = pos !== undefined ? { x: pos.x, y: pos.y } : primary !== undefined && primary.id !== actor.id ? { x: primary.pos.x, y: primary.pos.y } : undefined;
    return {
      request: {
        id: 'cast',
        ability: def.id,
        ...(primary === undefined ? {} : { target: primary.id }),
        ...(pos === undefined ? {} : { pos: { x: pos.x, y: pos.y } }),
      },
      detail: `${candidateText(best)}${
        pos !== undefined
          ? `, at (${pos.x}, ${pos.y})`
          : primary === undefined || primary.id === actor.id
            ? ''
            : `, on ${nameOf(primary)}`
      }`,
      ...(goal === undefined ? {} : { goal }),
    };
  },
  describe: () => 'use the best class ability that fits right now',
});

interface RevivePlan {
  def: AbilityDef;
  fallen: ActorEntity;
  paths: PathGrid;
  map: Grid;
}

function readyReviveAbilities(state: RunState, actor: ActorEntity): { def: AbilityDef; res: ResolvedAbility }[] {
  const revivers = abilitiesOf(actor).filter((def) => def.target === 'fallenAlly');
  if (revivers.length === 0) return [];
  const ready: { def: AbilityDef; res: ResolvedAbility }[] = [];
  for (const def of revivers) {
    const res = resolveAbility(state, actor, def);
    if (castBlocker(actor, def, res, state) === null) ready.push({ def, res });
  }
  return ready;
}

function hasTouchRevive(
  ctx: AiCtx,
  ready: readonly { def: AbilityDef; res: ResolvedAbility }[],
  fallenList: readonly ActorEntity[],
): boolean {
  const { state, actor } = ctx;
  for (const { def, res } of ready) {
    for (const fallen of fallenList) {
      if (
        distance(fallen.pos, actor.pos) <= res.range &&
        canSee(state, actor, fallen.pos) &&
        judgeUseWhen({ state, caster: actor, def, res, affected: [fallen], cache: ctx.cache }).ok &&
        findReviveSpot(state, actor, fallen) !== null
      ) {
        return true;
      }
    }
  }
  return false;
}

function buildRevivePlan(
  ctx: AiCtx,
  ready: readonly { def: AbilityDef; res: ResolvedAbility }[],
  fallenList: readonly ActorEntity[],
): RevivePlan | null {
  const { state, actor } = ctx;
  const floor = getFloor(state, actor.floor);
  const paths = aiPathGrid(ctx);
  const foes = visibleEnemies(state, actor, ctx.cache);
  let best: (RevivePlan & { dist: number }) | null = null;

  for (const { def, res } of ready) {
    for (const fallen of fallenList) {
      if (!judgeUseWhen({ state, caster: actor, def, res, affected: [fallen], cache: ctx.cache }).ok) continue;
      if (findReviveSpot(state, actor, fallen) === null) continue;
      // Only walk to a touch tile where the cast itself would be allowed: no visible foe within the
      // ability's own quiet radius (its `foesNear ... atMost 0` clause) of that tile.
      const quiet = quietRadius(def);
      const goals: Pos[] = [];
      for (let dy = -res.range; dy <= res.range; dy++) {
        for (let dx = -res.range; dx <= res.range; dx++) {
          const p = { x: fallen.pos.x + dx, y: fallen.pos.y + dy };
          if (!inFloorBounds(floor, p) || distance(p, fallen.pos) > res.range) continue;
          if (paths.cost[p.y * paths.width + p.x] === 0) continue;
          if (foes.some((foe) => distance(foe.pos, p) <= quiet)) continue;
          goals.push(p);
        }
      }
      if (goals.length === 0) continue;
      const map = buildGoalMap(paths, goals);
      const dist = map.get(actor.pos.x, actor.pos.y);
      if (dist === UNREACHABLE) continue;
      if (best === null || dist < best.dist || (dist === best.dist && fallen.id < best.fallen.id)) {
        best = { def, fallen, paths, map, dist };
      }
    }
  }
  return best === null ? null : { def: best.def, fallen: best.fallen, paths: best.paths, map: best.map };
}

function revivePlan(ctx: AiCtx): RevivePlan | null {
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || actor.adventurer?.abilities === undefined) return null;
  if (!abilitiesOf(actor).some((def) => def.target === 'fallenAlly')) return null;
  if (fleeingNow(state, actor) || adjacentEnemies(state, actor).length > 0) return null;
  const fallenList = fallenAlliesOnFloor(state, actor);
  if (fallenList.length === 0) return null;

  const ready = readyReviveAbilities(state, actor);
  if (ready.length === 0) return null;

  // Already in touch range and able to cast: let `act.cast_ability` or `act.tend_ally` cast instead.
  if (hasTouchRevive(ctx, ready, fallenList)) return null;

  return buildRevivePlan(ctx, ready, fallenList);
}

/**
 * True when `actor` has a ready `fallenAlly` ability and either stands in touch range of a
 * revivable fallen ally or can safely walk to one on this floor (so stances/roles/habits yield).
 */
export function hasReviveWork(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || actor.adventurer?.abilities === undefined) return false;
  if (!abilitiesOf(actor).some((def) => def.target === 'fallenAlly')) return false;
  if (fleeingNow(state, actor) || adjacentEnemies(state, actor).length > 0) return false;
  const fallenList = fallenAlliesOnFloor(state, actor);
  if (fallenList.length === 0) return false;

  const ready = readyReviveAbilities(state, actor);
  if (ready.length === 0) return false;

  if (hasTouchRevive(ctx, ready, fallenList)) return true;
  return buildRevivePlan(ctx, ready, fallenList) !== null;
}

/** True when the actor can reach a fallen ally on the same floor to revive them (ETH-173). */
export const COND_CAN_REVIVE_ALLY = defineCondition({
  id: 'cond.can_revive_ally',
  name: 'Fallen ally to revive',
  description:
    'True when you have a revival ability ready (off cooldown, MP and reagent available, safe from nearby foes) and can reach a fallen ally on this floor.',
  parse: noParams,
  evaluate(ctx) {
    const plan = revivePlan(ctx);
    return plan === null
      ? { ok: false, detail: '' }
      : { ok: true, detail: `${nameOf(plan.fallen)} has fallen on this floor and can be reached for ${plan.def.name}` };
  },
  describe: () => 'a fallen ally on this floor can be reached to revive',
});

/** Walk toward a fallen ally on this floor to revive them (ETH-173). */
export const ACT_SEEK_FALLEN_ALLY = defineRuleAction({
  id: 'act.seek_fallen_ally',
  name: 'Swing by fallen ally',
  description: 'Walk to a fallen ally on this floor so you can revive them, even when heading out.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const plan = revivePlan(ctx);
    if (plan === null) return null;
    return followMap(ctx, plan.paths, plan.map, `heading to ${nameOf(plan.fallen)} to cast ${plan.def.name}`);
  },
  describe: () => 'walk to a fallen ally to revive them',
});

/** The ability rule conditions, registered with the combat domain. */
export const ABILITY_CONDITIONS: readonly ConditionDef[] = [COND_CAN_REVIVE_ALLY];

/** The ability rule actions, registered with the combat domain. */
export const ABILITY_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_CAST_ABILITY, ACT_SEEK_FALLEN_ALLY];
