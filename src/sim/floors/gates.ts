/**
 * The gate of a bonus section (ETH-303): opening it, its events and its invariant. The gate entity
 * is made by `gateSight.ts` when its tile is first seen, and its tile stays rock until opened, so it
 * blocks movement, sight, targeting and noise with no rules of its own. A possessed adventurer opens
 * one, or a party member whose party has gathered for a visit (`sectionVisit.ts`, ETH-376). Never a monster.
 */
import { DIRS_8 } from '../../core';
import type { Pos } from '../../core';
import { BONUS_SECTIONS, chartNeeded, ENCOUNTERS, FEATURES } from '../../content';
import type { ActionDef, ActionRequest } from '../actions';
import { featureAt, getFloor, inFloorBounds } from '../entities';
import { isStep } from '../coreActions';
import { registerInvariant } from '../invariants';
import { getMemory } from '../perception';
import type { ActorEntity, Entity, EntityId, FloorId, RunState } from '../state';
import { encounterTarget, hasUses } from './encounters';
import { joinSection } from './sectionJoin';
import { mayOpenForVisit, onGateOpened } from './sectionVisit';

export type GateEvent =
  /**
   * A party member first saw the gate entity `feature`. Says which section it leads to, and `charted` if the run holds
   * that section's chart (`RunConfig.openSections`, absent otherwise), and no more.
   */
  | { type: 'gateSighted'; actor: EntityId; feature: EntityId; section: string; charted?: true; floor: FloorId; pos: Pos }
  | { type: 'gateOpened'; actor: EntityId; feature: EntityId; section: string; floor: FloorId; pos: Pos }
  /** The player asked for a sealed gate the guild can't open. Costs no turn. */
  | { type: 'gateRefused'; actor: EntityId; section: string; reason: string; floor: FloorId; pos: Pos };

/** Open the gate one step away in `dir`, diagonals included, as a door. */
export interface OpenGateRequest {
  id: 'openGate';
  dir: Pos;
}

type GateEntity = Entity & { feature: Extract<NonNullable<Entity['feature']>, { kind: 'gate' }> };

/** The gate at `pos` on `floorId`, if there is one. */
function gateAt(state: RunState, floorId: FloorId, pos: Pos): GateEntity | undefined {
  if (!inFloorBounds(getFloor(state, floorId), pos)) return undefined;
  const e = featureAt(state, floorId, pos);
  return e?.feature?.kind === 'gate' ? (e as GateEntity) : undefined;
}

const step = (from: Pos, dir: Pos): Pos => ({ x: from.x + dir.x, y: from.y + dir.y });

const hasChart = (state: RunState, sectionId: string): boolean => state.config.openSections?.includes(sectionId) === true;

/** Why the gate stays shut without its chart. */
function sealedReason(sectionId: string): string {
  const gate = BONUS_SECTIONS.has(sectionId) ? FEATURES.get(BONUS_SECTIONS.get(sectionId).gate).name.toLowerCase() : 'gate';
  return `The ${gate} is sealed. ${chartNeeded(sectionId)}`;
}

/**
 * What `interact` (F) opens for a possessed adventurer: the sealed gate beside it, when there is no
 * encounter in reach with uses left. `undefined` when `interact` should go on to the encounter.
 */
export function gateForInteract(state: RunState, actor: ActorEntity, choice?: string, pos?: Pos): OpenGateRequest | undefined {
  if (actor.ai?.possessed !== true || choice !== undefined) return undefined;
  const dir = DIRS_8.find((d) => {
    const to = step(actor.pos, d);
    return (pos === undefined || (pos.x === to.x && pos.y === to.y)) && gateAt(state, actor.floor, to)?.feature.open === false;
  });
  if (dir === undefined) return undefined;
  const near = encounterTarget(state, actor, pos);
  if (near !== undefined && ENCOUNTERS.has(near.feature.encounter) && hasUses(near.feature)) return undefined;
  return { id: 'openGate', dir: { x: dir.x, y: dir.y } };
}

/**
 * The `gateRefused` event for a player's request that comes to a sealed gate the guild has no chart
 * for, or `null` for any other request. The caller then leaves it unqueued, so it costs nothing.
 */
export function gateRefusal(state: RunState, actor: ActorEntity, request: ActionRequest): GateEvent | null {
  if (actor.ai?.possessed !== true) return null;
  const dir = request.id === 'openGate' || request.id === 'bump' ? request.dir : request.id === 'interact' && request.keeper === undefined ? gateForInteract(state, actor, request.choice, request.pos)?.dir : undefined;
  if (dir === undefined) return null;
  const pos = step(actor.pos, dir);
  const gate = gateAt(state, actor.floor, pos);
  if (gate === undefined || gate.feature.open || hasChart(state, gate.feature.section)) return null;
  const { section } = gate.feature;
  return { type: 'gateRefused', actor: actor.id, section, reason: sealedReason(section), floor: actor.floor, pos };
}

export const OPEN_GATE_ACTION: ActionDef<OpenGateRequest> = {
  id: 'openGate',
  name: 'Open gate',
  description: 'Open a sealed gate next to you, with the chart the guild holds for it. It stays open for the run.',
  tags: [],
  cost: 100,
  parse: (raw) => (isStep(raw.dir) ? { id: 'openGate', dir: { x: raw.dir.x, y: raw.dir.y } } : 'The direction must be one step'),
  validate: ({ state, actor }, { dir }) => {
    const gate = gateAt(state, actor.floor, step(actor.pos, dir));
    if (gate === undefined) return 'There is no gate there';
    if (gate.feature.open) return 'The gate is already open';
    if (actor.ai?.possessed !== true && !mayOpenForVisit(state, actor)) return 'Only an adventurer you control, or a party gathered to go in, opens gates';
    return hasChart(state, gate.feature.section) ? null : sealedReason(gate.feature.section);
  },
  execute: ({ state, actor, emit }, { dir }) => {
    const pos = step(actor.pos, dir);
    const gate = gateAt(state, actor.floor, pos);
    if (gate === undefined) return;
    joinSection(state, actor.floor);
    gate.feature.open = true; // `joinSection` has, unless the section was joined already.
    // The party remembered rock: put that right for everyone, whether or not anyone looks again.
    const floor = getFloor(state, actor.floor);
    const memory = getMemory(state, actor.floor);
    const i = pos.y * floor.terrain.width + pos.x;
    memory.terrain.cells[i] = (floor.terrain.cells[i] as number) + 1;
    memory.features[i] = { def: gate.def, feature: { ...gate.feature } };
    emit({ type: 'gateOpened', actor: actor.id, feature: gate.id, section: gate.feature.section, floor: actor.floor, pos });
    onGateOpened(state, actor, gate.feature.section, emit);
  },
};

/** A gate is its floor's section's, on the gate tile, and open exactly when the section is joined. */
registerInvariant('floors.gate', (state) => {
  const problems: string[] = [];
  const gated = new Set<FloorId>();
  for (const e of Object.values(state.entities)) {
    const part = e.feature;
    if (part?.kind !== 'gate') continue;
    const say = (why: string) => problems.push(`gate ${e.id} on "${e.floor}": ${why}`);
    if (gated.has(e.floor)) say('is a second gate on its floor');
    gated.add(e.floor);
    const section = state.floors[e.floor]?.section;
    if (section === undefined || section.type !== part.section || !BONUS_SECTIONS.has(part.section)) {
      say(`leads to "${part.section}", which its floor doesn't hold`);
      continue;
    }
    if (e.def !== BONUS_SECTIONS.get(part.section).gate) say(`has feature "${e.def}"`);
    if (e.pos.x !== section.gate.x || e.pos.y !== section.gate.y) say('is off the section’s gate tile');
    if (part.open !== (section.stored === undefined)) say(part.open ? 'is open but the section is not joined' : 'is shut but the section is joined');
  }
  return problems;
});
