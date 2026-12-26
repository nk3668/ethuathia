
/**
 * The rule conditions and rule actions that meet a sleeper (ETH-097, CLAUDE.md §5.2), plus the
 * sleeper's own rule and Light-footed's route penalty:
 *
 * - `cond.asleep` -> `act.sleep`: the first rule of every sleeping monster. It does nothing.
 * - `cond.sleeper_target` -> `act.ambush`: walk up to a sleeper and strike first. The party's
 *   baseline row (no habit) holds only for a sleeper that is a contract or bounty target; the
 *   *Ambusher* habit widens it to any sleeper it has seen. Never with an awake enemy in sight, while
 *   fleeing, or when the baseline has something more urgent. A sleeper only a bounty wants waits on
 *   every bounty limit as well (`quests/bountyLimits.ts`, ETH-031).
 * - `penalizeSleepers`: an adventurer with *Light-footed* plans routes that cost more near a sleeper
 *   it has seen, so it goes round when there is another way.
 *
 * A sleeper in the way of any adventurer's route is struck by `followMap` (`ai/navigate.ts`).
 */
import { AMBUSHER_RANGE, BOUNTIES, CONTRACTS, HABIT_AMBUSHER } from '../../content';
import type { Pos } from '../../core';
import { hasHabit, stealthBonusOf } from '../ai/habitParams';
import { followMap, nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, ConditionDef, Resolved, RuleActionDef } from '../ai/types';
import { getFloor } from '../entities';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { bountySleeperAllowed } from '../quests/bountyLimits';
import type { ActorEntity, RunState } from '../state';
import { errandFirst, habitYields } from './habitRules';
import { distance, fleeingNow, pathGridFor, visibleEnemies } from './rules';
import { isAsleep } from './wake';

/** Tiles around a sleeper that Light-footed routes steer clear of, and the cost at its very tile. */
export const LIGHT_FOOTED_AVOID_RADIUS = 3;
export const LIGHT_FOOTED_AVOID_PENALTY = 12;

/** The unfinished contract or bounty objectives that want this kind of monster dead. */
function killObjectives(state: RunState, def: string) {
  return state.domains.quests.objectives.filter(
    (o) =>
      o.status === 'active' &&
      (o.owner.kind === 'contract' || o.owner.kind === 'bounty') &&
      o.spec.kind === 'count' &&
      ((o.spec.event === 'killed' && o.spec.match?.victimDef === def) || (o.spec.event === 'died' && o.spec.match?.def === def)),
  );
}

/** True if a contract or bounty has an unfinished "kill" objective naming this kind of monster. */
export function isQuestTarget(state: RunState, def: string): boolean {
  return killObjectives(state, def).length > 0;
}

/** Who wants this kind of monster dead, for the trace (ETH-031): the first contract, then the first bounty. */
function wantedBy(state: RunState, def: string): string {
  const wanting = killObjectives(state, def);
  const contract = wanting.find((o) => o.owner.kind === 'contract' && CONTRACTS.has(o.owner.id));
  const bounty = wanting.find((o) => o.owner.kind === 'bounty' && BOUNTIES.has(o.owner.id));
  return (
    (contract === undefined ? '' : ` (contract: ${CONTRACTS.get(contract.owner.id).name})`) +
    (bounty === undefined ? '' : ` (bounty: ${BOUNTIES.get(bounty.owner.id).name})`)
  );
}

/** Sleepers on `actor`'s floor the party has seen, nearest first. */
export function knownSleepers(state: RunState, actor: ActorEntity): ActorEntity[] {
  const out: ActorEntity[] = [];
  for (const id of getFloor(state, actor.floor).entities) {
    const e = state.entities[id];
    if (e?.actor !== undefined && e.actor.hp > 0 && isAsleep(e) && e.monster?.sighted === true) out.push(e as ActorEntity);
  }
  return out.sort((a, b) => distance(a.pos, actor.pos) - distance(b.pos, actor.pos) || a.id - b.id);
}

/**
 * The sleeper `actor` would strike first: the nearest within range that its habits, a contract or a
 * bounty make a target. One that only a bounty wants is passed over while the bounty limits hold
 * (`bountySleeperAllowed`), so a farther contract target is still found. The condition and the action
 * both ask here, so they agree.
 */
function ambushTarget(ctx: AiCtx): ActorEntity | null {
  const { state, actor } = ctx;
  const any = hasHabit(actor, HABIT_AMBUSHER.id);
  let forBounty: ((pos: Pos) => boolean) | undefined;
  const wanted = (sleeper: ActorEntity): boolean => {
    const wanting = killObjectives(state, sleeper.def);
    if (wanting.some((o) => o.owner.kind === 'contract')) return true;
    return wanting.length > 0 && (forBounty ??= bountySleeperAllowed(ctx))(sleeper.pos);
  };
  return knownSleepers(state, actor).find((s) => distance(s.pos, actor.pos) <= AMBUSHER_RANGE && (any || wanted(s))) ?? null;
}

// ---------------------------------------------------------------------------------------------
// Conditions

/** True for a monster asleep: the first rule of every sleeper. */
export const COND_ASLEEP = defineCondition({
  id: 'cond.asleep',
  name: 'Asleep',
  description: 'True while the monster is asleep.',
  parse: noParams,
  evaluate: ({ actor }) => (isAsleep(actor) ? { ok: true, detail: 'asleep' } : { ok: false, detail: '' }),
  describe: () => 'asleep',
});

/** True when a sleeper is worth striking first and nothing awake is in sight. Ambusher's gate, and the baseline's for quest targets. */
export const COND_SLEEPER_TARGET = defineCondition({
  id: 'cond.sleeper_target',
  name: 'Sleeper to strike',
  description: `True when a sleeping monster the party has seen is within ${AMBUSHER_RANGE} tiles and is a contract or bounty target (or, for an Ambusher, any sleeper), no awake enemy is in sight, and the adventurer is not running away. A sleeper that only a bounty wants is also left alone below half HP, while overloaded or rallying, on the way home or past the floor’s time, with contract work or something else more urgent, with an awake enemy seen a few turns ago, in an opened bonus section, and by an adventurer with Avoids combat.`,
  parse: noParams,
  evaluate(ctx) {
    const { state, actor } = ctx;
    if (actor.actor.faction !== 'party' || fleeingNow(state, actor) || habitYields(ctx) || errandFirst(ctx)) return { ok: false, detail: '' };
    if (visibleEnemies(state, actor).length > 0) return { ok: false, detail: '' };
    const target = ambushTarget(ctx);
    return target === null ? { ok: false, detail: '' } : { ok: true, detail: `${nameOf(target)} is asleep ${distance(target.pos, actor.pos)} tiles away` };
  },
  describe: () => 'a sleeping monster worth striking is close',
});

// ---------------------------------------------------------------------------------------------
// Rule actions

/** A sleeper does nothing. */
export const ACT_SLEEP = defineRuleAction({
  id: 'act.sleep',
  name: 'Sleep',
  description: 'Sleep through the turn. A sleeper wakes when a party member passes close and rolls badly against its stealth, when a fight breaks out nearby, or when it is hurt.',
  idle: true,
  parse: noParams,
  resolve: () => ({ request: { id: 'wait' }, detail: 'asleep' }),
  describe: () => 'sleep',
});

/** Walk up to the sleeper and strike it: `followMap` swings at it from the next tile. */
export const ACT_AMBUSH = defineRuleAction({
  id: 'act.ambush',
  name: 'Strike first',
  description: `Walk toward the nearest sleeping monster it has seen (within ${AMBUSHER_RANGE} tiles) and attack it in its sleep: the blow always hits and does double damage, and the sleeper and its group wake.`,
  parse: noParams,
  resolve(ctx: AiCtx): Resolved | null {
    const { state, actor } = ctx;
    const target = ambushTarget(ctx);
    if (target === null) return null;
    const paths = pathGridFor(ctx);
    const map = buildGoalMap(paths, [target.pos]);
    if (map.get(actor.pos.x, actor.pos.y) === UNREACHABLE) return null;
    const step = followMap(ctx, paths, map, `creeping up on the sleeping ${nameOf(target).replace(/^the /, '')}${wantedBy(state, target.def)}`);
    // Never queue behind or push past an ally for a sleeper: the baseline plays on instead.
    return step === null || step.request.id === 'swap' || step.request.id === 'wait' ? null : step;
  },
  describe: () => 'creep up on a sleeper and strike first',
});

/** Light-footed's route penalty: tiles near a sleeper the party has seen cost more, fading with distance. */
export function penalizeSleepers(ctx: AiCtx, paths: PathGrid): void {
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || stealthBonusOf(actor) <= 0) return;
  const sleepers = knownSleepers(state, actor);
  if (sleepers.length === 0) return;
  const { width, height, cost } = paths;
  for (const s of sleepers) {
    for (let y = Math.max(0, s.pos.y - LIGHT_FOOTED_AVOID_RADIUS); y <= Math.min(height - 1, s.pos.y + LIGHT_FOOTED_AVOID_RADIUS); y++) {
      for (let x = Math.max(0, s.pos.x - LIGHT_FOOTED_AVOID_RADIUS); x <= Math.min(width - 1, s.pos.x + LIGHT_FOOTED_AVOID_RADIUS); x++) {
        const i = y * width + x;
        const c = cost[i] as number;
        if (c === 0 || (x === actor.pos.x && y === actor.pos.y)) continue;
        const d = Math.max(Math.abs(x - s.pos.x), Math.abs(y - s.pos.y));
        const extra = Math.ceil(LIGHT_FOOTED_AVOID_PENALTY * (1 - d / (LIGHT_FOOTED_AVOID_RADIUS + 1)));
        if (extra > 0) cost[i] = Math.min(0xffff, c + extra);
      }
    }
  }
}

/** The sleep conditions, in registration order. */
export const SLEEP_CONDITIONS: readonly ConditionDef[] = [COND_ASLEEP, COND_SLEEPER_TARGET];

/** The sleep rule actions, in registration order. */
export const SLEEP_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_SLEEP, ACT_AMBUSH];

