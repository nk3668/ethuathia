/** Shared hand-built scene for the ETH-173 resurrection tests: a Lorekeeper with Call Back, a hall, and helpers to fell and reveal. */
import { ITEM_CALLING_SALT } from '../../src/content';
import {
  createRun,
  getEntity,
  getFloor,
  getMemory,
} from '../../src/sim';
import type { AdventurerConfig, AiActor, EntityId, RunState } from '../../src/sim';


export const WIDTH = 20;
export const wall = '#'.repeat(WIDTH);
export const HALL = [
  wall,
  `#<${'.'.repeat(WIDTH - 4)}>#`,
  `#@${'.'.repeat(WIDTH - 3)}#`,
  `#${'.'.repeat(WIDTH - 2)}#`,
  wall,
];

export const CALL_BACK_TALENTS: Record<string, number> = {
  'talent.lorekeeper_renew': 1,
  'talent.lorekeeper_gentle_hands': 3,
  'talent.lorekeeper_hale': 3,
  'talent.lorekeeper_sanctuary_ward': 1,
  'talent.lorekeeper_wide_circle': 2,
  'talent.lorekeeper_swift_mending': 3,
  'talent.lorekeeper_patient_healer': 2,
  'talent.lorekeeper_serene': 3,
  'talent.lorekeeper_triage': 1,
  'talent.lorekeeper_bulwark_of_faith': 3,
  'talent.lorekeeper_call_back': 1,
};

export function loreConfig(role?: string): AdventurerConfig {
  return {
    name: 'Mira',
    classId: 'class.lorekeeper',
    raceId: 'race.human',
    talents: CALL_BACK_TALENTS,
    ...(role === undefined ? {} : { tactics: { role } }),
  };
}

export const VAN: AdventurerConfig = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
export const OUT: AdventurerConfig = { name: 'Nia', classId: 'class.outrider', raceId: 'race.human' };

export function revealFloor(state: RunState, floorId = 'd1'): void {
  const terrain = getFloor(state, floorId).terrain.cells;
  const memory = getMemory(state, floorId).terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
}

export function dropPartyMember(state: RunState, actor: AiActor, cause = 'monster.gloam_rat'): void {
  actor.actor.hp = 0;
  delete actor.actor.queued;
  if (!state.domains.run.fallen.includes(actor.id)) state.domains.run.fallen.push(actor.id);
  const tracker = state.domains.run.trackers['track.deaths'] as { fallen: { actor: number; name: string; depth: number; turn: number; killer: null; how: string }[] };
  tracker.fallen.push({ actor: actor.id, name: actor.adventurer?.name ?? 'Ally', depth: 1, turn: state.turn, killer: null, how: `was slain by ${cause}` });
}

export function scene(opts: { role?: string; stance?: string; reagents?: number; depth?: number; third?: boolean; reveal?: boolean } = {}) {
  const depth = opts.depth ?? 1;
  const party = opts.third ? [loreConfig(opts.role), VAN, OUT] : [loreConfig(opts.role), VAN];
  const floorTexts = Array.from({ length: depth }, () => HALL);
  const state = createRun(
    {
      party,
      floorTexts,
      depth,
      monsters: false,
      ...(opts.stance === undefined ? {} : { tactics: { stance: opts.stance } }),
      ...(opts.reagents !== undefined && opts.reagents > 0 ? { townSupplies: [{ item: ITEM_CALLING_SALT.id, qty: opts.reagents }] } : {}),
    },
    1,
  );
  if (opts.reveal !== false) revealFloor(state, 'd1');
  const lore = getEntity(state, state.party[0] as EntityId) as AiActor;
  const van = getEntity(state, state.party[1] as EntityId) as AiActor;
  const out = opts.third ? (getEntity(state, state.party[2] as EntityId) as AiActor) : undefined;
  lore.pos = { x: 2, y: 2 };
  van.pos = { x: 3, y: 2 };
  if (out !== undefined) out.pos = { x: 4, y: 2 };
  return { state, lore, van, out };
}

