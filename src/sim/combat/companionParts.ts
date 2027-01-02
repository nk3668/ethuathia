import type { ActorEntity, Entity, EntityId, RunState } from '../state';

export interface CompanionPart {
  kind: 'summon' | 'pet' | 'ghost' | 'recruit' | 'escort';
  leader: EntityId | null;
  follows: boolean;
  expires?: number;
  recordId?: string;
}

export type CompanionEntity = ActorEntity & { companion: CompanionPart };

export function isCompanion(entity: Entity | undefined): entity is CompanionEntity {
  return entity?.companion !== undefined;
}

export function livingCompanions(state: RunState): CompanionEntity[] {
  return Object.values(state.entities).filter((e): e is CompanionEntity => isCompanion(e) && e.actor.hp > 0);
}

export function companionsOf(state: RunState, leader: EntityId): CompanionEntity[] {
  return livingCompanions(state).filter((e) => e.companion.leader === leader);
}

export function partySide(state: RunState): ActorEntity[] {
  const members = [...state.party].sort((a, b) => a - b).map((id) => state.entities[id]);
  return [...members.filter((e): e is ActorEntity => e?.actor !== undefined && e.actor.hp > 0), ...livingCompanions(state)];
}

