/**
 * The visit stage of each floor's bonus section (ETH-376) and what it lifts: `visitBar` is
 * `openedSectionTest` as seen by one actor. A small module with no rules in it, so that
 * `navigate.ts` and every domain with an errand can import it.
 */
import { sectionEntryOf } from '../../content';
import type { SectionEntry } from '../../content';
import { stanceOf } from '../ai/stanceParams';
import type { AiActor } from '../ai/types';
import { getFloor } from '../entities';
import { promptAnswer, promptId } from '../prompts/answers';
import type { ActorEntity, FloorId, RunState } from '../state';
import { openedSectionTest } from './openedSection';

/**
 * How far a floor's visit has got: walking to the gate, in the section, over (explored, out of time,
 * or called off), or given up for the rest of the run after fleeing it. Absent until a visit starts.
 */
export type SectionVisitStage = 'gathering' | 'inside' | 'done' | 'fled';

export function visitStage(state: RunState, floorId: FloorId): SectionVisitStage | undefined {
  return state.domains.floors.sectionVisits?.[floorId];
}

/** Sets or (with `undefined`) clears a floor's stage. The map itself is absent while empty. */
export function setVisitStage(state: RunState, floorId: FloorId, stage: SectionVisitStage | undefined): void {
  const slice = state.domains.floors;
  if (stage !== undefined) {
    (slice.sectionVisits ??= {})[floorId] = stage;
    return;
  }
  if (slice.sectionVisits === undefined) return;
  Reflect.deleteProperty(slice.sectionVisits, floorId);
  if (Object.keys(slice.sectionVisits).length === 0) delete slice.sectionVisits;
}

/** Whether the first living party member on `floorId` (the lead) is one the player controls. */
export function leadPossessed(state: RunState, floorId: FloorId): boolean {
  for (const id of state.party) {
    const e = state.entities[id];
    if (e?.actor !== undefined && e.actor.hp > 0 && e.floor === floorId) return e.ai?.possessed === true;
  }
  return false;
}

/**
 * How `member`'s stance treats the floor's open section, unless the player answered the prompt
 * there (ETH-226). Every rule about going in asks this, so they never disagree.
 */
export function sectionEntryFor(state: RunState, floorId: FloorId, member: AiActor): SectionEntry {
  const answer = promptAnswer(state, promptId('reach', floorId));
  if (answer === 'go') return 'always';
  if (answer === 'pass') return 'never';
  return sectionEntryOf(stanceOf(member));
}

/**
 * The tiles of `actor`'s floor that no goal of its may be in, or `null` for no bar. That is the
 * opened section, except during a visit: exploring goes in only while the stage is `inside`; errands
 * (items, encounters, corpses) also while it is `done` and the lead's stance still goes into
 * sections, so what was seen on the way out isn't left behind. Never while heading out, nor behind a
 * possessed lead, who decides where the party goes.
 */
export function visitBar(state: RunState, actor: ActorEntity, goal: 'explore' | 'errand'): ((x: number, y: number) => boolean) | null {
  const barred = openedSectionTest(getFloor(state, actor.floor));
  if (barred === null) return null;
  if (!state.party.includes(actor.id) || state.domains.run.leaving !== null || leadPossessed(state, actor.floor)) return barred;
  const stage = visitStage(state, actor.floor);
  if (stage === 'inside') return null;
  if (stage === 'done' && goal === 'errand' && sectionEntryFor(state, actor.floor, actor as AiActor) !== 'never') return null;
  return barred;
}
