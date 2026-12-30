/**
 * The shapes of the decision engine (docs/ARCHITECTURE.md §4): rules, the AI part an actor
 * carries, and the definitions of rule conditions and rule actions.
 *
 * Rules and AI memory live in the run state, so they are plain data and name conditions and
 * actions by id only. The definitions are code, kept in the `CONDITIONS` and `RULE_ACTIONS`
 * registries.
 */
import type { Def, Grid, Pos } from '../../core';
import type { AdventurerPicks, EquipSlot, TacticDef } from '../../content';
import type { ActionRequest } from '../actions';
import type { ShownName } from '../combat/overlay';
import type { QueuedGive } from '../items/handover';
import type { ActorEntity, EntityId, FloorId, RunState } from '../state';

// ---------------------------------------------------------------------------------------------
// Rules (plain data)

/** A condition or rule action as a rule names it: a registry id and its parameters. */
export interface RulePart {
  /** Id in `CONDITIONS` or `RULE_ACTIONS`, e.g. `cond.always` or `act.explore`. */
  id: string;
  /** Leave out when the definition takes none. */
  params?: unknown;
}

/** If `condition` holds and `action` can be done right now, do it. */
export interface Rule {
  condition: RulePart;
  action: RulePart;
  /** A disabled rule is skipped, as if it were not in the list. */
  enabled: boolean;
  /** The tactic option (`tactic.*`) that contributed this row (ETH-162), so the trace can name it. Absent on other rules. */
  option?: string;
}

/**
 * Which rule an event or memory entry is about: `own` rules are the actor's (the player's, for
 * an adventurer), indexed into `AiPart.rules`; `baseline` rules are the built-in ones checked
 * after them, indexed into `BASELINE_RULES`; `status` rules are status-driven monster overrides
 * (Feared, Taunted, ETH-199) checked ahead of `own`. `player` (index 0) is no rule at all: the
 * player chose the action, by possessing the adventurer or with a `playerAction` command (ETH-066).
 */
export interface RuleRef {
  set: 'own' | 'baseline' | 'player' | 'status';
  index: number;
  /** For an `own` rule built from a tactic option, the option's id (`Rule.option`, ETH-162). */
  option?: string;
}

/** The rule that fired at an actor's last decision: its current goal, shown as its intent. */
export interface Intent {
  rule: RuleRef;
  /** The rule action's id. */
  action: string;
  /** The readable reason, as in the `ruleFired` event. */
  detail: string;
  /** The tile the actor is heading for or targeting on its floor, if any (ETH-019). */
  goal?: Pos;
  /** This decision was a deliberate wait that stuck detection leaves alone (`Resolved.idle`, ETH-322). */
  idle?: true;
  /**
   * This decision was a wait for a damaging ground zone to fade (`Resolved.zoneHold`, ETH-335), whichever rule took it.
   * It is what `zoneHolding` reads, so allies queued behind are not counted as stuck.
   */
  zoneHold?: true;
}

/** Where an actor stood, and how much of its floor the party had seen, at a decision. */
export interface ProgressMark {
  floor: FloorId;
  pos: Pos;
  /** Floor tiles of `floor` the party had seen (`explored(...).seen`). */
  seen: number;
  /**
   * Where every living party member stood (floor and tile), as a key: waiting counts toward
   * being stuck only while nobody in the party moves (ETH-113).
   */
  party: string;
}

/** A goal given up on after stuck detection. Its rule is skipped until `until`. */
export interface DroppedGoal {
  rule: RuleRef;
  /** The dropped rule's action id. */
  action: string;
  /** Where the actor was stuck, which backing off moves away from. */
  floor: FloorId;
  pos: Pos;
  /** The turn it was dropped on. */
  since: number;
  /** The first turn (`RunState.turn`) on which the rule is checked again. */
  until: number;
  /** Set when `act.back_off` itself gets stuck during this drop, stopping further backing off without overwriting `rule` (ETH-145). */
  backedOff?: true;
}

/** Where a threat was last seen (ETH-148): what a wounded adventurer steers clear of. */
export interface ThreatMark {
  /** The monster's entity id. */
  id: EntityId;
  /** Its name for the trace ("the fetid stalker"). */
  name: string;
  floor: FloorId;
  /** The tile it stood on when last seen. */
  pos: Pos;
  /** The turn (`RunState.turn`) it was last seen. */
  seen: number;
}

/** What the decision engine remembers about one actor between decisions. */
export interface AiMemory {
  /** The rule that fired last, or `null` before the first decision. */
  intent: Intent | null;
  /** The actor's progress at its last decision, or `null` before the first. */
  last: ProgressMark | null;
  /** Decisions in a row at which `last` had not changed while working toward a goal. */
  still: number;
  /**
   * Loot-work decisions on the same spot (ETH-337): sorting a pile, or waiting behind a member who is. Counted apart
   * from `still`, toward `LOOT_STUCK_TURNS`. Absent when zero.
   */
  loot?: number;
  /**
   * Decisions in a row spent waiting by an idle rule other than the plain `act.wait` (gathering
   * at the stairs, say) while nobody in the party moved (ETH-113).
   */
  waited: number;
  /** The goal stuck detection last dropped, while it is still being skipped. */
  dropped: DroppedGoal | null;
  /**
   * The actor its last decision waited on to get out of the way, or `null`. A party member it
   * waits on takes this as an offer to swap places (`act.explore` and other map-following
   * actions; see `followMap`).
   */
  waitingFor: EntityId | null;
  /**
   * Set while the actor is fleeing (ETH-148): the turn it started, the turn it last saw a threat,
   * and how many decisions in a row it has held still with nowhere to run (`FLEE_HOLD_TURNS`).
   * Fleeing goes on until HP recovers or no threat has been seen for a while. Only adventurers
   * (party) update it. `chased` (ETH-320) and `rushed` (ETH-420, decisions spent on Rush the
   * caster) count towards giving up (`futile`).
   */
  fleeing: { since: number; lastSeen: number; held: number; chased?: number; rushed?: number } | null;
  /**
   * Foes a flight could not get away from: pursuers faster than the adventurer and still within their ranged reach after
   * `FLEE_FUTILE_TURNS` decisions of running (ETH-320), and casters in reach at the `FLEE_FUTILE_RUSHES`th decision spent
   * rushing one during a flight (ETH-420). Those casters and the remaining threats after holding under fire (ETH-444)
   * are listed in `cornered`. Flight ignores `foes` until their own deadline (`until` is the latest, with optional earlier overrides);
   * `say` holds the faster pursuers' name list until the one `stuck` event announcing it has gone out.
   */
  futile?: { foes: EntityId[]; until: number; say?: string; expiryByFoe?: Record<EntityId, number>; cornered?: EntityId[] };
  /**
   * Ground-zone dodging (ETH-323): `leaves` is the count of `act.leave_zone` decisions on `floor` since turn `since` (capped at
   * `ZONE_DODGE_LEAVES`). At that count within `ZONE_DODGE_WINDOW` turns in a mild, damage-free zone the adventurer stops dodging
   * such zones until `tolerate.until`. `hunt` counts decisions spent walking at (or held up on the way to) the owner of such a zone
   * without reaching it; at `ZONE_HUNT_TURNS` the chase gives up until turn `huntOff`. `hold` counts decisions spent waiting
   * outside the same damaging zone(s) (`key` = their ids, `turns`, last at turn `last`, ETH-328); at `ZONE_HOLD_MAX` the wait ends and
   * every zone covering the blocked tile (`through.zones`, by owner and source) is walked through until turn `through.until`.
   */
  zoneDodge?: { floor: FloorId; leaves: number; since: number; tolerate?: { until: number }; hunt?: number; huntOff?: number; hold?: { turns: number; last: number; key: string; through?: { until: number; zones: { owner: EntityId; source: string }[] } } };
  /**
   * The per-floor net (ETH-322, `floorNet.ts`): on `floor`, `arrived` is the turn of this visit's arrival (the budget counts from it, so
   * a floor re-entered on the way home starts afresh), `mark` is the last turn the party killed something or saw new ground
   * (`seen` tiles, `kills` run total at that point), and `latched` (with its direction `dir`) is set once the budget has run out for good.
   */
  floorNet?: { floor: FloorId; arrived: number; mark: number; seen: number; kills: number; latched?: boolean; dir?: 'down' | 'up' };
  /**
   * Tiles of `floor` this actor declined while standing on them (ETH-407, `declined.ts`): the party's memory showed an item it
   * wanted there and it wanted none of the real ones. `act.pick_up` no longer walks to them. Positions, not tile indices, since a
   * floor can grow (ETH-302). Absent until the first one, and dropped on leaving the floor.
   */
  declined?: { floor: FloorId; tiles: Pos[] };
  /**
   * The floor whose bonus section the actor was fleeing inside at its last decision (ETH-376): found outside it next, it
   * fled out, and the party gives the section up. Absent otherwise.
   */
  sectionFlight?: FloorId;
  /** The threats seen recently and where, newest sighting per monster (ETH-148). */
  threats: ThreatMark[];
  /**
   * Flee/return cycle tracking (ETH-189), absent until the first flight and cleared when HP is back
   * to the release level or the adventurer changes floors: how many flights began within `FLEE_CYCLE_WINDOW` turns and `FLEE_CYCLE_RADIUS` tiles of each
   * other without recovering, the turn and place the last began, and, once the cycle is broken, the turn the
   * resting that follows ends (`restUntil`), and, once hopeless, the spot of the foe it keeps fleeing (`blocked`, ETH-189).
   */
  fleeCycle?: { episodes: number; last: number; pos: Pos; restUntil?: number; rests?: number; blocked?: Pos };
  /**
   * Escorting on the way home (ETH-370, `combat/escort.ts`): set once a member of a party rests because it cannot get past a
   * foe; `floor` is where, `failed` the escorts that ended in a flight there, `on` while the party walks it out, `apart` the
   * turn it was first alone on its floor during one. An active escort crosses stairs independently of
   * `fleeCycle` and ends on recovery, separation or flight.
   */
  escort?: { floor: FloorId; failed: number; on?: true; apart?: number };
  /**
   * Fetching goods on the way home (ETH-027, `quests/fetchRules.ts`): on `floor`, `broken` counts the tries a threat
   * broke off, and `on` is set while one is under way. Absent until the first try.
   */
  fetch?: { floor: FloorId; broken: number; on?: true };
  /** The turn the adventurer was boxed in (wounded, no healing, a threat on every way forward) and began resting; cleared once it recovers (ETH-154). */
  boxedIn?: number;
  /**
   * How the rest of a boxed-in adventurer is going (ETH-214): the turn and HP it was last measured at, and whether the
   * `stuck` event was sent. The event is sent only when a rest of `STUCK_TURNS` turns has not raised HP; while HP rises, resting is not stuck.
   */
  boxedCheck?: { turn: number; hp: number; reported?: true };
  /**
   * The Rally on bosses formation's state (ETH-238), present only while that formation is picked: the foes it has
   * already resolved (`done`, never rallied on twice), every party member's HP at this actor's last decision (`hp`,
   * to tell a hit from a quiet turn), and, while a rally is on, the foe (`boss`), the turn it began (`since`) and the rally point.
   */
  rally?: { done: EntityId[]; hp: Record<number, number>; boss?: EntityId; since?: number; point?: Pos };
}

/**
 * The part an AI-driven actor carries. `rules` are checked top to bottom before the baseline
 * rules. Adventurers start with none until the rules editor (M3) gives the player some.
 */
export interface AiPart {
  rules: Rule[];
  memory: AiMemory;
  /**
   * An adventurer's tactics picks (ETH-162): the party's stance and formation (kept the same on
   * every member) and the adventurer's own role, range, focus and habits, as option ids. `rules`
   * is built from them (`buildTacticRules`) and rebuilt whenever they change. Absent on monsters
   * and on hand-built parts, which then carry only the rules they were given.
   */
  tactics?: TacticPicks;
  /**
   * Set while the player possesses this adventurer (ETH-066): its turns wait for the player's
   * `playerAction` instead of running the rules. Absent when the AI is in control.
   */
  possessed?: true;
  /** The player's pending gear order (ETH-215): carried out as this adventurer's next action, ahead of the rules. */
  order?: GearOrder;
  /** The player's pending adjacent hand-over (ETH-216): carried out as this adventurer's next action, after any gear order. */
  give?: QueuedGive;
  /** Gives the player queued for the next stairs (ETH-216): run by the floor-change swap. */
  gives?: QueuedGive[];
  /** Stash deposits and withdrawals the player queued for the next stairs (ETH-245): run by the stash pass after the swap. */
  stashOrders?: QueuedStashOrder[];
}

/** A stash move queued for the next stairs (ETH-245): the exact item (`instanceFingerprint`, never in an event or snapshot), where it last sat and how many. */
export interface QueuedStashOrder {
  kind: 'deposit' | 'withdraw';
  fingerprint: string;
  index: number;
  qty: number;
}

/**
 * A gear order the player gave (ETH-215, `orderGear`): put on the pack item with this exact `fingerprint` (`instanceFingerprint`; at `index`, or wherever it
 * sits if the pack moved; never in an event or snapshot), in `slot` if given, or take off what is worn in `slot`.
 */
export type GearOrder =
  | { kind: 'equip'; fingerprint: string; index: number; slot?: EquipSlot }
  | { kind: 'unequip'; slot: EquipSlot }
  // Use one from the pack stack with this fingerprint (ETH-244), or from the party stash with `stash` (ETH-245).
  | { kind: 'use'; fingerprint: string; index: number; stash?: true }
  // The party stash (ETH-245): put a pack entry in, take a stash entry into the pack, or wear a stash piece. `index` is where it last sat.
  | { kind: 'stash'; fingerprint: string; index: number; qty: number }
  | { kind: 'unstash'; fingerprint: string; index: number; qty: number }
  | { kind: 'equipStash'; fingerprint: string; index: number; slot?: EquipSlot }
  // Throw one from the pack stack with this fingerprint (ETH-246) at the enemy `target` the player picked, or at the nearest one in sight. `held`: given with no enemy in sight, so it waits (never with `target`). `targetDef`, `targetName` and `targetShown` (ETH-288, only for a name that isn't the plain kind) are what the player saw when picking, for the log if the target is gone by then.
  | { kind: 'throw'; fingerprint: string; index: number; target?: EntityId; targetDef?: string; targetName?: string; targetShown?: ShownName; held?: true };

/** A fresh AI part with no rules and an empty memory. */
export function newAiPart(rules: Rule[] = []): AiPart {
  return { rules, memory: { intent: null, last: null, still: 0, waited: 0, dropped: null, waitingFor: null, fleeing: null, threats: [] } };
}

/**
 * Silently ends possession on `entity` and clears any `player` intent label without emitting
 * `released` (called on adventurer death, inside `release`, and as a defensive backstop).
 */
export function clearPossession(entity: { ai?: AiPart } | undefined): void {
  const ai = entity?.ai;
  if (ai === undefined) return;
  delete ai.possessed;
  if (ai.memory.intent?.rule.set === 'player') ai.memory.intent = null;
}

// ---------------------------------------------------------------------------------------------
// Definitions (code)

/** An actor the engine is deciding for. */
export type AiActor = ActorEntity & { ai: AiPart };

/**
 * What a `run`-scope condition gets to look at (ETH-121): the run alone, with no deciding actor.
 * The run, a tracker or the meta layer can check one, as well as a rule. Must not change the state.
 */
export interface RunCtx {
  readonly state: RunState;
}

/** Read-only per-decision scratch cache for one actor on one floor (ETH-219). Never serialized. */
export interface DecisionCache {
  floor?: FloorId;
  blocksSight?: (x: number, y: number) => boolean;
  fov?: Pos[];
  fovSet?: Set<number>;
  allies?: ActorEntity[];
  enemies?: ActorEntity[];
  partyVisible?: Grid;
  zoneTiles?: Map<number, Pos[]>;
  zoneTileKeys?: Map<number, Set<number>>;
  /** The stance rows are being asked whether they would send the actor home, so heading out doesn't block them (ETH-027). */
  asIfStaying?: true;
  /** Fire vents are shut to this decision: the walk it wanted over them would have killed (ETH-311). */
  dryOnly?: true;
}

/** What conditions and rule actions get to look at. They must not change the run state. */
export interface AiCtx extends RunCtx {
  readonly actor: AiActor;
  /**
   * The actor's tactics picks resolved to their options (ETH-162), set by the engine for an
   * adventurer. Rule actions read range, focus and formation parameters through `tacticsOf`,
   * which falls back to resolving the actor's picks when a caller built the ctx by hand.
   */
  readonly tactics?: ResolvedTactics;
  /** Per-decision scratch cache populated by `chooseRule` (`ETH-219`). */
  readonly cache?: DecisionCache;
}

/** An adventurer's picks as ids (ETH-162): what is stored in the AI part and on the roster record. */
export interface TacticPicks extends AdventurerPicks {
  readonly stance: string;
  readonly formation: string;
}

/** `TacticPicks` resolved to option defs. */
export interface ResolvedTactics {
  readonly stance: TacticDef;
  readonly formation: TacticDef;
  readonly role: TacticDef;
  readonly range: TacticDef;
  readonly focus: TacticDef;
  readonly habits: readonly TacticDef[];
}

/** Whether `ctx` has a deciding actor, so `actor`-scope conditions can be checked with it. */
export function hasActor(ctx: RunCtx): ctx is AiCtx {
  return 'actor' in ctx && (ctx as Partial<AiCtx>).actor !== undefined;
}

/**
 * What a condition needs to be checked (ETH-121). An `actor` condition reads the deciding actor
 * (its HP, its floor), so only a rule or an actor-scope requirement can check it. A `run`
 * condition reads the run alone (`RunCtx`), so it can also be checked by the run, a tracker or
 * the meta layer, and gives the same answer whoever asks.
 */
export type ConditionScope = 'actor' | 'run';

/** Whether a condition holds, and a readable reason (empty when there is nothing to say). */
export interface ConditionResult {
  ok: boolean;
  detail: string;
}

/** What a rule action resolves to: the action to take and a readable reason. */
export interface Resolved {
  request: ActionRequest;
  detail: string;
  /** Set when the action is waiting for this actor to get out of the way (`AiMemory.waitingFor`). */
  waitingFor?: EntityId;
  /**
   * This one result is a deliberate wait (like `RuleActionDef.idle`, but for just this resolution), so progress stuck detection
   * skips it and waiting stuck detection (`countWaiting`) bounds it; the action's other results, its walks, stay visible (ETH-322).
   */
  idle?: true;
  /** The tile the action is heading for or targeting, if any (`Intent.goal`, ETH-019). */
  goal?: Pos;
  /** Optional note explaining a closer/alternative option skipped while taking this action (ETH-094). */
  skipped?: string;
  /** Set when the action waits for a damaging ground zone to fade, to the zone (ETH-328); the engine counts it. */
  zoneHold?: { name: string; ids: number[]; zones: { owner: EntityId; source: string }[] };
  /**
   * A tactic option (a stance) this decision is credited to, though a baseline rule took it (ETH-045):
   * the trace names the option and its hit count goes up, as for a row built from it.
   */
  option?: string;
  /** Names this trace row in place of `RuleActionDef.label`, for a name only the state gives ("Open the chest", ETH-383). */
  label?: string;
}

/**
 * Why a rule action chose not to act when its condition held (ETH-094): the engine moves on to the
 * next rule and appends `skipped` to the trace of whichever rule fires, so the player sees why the
 * earlier rule was passed over.
 */
export interface RuleSkipped {
  skipped: string;
}

/** What `RuleActionDef.resolve` returns: an action to take, a skip reason for the trace, or `null`. */
export type ResolveResult = Resolved | RuleSkipped | null;

/**
 * A rule condition, as registered in `CONDITIONS`. `name` and `description` are its Codex and
 * tooltip text. Build one with `defineCondition`, which checks the params before `evaluate` runs.
 */
export interface ConditionDef extends Def {
  /** What it needs to be checked: a deciding actor (`actor`, the default) or the run alone (`run`). */
  readonly scope: ConditionScope;
  /** Why `params` are malformed, or `null` if they are fine. */
  check(params: unknown): string | null;
  /**
   * Whether the condition holds right now: for the actor, or for the run when `scope` is `run`.
   * An `actor` condition given a `RunCtx` with no actor doesn't hold (a requirement validated
   * for its scope never does that). Changes nothing.
   */
  evaluate(ctx: RunCtx, params: unknown): ConditionResult;
  /** The rule row's text for these params, e.g. "HP below 30%". */
  describe(params: unknown): string;
}

/**
 * A rule action, as registered in `RULE_ACTIONS`. Build one with `defineRuleAction`.
 */
export interface RuleActionDef extends Def {
  /**
   * True for actions that stand still on purpose, such as waiting when there is nothing to do.
   * Stuck detection ignores them: standing still is the point.
   */
  readonly idle: boolean;
  /** Why `params` are malformed, or `null` if they are fine. */
  check(params: unknown): string | null;
  /** The action to take now, a skip reason for the trace, or `null` if this can't be done right now. Changes nothing. */
  resolve(ctx: AiCtx, params: unknown): ResolveResult;
  /** The rule row's text for these params, e.g. "explore the nearest unknown ground". */
  describe(params: unknown): string;
  /** The name the trace gives a rule with these params, when it is narrower than `name`. */
  label?(params: unknown): string | undefined;
}

/** Reads params from untyped data, or returns why they are malformed. */
export type ParamParser<P> = (raw: unknown) => P | string;

/** The parser for definitions that take no params: `undefined` or an empty object. */
export const noParams: ParamParser<null> = (raw) => {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'object' && !Array.isArray(raw) && Object.keys(raw).length === 0) return null;
  return 'Takes no parameters';
};

/** Params for count-threshold conditions (`cond.run_kills`, `cond.run_identified`). */
export interface MinCountParams {
  min: number;
}

/** Reads `{ min: whole number of 1 or more }`, rejecting extra keys and invalid counts. */
export const parseMinCount: ParamParser<MinCountParams> = (raw) => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'Params must be an object with "min"';
  const { min, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
  if (typeof min !== 'number' || !Number.isInteger(min) || min < 1) return '"min" must be a whole number of 1 or more';
  return { min };
};

interface DefText {
  id: string;
  name: string;
  description: string;
  tags?: string[];
}

interface ConditionText<P> extends DefText {
  parse: ParamParser<P>;
  describe(params: P): string;
}

/** What an `actor` condition says when checked without an actor. */
const NEEDS_ACTOR = 'needs an adventurer to check';

/**
 * Builds a `ConditionDef` whose `evaluate` and `describe` only ever see parsed params. The ctx
 * `evaluate` gets follows `scope`: a `run` condition sees only the run (`RunCtx`), so it can't
 * read an actor by mistake; an `actor` condition (the default) sees the deciding actor (`AiCtx`).
 */
export function defineCondition<P>(
  def: ConditionText<P> &
    (
      | { scope: 'run'; evaluate(ctx: RunCtx, params: P): ConditionResult }
      | { scope?: 'actor'; evaluate(ctx: AiCtx, params: P): ConditionResult }
    ),
): ConditionDef {
  const { id, name, description, tags = ['condition'], parse, describe } = def;
  const evaluate = (ctx: RunCtx, params: P): ConditionResult => {
    if (def.scope === 'run') return def.evaluate(ctx, params);
    return hasActor(ctx) ? def.evaluate(ctx, params) : { ok: false, detail: NEEDS_ACTOR };
  };
  return {
    id,
    name,
    description,
    tags,
    scope: def.scope ?? 'actor',
    check: (raw) => checkParams(parse, raw),
    evaluate(ctx, raw) {
      const params = parse(raw);
      return typeof params === 'string' ? { ok: false, detail: params } : evaluate(ctx, params);
    },
    describe(raw) {
      const params = parse(raw);
      return typeof params === 'string' ? `${name} (${params})` : describe(params);
    },
  };
}

/** Builds a `RuleActionDef` whose `resolve` and `describe` only ever see parsed params. */
export function defineRuleAction<P>(
  def: DefText & {
    idle?: boolean;
    parse: ParamParser<P>;
    resolve(ctx: AiCtx, params: P): ResolveResult;
    describe(params: P): string;
    label?(params: P): string | undefined;
  },
): RuleActionDef {
  const { id, name, description, tags = ['rule-action'], idle = false, parse, resolve, describe, label } = def;
  return {
    id,
    name,
    description,
    tags,
    idle,
    check: (raw) => checkParams(parse, raw),
    resolve(ctx, raw) {
      const params = parse(raw);
      return typeof params === 'string' ? null : resolve(ctx, params);
    },
    describe(raw) {
      const params = parse(raw);
      return typeof params === 'string' ? `${name} (${params})` : describe(params);
    },
    ...(label === undefined
      ? {}
      : {
          label(raw: unknown) {
            const params = parse(raw);
            return typeof params === 'string' ? undefined : label(params);
          },
        }),
  };
}

function checkParams<P>(parse: ParamParser<P>, raw: unknown): string | null {
  const params = parse(raw);
  return typeof params === 'string' ? params : null;
}
