import type { Pos } from '../../core';
import type { ActorEntity, Entity, FeaturePart, Floor, RunState } from '../state';

export interface GroveKeeperPart {
  home: Pos;
  patrolAt: number;
  retreating?: true;
}

export interface GroveState {
  offer: Extract<FeaturePart, { kind: 'encounter' }>;
  patrol: Pos[];
  entered?: true;
  claimAt?: Pos;
  sighted?: true;
  lost?: true;
  lossKnown?: true;
  /** A death the party missed means it cannot conclude from the next death that no keepers live. */
  unwitnessedLoss?: true;
}

/** A Grove resident is on the party's combat side and has its own AI and local goals. */
export function isGroveKeeper(entity: Entity | undefined): entity is ActorEntity & { groveKeeper: GroveKeeperPart } {
  return entity?.actor !== undefined && entity.groveKeeper !== undefined;
}

export function insideGrove(floor: Floor, pos: Pos): boolean {
  const section = floor.section;
  if (section === undefined) return false;
  const { area, gate, tunnel } = section;
  if (pos.x < area.x || pos.x >= area.x + area.w || pos.y < area.y || pos.y >= area.y + area.h) return false;
  const at = (p: Pos) => p.x === pos.x && p.y === pos.y;
  return !at(gate) && !tunnel.some(at);
}

export function livingKeepers(state: RunState, floor: Floor): (ActorEntity & { groveKeeper: GroveKeeperPart })[] {
  return floor.entities.flatMap((id) => {
    const entity = state.entities[id];
    return isGroveKeeper(entity) && entity.actor.hp > 0 ? [entity] : [];
  });
}
