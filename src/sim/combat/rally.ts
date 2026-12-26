/**
 * The Rally on bosses formation (ETH-238, CLAUDE.md §5.2): when anyone in the party sights a boss or a tier 2+ elite
 * (`isRallyFoe`, `boss.ts`), the party holds back from it, gathers at a rally point and engages together,
 * instead of trickling into the fight one at a time.
 *
 * The state is `AiMemory.rally`, kept per adventurer and brought into line each decision by `updateRally`
 * (called by the decision engine for party members, before the rules are walked). `updateRally` is where the
 * rally starts, is resolved and is logged (`bossRally` events, once per rally however many members decide);
 * the rule pair `cond.boss_rally` -> `act.rally` only reads it and walks or waits. A rally ends in one of
 * three ways: the party is gathered (`engaged`), it has gone on for `RALLY_GIVE_UP_TURNS` (`gaveUp`), or
 * someone is under attack (`calledOff`). A foe is rallied on at most once. It never retreats the run: it can only wait or end.
 * The give-up is below `WAIT_STUCK_TURNS`, so stuck detection never has to drop it.
 */
import type { Pos } from '../../core';
import { RALLY_GIVE_UP_TURNS, RALLY_RADIUS, RALLY_STANDOFF, STANCE_FALL_BACK, TACTICS } from '../../content';
import { isPossessed } from '../ai/possession';
import { aiPathGrid, followMap, nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiActor, AiCtx, ConditionDef, Resolved, Rule, RuleActionDef } from '../ai/types';
import type { Emit } from '../events';
import { headingOut, partyOnFloor } from '../floors/rules';
import { buildGoalMap, buildThreatFleeMap, type PathGrid, trapsClosed, UNREACHABLE } from '../goalMap';
import type { ActorEntity, Entity, EntityId, FloorId, RunState } from '../state';
import { isRallyFoe } from './boss';
import { namesOf } from './overlay';
import { adjacentEnemies, distance, visibleEnemies } from './rules';

/** The formation option that makes the party rally, and so credits the trace. */
export const RALLY_OPTION = 'tactic.rally';

/** How many resolved foes a member remembers (the oldest are forgotten), so a long run's memory stays small. */
const REMEMBERED_FOES = 24;

type RallyMemory = NonNullable<AiActor['ai']['memory']['rally']>;
type LiveRally = RallyMemory & { boss: EntityId; since: number; point: Pos };

/** True when `actor`'s picked formation carries `rally`. Monsters and hand-built actors have no picks. */
export function rallies(actor: AiActor): boolean {
  const formation = actor.ai.tactics?.formation;
  return formation !== undefined && TACTICS.has(formation) && TACTICS.get(formation).params?.rally === 1;
}

/** True when `actor` is currently in an active rally (`tactic.rally` picked and a target latched). */
export function isRallying(actor: AiActor): boolean {
  return actor.ai.memory.rally?.boss !== undefined && rallies(actor);
}

/** Whether `member` is where the rally wants it: near the point and out of the foe's reach. */
function inPlace(member: Entity, point: Pos, foe: Entity): boolean {
  return distance(member.pos, point) <= RALLY_RADIUS && distance(member.pos, foe.pos) >= RALLY_STANDOFF;
}

/** True when every waited-on member stands within `RALLY_RADIUS` of every other (tight group ready to fight if cornered or pressed). */
function tightlyGrouped(party: readonly ActorEntity[]): boolean {
  for (let i = 0; i < party.length; i++) {
    const a = party[i] as ActorEntity;
    for (let j = i + 1; j < party.length; j++) {
      if (distance(a.pos, (party[j] as ActorEntity).pos) > RALLY_RADIUS) return false;
    }
  }
  return true;
}

/** True when the waited-on members have gathered: all at standoff around `point`, or all within `RALLY_RADIUS` of `point` and each other. */
function isGathered(party: readonly ActorEntity[], point: Pos, foe: Entity): boolean {
  return party.every((m) => inPlace(m, point, foe)) || (party.every((m) => distance(m.pos, point) <= RALLY_RADIUS) && tightlyGrouped(party));
}

/** The members the party waits for: living on the floor and not under the player's hand. */
function waitedOn(state: RunState, actor: ActorEntity): ActorEntity[] {
  return partyOnFloor(state, actor.floor).filter((m) => !isPossessed(m));
}

/** Resolves a hostile still on the floor and awake, or `undefined`. */
function liveFoe(state: RunState, id: EntityId, floor: FloorId): Entity | undefined {
  const e = state.entities[id];
  return e?.actor !== undefined && e.actor.hp > 0 && e.floor === floor && e.monster?.asleep !== true ? e : undefined;
}

/** The actor's path grid with the foe's melee ring (`distance <= 1`) blocked, keeping `origin` passable for pathing from/to it. */
function rallyPathGrid(ctx: AiCtx, foe: Entity, origin: Pos): PathGrid {
  const paths = aiPathGrid(ctx);
  const { width, height, cost } = paths;
  const y0 = Math.max(0, foe.pos.y - 1);
  const y1 = Math.min(height - 1, foe.pos.y + 1);
  const x0 = Math.max(0, foe.pos.x - 1);
  const x1 = Math.min(width - 1, foe.pos.x + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x !== origin.x || y !== origin.y) cost[y * width + x] = 0;
    }
  }
  return paths;
}

/** The reachable known tile nearest the party's lead that is at least `RALLY_STANDOFF` from the foe, routing clear of melee reach, or `null`. */
function rallyPoint(state: RunState, actor: ActorEntity, lead: ActorEntity, foe: Entity): Pos | null {
  const paths = rallyPathGrid({ state, actor: actor as AiActor }, foe, lead.pos);
  const map = buildGoalMap(paths, [lead.pos]);
  let best: Pos | null = null;
  let bestCost = UNREACHABLE;
  for (let y = 0; y < paths.height; y++) {
    for (let x = 0; x < paths.width; x++) {
      if (paths.cost[y * paths.width + x] === 0 || paths.vents?.[y * paths.width + x] === 1 || paths.traps?.[y * paths.width + x] === 1 || distance({ x, y }, foe.pos) < RALLY_STANDOFF) continue;
      const cost = map.get(x, y);
      if (cost < bestCost) {
        bestCost = cost;
        best = { x, y };
      }
    }
  }
  return best;
}

/** The peers' rally records (every party member on the floor but `actor`). */
function peerRallies(state: RunState, actor: ActorEntity) {
  return partyOnFloor(state, actor.floor).flatMap((m) => (m.id !== actor.id && m.ai?.memory.rally !== undefined ? [m.ai.memory.rally] : []));
}

/**
 * Keeps `actor`'s rally in line with the party's: starts one on a boss or a tier 2+ elite someone has just sighted, and
 * resolves it as engaged, given up or called off. Emits one `bossRally` per phase for the whole party. Called
 * once per decision for party members; does nothing at all unless the actor's formation rallies.
 */
export function updateRally(state: RunState, actor: AiActor, emit: Emit): void {
  const memory = actor.ai.memory;
  if (!rallies(actor)) {
    if (memory.rally !== undefined) delete memory.rally;
    return;
  }
  const rally = (memory.rally ??= { done: [], hp: {} });
  const party = partyOnFloor(state, actor.floor);
  const peers = peerRallies(state, actor);
  const hurt = party.find((m) => rally.hp[m.id] !== undefined && m.actor.hp < (rally.hp[m.id] as number));
  for (const m of party) rally.hp[m.id] = m.actor.hp;
  const attacked = party.find((m) => adjacentEnemies(state, m).length > 0) ?? hurt;
  const clear = () => {
    delete rally.boss;
    delete rally.since;
    delete rally.point;
  };
  const resolve = (phase: 'engaged' | 'gaveUp' | 'calledOff', foe: Entity, other?: ActorEntity) => {
    const told = peers.some((p) => p.done.includes(foe.id));
    rally.done = [...rally.done, foe.id].slice(-REMEMBERED_FOES);
    clear();
    if (told) return;
    emit({
      type: 'bossRally',
      phase,
      actor: actor.id,
      foe: foe.id,
      def: foe.def,
      ...(other === undefined ? {} : { other: other.id }),
      ...(phase === 'gaveUp' ? { turns: RALLY_GIVE_UP_TURNS } : {}),
      floor: foe.floor,
      pos: { x: foe.pos.x, y: foe.pos.y },
      ...namesOf(foe),
    });
  };
  const maintain = () => {
    const foe = liveFoe(state, rally.boss as EntityId, actor.floor);
    // Nothing to rally on any more (it died, the party left the floor, the party turned back, or this member is running): drop it quietly.
    if (foe === undefined || headingOut(state) || memory.fleeing !== null) {
      clear();
      return;
    }
    if (peers.some((p) => p.done.includes(foe.id))) {
      rally.done = [...rally.done, foe.id].slice(-REMEMBERED_FOES);
      clear();
      return;
    }
    if (attacked !== undefined) {
      resolve('calledOff', foe, attacked);
      return;
    }
    if (state.turn - (rally.since as number) >= RALLY_GIVE_UP_TURNS) {
      resolve('gaveUp', foe);
      return;
    }
    const waiting = waitedOn(state, actor);
    let point = rally.point as Pos;
    if (distance(point, foe.pos) < RALLY_STANDOFF) {
      const peerPoint = peers.find((p) => p.boss === foe.id && p.point !== undefined && distance(p.point, foe.pos) >= RALLY_STANDOFF)?.point;
      const lead = party[0] as ActorEntity;
      const refreshed = peerPoint ?? rallyPoint(state, actor, lead, foe);
      if (refreshed === null) {
        // Nowhere left at standoff: engage if tightly grouped, otherwise call off without an attacker.
        resolve(tightlyGrouped(waiting) ? 'engaged' : 'calledOff', foe);
        return;
      }
      rally.point = { x: refreshed.x, y: refreshed.y };
      point = rally.point;
    }
    if (isGathered(waiting, point, foe)) resolve('engaged', foe);
  };

  const done = new Set<EntityId>([...rally.done, ...peers.flatMap((p) => p.done)]);
  const winningRally = (candidates: readonly RallyMemory[]): LiveRally | undefined =>
    candidates
      .filter(
        (r): r is LiveRally =>
          r.boss !== undefined &&
          r.since !== undefined &&
          r.point !== undefined &&
          !done.has(r.boss) &&
          liveFoe(state, r.boss, actor.floor) !== undefined,
      )
      .sort((a, b) => a.since - b.since || a.boss - b.boss)[0];

  if (rally.boss !== undefined) {
    // Reconcile conflicting active rallies (e.g. from a pre-fix save) before maintaining: earliest `since`, then lowest foe ID.
    if (!headingOut(state) && memory.fleeing === null && !peers.some((p) => p.done.includes(rally.boss as EntityId))) {
      const winner = winningRally([rally, ...peers]);
      if (winner !== undefined && (winner.boss !== rally.boss || winner.since !== rally.since)) {
        rally.boss = winner.boss;
        rally.since = winner.since;
        rally.point = { x: winner.point.x, y: winner.point.y };
      }
    }
    maintain();
    return;
  }

  // Nothing active: adopt a peer's live rally first so multiple bosses/elites don't split the party, else start on the nearest sighted one.
  // The Fall back stance is heading for the stairs: no rally begins, and a party on its way out never rallies.
  if (headingOut(state) || memory.fleeing !== null || attacked !== undefined || party.length < 2 || actor.ai.tactics?.stance === STANCE_FALL_BACK.id) return;
  const mate = winningRally(peers);
  if (mate !== undefined) {
    rally.boss = mate.boss as EntityId;
    rally.since = mate.since as number;
    const matePoint = mate.point as Pos;
    rally.point = { x: matePoint.x, y: matePoint.y };
    maintain();
    return;
  }
  let foe: Entity | undefined;
  for (const m of party) {
    for (const e of visibleEnemies(state, m)) {
      if (!isRallyFoe(e) || done.has(e.id)) continue;
      if (foe !== undefined) {
        const dNew = distance(e.pos, actor.pos);
        const dOld = distance(foe.pos, actor.pos);
        if (dNew > dOld || (dNew === dOld && e.id >= foe.id)) continue;
      }
      foe = e;
    }
  }
  if (foe === undefined) return;
  const lead = party[0] as ActorEntity;
  const point = rallyPoint(state, actor, lead, foe);
  if (point === null) {
    // Nowhere to hold back to: don't try again for this foe.
    rally.done = [...rally.done, foe.id].slice(-REMEMBERED_FOES);
    return;
  }
  rally.boss = foe.id;
  rally.since = state.turn;
  rally.point = { x: point.x, y: point.y };
  const missing = waitedOn(state, actor).find((m) => !inPlace(m, point, foe));
  emit({
    type: 'bossRally',
    phase: 'gather',
    actor: actor.id,
    foe: foe.id,
    def: foe.def,
    ...(missing === undefined ? {} : { other: missing.id }),
    floor: foe.floor,
    pos: { x: foe.pos.x, y: foe.pos.y },
    ...namesOf(foe),
  });
}

/** True while this adventurer's party is rallying on a foe. */
export const COND_BOSS_RALLY = defineCondition({
  id: 'cond.boss_rally',
  name: 'Rallying on a foe',
  description:
    'True while the party is gathering before a boss or a tier 2+ elite foe: someone sighted it and the Rally on bosses formation is picked. ' +
    'It ends when the party is gathered, after a few turns, or at once if anyone is attacked. It never holds while the party is heading out.',
  parse: noParams,
  evaluate({ actor }) {
    return isRallying(actor) ? { ok: true, detail: '' } : { ok: false, detail: '' };
  },
  describe: () => 'the party is rallying on a boss',
});

/** Walk to the rally point, or wait there for the others. */
export const ACT_RALLY = defineRuleAction({
  id: 'act.rally',
  name: 'Rally',
  description:
    'Hold back from a boss or a tier 2+ elite foe, gather with the party at the rally point and wait there until everyone is in place, then take the foe on together. ' +
    'Gives up and engages after a few turns, and is called off the moment anyone is attacked.',
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const rally = actor.ai.memory.rally;
    if (rally?.boss === undefined || rally.point === undefined) return null;
    const foe = state.entities[rally.boss];
    if (foe === undefined) return null;
    const point = rally.point;
    const gap = distance(foe.pos, actor.pos);
    const party = waitedOn(state, actor);
    const gathered = party.filter((m) => inPlace(m, point, foe)).length;
    const away = `${gap} ${gap === 1 ? 'tile' : 'tiles'} from ${nameOf(foe)}`;
    if (!inPlace(actor, point, foe)) {
      const paths = rallyPathGrid(ctx, foe, actor.pos);
      const map = buildGoalMap(paths, [point]);
      if (map.get(actor.pos.x, actor.pos.y) !== UNREACHABLE) {
        const step = followMap(ctx, paths, map, `walking to the rally point, ${away}`);
        if (step !== null) return { ...step, option: RALLY_OPTION };
      } else if (gap < RALLY_STANDOFF) {
        const open = trapsClosed(paths);
        const flee = buildThreatFleeMap(open, [foe.pos], aiPathGrid(ctx));
        const step = followMap(ctx, open, flee, `holding back from ${nameOf(foe)}, ${away}`);
        if (step !== null) return { ...step, option: RALLY_OPTION };
      }
    }
    const waiting = party.find((m) => !inPlace(m, point, foe) && m.id !== actor.id);
    const who = waiting === undefined ? 'the others' : nameOf(waiting);
    return { request: { id: 'wait' }, detail: `waiting for ${who} (${gathered} of ${party.length} gathered), ${away}`, option: RALLY_OPTION };
  },
  describe: () => 'rally with the party before a boss',
});

/** The baseline's rally rule (ETH-238, ETH-274): after `act.attack_adjacent`, ahead of shooting, rushing casters, recovery and pre-fight food. */
export const RALLY_BASELINE: readonly Rule[] = [{ condition: { id: 'cond.boss_rally' }, action: { id: 'act.rally' }, enabled: true }];

export const RALLY_CONDITIONS: readonly ConditionDef[] = [COND_BOSS_RALLY];
export const RALLY_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_RALLY];
