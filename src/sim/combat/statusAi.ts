/**
 * Status-driven monster AI (ETH-199): Feared and Taunted override a monster's normal rules at the
 * front of `rulesOf()` (`src/sim/ai/engine.ts`) without altering saved `ai.rules`.
 *
 * - **Feared** (`cond.feared` → `act.flee_fear`): flees the inflicter (`ActiveStatus.by`, or
 *   visible enemies if the inflicter is gone) along a flee map, and cowers (`wait`) if cornered or
 *   Rooted. Checked before Taunted.
 * - **Taunted** (`cond.taunted` → `act.attack_taunter`): attacks, bolts or chases only the
 *   taunter (`ActiveStatus.by`) while it lives on the same floor; waits if unreachable or Rooted so
 *   it never hits another target.
 */
import { DIRS_8 } from '../../core';
import type { Grid, Pos } from '../../core';
import { STATUSES } from '../../content';
import { followMap, nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, ConditionDef, Resolved, Rule, RuleActionDef } from '../ai/types';
import { stepBlocker } from '../coreActions';
import { blockerAt, featureAt } from '../entities';
import { buildGoalMap, canStep, pathAlong, UNREACHABLE } from '../goalMap';
import type { PathGrid } from '../goalMap';
import type { ActorEntity, RunState } from '../state';
import { immobilizingStatus } from '../stats/statuses';
import { escapeStep } from './escape';
import { castBlocker } from '../abilities/cast';
import { resolveAbility } from '../abilities/state';
import { boltOf } from './monsterPowers';
import { canSee } from './roles';
import { distance, isHostile, pathGridFor, visibleEnemies } from './rules';
import { planFlight } from './ventAi';

/** The living same-floor hostile `actor` is taunted into attacking, or `null` if none. */
function tauntTarget(state: RunState, actor: ActorEntity): ActorEntity | null {
  const taunted = actor.stats?.statuses.find((s) => STATUSES.get(s.status).behavior === 'taunt');
  if (taunted?.by === undefined) return null;
  const target = state.entities[taunted.by.id];
  if (target?.actor === undefined || target.actor.hp <= 0 || target.floor !== actor.floor) return null;
  return isHostile(actor, target) ? (target as ActorEntity) : null;
}

/** Positions the feared actor flees from: its inflicter if alive on this floor, else visible enemies. */
function fearDangers(state: RunState, actor: ActorEntity): Pos[] {
  const feared = actor.stats?.statuses.find((s) => STATUSES.get(s.status).behavior === 'fear');
  if (feared?.by !== undefined) {
    const src = state.entities[feared.by.id];
    if (src?.actor !== undefined && src.actor.hp > 0 && src.floor === actor.floor) {
      return [{ x: src.pos.x, y: src.pos.y }];
    }
  }
  return visibleEnemies(state, actor).map((e) => ({ x: e.pos.x, y: e.pos.y }));
}

/** Picks the primary flee step if clear and safe (`near > 1`), else the cheapest clear downhill step. */
function pickFearStep(ctx: AiCtx, paths: PathGrid, flee: Grid, dangers: readonly Pos[]): Pos | null {
  const { state, actor } = ctx;
  const { width } = paths;
  const here = flee.cells[actor.pos.y * width + actor.pos.x] as number;
  if (here === UNREACHABLE) return null;

  const isValidStep = (dir: Pos): boolean => {
    const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
    const near = Math.min(...dangers.map((p) => distance(p, to)));
    if (near <= 1) return false;
    if (blockerAt(state, actor, actor.floor, to) !== undefined) return false;
    const door = featureAt(state, actor.floor, to)?.feature;
    if (door?.kind === 'door' && !door.open) return true;
    return stepBlocker(state, actor.floor, actor.pos, dir) === null;
  };

  const escape = escapeStep(ctx, paths, flee, dangers);
  if (escape !== null && isValidStep(escape.dir)) return escape.dir;

  let best: { dir: Pos; total: number } | null = null;
  for (const dir of DIRS_8) {
    if (!canStep(paths, actor.pos.x, actor.pos.y, dir)) continue;
    const idx = (actor.pos.y + dir.y) * width + actor.pos.x + dir.x;
    const value = flee.cells[idx] as number;
    if (value === UNREACHABLE || value >= here) continue;
    if (!isValidStep(dir)) continue;
    const total = value + (paths.cost[idx] as number);
    if (best === null || total < best.total) best = { dir: { x: dir.x, y: dir.y }, total };
  }
  return best?.dir ?? null;
}

// ---------------------------------------------------------------------------------------------
// Conditions

/** True while the actor holds the `status.feared` status. */
export const COND_FEARED = defineCondition({
  id: 'cond.feared',
  name: 'Feared',
  description: 'True while the actor (creature or adventurer) is panicked by Fear and must flee rather than fight.',
  parse: noParams,
  evaluate({ actor }) {
    const feared = actor.stats?.statuses.some((s) => STATUSES.get(s.status).behavior === 'fear') === true;
    return feared ? { ok: true, detail: 'feared' } : { ok: false, detail: '' };
  },
  describe: () => 'is feared',
});

/** True while the actor is Taunted by a living, hostile actor on the same floor. */
export const COND_TAUNTED = defineCondition({
  id: 'cond.taunted',
  name: 'Taunted',
  description: 'True while the creature is Taunted by a living enemy on the same floor.',
  parse: noParams,
  evaluate({ state, actor }) {
    const target = tauntTarget(state, actor);
    return target === null ? { ok: false, detail: '' } : { ok: true, detail: `taunted by ${nameOf(target)}` };
  },
  describe: () => 'is taunted by a living foe',
});

// ---------------------------------------------------------------------------------------------
// Rule actions

/** Flee from the source of Fear (or visible enemies), cowering in place if cornered or Rooted. */
export const ACT_FLEE_FEAR = defineRuleAction({
  id: 'act.flee_fear',
  name: 'Flee in fear',
  description: 'Run away from whoever inflicted Fear; cowers in place if cornered or Rooted.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const dangers = fearDangers(state, actor);
    if (dangers.length === 0 || immobilizingStatus(actor) !== null) {
      return { request: { id: 'wait' }, detail: 'cowering in fear' };
    }
    const { paths, flee, escape, off } = planFlight(ctx, dangers, (p, f) => {
      const step = pickFearStep(ctx, p, f, dangers);
      return step === null ? null : { dir: step };
    });
    if (off !== null) return { request: { id: 'flee', dir: off.dir }, detail: 'fleeing in fear, off the fire vent', goal: off.to };
    const dir = escape?.dir ?? null;
    if (dir === null) {
      return { request: { id: 'wait' }, detail: 'cowering in fear' };
    }
    const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
    const goal = pathAlong(paths, flee, actor.pos).at(-1) ?? to;
    const door = featureAt(state, actor.floor, to)?.feature;
    if (door?.kind === 'door' && !door.open) {
      return { request: { id: 'openDoor', dir }, detail: 'fleeing in fear; opening a door', goal };
    }
    return { request: { id: 'flee', dir }, detail: 'fleeing in fear', goal };
  },
  describe: () => 'flee from the source of fear',
});

/** Attack, bolt or pursue only the taunter; wait if unreachable or Rooted so no one else is struck. */
export const ACT_ATTACK_TAUNTER = defineRuleAction({
  id: 'act.attack_taunter',
  name: 'Attack taunter',
  description: 'Attack, bolt or chase the enemy that taunted this creature, waiting if unable to reach it.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const target = tauntTarget(state, actor);
    if (target === null) return null;

    const d = distance(actor.pos, target.pos);
    const goal = { x: target.pos.x, y: target.pos.y };
    if (d === 1) {
      const dir = { x: target.pos.x - actor.pos.x, y: target.pos.y - actor.pos.y };
      return { request: { id: 'attack', dir }, detail: `attacking ${nameOf(target)} (taunted)`, goal };
    }

    const bolt = boltOf(actor);
    if (
      bolt !== undefined &&
      d <= (bolt.range as number) &&
      canSee(state, actor, target) &&
      castBlocker(actor, bolt, resolveAbility(state, actor, bolt), state) === null
    ) {
      return { request: { id: 'cast', ability: bolt.id, target: target.id }, detail: `bolting ${nameOf(target)} (taunted)`, goal };
    }

    if (immobilizingStatus(actor) === null) {
      const paths = pathGridFor(ctx);
      const map = buildGoalMap(paths, [target.pos]);
      if (map.get(actor.pos.x, actor.pos.y) !== UNREACHABLE) {
        const step = followMap(ctx, paths, map, `closing in on ${nameOf(target)} (taunted)`);
        if (step !== null) return step;
      }
    }

    return { request: { id: 'wait' }, detail: `taunted by ${nameOf(target)}, unable to reach` };
  },
  describe: () => 'attack or pursue the taunter',
});

/** The Feared rule: monsters take it first, and adventurers take it ahead of their own rules (ETH-252). */
export const FEARED_STATUS_RULE: Rule = { condition: { id: COND_FEARED.id }, action: { id: ACT_FLEE_FEAR.id }, enabled: true };

/** Status-driven rules prepended for monsters in `rulesOf()`, Feared ahead of Taunted. */
export const MONSTER_STATUS_RULES: readonly Rule[] = [
  FEARED_STATUS_RULE,
  { condition: { id: COND_TAUNTED.id }, action: { id: ACT_ATTACK_TAUNTER.id }, enabled: true },
];

export const STATUS_AI_CONDITIONS: readonly ConditionDef[] = [COND_FEARED, COND_TAUNTED];
export const STATUS_AI_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_FLEE_FEAR, ACT_ATTACK_TAUNTER];
