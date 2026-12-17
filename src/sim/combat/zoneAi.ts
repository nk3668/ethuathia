/**
 * AI awareness for ground zones (ETH-209):
 * - Adventurers standing in a harmful ground zone step out (`cond.in_harmful_zone` -> `act.leave_zone`),
 *   and habits yield while standing in one (`habitYields`).
 * - Adventurers below `HELPFUL_ZONE_HP_PERCENT` with a nearby visible helpful zone step into it
 *   (`cond.hurt_near_helpful_zone` -> `act.seek_helpful_zone`), holding in a healing zone while
 *   calm and still wounded. Out of combat (no foe in sight), only healing zones are sought; and
 *   seeking/holding yields to `cond.heading_out` and `cond.party_scattered`.
 * - `penalizeHarmfulZones` raises `aiPathGrid` cost on visible harmful zone tiles so normal
 *   pathing routes around them when another way exists.
 */
import { DIRS_8 } from '../../core';
import type { Pos } from '../../core';
import { aiPathGrid, followMap, nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, AiMemory, ConditionDef, DecisionCache, Resolved, RuleActionDef, RuleRef } from '../ai/types';
import { stepBlocker } from '../coreActions';
import type { Emit } from '../events';
import { blockerAt, getFloor } from '../entities';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { cachedPartyVisible } from '../perception';
import { CONDITIONS } from '../registries';
import type { ActorEntity, FloorId, RunState } from '../state';
import { immobilizingStatus } from '../stats/statuses';
import { adjacentEnemies, distance, hpPercent, visibleEnemies } from './rules';
import { wieldedRanged } from './shoot';
import {
  cachedZoneTileKeys,
  cachedZoneTiles,
  zoneCovers,
  zoneHarmfulFor,
  zoneHealsActor,
  zoneHelpfulFor,
  zonesOnFloor,
} from './zones';
import type { GroundZoneRecord } from './zones';

/** HP threshold (%) below which an adventurer seeks a nearby helpful ground zone. */
export const HELPFUL_ZONE_HP_PERCENT = 80;
/** Maximum pathing steps to detour into a nearby helpful ground zone. */
export const HELPFUL_ZONE_SEEK_RANGE = 6;
/** Maximum pathing steps when searching for a safe tile outside a multi-tile hazard. */
export const ZONE_ESCAPE_RANGE = 6;
/** Extra `aiPathGrid` cost for stepping onto a visible harmful ground zone tile. */
export const HARMFUL_ZONE_STEP_COST = 12;

/** Step-outs from one harmless zone within `ZONE_DODGE_WINDOW` turns after which the adventurer stops dodging it (ETH-323). */
export const ZONE_DODGE_LEAVES = 3;
/** Turns in which `ZONE_DODGE_LEAVES` step-outs count as one flip-flop. */
export const ZONE_DODGE_WINDOW = 24;
/** Turns a status-only harmful zone is walked through once the adventurer stops dodging it. */
export const ZONE_TOLERATE_TURNS = 40;
/** Decisions spent walking at a zone's owner without reaching it before the chase gives up. */
export const ZONE_HUNT_TURNS = 30;
/** Turns the chase stays off after giving up. */
export const ZONE_HUNT_MEMORY = 200;

/** True when `zone` only afflicts with statuses: no damage and no push, so walking through it costs no HP directly. */
export function zoneStatusOnly(zone: Pick<GroundZoneRecord, 'effects'>): boolean {
  return !zone.effects.some((e) => e.kind === 'damage' || e.kind === 'pushBack');
}

/** True while `actor` has stopped dodging status-only harmful zones on its floor (ETH-323). */
export function toleratesZones(state: RunState, actor: ActorEntity): boolean {
  const dodge = actor.ai?.memory.zoneDodge;
  return dodge?.tolerate !== undefined && dodge.tolerate.until > state.turn && dodge.floor === actor.floor;
}

/** Active zones on `actor`'s floor covering `pos` that harm `actor`, whether or not it has stopped dodging them. */
function allHarmfulZonesAt(state: RunState, actor: ActorEntity, pos: Pos = actor.pos): GroundZoneRecord[] {
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return [];
  return list.filter((z) => z.floor === actor.floor && zoneHarmfulFor(z, actor) && zoneCovers(state, z, pos));
}

/** Active zones on `actor`'s floor covering `pos` that harm `actor` and that it still steps out of. */
export function harmfulZonesAt(state: RunState, actor: ActorEntity, pos: Pos = actor.pos): GroundZoneRecord[] {
  const zones = allHarmfulZonesAt(state, actor, pos);
  return zones.length > 0 && toleratesZones(state, actor) ? zones.filter((z) => !zoneStatusOnly(z)) : zones;
}

/** True when `actor` stands inside an active ground zone that harms it. */
export function inHarmfulZone(state: RunState, actor: ActorEntity): boolean {
  return harmfulZonesAt(state, actor).length > 0;
}

const ZONE_SEEK_YIELD_CONDS = ['cond.heading_out', 'cond.party_scattered'] as const;

function zoneSeekYields(ctx: AiCtx): boolean {
  return ZONE_SEEK_YIELD_CONDS.some((id) => CONDITIONS.has(id) && CONDITIONS.get(id).evaluate(ctx, undefined).ok);
}

function visibleHarmfulTileKeys(state: RunState, actor: ActorEntity, floorId: FloorId, cache?: DecisionCache): Set<number> {
  const keys = new Set<number>();
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return keys;
  const visible = cachedPartyVisible(state, floorId, cache);
  const { width } = getFloor(state, floorId).terrain;
  for (const z of list) {
    if (z.floor !== floorId || !zoneHarmfulFor(z, actor)) continue;
    for (const t of cachedZoneTiles(state, floorId, z.pos, z.radius, cache)) {
      const k = t.y * width + t.x;
      if (visible.cells[k] === 1 || (t.x === actor.pos.x && t.y === actor.pos.y)) keys.add(k);
    }
  }
  return keys;
}

/**
 * Path-cost penalty registered on `COMBAT_DOMAIN.pathPenalties`: adds `HARMFUL_ZONE_STEP_COST` to
 * visible tiles covered by zones harmful to `ctx.actor` (never blocking `actor.pos`).
 */
export function penalizeHarmfulZones(ctx: AiCtx, paths: PathGrid): void {
  const { state, actor, cache } = ctx;
  if (actor.actor.faction !== 'party') return;
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return;
  const visible = cachedPartyVisible(state, actor.floor, cache);
  const { width, height, cost } = paths;
  const tolerant = toleratesZones(state, actor);
  for (const z of list) {
    if (z.floor !== actor.floor || !zoneHarmfulFor(z, actor) || (tolerant && zoneStatusOnly(z))) continue;
    for (const t of cachedZoneTiles(state, actor.floor, z.pos, z.radius, cache)) {
      if (t.x === actor.pos.x && t.y === actor.pos.y) continue;
      if (t.x < 0 || t.y < 0 || t.x >= width || t.y >= height) continue;
      const i = t.y * width + t.x;
      if (visible.cells[i] !== 1) continue;
      const c = cost[i] as number;
      if (c !== 0) cost[i] = Math.min(0xffff, c + HARMFUL_ZONE_STEP_COST);
    }
  }
}

/** True while `actor` stands inside a harmful ground zone. */
export const COND_IN_HARMFUL_ZONE = defineCondition({
  id: 'cond.in_harmful_zone',
  name: 'In harmful zone',
  description: 'True when standing on a floor tile covered by a harmful ground zone.',
  parse: noParams,
  evaluate({ state, actor }) {
    const hazards = harmfulZonesAt(state, actor);
    const first = hazards[0];
    if (first === undefined) return { ok: false, detail: '' };
    const unit = first.turnsLeft === 1 ? 'turn' : 'turns';
    return { ok: true, detail: `in ${first.name} (${first.turnsLeft} ${unit} left)` };
  },
  describe: () => 'standing in a harmful ground zone',
});

/** True while `actor` is hurt and a visible helpful ground zone sits nearby on the same floor. */
export const COND_HURT_NEAR_HELPFUL_ZONE = defineCondition({
  id: 'cond.hurt_near_helpful_zone',
  name: 'Hurt near helpful zone',
  description: `True when below ${HELPFUL_ZONE_HP_PERCENT}% HP and a visible helpful ground zone (healing-only while calm) is on this floor, yielding when heading out or scattered.`,
  parse: noParams,
  evaluate(ctx) {
    const { state, actor, cache } = ctx;
    const list = state.domains.combat.zones;
    if (list === undefined || list.length === 0) return { ok: false, detail: '' };
    const hp = hpPercent(state, actor);
    if (hp >= HELPFUL_ZONE_HP_PERCENT) return { ok: false, detail: '' };
    if (zoneSeekYields(ctx)) return { ok: false, detail: '' };
    const calm = visibleEnemies(state, actor, cache).length === 0;
    const visible = cachedPartyVisible(state, actor.floor, cache);
    const { width } = getFloor(state, actor.floor).terrain;
    for (const z of list) {
      if (z.floor !== actor.floor || z.turnsLeft <= 1) continue;
      if (calm ? !zoneHealsActor(z, actor) : !zoneHelpfulFor(z, actor)) continue;
      const tiles = cachedZoneTiles(state, actor.floor, z.pos, z.radius, cache);
      if (tiles.some((t) => visible.cells[t.y * width + t.x] === 1)) {
        return { ok: true, detail: `${Math.round(hp)}% HP near ${z.name}` };
      }
    }
    return { ok: false, detail: '' };
  },
  describe: () => `below ${HELPFUL_ZONE_HP_PERCENT}% HP with a helpful ground zone in sight`,
});

/** Step out of any harmful ground zone the actor is standing in. */
export const ACT_LEAVE_ZONE = defineRuleAction({
  id: 'act.leave_zone',
  name: 'Leave hazard',
  description:
    'Step onto the nearest safe floor tile outside a harmful ground zone. After stepping out of the same damage-free zone (smoke, mist) three times in ' +
    `${ZONE_DODGE_WINDOW} turns the adventurer stops dodging it for ${ZONE_TOLERATE_TURNS} turns and walks through. Zones that hurt are always left.`,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor, cache } = ctx;
    if (immobilizingStatus(actor) !== null) return null;
    const hazards = harmfulZonesAt(state, actor);
    const primary = hazards[0];
    if (primary === undefined) return null;

    const floor = getFloor(state, actor.floor);
    const { width, height } = floor.terrain;
    const hazardKeys = visibleHarmfulTileKeys(state, actor, actor.floor, cache);
    const foes = visibleEnemies(state, actor, cache);

    // Prefer an immediate unblocked adjacent step out of all visible hazards.
    const adjacent: { dir: Pos; to: Pos; foeAdj: number; distFromCenter: number }[] = [];
    for (const dir of DIRS_8) {
      if (stepBlocker(state, actor.floor, actor.pos, dir) !== null) continue;
      const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
      if (to.x < 0 || to.y < 0 || to.x >= width || to.y >= height) continue;
      if (hazardKeys.has(to.y * width + to.x)) continue;
      if (blockerAt(state, actor, actor.floor, to) !== undefined) continue;
      const foeAdj = foes.filter((f) => distance(f.pos, to) <= 1).length;
      adjacent.push({ dir, to, foeAdj, distFromCenter: distance(to, primary.pos) });
    }
    if (adjacent.length > 0) {
      adjacent.sort(
        (a, b) =>
          a.foeAdj - b.foeAdj ||
          b.distFromCenter - a.distFromCenter ||
          a.to.y - b.to.y ||
          a.to.x - b.to.x,
      );
      const best = adjacent[0] as { dir: Pos; to: Pos };
      return {
        request: { id: 'move', dir: { x: best.dir.x, y: best.dir.y } },
        detail: `stepping out of ${primary.name}`,
        goal: best.to,
      };
    }

    // Multi-tile hazard fallback: path to the nearest safe tile within ZONE_ESCAPE_RANGE.
    const paths = aiPathGrid(ctx);
    const safeGoals: Pos[] = [];
    for (let dy = -ZONE_ESCAPE_RANGE; dy <= ZONE_ESCAPE_RANGE; dy++) {
      for (let dx = -ZONE_ESCAPE_RANGE; dx <= ZONE_ESCAPE_RANGE; dx++) {
        const x = actor.pos.x + dx;
        const y = actor.pos.y + dy;
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const k = y * width + x;
        if ((paths.cost[k] as number) === 0 || hazardKeys.has(k)) continue;
        safeGoals.push({ x, y });
      }
    }
    if (safeGoals.length === 0) return null;
    const map = buildGoalMap(paths, safeGoals);
    if (map.get(actor.pos.x, actor.pos.y) === UNREACHABLE) return null;
    return followMap(ctx, paths, map, `stepping out of ${primary.name}`);
  },
  describe: () => 'step out of a harmful ground zone',
});

/** Step into a nearby visible helpful ground zone when hurt (and hold in a healing zone while calm). */
export const ACT_SEEK_HELPFUL_ZONE = defineRuleAction({
  id: 'act.seek_helpful_zone',
  name: 'Step into helpful zone',
  description: `Move into a visible helpful ground zone (healing-only while calm) within ${HELPFUL_ZONE_SEEK_RANGE} steps when hurt, holding in a healing zone while calm and yielding when heading out or scattered.`,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor, cache } = ctx;
    const hp = hpPercent(state, actor);
    if (hp >= HELPFUL_ZONE_HP_PERCENT) return null;
    if (zoneSeekYields(ctx)) return null;
    const calm = visibleEnemies(state, actor, cache).length === 0;
    const helpful = zonesOnFloor(state, actor.floor).filter(
      (z) => z.turnsLeft >= 2 && (calm ? zoneHealsActor(z, actor) : zoneHelpfulFor(z, actor)),
    );
    if (helpful.length === 0) return null;

    const { width } = getFloor(state, actor.floor).terrain;
    const visible = cachedPartyVisible(state, actor.floor, cache);
    const harmfulKeys = visibleHarmfulTileKeys(state, actor, actor.floor, cache);
    const selfKey = actor.pos.y * width + actor.pos.x;
    if (harmfulKeys.has(selfKey)) return null;

    // If already standing in a healing zone with no foes around, hold to receive healing ticks.
    const standingHealing = helpful.find((z) => zoneHealsActor(z, actor) && cachedZoneTileKeys(state, actor.floor, z.pos, z.radius, cache).has(selfKey));
    if (standingHealing !== undefined) {
      if (calm && adjacentEnemies(state, actor).length === 0) {
        return {
          request: { id: 'wait' },
          detail: `holding in ${standingHealing.name} (${Math.round(hp)}% HP)`,
        };
      }
      return null;
    }

    // If already standing inside a non-healing helpful zone (e.g. Banner) and no healing zone is active, don't shuffle.
    const standingAny = helpful.find((z) => cachedZoneTileKeys(state, actor.floor, z.pos, z.radius, cache).has(selfKey));
    const hasOtherHealing = helpful.some((z) => zoneHealsActor(z, actor));
    if (standingAny !== undefined && !hasOtherHealing) return null;

    const paths = aiPathGrid(ctx);
    let best: { zone: GroundZoneRecord; heals: number; steps: number; map: ReturnType<typeof buildGoalMap> } | null = null;
    for (const z of helpful) {
      const heals = zoneHealsActor(z, actor) ? 1 : 0;
      const goals = cachedZoneTiles(state, actor.floor, z.pos, z.radius, cache).filter((t) => {
        const k = t.y * width + t.x;
        return visible.cells[k] === 1 && !harmfulKeys.has(k) && (paths.cost[k] as number) > 0;
      });
      if (goals.length === 0) continue;
      const map = buildGoalMap(paths, goals);
      const steps = map.get(actor.pos.x, actor.pos.y);
      if (steps === UNREACHABLE || steps === 0 || steps > HELPFUL_ZONE_SEEK_RANGE || z.turnsLeft <= steps) continue;
      if (
        best === null ||
        heals > best.heals ||
        (heals === best.heals && (steps < best.steps || (steps === best.steps && z.turnsLeft > best.zone.turnsLeft)))
      ) {
        best = { zone: z, heals, steps, map };
      }
    }
    if (best === null) return null;
    const unit = best.steps === 1 ? 'turn' : 'turns';
    return followMap(ctx, paths, best.map, `stepping into ${best.zone.name} (${Math.round(hp)}% HP, ${best.steps} ${unit} away)`);
  },
  describe: () => 'step into a nearby helpful ground zone when hurt',
});

/**
 * The visible foe whose status-only harmful zone `actor` is tolerating (ETH-323), or null.
 * A zone's owner is the foe that laid it (`GroundZoneRecord.owner`); the AI only counts it when it can see it now. Nothing when the
 * chase has given up (`huntOff`) or the actor wields a ranged weapon (the shoot rule handles a foe in the line of fire).
 */
export function zoneOwnerInSight(ctx: AiCtx): ActorEntity | null {
  const { state, actor, cache } = ctx;
  if (actor.actor.faction !== 'party') return null;
  const dodge = actor.ai?.memory.zoneDodge;
  if (dodge?.huntOff !== undefined && dodge.huntOff > state.turn) return null;
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return null;
  const chasing = dodge?.owner !== undefined && dodge.ownerSeen !== undefined && state.turn - dodge.ownerSeen <= ZONE_DODGE_WINDOW;
  // Only while the adventurer is tolerating such a zone (ETH-323), or a chase already under way.
  if (!toleratesZones(state, actor) && !chasing) return null;
  if (wieldedRanged(actor) !== null) return null;
  const foes = visibleEnemies(state, actor, cache);
  // A chase under way goes on after the zone has gone: the owner stays the target while it is seen (`ZONE_DODGE_WINDOW`).
  const chased = dodge?.owner === undefined ? undefined : foes.find((f) => f.id === dodge.owner);
  if (chased !== undefined && dodge?.ownerSeen !== undefined && state.turn - dodge.ownerSeen <= ZONE_DODGE_WINDOW) return chased;
  const candidates = list.filter((z) => z.floor === actor.floor && zoneHarmfulFor(z, actor) && zoneStatusOnly(z));
  for (const z of candidates) {
    const owner = foes.find((f) => f.id === z.owner);
    if (owner !== undefined) return owner;
  }
  return null;
}

/** True while the foe that laid a damage-free harmful zone around the adventurer is in sight. */
export const COND_ZONE_OWNER_IN_SIGHT = defineCondition({
  id: 'cond.zone_owner_in_sight',
  name: 'Zone owner in sight',
  description:
    'True when the adventurer has stopped dodging a damage-free harmful ground zone (smoke, mist) and the foe that laid it is in sight, and the ' +
    `adventurer carries no ranged weapon. Ends after ${ZONE_HUNT_TURNS} decisions of chasing it without reaching it.`,
  parse: noParams,
  evaluate(ctx) {
    const owner = zoneOwnerInSight(ctx);
    return owner === null ? { ok: false, detail: '' } : { ok: true, detail: `${nameOf(owner)} laid the zone` };
  },
  describe: () => 'the foe whose smoke or mist I am in is in sight',
});

/** Go for the foe whose zone is on us: walk up to it and strike, rather than keep stepping out of its smoke. */
export const ACT_HUNT_ZONE_OWNER = defineRuleAction({
  id: 'act.hunt_zone_owner',
  name: 'Go for the zone owner',
  description:
    'Once the adventurer has stopped dodging a damage-free harmful ground zone (a Thurifer and its censer smoke), walk up to the foe that laid it and strike it. ' +
    `Gives up the chase after ${ZONE_HUNT_TURNS} decisions without reaching it, for ${ZONE_HUNT_MEMORY} turns.`,
  // Fighting in place counts as progress for stuck detection (as `act.attack_adjacent`).
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { actor } = ctx;
    const owner = zoneOwnerInSight(ctx);
    if (owner === null) return null;
    const name = nameOf(owner);
    if (distance(owner.pos, actor.pos) <= 1) {
      return {
        request: { id: 'attack', dir: { x: owner.pos.x - actor.pos.x, y: owner.pos.y - actor.pos.y } },
        detail: `going for ${name}: its smoke`,
        goal: { x: owner.pos.x, y: owner.pos.y },
      };
    }
    if (immobilizingStatus(actor) !== null) return null;
    const paths = aiPathGrid(ctx);
    const map = buildGoalMap(paths, [owner.pos]);
    if (map.get(actor.pos.x, actor.pos.y) === UNREACHABLE) return null;
    return followMap(ctx, paths, map, `going for ${name}: its smoke`);
  },
  describe: () => 'go for the foe whose smoke I am in',
});

/**
 * Bookkeeping after the engine picks a rule (ETH-323). Counts `act.leave_zone` decisions and, at `ZONE_DODGE_LEAVES` within
 * `ZONE_DODGE_WINDOW` turns in zones that do no damage, stops the dodging for `ZONE_TOLERATE_TURNS` (one `stuck` event
 * says so). Counts the moves of `act.hunt_zone_owner` and gives the chase up at `ZONE_HUNT_TURNS`.
 */
export function noteZoneChoice(ctx: AiCtx, action: string, requestId: string, rule: RuleRef, emit: Emit): void {
  const { state, actor } = ctx;
  const pos = { x: actor.pos.x, y: actor.pos.y };
  const memory = actor.ai.memory;
  if (action === 'act.leave_zone') {
    const prev = memory.zoneDodge;
    const fresh = prev === undefined || prev.floor !== actor.floor || state.turn - prev.since > ZONE_DODGE_WINDOW;
    const dodge = fresh ? { floor: actor.floor, leaves: 1, since: state.turn, ...(prev?.huntOff === undefined ? {} : { huntOff: prev.huntOff }) } : prev;
    if (!fresh) dodge.leaves++;
    memory.zoneDodge = dodge;
    const zones = allHarmfulZonesAt(state, actor);
    if (dodge.leaves >= ZONE_DODGE_LEAVES && zones.length > 0 && zones.every(zoneStatusOnly)) {
      dodge.tolerate = { until: state.turn + ZONE_TOLERATE_TURNS };
      const name = (zones[0] as GroundZoneRecord).name;
      const detail =
        `Stepped out of ${name} ${dodge.leaves} times in ${ZONE_DODGE_WINDOW} turns and walked straight back in: it does no damage, ` +
        `so pushing through it for up to ${ZONE_TOLERATE_TURNS} turns.`;
      emit({ type: 'stuck', actor: actor.id, rule: { ...rule }, action, turns: dodge.leaves, detail, floor: actor.floor, pos });
      dodge.leaves = 0;
    }
    return;
  }
  if (action !== 'act.hunt_zone_owner') return;
  const dodge = (memory.zoneDodge ??= { floor: actor.floor, leaves: 0, since: state.turn });
  const owner = zoneOwnerInSight(ctx);
  if (owner !== null) {
    dodge.owner = owner.id;
    dodge.ownerSeen = state.turn;
  }
  if (requestId !== 'move') {
    delete dodge.hunt;
    return;
  }
  dodge.hunt = (dodge.hunt ?? 0) + 1;
  if (dodge.hunt < ZONE_HUNT_TURNS) return;
  delete dodge.hunt;
  dodge.huntOff = state.turn + ZONE_HUNT_MEMORY;
  const detail = `Walked at the foe whose zone I was in for ${ZONE_HUNT_TURNS} turns without reaching it. Giving up the chase for ${ZONE_HUNT_MEMORY} turns.`;
  emit({ type: 'stuck', actor: actor.id, rule: { ...rule }, action, turns: ZONE_HUNT_TURNS, detail, floor: actor.floor, pos });
}

/** What is wrong with `memory.zoneDodge` at `turn`, or null (the engine invariant). */
export function zoneDodgeProblem(memory: { zoneDodge?: AiMemory['zoneDodge'] }, turn: number): string | null {
  const d = memory.zoneDodge;
  if (d === undefined) return null;
  const count = (v: unknown, max: number) => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= max;
  if (!count(d.leaves, ZONE_DODGE_LEAVES) || !Number.isSafeInteger(d.since) || d.since > turn) return 'has invalid zoneDodge';
  if (d.tolerate !== undefined && (!Number.isSafeInteger(d.tolerate.until) || d.tolerate.until > turn + ZONE_TOLERATE_TURNS)) return 'has invalid zoneDodge.tolerate';
  if (d.hunt !== undefined && !count(d.hunt, ZONE_HUNT_TURNS - 1)) return 'has invalid zoneDodge.hunt';
  if ((d.owner === undefined) !== (d.ownerSeen === undefined) || (d.ownerSeen !== undefined && (!Number.isSafeInteger(d.ownerSeen) || d.ownerSeen > turn))) return 'has invalid zoneDodge.owner';
  if (d.huntOff !== undefined && (!Number.isSafeInteger(d.huntOff) || d.huntOff > turn + ZONE_HUNT_MEMORY)) return 'has invalid zoneDodge.huntOff';
  return null;
}

export const ZONE_CONDITIONS: readonly ConditionDef[] = [COND_IN_HARMFUL_ZONE, COND_HURT_NEAR_HELPFUL_ZONE, COND_ZONE_OWNER_IN_SIGHT];
export const ZONE_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_LEAVE_ZONE, ACT_SEEK_HELPFUL_ZONE, ACT_HUNT_ZONE_OWNER];
