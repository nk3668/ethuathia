/**
 * Going after an enemy that keeps the party from setting off for a section on the explored bottom
 * floor (ETH-376): it hangs back out of reach, and waiting would end at the way home. Every member
 * picks the same foe from what the party sees, and they stay together. Fighting, fleeing, healing,
 * zones and every way home are earlier rules. Keeps no state: it ends when nothing is in sight, the
 * section is no longer wanted (the floor's turn limit, the stance's entry line, heading out) or
 * stuck detection drops the rule.
 */
import type { Pos } from '../../core';
import { aiPathGrid, nameOf } from '../ai/navigate';
import type { AiActor, AiCtx, Resolved } from '../ai/types';
import { distance } from '../combat/rules';
import { visibleThreats } from '../combat/threat';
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

/** The foe the party goes after: the nearest to the lead that it knows a way to. */
function quarry(state: RunState, lead: AiActor): ActorEntity | null {
  const leadCtx: AiCtx = { state, actor: lead };
  const foes = threatsInSight(state, lead.floor).sort((a, b) => distance(a.pos, lead.pos) - distance(b.pos, lead.pos) || a.id - b.id);
  for (const foe of foes) {
    const paths = aiPathGrid(leadCtx);
    blockFleeZone(leadCtx, paths);
    if (buildGoalMap(paths, [foe.pos]).get(lead.pos.x, lead.pos.y) !== UNREACHABLE) return foe;
  }
  return null;
}

/** Whether `m` is farther from the lead than its formation allows. */
function lagging(state: RunState, m: AiActor): boolean {
  const ctx: AiCtx = { state, actor: m };
  return CONDITIONS.get('cond.party_scattered').evaluate(ctx, undefined).ok;
}

/**
 * This member's part in the chase: a step toward the foe, or with the party spread, back to the
 * lead or a wait for those behind. `null` with no foe in sight that can be got at.
 */
export function huntForSection(ctx: AiCtx, lead: AiActor, section: string): Resolved | null {
  const { state, actor } = ctx;
  const foe = quarry(state, lead);
  if (foe === null) return null;
  const goingAfter = `going after ${nameOf(foe)} before visiting the ${section}`;
  const walk = (goal: Pos, what: string): Resolved | null => walkTo(ctx, [goal], aiPathGrid(ctx), (away) => `${what}, ${away}`);
  if (actor.id !== lead.id) {
    if (lagging(state, actor)) return walk(lead.pos, `staying with ${nameOf(lead)}, ${goingAfter}`);
    return walk(foe.pos, goingAfter);
  }
  const behind = partyOnFloor(state, actor.floor).filter((m) => m.id !== actor.id && m.ai?.possessed !== true && lagging(state, m as AiActor));
  if (behind.length > 0) return { request: { id: 'wait' }, detail: `waiting for ${names(behind)}, ${goingAfter}`, idle: true };
  return walk(foe.pos, goingAfter);
}
