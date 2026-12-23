/**
 * Going after an enemy that keeps the party from setting off for a section on the explored bottom
 * floor (ETH-376): it hangs back out of reach, and waiting would end at the way home. Every member
 * picks the same foe, and they stay together. Fighting, fleeing, healing,
 * zones and every way home are earlier rules. Keeps no state: it ends when nothing is in sight, the
 * section is no longer wanted (the floor's turn limit, the stance's entry line, heading out) or
 * stuck detection drops the rule.
 */
import type { Pos } from '../../core';
import { aiPathGrid, nameOf } from '../ai/navigate';
import type { AiActor, AiCtx, Resolved } from '../ai/types';
import { adjacentEnemies, distance } from '../combat/rules';
import { isThreat, visibleThreats } from '../combat/threat';
import { blockFleeZone } from '../combat/zone';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import { CONDITIONS } from '../registries';
import type { ActorEntity, FloorId, RunState } from '../state';
import { names, partyOnFloor } from './rules';
import { walkTo } from './sectionWalk';

/** The enemies anyone in the party on `floorId` sees that can hurt it. */
export function threatsInSight(state: RunState, floorId: FloorId): ActorEntity[] {
  const seen = new Map<number, ActorEntity>();
  for (const m of partyOnFloor(state, floorId)) for (const foe of visibleThreats(state, m)) seen.set(foe.id, foe);
  return [...seen.values()];
}

/** Threats next to a member, in party order: the fights the party is already in. */
function fightFoes(state: RunState, floorId: FloorId): ActorEntity[] {
  return partyOnFloor(state, floorId).flatMap((m) => adjacentEnemies(state, m).filter((e) => isThreat(state, e)));
}

/**
 * The foe the party goes after, and whether it is one a member is already fighting: of those it
 * knows a way to, a fight's before any other, then the nearest to the lead.
 */
function quarry(state: RunState, lead: AiActor): { foe: ActorEntity; fight: boolean } | null {
  const leadCtx: AiCtx = { state, actor: lead };
  const nearest = (a: ActorEntity, b: ActorEntity): number => distance(a.pos, lead.pos) - distance(b.pos, lead.pos) || a.id - b.id;
  const fights = fightFoes(state, lead.floor).sort(nearest);
  for (const foe of [...fights, ...threatsInSight(state, lead.floor).sort(nearest)]) {
    const paths = aiPathGrid(leadCtx);
    blockFleeZone(leadCtx, paths);
    if (buildGoalMap(paths, [foe.pos]).get(lead.pos.x, lead.pos.y) !== UNREACHABLE) return { foe, fight: fights.includes(foe) };
  }
  return null;
}

/** Whether `m` is farther from the lead than its formation allows. */
function lagging(state: RunState, m: AiActor): boolean {
  const ctx: AiCtx = { state, actor: m };
  return CONDITIONS.get('cond.party_scattered').evaluate(ctx, undefined).ok;
}

/** The members the party waits for: lagging, not the player's, and not held in a fight of their own. */
function stragglers(state: RunState, floorId: FloorId): ActorEntity[] {
  return partyOnFloor(state, floorId).filter(
    (m) => m.ai?.possessed !== true && lagging(state, m as AiActor) && !adjacentEnemies(state, m).some((e) => isThreat(state, e)),
  );
}

/**
 * This member's part in the chase. With anyone fighting, the whole party goes to that fight.
 * Otherwise a step toward the foe, or with the party spread, back to the lead, or a wait by the
 * others for those behind. `null` with no foe in sight that can be got at.
 */
export function huntForSection(ctx: AiCtx, lead: AiActor, section: string, before = `visiting the ${section}`): Resolved | null {
  const { state, actor } = ctx;
  const chosen = quarry(state, lead);
  if (chosen === null) return null;
  const { foe, fight } = chosen;
  const goingAfter = `going after ${nameOf(foe)} before ${before}`;
  const walk = (goal: Pos, what: string): Resolved | null => walkTo(ctx, [goal], aiPathGrid(ctx), (away) => `${what}, ${away}`);
  if (fight) return walk(foe.pos, goingAfter);
  if (actor.id !== lead.id && lagging(state, actor)) return walk(lead.pos, `staying with ${nameOf(lead)}, ${goingAfter}`);
  const behind = stragglers(state, actor.floor);
  // Everyone else holds, so no one walks out past the leash and back while the party waits.
  if (behind.length > 0) return { request: { id: 'wait' }, detail: `waiting for ${names(behind)}, ${goingAfter}`, idle: true };
  return walk(foe.pos, goingAfter);
}
