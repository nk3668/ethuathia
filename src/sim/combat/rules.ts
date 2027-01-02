/**
 * The combat domain's rule conditions and rule actions (docs/ARCHITECTURE.md §4): seeing and
 * fighting enemies, fleeing, and wandering. Adventurers' baseline rules use some of them
 * (`BASELINE_RULES`: flee at very low HP, attack an adjacent enemy); monsters' rule sets in
 * content use them all. The Library can hand each one to the player's own rules.
 */
import { isCompanion } from './companionParts';
import type { Pos } from '../../core';
import { shunsStep } from '../vents';
import { aiPathGrid, followMap, nameOf } from '../ai/navigate';
import { engageDistance } from '../ai/tactics';
import { FLEE_BELOW_TEXT, FLEE_RELEASE_TEXT, fleeBelowOf, fleeReleaseOf } from '../ai/stanceParams';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiActor, AiCtx, ConditionDef, DecisionCache, ParamParser, ResolveResult, Resolved, RuleActionDef } from '../ai/types';
import { stepBlocker } from '../coreActions';
import { blockerAt, featureAt, getEntity, getFloor, isSporeNative, isSwimmer, walksFire, mayShareTile } from '../entities';
import { buildGoalMap, floorPathGrid, OPEN_DOOR_COST, pathAlong, UNREACHABLE, ventsClosed } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { cachedFovSet, canSee, sightRadius } from '../perception';
import type { ActorEntity, Entity, Faction, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { escapeStep } from './escape';
import { BASELINE_FLEE_PERCENT, FLEE_CALM_TURNS, FLEE_FUTILE_MEMORY, FLEE_FUTILE_TURNS, FLEE_PINNED_HOLDS } from './fleeConfig';
import { chooseTarget } from './focus';
import { wieldedRanged } from './shoot';
import { POINT_BLANK_PENALTY } from './strike';
import { fleeMarks, fleeThreats } from './threat';
import { ignoresFutileFoe } from './futileFlee';
import { DIRS_8 } from '../../core';
import { planFlight } from './ventAi';
import { restrictToLeash } from './leashBounds';

/** True if `a` and `b` are actors on opposing sides: the party against monsters. Neutrals fight nobody. */
export function isHostile(a: Entity, b: Entity): boolean {
  const fa = a.actor?.faction;
  const fb = b.actor?.faction;
  return fa !== undefined && fb !== undefined && hostileFactions(fa, fb);
}

/** Whether two factions oppose each other independently of any actor's presence. */
export function hostileFactions(a: Faction, b: Faction): boolean {
  return a !== 'neutral' && b !== 'neutral' && a !== b;
}

/** Tiles between two positions, diagonals counting as one. */
export function distance(a: Pos, b: Pos): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Living hostile actors on `actor`'s floor, in id order. */
function hostilesOnFloor(state: RunState, actor: ActorEntity): ActorEntity[] {
  const out: ActorEntity[] = [];
  for (const id of getFloor(state, actor.floor).entities) {
    const e = getEntity(state, id);
    // A sleeper is no enemy until it wakes (ETH-097): the party neither sees it as a threat nor fights it.
    if (e.actor !== undefined && e.actor.hp > 0 && isHostile(actor, e) && e.monster?.asleep !== true) out.push(e as ActorEntity);
  }
  return out.sort((a, b) => a.id - b.id);
}

/** Living enemies next to `actor` (diagonals included), in id order. */
export function adjacentEnemies(state: RunState, actor: ActorEntity): ActorEntity[] {
  return hostilesOnFloor(state, actor).filter((e) => distance(e.pos, actor.pos) === 1 &&
    ((actor.groveKeeper === undefined && e.groveKeeper === undefined) || canSee(state, actor, e.pos)));
}

/**
 * Living enemies `actor` can see right now, nearest first (ties by id). Its field of view is
 * only worked out when an enemy is within sight range, so idle monsters far from the party stay
 * cheap.
 */
export function visibleEnemies(state: RunState, actor: ActorEntity, cache?: DecisionCache): ActorEntity[] {
  const usable = cache !== undefined && (cache.floor === undefined || cache.floor === actor.floor);
  if (usable && cache.enemies !== undefined) return cache.enemies;
  const radius = sightRadius(state, actor);
  const near = hostilesOnFloor(state, actor).filter((e) => distance(e.pos, actor.pos) <= radius);
  if (near.length === 0) {
    if (usable) {
      cache.floor = actor.floor;
      cache.enemies = [];
    }
    return [];
  }
  const { width } = getFloor(state, actor.floor).terrain;
  const seen = cachedFovSet(state, actor, cache);
  const result = near
    .filter((e) => seen.has(e.pos.y * width + e.pos.x))
    .sort((a, b) => distance(a.pos, actor.pos) - distance(b.pos, actor.pos) || a.id - b.id);
  if (usable) {
    cache.floor = actor.floor;
    cache.enemies = result;
  }
  return result;
}

/** `actor`'s HP as a percentage of its maximum. */
export function hpPercent(state: RunState, actor: ActorEntity): number {
  return (actor.actor.hp / Math.max(1, statValue(state, actor, 'hp'))) * 100;
}

/** The living party's combined HP as a percentage of its combined maximum, rounded, or `null` with nobody alive. */
export function partyHpShare(state: RunState): number | null {
  const share = exactPartyHpShare(state);
  return share === null ? null : Math.round(share);
}

/** `partyHpShare` before rounding, for a line that 69.5% must not reach. */
export function exactPartyHpShare(state: RunState): number | null {
  let hp = 0;
  let max = 0;
  for (const id of state.party) {
    const e = state.entities[id];
    if (e?.actor === undefined || e.actor.hp <= 0) continue;
    hp += e.actor.hp;
    max += statValue(state, e as ActorEntity, 'hp');
  }
  return max === 0 ? null : (hp * 100) / max;
}

/**
 * True while an adventurer is, or is about to be, running by the baseline's flee rule (HP below
 * `BASELINE_FLEE_PERCENT`, or still fleeing). Tactic rows that stand their ground (a Tank stepping
 * up, a Healer hanging back) leave the actor to the baseline's flee while this holds.
 */
export function fleeingNow(state: RunState, actor: ActorEntity): boolean {
  // The stance's flee line (ETH-071) when the actor has picks, else the baseline's.
  const below = actor.ai === undefined ? BASELINE_FLEE_PERCENT : fleeBelowOf(actor as AiActor);
  return hpPercent(state, actor) < below || actor.ai?.memory.fleeing != null;
}

/**
 * The grid an actor plans on: adventurers on the party's memory (`aiPathGrid`), monsters on the
 * real floor, which they know. Either way closed doors cost the turn to open them, and others
 * standing nearby cost extra (monsters ignore those they can share a tile with).
 */
export function pathGridFor(ctx: AiCtx): PathGrid {
  const { state, actor } = ctx;
  if (actor.actor.faction === 'party' && !isCompanion(actor)) return aiPathGrid(ctx);
  const paths = floorPathGrid(state, actor.floor, { closedDoorCost: OPEN_DOOR_COST, swimmer: isSwimmer(actor), sporeNative: isSporeNative(actor), firewalker: walksFire(actor) });
  for (const id of getFloor(state, actor.floor).entities) {
    if (id === actor.id) continue;
    const other = getEntity(state, id);
    if (other.actor === undefined || distance(other.pos, actor.pos) > 2 || mayShareTile(actor, other)) continue;
    const i = other.pos.y * paths.width + other.pos.x;
    const cost = paths.cost[i] as number;
    if (cost !== 0) paths.cost[i] = Math.min(0xffff, cost + 8);
  }
  restrictToLeash(paths, actor);
  return ctx.cache?.dryOnly === true ? ventsClosed(paths) : paths;
}

function listNames(actors: readonly Entity[]): string {
  const names = actors.map(nameOf);
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1) as string}`;
}

// ---------------------------------------------------------------------------------------------
// Conditions

/** True when an enemy stands next to the actor. */
export const COND_ENEMY_ADJACENT = defineCondition({
  id: 'cond.enemy_adjacent',
  name: 'Enemy adjacent',
  description: 'True when an enemy stands on a tile next to this one, diagonals included.',
  parse: noParams,
  evaluate({ state, actor }) {
    const enemies = adjacentEnemies(state, actor);
    return enemies.length === 0 ? { ok: false, detail: '' } : { ok: true, detail: `${listNames(enemies)} next to me` };
  },
  describe: () => 'an enemy is next to me',
});

/** True when the actor can see an enemy. */
export const COND_ENEMY_VISIBLE = defineCondition({
  id: 'cond.enemy_visible',
  name: 'Enemy in sight',
  description: 'True when an enemy is in this creature’s own field of view.',
  parse: noParams,
  evaluate({ state, actor }) {
    const enemies = visibleEnemies(state, actor);
    const first = enemies[0];
    return first === undefined ? { ok: false, detail: '' } : { ok: true, detail: `${nameOf(first)} in sight` };
  },
  describe: () => 'an enemy is in sight',
});

/** `cond.hp_below`'s params: the HP threshold as a percentage of the maximum. */
export interface HpBelowParams {
  percent: number;
}

const parseHpBelow: ParamParser<HpBelowParams> = (raw) => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'Params must be an object with "percent"';
  const { percent, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
  if (typeof percent !== 'number' || !Number.isInteger(percent) || percent < 1 || percent > 99) {
    return '"percent" must be a whole number from 1 to 99';
  }
  return { percent };
};

/** True while the actor's HP is below a share of its maximum. */
export const COND_HP_BELOW = defineCondition({
  id: 'cond.hp_below',
  name: 'HP below',
  description: 'True while current HP is below the given percentage of maximum HP.',
  parse: parseHpBelow,
  evaluate({ state, actor }, { percent }) {
    const now = hpPercent(state, actor);
    return now < percent ? { ok: true, detail: `HP ${Math.round(now)}% < ${percent}%` } : { ok: false, detail: '' };
  },
  describe: ({ percent }) => `HP below ${percent}%`,
});

/**
 * True when the baseline's flee applies (ETH-148): HP is below `BASELINE_FLEE_PERCENT`, or the
 * adventurer started fleeing earlier and has neither recovered to `FLEE_RELEASE_PERCENT` nor gone
 * `FLEE_CALM_TURNS` without seeing a threat. Starting needs a threat in sight (`updateThreatMemory`).
 */
export const COND_FLEEING = defineCondition({
  id: 'cond.fleeing',
  name: 'Fleeing',
  description:
    `True while HP is below ${FLEE_BELOW_TEXT}, and then for as long as the adventurer keeps running: until HP is back to ` +
    `${FLEE_RELEASE_TEXT} or no threat has been seen for ${FLEE_CALM_TURNS} turns, so it doesn't turn round and walk back ` +
    'into the fight the moment it gains a point. Only enemies that will come and hurt the party count as threats. ' +
    'An enemy the adventurer cannot escape stops counting for a while. If that foe can still fire on the adventurer after ' +
    `${FLEE_PINNED_HOLDS} turns holding position, the adventurer stops fleeing the other threats too.`,
  parse: noParams,
  evaluate({ state, actor }) {
    const now = hpPercent(state, actor);
    if (now < fleeBelowOf(actor)) return { ok: true, detail: `HP ${Math.round(now)}% < ${fleeBelowOf(actor)}%` };
    if (actor.ai.memory.fleeing === null) return { ok: false, detail: '' };
    return { ok: true, detail: `still fleeing, HP ${Math.round(now)}% (until ${fleeReleaseOf(actor)}% or ${FLEE_CALM_TURNS} calm turns)` };
  },
  describe: () => 'fleeing (HP low, and until recovered)',
});

// ---------------------------------------------------------------------------------------------
// Rule actions

/** Attack the weakest enemy next to the actor (lowest HP, then lowest id). */
export const ACT_ATTACK_ADJACENT = defineRuleAction({
  id: 'act.attack_adjacent',
  name: 'Attack',
  description:
    'Strike an enemy on a neighboring tile, picking the one with the least HP left (or the most, with the Strongest focus). Standing to fight counts as ' +
    'progress, so stuck detection leaves it alone.',
  // Fighting in place is the point: stuck detection must not drop it.
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    // The focus tactic (ETH-162, ETH-193) picks whom to strike; the default, Weakest, is the old choice.
    const chosen = chooseTarget(ctx, adjacentEnemies(state, actor), 'strike');
    if (chosen === null) return null;
    const { target, note } = chosen;
    const dir = { x: target.pos.x - actor.pos.x, y: target.pos.y - actor.pos.y };
    // A ranged weapon in the main hand fires point-blank at a foe this close (ETH-208).
    const detail = wieldedRanged(actor) === null ? `attacking ${nameOf(target)}` : `shooting ${nameOf(target)} point-blank (−${POINT_BLANK_PENALTY} accuracy)`;
    return {
      request: { id: 'attack', dir },
      detail,
      goal: { x: target.pos.x, y: target.pos.y },
      ...(note === undefined ? {} : { skipped: note }),
    };
  },
  describe: () => 'attack the adjacent enemy the focus picks (the weakest, by default)',
});

/** Walk toward the nearest enemy in sight. */
export const ACT_APPROACH_ENEMY = defineRuleAction({
  id: 'act.approach_enemy',
  name: 'Close in',
  description: 'Walk toward the nearest enemy in sight, opening doors on the way.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const visible = visibleEnemies(ctx.state, ctx.actor);
    // Adventurers choose by their focus and stop at their range (ETH-193); monsters close in on the nearest.
    const party = ctx.actor.actor.faction === 'party';
    const chosen = party ? chooseTarget(ctx, visible, 'approach') : null;
    const target = chosen?.target ?? visible[0];
    if (target === undefined) return null;
    if (party && distance(target.pos, ctx.actor.pos) <= engageDistance(ctx)) return null;
    const paths = pathGridFor(ctx);
    const map = buildGoalMap(paths, [target.pos]);
    const cost = map.get(ctx.actor.pos.x, ctx.actor.pos.y);
    if (cost === UNREACHABLE) return null;
    const step = followMap(ctx, paths, map, `closing in on ${nameOf(target)}`);
    return step === null || chosen?.note === undefined ? step : { ...step, skipped: chosen.note };
  },
  describe: () => 'close in on an enemy in sight (the nearest, or the one the focus picks)',
});

/**
 * Run from the enemies in sight along a flee map (away from them, toward open ground). Can't be
 * done without an escape route: a free step that ends out of every enemy's reach.
 */
export const ACT_FLEE = defineRuleAction({
  id: 'act.flee',
  name: 'Flee',
  description:
    'Run from the enemies in sight that will come and hurt you (harmless ones, like a moss tender that only mends its ' +
    'kin, are ignored), toward open ground rather than into a corner. When two ways out are about as good, it picks the one toward a living ally, then the one toward the stairs up. An adventurer that is already fleeing keeps ' +
    'running: with no threat in sight, from where it last saw them; with another threat in view, it also avoids unseen spots where it last saw the others. This lasts until it has recovered or the coast has been clear for a while. Only possible ' +
    'when there is an escape route: a free step that leaves no enemy next to you. Cornered, the creature does something ' +
    'else. Breaking away from an enemy next to you takes a Flee check (Finesse); failing it loses the turn. A pursuer that is faster ' +
    `and still has you in its range after ${FLEE_FUTILE_TURNS} turns of running can't be shaken. The adventurer leaves that pursuer out of its ` +
    `flight for ${FLEE_FUTILE_MEMORY} turns and keeps running from any others. If none remain, it ends the flight and fights. The same goes for an enemy attacking from a distance that ` +
    'there is no way to run from: at the second turn spent rushing a caster during one flight, the adventurer stops running ' +
    'from the enemies that have it in range and stands to fight them. It keeps running from any others. If it holds ' +
    `position for ${FLEE_PINNED_HOLDS} turns and a foe it gave up running from can still fire on it, it turns to fight all the threats it remembers.`,
  parse: noParams,
  resolve(ctx): ResolveResult {
    const { state, actor } = ctx;
    const enemies = fleeThreats(state, actor);
    // A new sighting must not erase the other side of a pincer (ETH-436). With an enemy in sight,
    // a mark on a tile the actor can see is empty is dropped, so it can't block the way out. With
    // none in sight every mark stays, or a pursuer that slips round a corner leaves nothing to run from.
    const rawMarks = actor.actor.faction === 'party' && actor.ai.memory.fleeing !== null
      ? fleeMarks(state, actor).filter((m) => !enemies.some((e) => e.id === m.id))
      : [];
    const marks = rawMarks.length === 0 || enemies.length === 0 ? rawMarks : (() => {
      const { width } = getFloor(state, actor.floor).terrain;
      const seen = cachedFovSet(state, actor, ctx.cache);
      return rawMarks.filter((m) => !seen.has(m.pos.y * width + m.pos.x));
    })();
    if (enemies.length === 0 && marks.length === 0) {
      const harmless = visibleEnemies(state, actor);
      if (harmless.length === 0) return null;
      const futile = actor.ai.memory.futile;
      const kiters = harmless.filter((e) => ignoresFutileFoe(futile, e.id, state.turn));
      if (kiters.length > 0) {
        // Each was given up on for its own reason, so each is told apart: a caster that cornered the flight (ETH-420) may be no faster.
        const cornered = kiters.filter((e) => futile?.cornered?.includes(e.id) === true);
        const faster = kiters.filter((e) => !cornered.includes(e));
        const why = [
          ...(cornered.length === 0 ? [] : [`no way to run from ${listNames(cornered)}`]),
          ...(faster.length === 0 ? [] : [`can't outrun ${listNames(faster)} (faster, and still in range after running)`]),
        ];
        return { skipped: `${why.join('; ')}: standing to fight` };
      }
      return { skipped: `ignoring ${listNames(harmless)}: ${harmless.length === 1 ? "it can't" : "they can't"} hurt anyone` };
    }
    // Still running after recovering above the start threshold, but cornered by a threat next to
    // it: turning to fight beats failing Flee checks and taking free hits (ETH-148).
    if (actor.actor.faction === 'party' && hpPercent(state, actor) >= fleeBelowOf(actor)) {
      const close = enemies.filter((e) => distance(e.pos, actor.pos) <= 1);
      if (close.length > 0) return { skipped: `not breaking away from ${listNames(close)} next to me: HP is above ${fleeBelowOf(actor)}%` };
    }
    // Enemy tiles stay enterable here, so the distance map spreads from them; the step taken
    // never leads onto one, since it is the highest ground on the flee map.
    const dangers = [...enemies.map((e) => e.pos), ...marks.map((m) => m.pos)];
    const { paths, flee, escape, off } = planFlight(ctx, dangers, (p, f) => escapeStep(ctx, p, f, dangers));
    if (off !== null) return { request: { id: 'flee', dir: off.dir }, detail: 'getting off the fire vent before it can kill', goal: off.to };
    if (escape === null) return null;
    const dir = escape.dir;
    const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
    const near = Math.min(...dangers.map((p) => distance(p, to)));
    if (near <= 1 || blockerAt(state, actor, actor.floor, to) !== undefined) return null;
    const goal = pathAlong(paths, flee, actor.pos).at(-1);
    const toward = escape.toward === null ? '' : `, fleeing toward ${escape.toward}`;
    const withGoal = goal === undefined ? {} : { goal };
    const remembered = marks.map((m) => m.name).join(', ');
    const who = enemies.length === 0 ? remembered : listNames(enemies);
    const unseen = enemies.length > 0 && marks.length > 0 ? `, avoiding ${remembered} last seen nearby` : '';
    const pursuit = enemies.length > 0 ? 'in pursuit' : 'last seen nearby';
    const still =
      actor.actor.faction === 'party' && actor.ai.memory.fleeing !== null && hpPercent(state, actor) >= fleeBelowOf(actor)
        ? `still fleeing: ${who} ${pursuit}, HP ${Math.round(hpPercent(state, actor))}%`
        : null;
    const door = featureAt(state, actor.floor, to)?.feature;
    if (door?.kind === 'door' && !door.open) {
      return { request: { id: 'openDoor', dir }, detail: `${still ?? `escaping ${who}`}${unseen}${toward}; opening a door`, ...withGoal };
    }
    // `flee`, not `move`: with an enemy adjacent it takes a Flee check (ETH-081, `flee.ts`).
    const adjacent = enemies.some((e) => distance(e.pos, actor.pos) <= 1);
    return {
      request: { id: 'flee', dir },
      detail: `${still ?? `${adjacent ? 'breaking away from' : 'running from'} ${who}`}${unseen}${toward}`,
      ...withGoal,
    };
  },
  describe: () => 'flee from the threats in sight',
});

/**
 * Stay put when there is nowhere left to run (ETH-148). Once an adventurer is fleeing and the flee
 * map has no free step, walking on would only take it back toward the threat (exploring leads past
 * it), so it holds still until the threat comes (and `act.attack_adjacent` fights it), HP recovers,
 * or the coast has been clear for `FLEE_CALM_TURNS`.
 */
export const ACT_HOLD_POSITION = defineRuleAction({
  id: 'act.hold_position',
  name: 'Hold position',
  description:
    'Stand still while fleeing with no escape route left, rather than walk back toward the enemy that was ' +
    'being fled. Ends when HP has recovered, when no threat has been seen for a while, or when an enemy ' +
    'reaches the adventurer and there is a fight to be had. If a foe the adventurer gave up running from can still ' +
    `fire on it after ${FLEE_PINNED_HOLDS} turns holding position, it turns to fight them all.`,
  idle: true,
  parse: noParams,
  resolve({ state, actor }): Resolved | null {
    if (actor.actor.faction !== 'party' || actor.ai.memory.fleeing === null) return null;
    if (adjacentEnemies(state, actor).length > 0) return null;
    return { request: { id: 'wait' }, detail: `nowhere left to run; holding still until the coast is clear, HP ${Math.round(hpPercent(state, actor))}%` };
  },
  describe: () => 'hold still while fleeing with nowhere to run',
});

/** How many turns a wandering creature keeps to one heading before it picks another. */
export const WANDER_LEG = 6;

/** A small deterministic hash of three whole numbers, for choices that must not draw randomness. */
function mix(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

/**
 * Roam: keep to a heading for `WANDER_LEG` turns, turning to the next open direction when the
 * way is blocked. The heading comes from a hash of the seed, the creature and the time, so it is
 * deterministic and draws nothing from the RNG streams (a rule action changes nothing).
 */
export const ACT_WANDER = defineRuleAction({
  id: 'act.wander',
  name: 'Wander',
  description: 'Roam the floor aimlessly, changing direction every few turns or when something is in the way.',
  parse: noParams,
  resolve({ state, actor }): Resolved | null {
    const start = mix(state.seed, actor.id, Math.floor(state.turn / WANDER_LEG)) % DIRS_8.length;
    for (let i = 0; i < DIRS_8.length; i++) {
      const dir = DIRS_8[(start + i) % DIRS_8.length] as Pos;
      if (stepBlocker(state, actor.floor, actor.pos, dir) !== null) continue;
      const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
      if (shunsStep(state, actor, to)) continue;
      if (blockerAt(state, actor, actor.floor, to) !== undefined) continue;
      return { request: { id: 'move', dir: { x: dir.x, y: dir.y } }, detail: 'wandering', goal: to };
    }
    return null;
  },
  describe: () => 'wander',
});

/** The combat domain's conditions, in registration order. */
export const COMBAT_CONDITIONS: readonly ConditionDef[] = [COND_ENEMY_ADJACENT, COND_ENEMY_VISIBLE, COND_HP_BELOW, COND_FLEEING];

/** The combat domain's rule actions, in registration order. */
export const COMBAT_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_ATTACK_ADJACENT, ACT_APPROACH_ENEMY, ACT_FLEE, ACT_HOLD_POSITION, ACT_WANDER];
