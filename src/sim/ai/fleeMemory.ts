import type { FloorId } from '../state';
import type { AiMemory } from './types';

/** The coordinates and failed rests belong to one floor. Only an escort already walking out travels on. */
export function clearFloorFleeMemory(memory: AiMemory, floor: FloorId): void {
  delete memory.fleeCycle;
  const escort = memory.escort;
  if (escort?.on !== true) delete memory.escort;
  else if (escort.floor !== floor) {
    escort.floor = floor;
    escort.failed = 0;
    delete escort.apart;
  }
}
