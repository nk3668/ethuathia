/**
 * How the party goes out of its way for the bounties it took (ETH-031, CLAUDE.md §5.2 and §6):
 * `cond.bounty_target` and `act.seek_bounty { maxDetour }`. What there is to walk to comes from the
 * bounty's objective, never its id: a `killed` (or `died`) count names a monster, an `encounterUsed`
 * count something to use, such as a fountain. A count of anything else, and a `reach` objective,
 * has nothing to walk to. Route bounties pick the fork instead (`bounties.ts`, `bountyBranch`).
 *
 * A giver the party has seen and not used (ETH-030) is something to use too, after every bounty's own.
 * Nothing here reads what it holds.
 *
 * What comes first is in `bountyLimits.ts`. The baseline's row (`BOUNTY_BASELINE`) walks `BOUNTY_DETOUR` steps to use something. The *Bounty
 * hunter* habit's row walks farther, and to a kill target too: a sleeper the party has seen, or an
 * awake one in sight. A sleeper within reach of the baseline's `act.ambush` needs no habit,
 * and is held to the same limits.
 *
 * The habit row sits ahead of the whole baseline, so the condition is safe on its own: it yields to
 * everything more urgent, contract work included. Nothing reads a monster or a fountain the party
 * hasn't seen.
 */
import { BOUNTIES, BOUNTY_DETOUR, BOUNTY_GIVER_IDS, HABIT_BOUNTY_HUNTER } from '../../content';
import type { Pos } from '../../core';
import { hasHabit } from '../ai/habitParams';
import { aiPathGrid, followMap, nameOf } from '../ai/navigate';
import { engageDistance } from '../ai/tactics';
import { defineCondition, defineRuleAction } from '../ai/types';
import type { AiCtx, ParamParser, ResolveResult, Resolved, Rule } from '../ai/types';
import { visibleEnemies } from '../combat/rules';
import { knownSleepers } from '../combat/sleepRules';
import { knowsUsable, resolveUse } from '../floors/encounterRules';
import { encounterAt } from '../floors/encounters';
import { buildGoalMap, turnsTo, UNREACHABLE } from '../goalMap';
import type { ActorEntity, RunState } from '../state';
import { BOUNTY_MIN_HP_PERCENT, bountyKillAllowed, bountyYields, enemyAbout } from './bountyLimits';

/** Something an unfinished bounty gives the party to walk to. */
type Aim =
  | { kind: 'kill'; bounty: string; monster: string }
  /** `bounty` is `null` for a giver: nobody knows yet what it holds. */
  | { kind: 'use'; bounty: string | null; encounters: string[] | undefined; counted: readonly (number | string)[] };

/** What the unfinished bounties have the party walk to, in the order they were taken, then any giver (ETH-030). */
function aims(state: RunState): Aim[] {
  const own = state.domains.quests.objectives.flatMap((o): Aim[] => {
    if (o.owner.kind !== 'bounty' || o.status !== 'active' || o.spec.kind !== 'count') return [];
    const { event, match, distinct } = o.spec;
    const bounty = o.owner.id;
    const monster = event === 'killed' ? match?.victimDef : event === 'died' ? match?.def : undefined;
    if (typeof monster === 'string') return [{ kind: 'kill', bounty, monster }];
    if (event !== 'encounterUsed') return [];
    const encounter = match?.encounter;
    // `seen` holds the values already counted: with `distinct: 'feature'`, the fountains drunk from.
    return [{ kind: 'use', bounty, encounters: typeof encounter === 'string' ? [encounter] : undefined, counted: distinct === 'feature' ? (o.seen ?? []) : [] }];
  });
  return state.config.bountyEncounters === true ? [...own, { kind: 'use', bounty: null, encounters: [...BOUNTY_GIVER_IDS], counted: [] }] : own;
}

/** Keeps a walk to the encounters on this floor the bounty hasn't counted. */
function uncounted(state: RunState, actor: ActorEntity, counted: readonly (number | string)[]): (x: number, y: number) => boolean {
  return (x, y) => {
    const entity = encounterAt(state, actor.floor, { x, y });
    return entity === undefined || !counted.includes(entity.id);
  };
}

/** The actions of a role or habit that keeps its adventurer out of a fight: hanging back and avoiding it. */
const HANGS_BACK: readonly string[] = ['act.hang_back', 'act.avoid_fight'];

/**
 * Whether the adventurer's picks keep it back from a fight: a range option that engages from farther than
 * the next tile, or a role or habit that hangs back. From the picks alone, never from who stands where,
 * so a walk toward an enemy and the step back from it can't take turns.
 */
function standsBack(ctx: AiCtx): boolean {
  return engageDistance(ctx) > 1 || ctx.actor.ai.rules.some((r) => HANGS_BACK.includes(r.action.id));
}

/**
 * The kill targets the party may walk to: the awake ones in sight, and with no enemy about, the sleepers
 * it has seen. None in an opened bonus section outside a visit, as for any errand. None with *Avoids
 * combat*, and none while an enemy is about for whoever stands back (`standsBack`).
 */
function quarries(ctx: AiCtx, monster: string): ActorEntity[] {
  const { state, actor } = ctx;
  const about = enemyAbout(state, actor);
  if (about && standsBack(ctx)) return [];
  const awake = visibleEnemies(state, actor);
  const known = about ? awake : [...awake, ...knownSleepers(state, actor)];
  const allowed = bountyKillAllowed(state, actor);
  return known.filter((e) => e.def === monster && allowed(e.pos));
}

/** Whether `aim` has anything the actor could head for now, however far. */
function open(ctx: AiCtx, aim: Aim): boolean {
  const { state, actor } = ctx;
  if (aim.kind === 'kill') return hasHabit(actor, HABIT_BOUNTY_HUNTER.id) && quarries(ctx, aim.monster).length > 0;
  return !enemyAbout(state, actor) && knowsUsable(state, actor, aim.encounters, uncounted(state, actor, aim.counted));
}

export const COND_BOUNTY_TARGET = defineCondition({
  id: 'cond.bounty_target',
  name: 'Bounty target known',
  description:
    'True while the party has seen something an unfinished bounty asks for: a fountain it hasn’t counted or, for a Bounty hunter, ' +
    `a monster to kill, asleep or awake and in sight. Also while it has seen an unused giver: a captive’s cage, a leaning shrine or a last letter. Never while the adventurer is fleeing, below ${BOUNTY_MIN_HP_PERCENT}% HP, ` +
    'overloaded or rallying, nor while the party is heading out or past the time it should leave the floor, nor while there is ' +
    'contract work or something else more urgent, such as an ability ready to use or a shot. With an awake enemy that can hurt the party in sight, or seen ' +
    'a few turns ago, only an awake target counts, and none for an adventurer whose range option stands back or whose role hangs back or ' +
    'scouts. With Avoids combat, no monster counts at all.',
  parse: (raw) => (raw === undefined || raw === null ? undefined : 'Takes no parameters'),
  evaluate(ctx) {
    const no = { ok: false, detail: '' } as const;
    const { state, actor } = ctx;
    // Without a bounty, or givers to find one with, this reads nothing more.
    if ((state.domains.quests.bounties === undefined && state.config.bountyEncounters !== true) || actor.actor.faction !== 'party') return no;
    if (!aims(state).some((aim) => open(ctx, aim)) || bountyYields(ctx)) return no;
    return { ok: true, detail: '' };
  },
  describe: () => 'something a bounty asks for has been seen',
});

const parseDetour: ParamParser<{ maxDetour: number }> = (raw) => {
  if (raw === undefined || raw === null) return { maxDetour: BOUNTY_DETOUR };
  if (typeof raw !== 'object' || Array.isArray(raw)) return 'Params must be an object';
  const unknown = Object.keys(raw).find((k) => k !== 'maxDetour');
  if (unknown !== undefined) return `Unknown parameter "${unknown}"`;
  const { maxDetour = BOUNTY_DETOUR } = raw as Record<string, unknown>;
  if (typeof maxDetour !== 'number' || !Number.isInteger(maxDetour) || maxDetour < 0) return '"maxDetour" must be a whole number of steps';
  return { maxDetour };
};

/** Walk toward the cheapest of the kill targets within `maxDetour` steps. The baseline fights it once adjacent. */
function closeOn(ctx: AiCtx, monster: string, maxDetour: number): Resolved | null {
  const { actor } = ctx;
  const paths = aiPathGrid(ctx);
  let best: { map: ReturnType<typeof buildGoalMap>; cost: number; target: ActorEntity; pos: Pos } | null = null;
  for (const target of quarries(ctx, monster)) {
    const map = buildGoalMap(paths, [target.pos]);
    const cost = map.get(actor.pos.x, actor.pos.y);
    if (cost !== UNREACHABLE && cost <= maxDetour && (best === null || cost < best.cost)) best = { map, cost, target, pos: target.pos };
  }
  if (best === null) return null;
  const away = turnsTo(paths, best.map, actor.pos, best.cost);
  const step = followMap(ctx, paths, best.map, `going for ${nameOf(best.target)}, ${away} ${away === 1 ? 'turn' : 'turns'} away`);
  // Never push past or queue behind an ally: the baseline plays on instead.
  return step === null || step.request.id === 'swap' || step.request.id === 'wait' ? null : step;
}

export const ACT_SEEK_BOUNTY = defineRuleAction({
  id: 'act.seek_bounty',
  name: 'Go after a bounty',
  description:
    'Walk to what an unfinished bounty asks for, if it is close enough: a fountain it hasn’t counted, skipping one whose last ' +
    'tasted draught was harmful, and use it. A Bounty hunter also walks to a monster to kill. Bounties are tried in the order taken, ' +
    'then an unused captive’s cage, leaning shrine or last letter.',
  parse: parseDetour,
  resolve(ctx, { maxDetour }): ResolveResult {
    const { state, actor } = ctx;
    let skipped: string | undefined;
    for (const aim of aims(state)) {
      if (!open(ctx, aim)) continue;
      const step =
        aim.kind === 'kill'
          ? closeOn(ctx, aim.monster, maxDetour)
          : resolveUse(ctx, { maxDetour, ...(aim.encounters === undefined ? {} : { kinds: aim.encounters }) }, uncounted(state, actor, aim.counted));
      if (step === null) continue;
      if (!('request' in step)) {
        skipped = step.skipped;
        continue;
      }
      // A giver's bounty stays unnamed: it is secret until the use.
      return aim.bounty === null ? step : { ...step, detail: `${step.detail} (bounty: ${BOUNTIES.get(aim.bounty).name})` };
    }
    return skipped === undefined ? null : { skipped };
  },
  describe: () => 'go after a bounty',
});

/** The baseline's row: after the loot rules, before regrouping. Indexed after `UNDERFOOT_BASELINE`. */
export const BOUNTY_BASELINE: readonly [Rule] = [{ condition: { id: COND_BOUNTY_TARGET.id }, action: { id: ACT_SEEK_BOUNTY.id, params: { maxDetour: BOUNTY_DETOUR } }, enabled: true }];
