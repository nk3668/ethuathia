/** Hand-built floors with traps on them (ETH-046). */
import { createRun, getEntity, getFloor, getMemory, step, Terrain } from '../../src/sim';
import type { AiActor, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import type { HiddenTrap } from '../../src/sim/state';
import { addTrap, hiddenTrapAt, rememberTrap, revealTrap, trapEntityAt } from '../../src/sim/traps/record';

export const DART = 'trap.dart_slit';
export const SNARE = 'trap.snare';

const HEROES = [
  { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' },
  { name: 'Odo', classId: 'class.vanguard', raceId: 'race.human' },
  { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' },
];

export function setup(floorText: string[], size = 1, seed = 1, config: Partial<RunConfig> = {}): { state: RunState; party: [AiActor, AiActor, AiActor] } {
  const state = createRun({ party: HEROES.slice(0, size), floorText, monsters: false, traps: true, ...config }, seed);
  return { state, party: state.party.map((id) => getEntity(state, id as EntityId) as AiActor) as [AiActor, AiActor, AiActor] };
}

/** The whole floor's terrain, as if the party had seen it. */
export function seeFloor(state: RunState): void {
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = Math.max(memory[i] as number, (terrain[i] as number) + 1);
}

export function hide(state: RunState, x: number, y: number, def = DART): void {
  addTrap(state, 'd1', { def, pos: { x, y }, ...(def === DART ? { percent: 10 } : {}) });
}

/** A trap the party already knows of, with its search already made. */
export function know(state: RunState, x: number, y: number, def = DART): void {
  hide(state, x, y, def);
  const entity = revealTrap(state, 'd1', hiddenTrapAt(state, 'd1', { x, y }) as HiddenTrap, false);
  rememberTrap(state, 'd1', entity);
}

export const armed = (state: RunState, x: number, y: number): boolean => {
  const feature = trapEntityAt(state, 'd1', { x, y })?.feature;
  return feature?.kind === 'trap' && !feature.spent;
};

export function run(state: RunState, turns: number, until?: () => boolean): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < turns && until?.() !== true; i++) events.push(...step(state, []));
  return events;
}

export const of = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

export { Terrain };
