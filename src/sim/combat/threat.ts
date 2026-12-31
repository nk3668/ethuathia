/**
 * Threats and fleeing (ETH-148, docs/ARCHITECTURE.md §4). Three things the baseline needs to flee
 * well, all built on one question, "will this enemy come and hurt me?":
 *
 * - `isThreat` / `visibleThreats`: which enemies count. Fleeing, "safe to test a scroll" and the
 *   avoidance below ignore harmless ones (a moss tender that only mends its kin).
 * - Hysteresis: once an adventurer starts to flee (HP below `BASELINE_FLEE_PERCENT` with a threat in
 *   sight) it keeps fleeing until HP is back to `FLEE_RELEASE_PERCENT` or no threat has been seen for
 *   `FLEE_CALM_TURNS`. `updateThreatMemory` keeps `AiMemory.fleeing` and `AiMemory.threats`.
 * - No walking back: while wounded with no healing potion, `avoidThreats` makes the ground near a
 *   remembered threat cost more on the grid exploring and picking up plan on. The cost fades with
 *   distance and with the age of the sighting.
 */
import { MONSTERS, STATUSES } from '../../content';
import type { Bundle, Effect } from '../../content';
import { bundleOf, statValue } from '../stats/getStat';
import { carriesHealingPotion } from '../floors/fountains';
import { fleeBelowOf, fleeReleaseOf } from '../ai/stanceParams';
import type { PathGrid } from '../goalMap';
import type { AiActor, AiCtx, ThreatMark } from '../ai/types';
import { sourcesByTag } from '../ai/abilities';
import { nameOf } from '../ai/navigate';
import type { ActorEntity, Entity, RunState } from '../state';
import { AVOID_PENALTY, AVOID_RADIUS, FLEE_CALM_TURNS, FLEE_CYCLE_RADIUS, FLEE_CYCLE_WINDOW, FLEE_FUTILE_RUSHES, FLEE_FUTILE_TURNS, FLEE_HOLD_TURNS, FLEE_HOPELESS_RECOVER_PERCENT, FLEE_PINNED_HOLDS, THREAT_MEMORY_TURNS } from './fleeConfig';
import { hpPercent, visibleEnemies } from './rules';
import { ignoresFutileFoe, pruneFutileFoes, rememberFutileFoes } from './futileFlee';
import { blockFleeZone, cycleRecoverPercent } from './zone';
import { offenceOfDef, reachesWithOffence } from './monsterPowers';
import { overlayOf, templatesOf } from './overlay';

/** Rule actions that make a creature come after its enemies. */
const PROACTIVE_ACTIONS: ReadonlySet<string> = new Set(['act.approach_enemy', 'act.surround', 'act.cast_bolt', 'act.blast_area', 'act.hex_foe', 'act.leash_engage']);

function bundleHurts(bundle: Bundle | undefined): boolean {
  const effects: Effect[] = [...(bundle?.effects ?? []), ...(bundle?.triggers ?? []).flatMap((t) => [...t.effects])];
  return effects.some((e) => {
    if (e.kind === 'damage') return e.to !== 'self';
    if (e.kind === 'applyStatus') return e.to === 'other' && STATUSES.has(e.status) && STATUSES.get(e.status).harmful;
    return false;
  });
}

/**
 * Whether `enemy` will come and hurt the party: "threat" here means "will come after you", not "can
 * deal damage". A blow always does at least 1 damage (`rollDamage`), so every monster can hurt
 * something it is cornered next to; a moss tender that only mends and spurs on its kin and never
 * pursues is not a threat. A monster is one when its `damage` stat is above 0, it has a bolt, one of
 * its rules chases, surrounds or bolts its enemies, or its bundle or templates deal damage or apply
 * a harmful status. Adventurers always are. Content-driven: no ids are named.
 */
export function isThreat(state: RunState, enemy: Entity): boolean {
  if (enemy.actor === undefined) return false;
  if (enemy.adventurer !== undefined || enemy.actor.faction === 'party') return true;
  if (!MONSTERS.has(enemy.def)) return true;
  const def = MONSTERS.get(enemy.def);
  if (statValue(state, enemy as ActorEntity, 'damage') > 0) return true;
  if (offenceOfDef(def, templatesOf(enemy)) !== undefined) return true;
  if ((enemy.ai?.rules ?? []).some((r) => PROACTIVE_ACTIONS.has(r.action.id))) return true;
  if (bundleHurts(def.bundle) || templatesOf(enemy).some((t) => bundleHurts(t.bundle))) return true;
  return (overlayOf(enemy)?.bundles ?? []).some((id) => bundleHurts(bundleOf(id)));
}

/** The enemies `actor` can see that are threats, nearest first. */
export function visibleThreats(state: RunState, actor: ActorEntity): ActorEntity[] {
  return visibleEnemies(state, actor).filter((e) => isThreat(state, e));
}

/**
 * The threats a flight reacts to (ETH-320): `visibleThreats` without the pursuers a flight could not shake, while
 * `AiMemory.futile` still ignores them. Those are fought instead, since running only costs HP.
 */
export function fleeThreats(state: RunState, actor: ActorEntity): ActorEntity[] {
  const futile = actor.ai?.memory.futile;
  const threats = visibleThreats(state, actor);
  return threats.filter((e) => !ignoresFutileFoe(futile, e.id, state.turn));
}

/** The fresh threat marks a flight reacts to: `freshThreats` without the pursuers a flight gave up on (ETH-320). */
export function fleeMarks(state: RunState, actor: AiActor): ThreatMark[] {
  const futile = actor.ai.memory.futile;
  const marks = freshThreats(state, actor);
  return marks.filter((m) => !ignoresFutileFoe(futile, m.id, state.turn));
}

/** Whether `enemy` outpaces `actor` and has it within the reach of a bolt, blast or hex: a foe running can't shake (ETH-320). */
function outpacesAndReaches(state: RunState, actor: ActorEntity, enemy: ActorEntity): boolean {
  return reachesWithOffence(state, enemy, actor) !== null && statValue(state, enemy, 'speed') > statValue(state, actor, 'speed');
}

/** The remembered threat sightings on `actor`'s floor that are still fresh. */
export function freshThreats(state: RunState, actor: AiActor): ThreatMark[] {
  return actor.ai.memory.threats.filter((m) => m.floor === actor.floor && state.turn - m.seen <= THREAT_MEMORY_TURNS);
}

/**
 * Whether `actor` is wounded enough, and without anything that heals (a healing potion, or any
 * known `heal`-tagged item such as a field ration), to steer clear of remembered threats.
 */
export function isWounded(state: RunState, actor: AiActor): boolean {
  if (hpPercent(state, actor) >= fleeReleaseOf(actor)) return false;
  return !carriesHealingPotion(state, actor) && sourcesByTag({ state, actor }, 'heal').length === 0;
}

/**
 * Updates what a party member remembers before it decides: the threats in sight (and where), and
 * whether it is fleeing. Starts fleeing below `BASELINE_FLEE_PERCENT` with a threat in sight; stops
 * at `FLEE_RELEASE_PERCENT` HP or after `FLEE_CALM_TURNS` without seeing one. Deterministic: reads
 * the run state alone.
 */
export function updateThreatMemory(state: RunState, actor: AiActor): void {
  const memory = actor.ai.memory;
  const visible = visibleThreats(state, actor);
  pruneFutileFoes(memory, state.turn);
  for (const e of visible) {
    const mark: ThreatMark = { id: e.id, name: nameOf(e), floor: e.floor, pos: { x: e.pos.x, y: e.pos.y }, seen: state.turn };
    const i = memory.threats.findIndex((m) => m.id === e.id);
    if (i === -1) memory.threats.push(mark);
    else memory.threats[i] = mark;
  }
  memory.threats = memory.threats.filter((m) => {
    if (m.floor !== actor.floor || state.turn - m.seen > THREAT_MEMORY_TURNS) return false;
    const e = state.entities[m.id];
    return e?.actor !== undefined && e.actor.hp > 0;
  });
  const hp = hpPercent(state, actor);
  // Recovered: whatever flee/return cycle there was is over (ETH-189).
  if (memory.fleeCycle !== undefined && hp >= cycleRecoverPercent(memory.fleeCycle, fleeReleaseOf(actor))) {
    delete memory.fleeCycle;
  }
  // The party can still be escorting a member home after leaving the blocked floor.
  if (memory.escort !== undefined && hp >= FLEE_HOPELESS_RECOVER_PERCENT) {
    delete memory.escort;
  }
  const fleeing = memory.fleeing;
  if (fleeing === null) {
    if (hp < fleeBelowOf(actor) && fleeThreats(state, actor as ActorEntity).length > 0) {
      memory.fleeing = { since: state.turn, lastSeen: state.turn, held: 0 };
      const cycle = memory.fleeCycle;
      const pos = { x: actor.pos.x, y: actor.pos.y };
      const again = cycle !== undefined && state.turn - cycle.last <= FLEE_CYCLE_WINDOW && Math.max(Math.abs(cycle.pos.x - pos.x), Math.abs(cycle.pos.y - pos.y)) <= FLEE_CYCLE_RADIUS;
      // A cycle that goes on keeps its rest and give-up marks, so each is announced once; a new one
      // after a long gap (the rest) still remembers how many rests failed to bring HP back.
      // A flight after a rest that has ended (or was cut short) clears `restUntil`, so the next rest can start in the same cycle.
      const next = again ? { ...cycle, episodes: cycle.episodes + 1, last: state.turn, pos } : null;
      if (next !== null) delete next.restUntil;
      memory.fleeCycle = next ?? { episodes: 1, last: state.turn, pos, ...(cycle?.rests === undefined ? {} : { rests: cycle.rests }), ...(cycle?.blocked === undefined ? {} : { blocked: cycle.blocked }) };
    }
    return;
  }
  // Pursuers a flight gave up on neither keep it going nor count again (ETH-320).
  let fleeVisible = fleeThreats(state, actor as ActorEntity);
  const seenBefore = fleeing.lastSeen;
  if (fleeVisible.length > 0) fleeing.lastSeen = state.turn;
  const keepFleeingAfterGiveUp = (): boolean => {
    fleeVisible = fleeThreats(state, actor as ActorEntity);
    if (fleeVisible.length === 0 && fleeMarks(state, actor).length === 0) {
      memory.fleeing = null;
      return false;
    }
    // A foe that is now ignored cannot keep the calm count from running.
    fleeing.lastSeen = fleeVisible.length > 0 ? state.turn : seenBefore;
    return true;
  };
  // A pursuer that is faster and keeps the adventurer in its reach cannot be run from: after
  // `FLEE_FUTILE_TURNS` decisions of trying, the flight gives up on that pursuer (ETH-425). The count is shared by
  // all such pursuers (so `foes` is whoever is in reach at the give-up: a bounded, rare simplification), and fades by
  // 2 on a decision with none in reach, so one overshoot or a turn out of sight does not undo the count (ETH-320).
  const chasers = fleeVisible.filter((e) => outpacesAndReaches(state, actor as ActorEntity, e));
  if (chasers.length === 0) {
    if (fleeing.chased !== undefined) {
      if (fleeing.chased > 2) fleeing.chased -= 2;
      else delete fleeing.chased;
    }
  } else {
    fleeing.chased = (fleeing.chased ?? 0) + 1;
    if (fleeing.chased >= FLEE_FUTILE_TURNS) {
      rememberFutileFoes(memory, chasers.map((e) => e.id), state.turn, chasers.map((e) => nameOf(e)).join(', '));
      delete fleeing.chased;
      if (!keepFleeingAfterGiveUp()) return;
    }
  }
  // Rushing a caster in the middle of a flight means there was nowhere to run. The caster then steps back, which opens
  // a way out, and flee and rush alternate for ever. So at the `FLEE_FUTILE_RUSHES`th rush of one flight the adventurer
  // gives up running from the casters that reach it (ETH-420). With none in reach on that decision, the next rush asks
  // again. The flight ends only if there was nothing else to run from; else it goes on, and counts rushes afresh. While it
  // goes on, Rush the caster leaves the casters given up on alone (`roles.ts`).
  if (memory.intent?.action === 'act.rush_caster') {
    fleeing.rushed = Math.min(FLEE_FUTILE_RUSHES, (fleeing.rushed ?? 0) + 1);
    const casters = fleeVisible.filter((e) => reachesWithOffence(state, e, actor) !== null);
    if (fleeing.rushed >= FLEE_FUTILE_RUSHES && casters.length > 0) {
      rememberFutileFoes(memory, casters.map((e) => e.id), state.turn, null);
      delete fleeing.rushed;
      if (!keepFleeingAfterGiveUp()) return;
    }
  }
  // Holding still with nowhere to run only works for so long: then give up fleeing and carry on.
  fleeing.held = memory.intent?.action === 'act.hold_position' ? fleeing.held + 1 : 0;
  // While fleeing other foes we cannot rush a caster we gave up on. If pinned under its fire, turn and fight
  // everyone we were fleeing, including fresh sightings. Otherwise low HP restarts the same flight (ETH-444).
  if (fleeing.held >= FLEE_PINNED_HOLDS && visible.some((e) => ignoresFutileFoe(memory.futile, e.id, state.turn) && reachesWithOffence(state, e, actor) !== null)) {
    const remaining = fleeMarks(state, actor).map((mark) => mark.id);
    if (remaining.length > 0) rememberFutileFoes(memory, remaining, state.turn, null);
    memory.fleeing = null;
    return;
  }
  if (fleeing.held > FLEE_HOLD_TURNS) {
    memory.fleeing = null;
    return;
  }
  if (hp >= fleeReleaseOf(actor) || state.turn - fleeing.lastSeen >= FLEE_CALM_TURNS) memory.fleeing = null;
}

/** The remembered threats `actor` steers clear of: the fresh ones while it is wounded with no healing (`isWounded`), else none. */
export function avoidedThreats(state: RunState, actor: AiActor): ThreatMark[] {
  return isWounded(state, actor) ? freshThreats(state, actor) : [];
}

/**
 * While `ctx.actor` is wounded with no healing, raises the cost of ground near the threats it
 * remembers on `paths`, fading with distance and with how long ago they were seen, so exploring and
 * picking up lead around them when another way exists. Returns the trace note ("avoiding the crypt
 * sentinel's last position while wounded"), or null when nothing was changed.
 */
export function avoidThreats(ctx: AiCtx, paths: PathGrid): string | null {
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party') return null;
  const zone = blockFleeZone(ctx, paths);
  if (zone !== null) return zone;
  const marks = avoidedThreats(state, actor);
  if (marks.length === 0) return null;
  const { width, height, cost } = paths;
  for (const m of marks) {
    const age = 1 - (state.turn - m.seen) / THREAT_MEMORY_TURNS;
    for (let y = Math.max(0, m.pos.y - AVOID_RADIUS); y <= Math.min(height - 1, m.pos.y + AVOID_RADIUS); y++) {
      for (let x = Math.max(0, m.pos.x - AVOID_RADIUS); x <= Math.min(width - 1, m.pos.x + AVOID_RADIUS); x++) {
        const i = y * width + x;
        const c = cost[i] as number;
        if (c === 0) continue;
        const d = Math.max(Math.abs(x - m.pos.x), Math.abs(y - m.pos.y));
        const extra = Math.ceil(AVOID_PENALTY * (1 - d / (AVOID_RADIUS + 1)) * age);
        if (extra > 0) cost[i] = Math.min(0xffff, c + extra);
      }
    }
  }
  const names = marks.map((m) => m.name);
  const list = names.length <= 1 ? (names[0] as string) : `${names.slice(0, -1).join(', ')} and ${names.at(-1) as string}`;
  return `avoiding ${list}'s last ${marks.length === 1 ? 'position' : 'positions'} while wounded`;
}
