import { FEATURE_GROVE_KEEPERS } from '../../content';
import { getFloor } from '../entities';
import type { Emit, SimEventBody } from '../events';
import { partyVisible } from '../perception';
import type { ActorEntity, Entity, RunState } from '../state';
import { isGroveKeeper } from './groveKeeperState';

function visible(state: RunState, entity: Entity): boolean {
  return partyVisible(state, entity.floor, true).get(entity.pos.x, entity.pos.y) === 1;
}

/** Loss is known only when the party saw the last keeper fall and witnessed every previous loss. */
export function witnessKeeperDeath(state: RunState, victim: ActorEntity, emit: Emit): void {
  if (!isGroveKeeper(victim)) return;
  const floor = getFloor(state, victim.floor);
  const grove = floor.section?.grove;
  if (grove === undefined || grove.claimAt !== undefined) return;
  if (!visible(state, victim)) grove.unwitnessedLoss = true;
  if (floor.entities.some((id) => id !== victim.id && isGroveKeeper(state.entities[id]))) return;
  grove.lost = true;
  if (grove.unwitnessedLoss === true) return;
  grove.lossKnown = true;
  emit({ type: 'groveOfferLost', floor: floor.id, pos: { ...victim.pos } });
}

/** The party can see a keeper fall even if it cannot name the attacker. */
export function witnessedKeeperFall(state: RunState, event: SimEventBody): SimEventBody | null {
  if (event.type !== 'died') return null;
  const victim = state.entities[event.actor];
  return isGroveKeeper(victim) && visible(state, victim) ? { ...event, killer: null, cause: 'combat.unknown' } : null;
}

const participantFields = ['actor', 'target', 'killer', 'victim', 'attacker', 'protected', 'other', 'by'] as const;
const defFields = ['actorDef', 'targetDef', 'killerDef', 'victimDef', 'attackerDef', 'protectedDef', 'byDef', 'def'] as const;

/**
 * The simulation settles every action, including ones out of sight. Keeper events reach players and
 * discovery trackers only when every creature named was seen. Positions alone don't expose residents.
 */
export function hiddenKeeperEvent(state: RunState, event: SimEventBody): boolean {
  const body = event as Partial<Record<typeof participantFields[number] | typeof defFields[number], unknown>> & {
    targets?: readonly number[];
    origin?: { actor: number | null };
    status?: { by?: { id: number; def: string } };
    by?: number | { id: number; def: string };
    visible?: false;
  };
  const ids = participantFields.flatMap((key) => typeof body[key] === 'number' ? [body[key] as number] : []);
  if (body.origin?.actor != null) ids.push(body.origin.actor);
  if (body.status?.by !== undefined) ids.push(body.status.by.id);
  if (typeof body.by === 'object' && body.by !== null && typeof body.by.id === 'number') ids.push(body.by.id);
  if (body.targets !== undefined) ids.push(...body.targets);
  const actors = ids.flatMap((id) => {
    const e = state.entities[id];
    return e?.actor === undefined ? [] : [e];
  });
  const namedKeeper = defFields.some((key) => body[key] === FEATURE_GROVE_KEEPERS.id) || body.status?.by?.def === FEATURE_GROVE_KEEPERS.id ||
    (typeof body.by === 'object' && body.by !== null && body.by.def === FEATURE_GROVE_KEEPERS.id);
  const hasKeeper = actors.some(isGroveKeeper);
  if (!hasKeeper) return namedKeeper;
  if (body.visible === false) return true;
  if (event.type === 'waited' || event.type === 'actionFailed') return true;
  if (actors.length === 0 || actors.some((actor) => !state.party.includes(actor.id) && !visible(state, actor))) return true;
  if ((event.type === 'moved' || event.type === 'pushedBack' || event.type === 'pulled') && actors[0] !== undefined) {
    return partyVisible(state, actors[0].floor, true).get(event.from.x, event.from.y) !== 1;
  }
  return false;
}
