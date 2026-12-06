/** Shared fixtures for the Outrider talent tree tests (ETH-201): a hand-built hall, the base builds per tree and small helpers. */
import { TREE_OUTRIDER_MARKSMAN, TREE_OUTRIDER_PATHFINDER, TREE_OUTRIDER_SKIRMISHER, treeTalents, talentMaxRank } from '../../src/content';
import { createRun, getEntity, getFloor, getMemory, moveEntity, spawnMonster, statValue } from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState } from '../../src/sim';
import { candidatesOf } from '../../src/sim/abilities/candidates';

export const WIDTH = 40;
export const wall = '#'.repeat(WIDTH);
export const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
export const RAT = 'monster.gloam_rat';
export const BACK = { range: 'tactic.back_line' };
export const FRONT = { range: 'tactic.front_line' };

export const OUTRIDER_TREES = [TREE_OUTRIDER_MARKSMAN, TREE_OUTRIDER_PATHFINDER, TREE_OUTRIDER_SKIRMISHER];
export const ids = (tree: { id: string }) => treeTalents(tree.id);
export const points = (tree: { id: string }) => ids(tree).reduce((n, t) => n + talentMaxRank(t), 0);

/** A legal build per tree with every talent the tests need (rows 1 and 2 full, so the gates hold). */
export const MARKSMAN_BASE = { 'talent.outrider_pinning_shot': 1, 'talent.outrider_steady_hands': 3, 'talent.outrider_hunters_stamina': 3 };
export const PATHFINDER_BASE = {
  'talent.outrider_fleet_foot': 1,
  'talent.outrider_light_step': 3,
  'talent.outrider_far_sight': 2,
  'talent.outrider_trailwise': 3,
  'talent.outrider_fleet_recovery': 2,
  'talent.outrider_hardy_traveler': 5,
};
export const SKIRMISHER_BASE = {
  'talent.outrider_hamstring': 1,
  'talent.outrider_knife_work': 3,
  'talent.outrider_field_medic': 2,
  'talent.outrider_disengage': 1,
  'talent.outrider_deep_cuts': 2,
  'talent.outrider_long_reach': 2,
};

export const rider = (name: string, tactics: AdventurerConfig['tactics'], talents?: Record<string, number>, abilities?: string[]): AdventurerConfig => ({
  name,
  classId: 'class.outrider',
  raceId: 'race.human',
  tactics,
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
    moveEntity(state, h.id, 'd1', { x: 1 + i, y: 1 });
    return h;
  });
  return { state, heroes };
}
export const foe = (state: RunState, x: number, y = 1): AiActor => spawnMonster(state, RAT, 'd1', { x, y }) as AiActor;
/** The Outrider talent abilities (not the class's starting ones) that would be cast now. */
export const can = (state: RunState, actor: AiActor): string[] => candidatesOf({ state, actor }).map((c) => c.def.id).filter((id) => id.startsWith('ability.outrider_'));
/** A foe with plenty of HP, so a blow cannot kill it before the status lands. */
export const tough = <T extends ActorEntity>(e: T): T => {
  if (e.stats !== undefined) e.stats.base.hp = (e.stats.base.hp ?? 0) + 80;
  e.actor.hp += 80;
  return e;
};
export const hasStatus = (e: ActorEntity, status: string) => e.stats?.statuses.some((s) => s.status === status) === true;
export const turnsOf = (e: ActorEntity, status: string) => e.stats?.statuses.find((s) => s.status === status)?.remaining;
export const hurt = (state: RunState, e: ActorEntity, percent: number) => {
  e.actor.hp = Math.max(1, Math.floor((statValue(state, e, 'hp') * percent) / 100));
};
export const quiet = () => undefined;
