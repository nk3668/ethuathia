/** Shared fixtures for the Reaver talent tree tests (ETH-202): a hand-built hall, a Reaver party and small helpers. */
import { createRun, getEntity, getFloor, getMemory, moveEntity, spawnMonster, statValue } from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState } from '../../src/sim';
import { candidatesOf } from '../../src/sim/abilities/candidates';

export const WIDTH = 40;
export const wall = '#'.repeat(WIDTH);
export const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, `#${'.'.repeat(WIDTH - 2)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
export const RAT = 'monster.gloam_rat';

/** The abilities the Reaver trees grant, by short name. */
export const A = (name: string) => `ability.reaver_${name}`;
/** A talent id by short name. */
export const T = (name: string) => `talent.reaver_${name}`;

export const reaver = (name: string, talents?: Record<string, number>, abilities?: string[], tactics?: AdventurerConfig['tactics']): AdventurerConfig => ({
  name,
  classId: 'class.reaver',
  raceId: 'race.human',
  ...(tactics === undefined ? {} : { tactics }),
  ...(talents === undefined ? {} : { talents }),
  ...(abilities === undefined ? {} : { abilities }),
});
export const buddy = (name = 'Bram'): AdventurerConfig => ({ name, classId: 'class.vanguard', raceId: 'race.human', abilities: ['ability.second_wind'] });

export function party(seed: number, ...members: AdventurerConfig[]): { state: RunState; heroes: AiActor[] } {
  const state = createRun({ party: members, floorText: HALL, depth: 1, monsters: false }, seed);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const heroes = state.party.map((id, i) => {
    const h = getEntity(state, id as EntityId) as AiActor;
    moveEntity(state, h.id, 'd1', { x: 1, y: 1 + i });
    return h;
  });
  return { state, heroes };
}
export const foe = (state: RunState, x: number, y = 1): AiActor => spawnMonster(state, RAT, 'd1', { x, y }) as AiActor;
/** The Reaver talent abilities that would be cast now. */
export const can = (state: RunState, actor: AiActor): string[] => candidatesOf({ state, actor }).map((c) => c.def.id).filter((id) => id.startsWith('ability.reaver_'));
/** A foe with plenty of HP, so a blow cannot kill it before the status lands. */
export const tough = <E extends ActorEntity>(e: E): E => {
  if (e.stats !== undefined) e.stats.base.hp = (e.stats.base.hp ?? 0) + 80;
  e.actor.hp += 80;
  return e;
};
export const hasStatus = (e: ActorEntity, status: string) => e.stats?.statuses.some((s) => s.status === status) === true;
export const turnsOf = (e: ActorEntity, status: string) => e.stats?.statuses.find((s) => s.status === status)?.remaining;
export const stacksOf = (e: ActorEntity, status: string) => e.stats?.statuses.filter((s) => s.status === status).length ?? 0;
export const hurt = (state: RunState, e: ActorEntity, percent: number) => {
  e.actor.hp = Math.max(1, Math.floor((statValue(state, e, 'hp') * percent) / 100));
};
/** Sets a foe to `percent` of its maximum HP, after raising it so the share is a whole number. */
export const setHpPercent = (state: RunState, e: ActorEntity, percent: number) => {
  tough(e);
  e.actor.hp = Math.floor((statValue(state, e, 'hp') * percent) / 100);
};
/** Removes every status from `e` (they are checked on the entity's stats). */
export const clearStatuses = (e: ActorEntity) => {
  if (e.stats !== undefined) e.stats.statuses = [];
};
export const quiet = () => undefined;
