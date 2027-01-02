/**
 * The decision engine (docs/ARCHITECTURE.md §4): one rule walker for every AI-driven actor.
 *
 * An actor's rules are checked top to bottom, then the baseline rules after them. The first
 * enabled rule whose condition holds and whose action resolves to something the actor can do
 * right now is taken, and a `ruleFired` event records which rule it was and why. The baseline is
 * an ordinary rule list over ordinary conditions and rule actions: nothing is special-cased.
 *
 * Before walking the rules the engine checks for progress (stuck detection): if the actor has
 * neither moved nor seen anything new for `STUCK_TURNS` decisions while working toward a goal,
 * the rule behind that goal is dropped for `DROP_TURNS` turns, a `stuck` event says so, and the
 * walk picks something else. Loot work (sorting a pile on the spot, or queueing behind a member
 * doing so) has its own, longer count, `LOOT_STUCK_TURNS` (ETH-337). Waiting counts too (ETH-113): if an adventurer spends
 * `WAIT_STUCK_TURNS` decisions in a row waiting on a rule such as gathering at the stairs while
 * nobody in the party moves, that rule is dropped the same way, so a blocker nobody deals with
 * can't hang a run without a trace. Repeated flee/return cycles are caught too (ETH-189), by counting
 * flights rather than watching position.
 */
import { isCompanion } from '../combat/companionParts';
import type { Pos } from '../../core';
import { validateAction } from '../actions';
import type { ActionRequest } from '../actions';
import type { Emit } from '../events';
import { ITEMS_BASELINE_LOOT, ITEMS_BASELINE_RECOVER, ITEMS_BASELINE_URGENT } from '../items/rules';
import { ITEMS_BASELINE_PREFIGHT } from '../items/foodRules';
import { RALLY_BASELINE, rallies, updateRally } from '../combat/rally';
import { checkSectionVisit } from '../floors/sectionVisit';
import { SECTION_BASELINE } from '../floors/sectionVisitRules';
import { registerInvariant } from '../invariants';
import { checkEscort, escortProblem, noteEscortRest } from '../combat/escort';
import { cycleHopeless } from '../combat/recover';
import { FLEE_CYCLE_LIMIT, FLEE_HOPELESS_RECOVER_PERCENT, FLEE_REST_TURNS } from '../combat/fleeConfig';
import { fleeReleaseOf } from './stanceParams';
import { isBoxedIn } from '../combat/escape';
import { checkFutileFlee, futileProblem } from '../combat/futileFlee';
import { checkDeclinedTile, declinedProblem } from './declined';
import { checkFloorNet, floorNetProblem } from './floorNet';
import { noteZoneChoice, zoneDodgeProblem } from '../combat/zoneAi';
import { frontFirst } from '../combat/frontFirst';
import { FRONT_BASELINE } from '../combat/tacticRoles';
import { onBurningVent, turnBack, VENT_BASELINE, ventRetreat, walkWouldKill } from '../combat/ventAi';
import { noteHuntChoice, zoneHuntProblem } from '../combat/zoneHunt';
import { noteHoldChoice, zoneHoldAhead, zoneHoldProblem } from '../combat/zoneHold';
import { hpPercent } from '../combat/rules';
import { FEARED_STATUS_RULE, MONSTER_STATUS_RULES } from '../combat/statusAi';
import { isDormant } from '../combat/wake';
import { isWounded, updateThreatMemory } from '../combat/threat';
import { fightAhead, isLooting, lootAhead, nameOf, rushYieldsToRetreat } from './navigate';
import { fountainYieldsToStairs } from './stanceRules';
import { explored } from '../perception';
import { QUESTS_BASELINE } from '../quests/rules';
import { FETCH_BASELINE, noteFetchChoice, UNDERFOOT_BASELINE } from '../quests/fetchRules';
import { checkContractFoe, FOE_BASELINE } from '../quests/foeRules';
import { BOUNTY_BASELINE } from '../quests/bountyRules';
import { CURSE_BASELINE } from '../floors/curseRules';
import { noteTrapWait, TRAP_BASELINE, trapOverride } from '../traps/rules';
import { CONDITIONS, RULE_ACTIONS } from '../registries';
import type { Decide } from '../step';
import type { EntityId, RunState } from '../state';
import { takeGearOrder } from './gearOrder';
import { takeGiveOrder } from './giveOrder';
import { optionName, resolveTactics, stalePicks } from './tactics';
import type { AiActor, AiCtx, AiMemory, Resolved, Rule, RuleRef, ThreatMark } from './types';

/** Decisions in a row without progress after which the current goal is dropped. */
export const STUCK_TURNS = 10;

/**
 * The same limit for loot work (ETH-337): picking up on the spot, dropping, equipping or salvaging moves nothing and sees
 * nothing new, yet a big pile takes well over `STUCK_TURNS` decisions, and so does queueing behind whoever is sorting it.
 */
export const LOOT_STUCK_TURNS = 50;

/**
 * Turns a boxed-in rest must go without raising HP before saying it is stuck (ETH-220):
 * strictly above `RECOVERY_INTERVAL` (12), so resting that begins on `12k + 1` still gets
 * a natural recovery tick before this check fires.
 */
export const BOXED_STUCK_TURNS = 13;

/** How far (in tiles, either axis) an actor may stray from where it started counting and still count as not moving. */
export const LOITER_RADIUS = 1;

/**
 * Decisions in a row spent waiting (by an idle rule other than the plain `act.wait`) with nobody
 * in the party moving, after which that rule is dropped like a goal (ETH-113). Far above
 * `STUCK_TURNS`: waiting for the party to gather is normal, but not this long with nobody coming.
 */
export const WAIT_STUCK_TURNS = 50;

/** The baseline's last resort, "nothing else to do": waiting on it never counts as stuck. */
const PLAIN_WAITS: ReadonlySet<string> = new Set(['act.wait', 'act.rest', 'act.wait_for_ally', 'act.go_back_for_ally', 'act.wait_before_foe', 'act.hold_for_contract_foe', 'act.wait_at_trap']);

/** How many turns a dropped goal's rule is skipped for. */
export const DROP_TURNS = 20;

/**
 * The built-in rules every adventurer falls back on after its own (CLAUDE.md §5.3), in order:
 * quaff healing below 35% HP and drop what is worth least for its weight when overloaded (items, ETH-061);
 * back off after getting stuck (not while the floor net can act, ETH-407); once the floor's turn budget has run out for good, head for the stairs (ETH-322); below `BASELINE_FLEE_PERCENT`% HP with a threat in sight, flee (and keep
 * fleeing until HP is back to `FLEE_RELEASE_PERCENT`% or no threat has been seen for `FLEE_CALM_TURNS`,
 * ETH-148) if there is an escape route (`act.flee` can't be done otherwise, so a cornered adventurer
 * fights on); attack an adjacent enemy (combat, ETH-060); strike first at a sleeper a contract or bounty wants dead (ETH-097); rush a caster in sight that has you in
 * bolt range (ETH-040); hurt with no threat in sight, eat a ration (ETH-187); once the party has turned back, climb
 * out with it (waiting at the stairs up for the others); walk back to the party's lead when more
 * than `PARTY_LEASH` tiles from it (ETH-145); on the way out, go back for a member resting because it cannot get past a
 * foe and escort it out (ETH-370, `src/sim/combat/escort.ts`); heading home with the contracts done, pick up seen
 * contract items on the way, or a relic underfoot on any retreat (ETH-027, ETH-431, `src/sim/quests/fetchRules.ts`); once every contract is complete, turn
 * back and leave, and fetch a contract's item (the relic) once the party has seen it, however far
 * (quests, ETH-024, `src/sim/quests/rules.ts`); head down without waiting once the
 * floor's turn cap is spent; below half HP with no healing potion, drink from a known fountain
 * (ETH-072); pick up wanted items a few steps away (items, ETH-061); make a short detour for a bounty the party took, such
 * as drinking from a fountain it has seen (ETH-031, `src/sim/quests/bountyRules.ts`); explore the frontier; once
 * nothing is left to explore, go down the stairs with the party, waiting at them until everyone
 * on the floor has gathered; on the bottom floor with nothing left to do, turn back and leave (a
 * retreat, since the contracts are not done); otherwise wait. The floors conditions and rule
 * actions are in `src/sim/floors/rules.ts` (encounters in `src/sim/floors/encounterRules.ts`), the
 * heading-out ones in `src/sim/run/rules.ts`, the items ones in `src/sim/items/rules.ts`, the
 * combat ones in `src/sim/combat/rules.ts`. Only adventurers use the baseline: monsters follow
 * their def's rules alone.
 */
export const BASELINE_RULES: readonly Rule[] = [
  // Class abilities (ETH-037): the best one that fits right now, before potions (they renew, potions don't).
  // Null for an adventurer with none; while running, only heals and escapes count.
  { condition: { id: 'cond.always' }, action: { id: 'act.cast_ability' }, enabled: true },
  // Corpses (ETH-179): urgent in-reach feeding for races that consume the fallen (no-op for others).
  { condition: { id: 'cond.needs_healing' }, action: { id: 'act.consume_corpse' }, enabled: true },
  // Items (ETH-061): quaff healing when hurt, drop what is worth least for its weight when overloaded.
  ...ITEMS_BASELINE_URGENT,
  { condition: { id: 'cond.stuck' }, action: { id: 'act.back_off' }, enabled: true },
  // The floor's turn budget ran out with no kill or new ground for a while (ETH-322): head for the stairs whatever below keeps firing.
  { condition: { id: 'cond.floor_budget_spent' }, action: { id: 'act.floor_net' }, enabled: true },
  { condition: { id: 'cond.fleeing' }, action: { id: 'act.flee' }, enabled: true },
  // Ground zones (ETH-209): step out of any harmful ground zone.
  { condition: { id: 'cond.in_harmful_zone' }, action: { id: 'act.leave_zone' }, enabled: true },
  // Ranged weapons (ETH-208): a change of Range pick applies at once, fight or no fight.
  { condition: { id: 'cond.always' }, action: { id: 'act.wield_by_pick' }, enabled: true },
  // Range options (ETH-193): keep the preferred engagement distance while an ally holds the front.
  // Always null at Front line (the default) and with nobody up front, so it changes nothing then.
  { condition: { id: 'cond.always' }, action: { id: 'act.hold_range' }, enabled: true },
  { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' }, enabled: true },
  // Ground zones (ETH-323): while not dodging a damage-free zone any more, go for the foe that laid it. After the fight in reach, before shooting.
  { condition: { id: 'cond.zone_owner_in_sight' }, action: { id: 'act.hunt_zone_owner' }, enabled: true },
  // Ranged weapons (ETH-208): shoot a foe in the line of fire; null with no ranged weapon in hand.
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.shoot' }, enabled: true },
  // Sleeping monsters (ETH-097): walk up to a sleeper that a contract or bounty wants dead and strike it first. Null for any other sleeper,
  // and for one only a bounty wants while a bounty limit holds (ETH-031).
  { condition: { id: 'cond.sleeper_target' }, action: { id: 'act.ambush' }, enabled: true },
  // Combat roles (ETH-040): rush a caster that can bolt you rather than stand under fire.
  { condition: { id: 'cond.in_bolt_range' }, action: { id: 'act.rush_caster' }, enabled: true },
  // Ground zones (ETH-209): when hurt, step into a nearby helpful zone before seeking corpses or rations.
  { condition: { id: 'cond.hurt_near_helpful_zone' }, action: { id: 'act.seek_helpful_zone' }, enabled: true },
  // Recovery (ETH-187, ETH-179): hurt with nothing in sight, seek a nearby fresh corpse first, else eat a ration.
  { condition: { id: 'cond.hurt_calm', params: { percent: 85 } }, action: { id: 'act.seek_corpse' }, enabled: true },
  ...ITEMS_BASELINE_RECOVER,
  // Food (ETH-054): a tough foe in sight and not yet adjacent: eat the best buff meal first.
  ...ITEMS_BASELINE_PREFIGHT,
  // Fleeing with nowhere left to run: hold still rather than walk back toward the threat (ETH-148).
  { condition: { id: 'cond.fleeing' }, action: { id: 'act.hold_position' }, enabled: true },
  // On the way out with a foe it can't get past: rest rather than loop flee / walk back (ETH-154).
  { condition: { id: 'cond.cycle_blocked_leaving' }, action: { id: 'act.rest' }, enabled: true },
  // Resurrection (ETH-173): swing by a reachable fallen ally on this floor before leaving or exploring further.
  { condition: { id: 'cond.can_revive_ally' }, action: { id: 'act.seek_fallen_ally' }, enabled: true },
  // On the way out with a member resting because it can't get past a foe (ETH-370): it sets off once the others are
  // back with it, they walk to it, and they stay by it on the way. Nobody gathers at the stairs without it.
  { condition: { id: 'cond.being_escorted' }, action: { id: 'act.head_out_escorted' }, enabled: true },
  { condition: { id: 'cond.ally_stranded' }, action: { id: 'act.go_back_for_ally' }, enabled: true },
  { condition: { id: 'cond.escorting' }, action: { id: 'act.escort_ally' }, enabled: true },
  { condition: { id: 'cond.heading_out' }, action: { id: 'act.retreat_run' }, enabled: true },
  { condition: { id: 'cond.heading_out' }, action: { id: 'act.gather', params: { dir: 'up' } }, enabled: true },
  // Quests (ETH-024): once every contract is complete, head out; fetch a contract item once seen.
  ...QUESTS_BASELINE,
  { condition: { id: 'cond.floor_overstayed' }, action: { id: 'act.descend', params: { regroup: false } }, enabled: true },
  { condition: { id: 'cond.hurt_no_healing', params: { below: 50 } }, action: { id: 'act.use_encounter', params: { kinds: ['encounter.fountain'] } }, enabled: true },
  // Fled the same trouble over and over without recovering: rest instead of walking back (ETH-189).
  { condition: { id: 'cond.recovering' }, action: { id: 'act.rest' }, enabled: true },
  // Wounded with no healing and a threat on every way forward: rest rather than walk past it (ETH-154).
  { condition: { id: 'cond.boxed_in' }, action: { id: 'act.rest' }, enabled: true },
  // ...and the rest of the party stays with whoever is resting rather than walking off (ETH-189).
  { condition: { id: 'cond.ally_resting' }, action: { id: 'act.wait_for_ally' }, enabled: true },
  // Items (ETH-061): pick up wanted items a short detour away.
  ...ITEMS_BASELINE_LOOT,
  // Cohesion (ETH-145): while there is still ground to explore, stay near the party's lead rather
  // than fight alone. Below every errand and above exploring, so it never fights the descent.
  { condition: { id: 'cond.party_scattered' }, action: { id: 'act.regroup' }, enabled: true },
  { condition: { id: 'cond.always' }, action: { id: 'act.explore' }, enabled: true },
  { condition: { id: 'cond.always' }, action: { id: 'act.descend' }, enabled: true },
  { condition: { id: 'cond.always' }, action: { id: 'act.gather' }, enabled: true },
  // Don't treat a temporarily dropped Explore as "bottom floor complete, abort the run": wait out
  // the drop instead (ETH-145).
  // Nowhere else to go but past the foe it keeps fleeing: rest until HP is back (ETH-189).
  { condition: { id: 'cond.cycle_blocked' }, action: { id: 'act.rest' }, enabled: true },
  { condition: { id: 'cond.stuck' }, action: { id: 'act.wait' }, enabled: true },
  { condition: { id: 'cond.bottom_floor' }, action: { id: 'act.retreat_run' }, enabled: true },
  { condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true },
];

/**
 * Where the Rally on bosses rule (ETH-238, ETH-274, `RALLY_BASELINE`) sits: right after `act.attack_adjacent`,
 * ahead of shooting, ambushing, rushing casters, recovery and pre-fight food, while keeping urgent survival rules
 * and adjacent melee above it. It is an extra baseline rule, in force only for an adventurer whose picked formation
 * rallies, so it takes the index just past `BASELINE_RULES` and every other rule keeps its own: a run that never
 * picks the formation is unchanged.
 */
const RALLY_AFTER = BASELINE_RULES.findIndex((r) => r.action.id === 'act.attack_adjacent');

/**
 * Where the bonus section rule (ETH-376, `SECTION_BASELINE`) is evaluated: after the loot rules and before regrouping.
 * Like Rally it is indexed past the baseline (after Rally's), so no other rule's index moves.
 */
const SECTION_BEFORE = BASELINE_RULES.findIndex((r) => r.action.id === 'act.regroup');
const SECTION_INDEX = BASELINE_RULES.length + RALLY_BASELINE.length;
/** Its second row, a wait ahead of the bottom floor's way home, takes the index after; its third, the reward's (ETH-383), the next. */
const SECTION_WAIT_BEFORE = BASELINE_RULES.findIndex((r) => r.condition.id === 'cond.bottom_floor');

/** Indexed compatibility layouts for v58 saves from before ETH-370, ETH-323 and ETH-322.
 * Rally uses the length of each historical baseline, independently of its evaluation order.
 */
const VENT_INDEX = SECTION_INDEX + SECTION_BASELINE.length;
/** Where a Tank's hold behind an ally (ETH-421, `FRONT_BASELINE`) is evaluated, and its index: after the vent rule's. */
const FRONT_BEFORE = BASELINE_RULES.findIndex((r) => r.action.id === 'act.hold_position');
const FRONT_INDEX = VENT_INDEX + VENT_BASELINE.length;
/**
 * Where a slay contract's rows sit (ETH-026, `FOE_BASELINE`): resting and hunting just above exploring, staying on the
 * floor just above going down. Indexed after the hold's.
 */
const FOE_BEFORE = BASELINE_RULES.findIndex((r) => r.action.id === 'act.explore');
const FOE_HOLD_BEFORE = BASELINE_RULES.findIndex((r) => r.action.id === 'act.descend' && r.condition.id === 'cond.always');
const FOE_INDEX = FRONT_INDEX + FRONT_BASELINE.length;
/** The fetch of contract items on the way home (ETH-027, `FETCH_BASELINE`): just above the walk home. Indexed after the slay rows. */
const FETCH_BEFORE = BASELINE_RULES.findIndex((r) => r.condition.id === 'cond.heading_out');
const FETCH_INDEX = FOE_INDEX + FOE_BASELINE.length;
/**
 * Where the trap rows sit (ETH-046, `TRAP_BASELINE`): going to disarm and searching are checked just before the party
 * heads out, ahead of the fetch, and the override is applied over any step (`chooseRule`). Indexed after the fetch row.
 */
const TRAP_BEFORE = BASELINE_RULES.findIndex((r) => r.condition.id === 'cond.heading_out');
const TRAP_INDEX = FETCH_INDEX + FETCH_BASELINE.length;
/** The pickup of a `recover` item underfoot (ETH-431, `UNDERFOOT_BASELINE`): right after the fetch. Indexed after the trap rows. */
const UNDERFOOT_INDEX = TRAP_INDEX + TRAP_BASELINE.length;
/** The bounty detour (ETH-031, `BOUNTY_BASELINE`): after the loot rules and any bonus section visit, before regrouping. Indexed after the underfoot row. */
const BOUNTY_INDEX = UNDERFOOT_INDEX + UNDERFOOT_BASELINE.length;
/** Mid-run cursed bargains (ETH-105, `CURSE_BASELINE`): right after the bounty detour, before regrouping. Indexed after the bounty row. */
const CURSE_INDEX = BOUNTY_INDEX + BOUNTY_BASELINE.length;
const currentBaseline = [...BASELINE_RULES, ...RALLY_BASELINE, ...SECTION_BASELINE, ...VENT_BASELINE, ...FRONT_BASELINE, ...FOE_BASELINE, ...FETCH_BASELINE, ...TRAP_BASELINE, ...UNDERFOOT_BASELINE, ...BOUNTY_BASELINE, ...CURSE_BASELINE];

/** The baseline rule a `RuleRef` index names, the extra ones past `BASELINE_RULES` included. */
export function baselineRuleAt(index: number): Rule | undefined {
  return currentBaseline[index];
}
const ESCORT_ACTIONS: ReadonlySet<string> = new Set(['act.head_out_escorted', 'act.go_back_for_ally', 'act.escort_ally']);
const beforeEscort = currentBaseline.filter((rule) => !ESCORT_ACTIONS.has(rule.action.id));
const beforeFloorNet = beforeEscort.filter((rule) => rule.action.id !== 'act.floor_net');
const beforeZoneHunt = beforeFloorNet.filter((rule) => rule.action.id !== 'act.hunt_zone_owner');
const historicalBaselines = [beforeZoneHunt, beforeFloorNet, beforeEscort];

function baselineMatches(entry: { rule: RuleRef; action: string }): boolean {
  return currentBaseline[entry.rule.index]?.action.id === entry.action;
}

/** Repair a saved baseline reference in place; false means its original row is unknown. */
function restoreBaseline(entry: { rule: RuleRef; action: string } | null): boolean {
  // A current index/action pair wins: older rows can collide with it and v58 has no layout marker.
  if (entry === null || entry.rule.set !== 'baseline' || baselineMatches(entry)) return true;
  const matches = new Set<number>();
  for (const layout of historicalBaselines) {
    const oldRule = layout[entry.rule.index];
    if (oldRule?.action.id === entry.action) matches.add(currentBaseline.indexOf(oldRule));
  }
  if (matches.size !== 1) return false;
  entry.rule.index = [...matches][0] as number;
  return true;
}

/** Restore remembered goals before a loaded run can make another decision (ETH-334). */
export function restoreBaselineMemory(state: RunState): void {
  for (const entity of Object.values(state.entities)) {
    if (entity.adventurer === undefined || entity.ai === undefined) continue;
    const memory = entity.ai.memory;
    if (!restoreBaseline(memory.dropped)) memory.dropped = null;
    if (!restoreBaseline(memory.intent)) {
      memory.intent = null;
      memory.still = 0;
      delete memory.loot;
      memory.waited = 0;
      memory.waitingFor = null;
    }
  }
}

/** The rule a decision took, and what it asked for. */
export interface Choice {
  rule: RuleRef;
  /** The condition's and the rule action's ids. */
  condition: string;
  action: string;
  request: ActionRequest;
  /** The readable reason, e.g. "Explore: heading for unexplored ground 6 turns away". */
  detail: string;
  /** Who the action waits on to get out of the way, if anyone (`AiMemory.waitingFor`). */
  waitingFor: EntityId | null;
  /** The tile the action is heading for or targeting, if any (`Intent.goal`, ETH-019). */
  goal?: Pos;
  /** This result is a deliberate wait (`Resolved.idle`). */
  idle?: true;
  /** Reasons earlier rules (or skipped options on this rule) passed (ETH-094). */
  skipped?: readonly string[];
  /** Set when the decision waits for a damaging ground zone to fade: the zone name (ETH-328). */
  zoneHold?: Resolved['zoneHold'];
}

/**
 * The default `Decide` for `step`. Actors with an AI part get the engine: stuck detection, then
 * the first rule that applies, traced with `ruleFired`. Actors without one wait.
 *
 * Party members get all of it. Monsters (anything not in the party) run their own rules the same
 * way and remember their intent, but skip stuck detection and the `ruleFired` trace: the trace
 * explains the party's choices, and a floor of monsters would bury it.
 */
export const ruleDecide: Decide = ({ state, actor, emit }) => {
  if (actor.ai === undefined) return { id: 'wait' };
  const aiActor = actor as AiActor;
  const traced = state.party.includes(actor.id);
  // The player's gear order comes before any rule (ETH-215).
  if (aiActor.ai.order !== undefined && traced) {
    const ordered = takeGearOrder(state, aiActor, emit);
    if (ordered !== null) return ordered;
  }
  // ...then a hand-over the player ordered (ETH-216).
  if (aiActor.ai.give !== undefined && traced) {
    const given = takeGiveOrder(state, aiActor, emit);
    if (given !== null) return given;
  }
  const ctx: AiCtx =
    aiActor.ai.tactics === undefined ? { state, actor: aiActor } : { state, actor: aiActor, tactics: resolveTactics(aiActor.ai.tactics, aiActor.adventurer?.classId) };
  const memory = ctx.actor.ai.memory;
  const partyStill = traced && checkProgress(ctx, emit);
  if (traced) {
    updateThreatMemory(state, ctx.actor);
    checkFleeCycle(ctx, emit);
    checkFutileFlee(ctx, emit, () => BASELINE_RULES.findIndex((r) => r.action.id === 'act.flee'));
    checkEscort(ctx);
    checkBoxedIn(ctx, emit);
    checkFloorNet(ctx, emit, () => BASELINE_RULES.findIndex((r) => r.action.id === 'act.floor_net'));
    checkDeclinedTile(ctx);
    checkSectionVisit(ctx, emit);
    checkContractFoe(ctx, emit);
    updateRally(state, ctx.actor, emit);
  }

  let choice = chooseRule(ctx);
  // Picks naming an option the content no longer has play the default instead; say so (ETH-162).
  const stale = traced && aiActor.ai.tactics !== undefined ? stalePicks(aiActor.ai.tactics) : [];
  if (stale.length > 0 && choice !== null) {
    const note = `tactic ${stale.join(', ')} is not available, using the default`;
    choice = { ...choice, detail: `${choice.detail}; ${note}`, skipped: [...(choice.skipped ?? []), note] };
  }
  // Waiting too long with nobody moving drops the waiting rule; choose again without it.
  if (traced && choice !== null && countWaiting(ctx, choice, partyStill, emit)) choice = chooseRule(ctx);
  memory.waitingFor = choice?.waitingFor ?? null;
  if (traced && choice !== null) {
    noteZoneChoice(ctx, choice.action, choice.rule, emit);
    noteHuntChoice(ctx, choice.action, choice.request.id, choice.rule, emit);
    noteHoldChoice(ctx, choice.zoneHold, choice.rule, emit);
    if (choice.action === 'act.wait_at_trap' && choice.request.id === 'wait' && choice.goal !== undefined) noteTrapWait(ctx, choice.goal);
    noteEscortRest(ctx, choice.condition);
    noteFetchChoice(ctx, choice.action, choice.request.id);
  }
  if (choice === null) {
    memory.intent = null;
    return { id: 'wait' };
  }
  memory.intent = {
    rule: { ...choice.rule },
    action: choice.action,
    detail: choice.detail,
    ...(choice.goal === undefined ? {} : { goal: { x: choice.goal.x, y: choice.goal.y } }),
    ...(choice.idle === true ? { idle: true as const } : {}),
    ...(choice.zoneHold === undefined ? {} : { zoneHold: true as const }),
  };
  if (!traced) return choice.request;
  emit({
    type: 'ruleFired',
    actor: actor.id,
    rule: { ...choice.rule },
    condition: choice.condition,
    action: choice.action,
    detail: choice.detail,
    ...(choice.skipped === undefined ? {} : { skipped: choice.skipped }),
  });
  return choice.request;
};

/**
 * The decision for `ctx.actor`: the first rule that applies (`firstRule`), unless it would leave the actor standing on a
 * fire vent, when getting off takes its place (ETH-311, `ventRetreat`). Changes nothing.
 */
export function chooseRule(ctx: AiCtx): Choice | null {
  const choice = chooseBeforeTraps(ctx);
  if (isCompanion(ctx.actor)) return choice;
  // A step onto a known trap means it blocks the only way (ETH-046): disarm it, or wait for whoever will.
  const trap = trapOverride({ ...ctx, cache: { floor: ctx.actor.floor } }, choice?.request ?? null, choice?.action ?? null, choice?.condition ?? null);
  if (trap === null || validateAction(ctx.state, ctx.actor, trap.request) !== null) return choice;
  const [row] = TRAP_BASELINE as readonly [Rule, Rule, Rule];
  return {
    rule: { set: 'baseline', index: TRAP_INDEX },
    condition: row.condition.id,
    action: row.action.id,
    request: trap.request,
    detail: `${RULE_ACTIONS.get(row.action.id).name}: ${trap.detail}`,
    waitingFor: trap.waitingFor ?? null,
    ...(trap.goal === undefined ? {} : { goal: { x: trap.goal.x, y: trap.goal.y } }),
    ...(trap.idle === true ? { idle: true as const } : {}),
    ...(choice?.skipped === undefined ? {} : { skipped: choice.skipped }),
  };
}

function chooseBeforeTraps(ctx: AiCtx): Choice | null {
  const own: AiCtx = { ...ctx, cache: { floor: ctx.actor.floor } };
  let choice = firstRule(ctx);
  // A walk onto vents that would kill: from dry ground, decide again with them shut; from a vent, get off.
  const fatal = (c: Choice | null): boolean => c !== null && c.action !== 'act.flee' && c.action !== 'act.flee_fear' && walkWouldKill(own, c.request, c.goal);
  let turned: Resolved | null = null;
  if (fatal(choice)) {
    if (onBurningVent(own)) turned = turnBack(own);
    else {
      choice = firstRule(ctx, true);
      if (fatal(choice)) choice = null;
    }
  }
  const off = turned ?? ventRetreat(own, choice?.request ?? null, choice?.action ?? null);
  if (off === null || validateAction(ctx.state, ctx.actor, off.request) !== null) return choice;
  const [row] = VENT_BASELINE as readonly [Rule];
  return {
    rule: { set: 'baseline', index: VENT_INDEX },
    condition: row.condition.id,
    action: row.action.id,
    request: off.request,
    detail: `${RULE_ACTIONS.get(row.action.id).name}: ${off.detail}`,
    waitingFor: null,
    ...(off.goal === undefined ? {} : { goal: { x: off.goal.x, y: off.goal.y } }),
    ...(choice?.skipped === undefined ? {} : { skipped: choice.skipped }),
  };
}

/**
 * The first rule, the actor's own and then the baseline, that is enabled, isn't a dropped goal,
 * names a known condition and rule action, has its condition hold, and resolves to an action
 * that passes `validateAction`. `null` if none does. Changes nothing.
 */
function firstRule(ctx: AiCtx, dryOnly = false): Choice | null {
  const { state, actor } = ctx;
  const dctx: AiCtx = { ...ctx, cache: { floor: actor.floor, ...(dryOnly ? { dryOnly: true as const } : {}) } };
  const notes: string[] = [];
  for (const [rule, ref] of rulesOf(actor)) {
    if (!rule.enabled || isDropped(state, actor.ai.memory, ref)) continue;
    if (!CONDITIONS.has(rule.condition.id) || !RULE_ACTIONS.has(rule.action.id)) continue;
    const condition = CONDITIONS.get(rule.condition.id);
    const held = condition.evaluate(dctx, rule.condition.params);
    if (!held.ok) continue;
    const action = RULE_ACTIONS.get(rule.action.id);
    // A Tank's place at the front comes before some rules above the hold (ETH-445).
    let resolved = rushYieldsToRetreat(dctx, ref, action.id, frontFirst(dctx, action.id, action.resolve(dctx, rule.action.params)));
    // A hurt walk to a fountain yields to Delve's stairs when it is too far past a threat in sight, or was given up on (ETH-473).
    if (action.id === 'act.use_encounter' && (rule.condition.id === 'cond.delve_fountain' || (ref.set === 'baseline' && rule.condition.id === 'cond.hurt_no_healing'))) {
      resolved = fountainYieldsToStairs(dctx, rule, resolved);
    }
    if (resolved === null) continue;
    if (!('request' in resolved)) {
      // A tactic option says which option passed: "Healer: no healing to use, carrying on as normal".
      const note = rule.option === undefined ? resolved.skipped : `${optionName(rule.option)}: ${resolved.skipped}`;
      if (resolved.skipped !== '' && !notes.includes(note)) notes.push(note);
      continue;
    }
    if (validateAction(state, actor, resolved.request) !== null) continue;
    if (resolved.skipped !== undefined && resolved.skipped !== '' && !notes.includes(resolved.skipped)) {
      notes.push(resolved.skipped);
    }
    const because = held.detail === '' ? '' : ` (${held.detail})`;
    const skipped = notes.length === 0 ? '' : `; ${notes.join('; ')}`;
    // A row from a tactic option (ETH-162) names the option: "Healer: using a potion of healing".
    const credit = rule.option ?? resolved.option;
    const what = credit === undefined ? `${resolved.label ?? action.label?.(rule.action.params) ?? action.name}: ${resolved.detail}` : `${optionName(credit)}: ${resolved.detail}`;
    return {
      rule: rule.option === undefined && resolved.option !== undefined ? { ...ref, option: resolved.option } : ref,
      condition: condition.id,
      action: action.id,
      request: resolved.request,
      detail: `${what}${because}${skipped}`,
      waitingFor: resolved.waitingFor ?? null,
      ...(resolved.goal === undefined ? {} : { goal: { x: resolved.goal.x, y: resolved.goal.y } }),
      ...(resolved.idle === true ? { idle: true as const } : {}),
      ...(notes.length === 0 ? {} : { skipped: notes }),
      ...(resolved.zoneHold === undefined ? {} : { zoneHold: resolved.zoneHold }),
    };
  }
  return null;
}

/** The actor's own rules, preceded for monsters by status overrides (`MONSTER_STATUS_RULES`; for adventurers just Feared) and followed for adventurers by the baseline. */
function* rulesOf(actor: AiActor): Generator<[Rule, RuleRef]> {
  if (actor.adventurer === undefined) {
    // A dormant monster does nothing until it is woken (ETH-306): no status rule goes ahead of its sleep.
    const statusRules = isDormant(actor) ? [] : MONSTER_STATUS_RULES;
    for (const [index, rule] of statusRules.entries()) yield [rule, { set: 'status', index }];
  } else {
    // Feared adventurers run from the inflicter until the status ends (ETH-252); Taunted ones are not handled yet.
    yield [FEARED_STATUS_RULE, { set: 'status', index: MONSTER_STATUS_RULES.indexOf(FEARED_STATUS_RULE) }];
  }
  for (const [index, rule] of actor.ai.rules.entries()) {
    yield [rule, rule.option === undefined ? { set: 'own', index } : { set: 'own', index, option: rule.option }];
  }
  if (actor.adventurer === undefined) return;
  const rally = rallies(actor);
  for (const [index, rule] of BASELINE_RULES.entries()) {
    if (index === SECTION_BEFORE) {
      yield [SECTION_BASELINE[2], { set: 'baseline', index: SECTION_INDEX + 2 }];
      yield [SECTION_BASELINE[0], { set: 'baseline', index: SECTION_INDEX }];
      yield [BOUNTY_BASELINE[0], { set: 'baseline', index: BOUNTY_INDEX }];
      yield [CURSE_BASELINE[0], { set: 'baseline', index: CURSE_INDEX }];
    }
    if (index === SECTION_WAIT_BEFORE) yield [SECTION_BASELINE[1], { set: 'baseline', index: SECTION_INDEX + 1 }];
    if (index === FRONT_BEFORE) yield [FRONT_BASELINE[0], { set: 'baseline', index: FRONT_INDEX }];
    if (index === FOE_BEFORE) {
      yield [FOE_BASELINE[0], { set: 'baseline', index: FOE_INDEX }];
      yield [FOE_BASELINE[1], { set: 'baseline', index: FOE_INDEX + 1 }];
    }
    if (index === FOE_HOLD_BEFORE) yield [FOE_BASELINE[2], { set: 'baseline', index: FOE_INDEX + 2 }];
    if (index === TRAP_BEFORE) {
      yield [TRAP_BASELINE[1], { set: 'baseline', index: TRAP_INDEX + 1 }];
      yield [TRAP_BASELINE[2], { set: 'baseline', index: TRAP_INDEX + 2 }];
    }
    if (index === FETCH_BEFORE) {
      for (const [i, row] of FETCH_BASELINE.entries()) yield [row, { set: 'baseline', index: FETCH_INDEX + i }];
      for (const [i, row] of UNDERFOOT_BASELINE.entries()) yield [row, { set: 'baseline', index: UNDERFOOT_INDEX + i }];
    }
    yield [rule, { set: 'baseline', index }];
    if (rally && index === RALLY_AFTER) for (const extra of RALLY_BASELINE) yield [extra, { set: 'baseline', index: BASELINE_RULES.length }];
  }
}

function isDropped(state: RunState, memory: AiMemory, ref: RuleRef): boolean {
  const dropped = memory.dropped;
  return dropped !== null && state.turn < dropped.until && dropped.rule.set === ref.set && dropped.rule.index === ref.index;
}

/**
 * Stuck detection. Compares where the actor stands and how much of its floor the party has seen
 * with the last decision. After `STUCK_TURNS` decisions in a row with no change while the last
 * rule fired was working toward something (not an idle action like waiting), that rule is
 * dropped for `DROP_TURNS` turns and a `stuck` event is emitted.
 *
 * Loot work (ETH-337, `isLooting`, or waiting behind a member doing it) counts in `memory.loot` instead, up to
 * `LOOT_STUCK_TURNS`. Each count only rises on its own kind of decision and leaves the other alone, so a loop that
 * mixes the two still reaches one of them; both start over once the actor moves on or sees new ground. Also forgets a dropped goal once
 * its time is up. Returns whether nobody in the party has moved since the last decision, for
 * `countWaiting`.
 */
function checkProgress(ctx: AiCtx, emit: Emit): boolean {
  const { state, actor } = ctx;
  const memory = actor.ai.memory;
  if (memory.dropped !== null && state.turn >= memory.dropped.until) memory.dropped = null;

  const seen = explored(state, actor.floor).seen;
  const party = partyKey(state);
  const last = memory.last;
  const partyStill = last !== null && last.party === party;
  // Staying within one tile of where the count began is "not moving": two rules that undo each
  // other (flee from an enemy, then walk back toward the item behind it) swap the actor between
  // neighbouring tiles forever, which an exact-position check never sees. The mark keeps its
  // position (the anchor) while the actor stays near it, and moves on once it goes further.
  const same =
    last !== null &&
    last.floor === actor.floor &&
    Math.abs(last.pos.x - actor.pos.x) <= LOITER_RADIUS &&
    Math.abs(last.pos.y - actor.pos.y) <= LOITER_RADIUS &&
    last.seen === seen;
  memory.last = same ? { ...last, party } : { floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y }, seen, party };

  const intent = memory.intent;
  // Holding behind an ally who is fighting is not stuck while the fight goes on (ETH-214).
  const holder = memory.waitingFor === null ? undefined : state.entities[memory.waitingFor];
  const holding = holder !== undefined && holder.actor !== undefined && holder.actor.hp > 0 && (fightAhead(state, holder) !== null || zoneHoldAhead(state, holder));
  const idle = intent === null || !RULE_ACTIONS.has(intent.action) || RULE_ACTIONS.get(intent.action).idle || intent.idle === true || holding;
  if (!same) delete memory.loot;
  if (!same || idle) {
    memory.still = 0;
    return partyStill;
  }
  // A walk is never loot work, unless it is held up behind someone's sorting (ETH-337).
  const loot = isLooting(actor) || (holder !== undefined && lootAhead(state, holder));
  const limit = loot ? LOOT_STUCK_TURNS : STUCK_TURNS;
  const count = loot ? (memory.loot ?? 0) + 1 : memory.still + 1;
  if (count < limit) {
    if (loot) memory.loot = count;
    else memory.still = count;
    return partyStill;
  }

  memory.still = 0;
  delete memory.loot;
  const goal = traceName(actor, intent.rule, intent.action);
  const remaining =
    intent.action === 'act.back_off' && memory.dropped !== null && state.turn < memory.dropped.until
      ? memory.dropped.until - state.turn
      : DROP_TURNS;
  const detail = `No progress in ${limit} turns${loot ? ' of sorting loot or waiting on it' : ''} (${intent.detail}). Giving up on ${goal} for ${remaining} ${remaining === 1 ? 'turn' : 'turns'}.`;
  dropGoal(ctx, intent.rule, intent.action, limit, detail, emit);
  return partyStill;
}

/**
 * Stuck detection for flee/return cycles (ETH-189). A flight that ends (calm, not recovered) and
 * a walk back into the same trouble leave position and explore share changing, so `checkProgress`
 * never sees the loop. `updateThreatMemory` counts the flights (`AiMemory.fleeCycle`); at
 * `FLEE_CYCLE_LIMIT` of them within `FLEE_CYCLE_WINDOW` turns of each other, with HP still below
 * the release level (`fleeReleaseOf`), the adventurer rests (`act.rest`) for up to `FLEE_REST_TURNS` turns instead of
 * going back, and a `recovering` event says so. Once it gives up on getting past the foe, that is a `stuck` event.
 */
function checkFleeCycle({ state, actor }: AiCtx, emit: Emit): void {
  const cycle = actor.ai.memory.fleeCycle;
  if (cycle === undefined || cycle.episodes < FLEE_CYCLE_LIMIT || actor.ai.memory.fleeing !== null) return;
  const giveUp = cycleHopeless(cycle);
  if (giveUp ? cycle.blocked !== undefined : cycle.restUntil !== undefined) return;
  const newest = actor.ai.memory.threats.reduce<ThreatMark | null>((a, m) => (a === null || m.seen > a.seen ? m : a), null);
  if (giveUp) cycle.blocked = { x: (newest?.pos ?? cycle.pos).x, y: (newest?.pos ?? cycle.pos).y };
  else {
    cycle.restUntil = state.turn + FLEE_REST_TURNS;
    cycle.rests = (cycle.rests ?? 0) + 1;
  }
  const rule: RuleRef = { set: 'baseline', index: BASELINE_RULES.findIndex((r) => r.condition.id === (giveUp ? 'cond.cycle_blocked' : 'cond.recovering')) };
  const who = newest?.name ?? 'a threat';
  const hp = Math.round(hpPercent(state, actor));
  const detail =
    `Fled ${who} ${cycle.episodes} times without recovering (HP ${hp}%). ` +
    (giveUp
      ? `Can't get past it: keeping clear of the area, exploring or going down elsewhere if there is a way, otherwise resting up to ${FLEE_HOPELESS_RECOVER_PERCENT}% HP before trying again. Consider the Fall back stance.`
      : `Resting for up to ${FLEE_REST_TURNS} turns, until HP is back to ${fleeReleaseOf(actor)}%, before going back.`);
  const at = { detail, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } };
  if (giveUp) emit({ type: 'stuck', actor: actor.id, rule, action: 'act.rest', turns: state.turn - cycle.last, ...at });
  else emit({ type: 'recovering', actor: actor.id, rule, turns: FLEE_REST_TURNS, ...at });
}

/**
 * Boxed in (ETH-154). A wounded adventurer with no healing whose every way forward is near a
 * remembered threat (`isBoxedIn`) latches `AiMemory.boxedIn`, so `cond.boxed_in → act.rest` holds it
 * still until it has recovered, and a `stuck` event says so once per episode. Ending the run early is
 * the player's call (the Fall back stance), never the AI's.
 */
function checkBoxedIn(ctx: AiCtx, emit: Emit): void {
  const { state, actor } = ctx;
  const memory = actor.ai.memory;
  if (memory.boxedIn !== undefined) {
    if (!isWounded(state, actor) || !isBoxedIn(ctx)) {
      delete memory.boxedIn;
      delete memory.boxedCheck;
      return;
    }
    // Resting that is getting somewhere (HP rising) is not stuck (ETH-214): measure every `BOXED_STUCK_TURNS` turns and say so
    // once, only when a whole stretch of resting has not raised HP.
    const check = memory.boxedCheck;
    if (check === undefined || check.reported === true) return;
    // Only a rest is measured: a fight in the middle of it starts the count again.
    if (memory.intent?.action !== 'act.rest') {
      memory.boxedCheck = { turn: state.turn, hp: actor.actor.hp };
      return;
    }
    if (state.turn - check.turn < BOXED_STUCK_TURNS) return;
    if (actor.actor.hp > check.hp) {
      memory.boxedCheck = { turn: state.turn, hp: actor.actor.hp };
      return;
    }
    memory.boxedCheck = { ...check, reported: true };
    emitBoxedIn(ctx, emit, state.turn - check.turn);
    return;
  }
  if (memory.fleeing !== null || !isBoxedIn(ctx)) return;
  memory.boxedIn = state.turn;
  memory.boxedCheck = { turn: state.turn, hp: actor.actor.hp };
}

/** The one `stuck` line for a boxed-in rest that is not raising HP. */
function emitBoxedIn({ actor }: AiCtx, emit: Emit, turns: number): void {
  const rule: RuleRef = { set: 'baseline', index: BASELINE_RULES.findIndex((r) => r.condition.id === 'cond.boxed_in') };
  const detail = `${nameOf(actor)} is wounded with no healing and threats on every way forward: resting until HP is back to ${fleeReleaseOf(actor)}%, but HP has not risen in ${turns} turns. Consider the Fall back stance.`;
  emit({ type: 'stuck', actor: actor.id, rule, action: 'act.rest', turns, detail, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
}

/**
 * Stuck detection for waiting (ETH-113). Counts decisions in a row where `choice` waits by an
 * idle rule other than the plain `act.wait` while nobody in the party has moved since the last
 * decision (`partyStill`). At `WAIT_STUCK_TURNS` the rule is dropped for `DROP_TURNS` turns, a
 * `stuck` event says why, and this returns true so the caller chooses again.
 */
function countWaiting(ctx: AiCtx, choice: Choice, partyStill: boolean, emit: Emit): boolean {
  const memory = ctx.actor.ai.memory;
  const action = RULE_ACTIONS.get(choice.action);
  const waiting = choice.request.id === 'wait' && (action.idle || choice.idle === true) && !PLAIN_WAITS.has(choice.action);
  memory.waited = waiting && partyStill ? memory.waited + 1 : 0;
  if (memory.waited < WAIT_STUCK_TURNS) return false;

  memory.waited = 0;
  const detail =
    `Waited ${WAIT_STUCK_TURNS} turns with nobody in the party moving (${choice.detail}). ` +
    `Giving up on ${traceName(ctx.actor, choice.rule, choice.action)} for ${DROP_TURNS} turns.`;
  dropGoal(ctx, choice.rule, choice.action, WAIT_STUCK_TURNS, detail, emit);
  return true;
}

/** What the trace calls the rule action of `rule` (`RuleActionDef.label`). */
function traceName(actor: AiActor, rule: RuleRef, actionId: string): string {
  const action = RULE_ACTIONS.get(actionId);
  for (const [row, ref] of rulesOf(actor)) {
    if (ref.set === rule.set && ref.index === rule.index && row.action.id === actionId) return action.label?.(row.action.params) ?? action.name;
  }
  return action.name;
}

/** Drops `rule` for `DROP_TURNS` turns at the actor's spot and emits the `stuck` event. */
function dropGoal({ state, actor }: AiCtx, rule: RuleRef, action: string, turns: number, detail: string, emit: Emit): void {
  const pos = { x: actor.pos.x, y: actor.pos.y };
  const existing = actor.ai.memory.dropped;
  // Backing off runs only because a goal is already dropped; mark it stopped without overwriting `existing.rule`.
  if (action === 'act.back_off' && existing !== null && state.turn < existing.until) {
    existing.backedOff = true;
  } else {
    actor.ai.memory.dropped = { rule: { ...rule }, action, floor: actor.floor, pos, since: state.turn, until: state.turn + DROP_TURNS };
  }
  emit({ type: 'stuck', actor: actor.id, rule: { ...rule }, action, turns, detail, floor: actor.floor, pos: { ...pos } });
}

/** Where each living party member stands, as a key that changes whenever any of them moves. */
function partyKey(state: RunState): string {
  return state.party
    .map((id) => {
      const e = state.entities[id];
      return e?.actor === undefined || e.actor.hp <= 0 ? '-' : `${e.floor}:${e.pos.x},${e.pos.y}`;
    })
    .join('|');
}

/**
 * AI memory holds sane values: `intent.goal` (when set) has non-negative safe integers, `still` is a count, `loot` (when set) a count from 1 below `LOOT_STUCK_TURNS`, `waited` a count below
 * `WAIT_STUCK_TURNS`, and `fleeing` and `threats` are well-formed (ETH-148), and `waitingFor` is `null` or another entity's id that was handed out (the entity itself may have left the run since).
 */
registerInvariant('core.aiMemory', (state) => {
  const problems: string[] = [];
  for (const entity of Object.values(state.entities)) {
    const memory = entity.ai?.memory;
    if (memory === undefined) continue;
    if (entity.adventurer !== undefined) {
      for (const entry of [memory.dropped, memory.intent]) {
        if (entry?.rule.set === 'baseline' && !baselineMatches(entry)) {
          problems.push(`actor ${entity.id} has mismatched baseline reference ${entry.rule.index} for ${entry.action}`);
        }
      }
    }
    const goal = memory.intent?.goal;
    if (goal !== undefined) {
      if (
        typeof goal !== 'object' ||
        goal === null ||
        !Number.isSafeInteger(goal.x) ||
        goal.x < 0 ||
        !Number.isSafeInteger(goal.y) ||
        goal.y < 0
      ) {
        problems.push(`actor ${entity.id} has invalid intent goal`);
      }
    }
    if (!Number.isSafeInteger(memory.still) || memory.still < 0) problems.push(`actor ${entity.id} has still ${memory.still}`);
    if (memory.loot !== undefined && (!Number.isSafeInteger(memory.loot) || memory.loot < 1 || memory.loot >= LOOT_STUCK_TURNS)) {
      problems.push(`actor ${entity.id} has loot ${memory.loot}`);
    }
    if (!Number.isSafeInteger(memory.waited) || memory.waited < 0 || memory.waited >= WAIT_STUCK_TURNS) {
      problems.push(`actor ${entity.id} has waited ${memory.waited}`);
    }
    if (memory.dropped !== null && memory.dropped.backedOff !== undefined && memory.dropped.backedOff !== true) {
      problems.push(`actor ${entity.id} has invalid dropped.backedOff`);
    }
    const fleeing = memory.fleeing;
    if (fleeing !== null) {
      if (!Number.isSafeInteger(fleeing.since) || !Number.isSafeInteger(fleeing.lastSeen) || fleeing.lastSeen < fleeing.since || !Number.isSafeInteger(fleeing.held) || fleeing.held < 0) {
        problems.push(`actor ${entity.id} has invalid fleeing`);
      }
    }
    if (!Array.isArray(memory.threats)) problems.push(`actor ${entity.id} has no threat list`);
    else {
      for (const m of memory.threats) {
        if (!Number.isSafeInteger(m.seen) || m.seen > state.turn || !Number.isSafeInteger(m.pos.x) || !Number.isSafeInteger(m.pos.y)) {
          problems.push(`actor ${entity.id} has an invalid threat mark for ${m.id}`);
        }
      }
    }
    const cycle = memory.fleeCycle;
    if (cycle !== undefined) {
      if (!Number.isSafeInteger(cycle.episodes) || cycle.episodes < 1 || !Number.isSafeInteger(cycle.last) || cycle.last > state.turn) {
        problems.push(`actor ${entity.id} has invalid fleeCycle`);
      } else if (cycle.restUntil !== undefined && (!Number.isSafeInteger(cycle.restUntil) || cycle.restUntil > state.turn + FLEE_REST_TURNS)) {
        problems.push(`actor ${entity.id} has invalid fleeCycle.restUntil`);
      } else if (cycle.rests !== undefined && (!Number.isSafeInteger(cycle.rests) || cycle.rests < 1)) {
        problems.push(`actor ${entity.id} has invalid fleeCycle.rests`);
      } else if (cycle.blocked !== undefined && (!Number.isSafeInteger(cycle.blocked.x) || !Number.isSafeInteger(cycle.blocked.y) || cycle.blocked.x < 0 || cycle.blocked.y < 0)) {
        problems.push(`actor ${entity.id} has invalid fleeCycle.blocked`);
      } else if (cycle.pos === undefined || !Number.isSafeInteger(cycle.pos.x) || !Number.isSafeInteger(cycle.pos.y)) {
        problems.push(`actor ${entity.id} has invalid fleeCycle.pos`);
      }
    }
    const escortBad = escortProblem(memory, state.turn);
    if (escortBad !== null) problems.push(`actor ${entity.id} ${escortBad}`);
    const futileBad = futileProblem(memory, state.turn, state.nextEntityId);
    if (futileBad !== null) problems.push(`actor ${entity.id} ${futileBad}`);
    const netBad = floorNetProblem(memory, state.turn, state.domains.floors.arrived);
    if (netBad !== null) problems.push(`actor ${entity.id} ${netBad}`);
    const declinedBad = declinedProblem(memory, state.domains.floors.arrived);
    if (declinedBad !== null) problems.push(`actor ${entity.id} ${declinedBad}`);
    const zoneBad = zoneDodgeProblem(memory, state.turn) ?? zoneHuntProblem(memory, state.turn) ?? zoneHoldProblem(memory, state.turn);
    if (zoneBad !== null) problems.push(`actor ${entity.id} ${zoneBad}`);
    if (memory.boxedIn !== undefined && (!Number.isSafeInteger(memory.boxedIn) || memory.boxedIn > state.turn)) problems.push(`actor ${entity.id} has invalid boxedIn`);
    const rally = memory.rally;
    if (rally !== undefined) {
      const ids = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 1 && (v as number) < state.nextEntityId;
      const whole = rally.boss === undefined ? rally.since === undefined && rally.point === undefined : ids(rally.boss) && Number.isSafeInteger(rally.since) && (rally.since as number) <= state.turn && rally.point !== undefined && Number.isSafeInteger(rally.point.x) && Number.isSafeInteger(rally.point.y);
      if (!Array.isArray(rally.done) || !rally.done.every(ids) || typeof rally.hp !== 'object' || rally.hp === null || !whole) problems.push(`actor ${entity.id} has invalid rally`);
    }
    const waitingFor = memory.waitingFor;
    if (waitingFor === null) continue;
    if (!Number.isSafeInteger(waitingFor) || waitingFor < 1 || waitingFor >= state.nextEntityId || waitingFor === entity.id) {
      problems.push(`actor ${entity.id} is waiting for ${waitingFor}, which is not another entity`);
    }
  }
  return problems;
});
