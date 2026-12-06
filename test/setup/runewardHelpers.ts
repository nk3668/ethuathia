/**
 * Shared Runeward (`class.runeward`) build fixtures and fixed-seed sim-room helpers for ETH-221 tests.
 */
import {
  TALENT_RUNEWARD_AEGIS_VOW,
  TALENT_RUNEWARD_ARCANE_LASH,
  TALENT_RUNEWARD_BATTLE_TEMPER,
  TALENT_RUNEWARD_BECKONING_SIGIL,
  TALENT_RUNEWARD_CARVED_STAVE,
  TALENT_RUNEWARD_CRACKLING_FOLLOW_UP,
  TALENT_RUNEWARD_DAMPENING_RUNE,
  TALENT_RUNEWARD_DEEP_RESERVOIR,
  TALENT_RUNEWARD_DEEP_WELL,
  TALENT_RUNEWARD_DOME_OF_CHALK,
  TALENT_RUNEWARD_EMBER_ETCHING,
  TALENT_RUNEWARD_ENDURING_SHELL,
  TALENT_RUNEWARD_EXPLOIT_BINDINGS,
  TALENT_RUNEWARD_HONED_RUNES,
  TALENT_RUNEWARD_HUSHING_INK,
  TALENT_RUNEWARD_INTERPOSE_WARD,
  TALENT_RUNEWARD_LAYERED_CHALK,
  TALENT_RUNEWARD_MIRE_RUNE,
  TALENT_RUNEWARD_NULL_CIRCLE,
  TALENT_RUNEWARD_RUNE_SENSE,
  TALENT_RUNEWARD_RUNE_STRIKE,
  TALENT_RUNEWARD_SANCTUARY_SHELL,
  TALENT_RUNEWARD_SEAL_OF_REPULSION,
  TALENT_RUNEWARD_SHARP_SIGHT,
  TALENT_RUNEWARD_SHATTERING_SWEEP,
  TALENT_RUNEWARD_SIPHONING_EDGE,
  TALENT_RUNEWARD_SIPHONING_LINES,
  TALENT_RUNEWARD_SNARE_GLYPH,
  TALENT_RUNEWARD_SPELLBLADES_TEMPO,
  TALENT_RUNEWARD_STEADY_HAND,
  TALENT_RUNEWARD_STEADY_MIND,
  TALENT_RUNEWARD_SUNDER_THE_WARD,
  TALENT_RUNEWARD_SWIFT_SCRIBE,
  TALENT_RUNEWARD_THICKENED_SHELL,
  TALENT_RUNEWARD_THORNS_OF_CHALK,
  TALENT_RUNEWARD_THRIFTY_WARDS,
  TALENT_RUNEWARD_TIGHTENED_SNARE,
  TALENT_RUNEWARD_WARDED_FLESH,
  TALENT_RUNEWARD_WARDING_CHALK,
  TALENT_RUNEWARD_WARD_OF_LAST_BREATH,
  TALENT_RUNEWARD_WIDE_BECKON,
  TALENT_RUNEWARD_WIDE_CIRCLES,
  TALENT_RUNEWARD_WIDE_SWEEP,
} from '../../src/content';
import { createRun, getEntity, getFloor, getMemory, performAction, spawnMonster, step } from '../../src/sim';
import type { ActionRequest, ActorEntity, AdventurerConfig, AiActor, EntityId, RunState, SimEvent, SimEventBody } from '../../src/sim';

const WIDTH = 20;
const WALL = '#'.repeat(WIDTH);
export const HALL = [WALL, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, `#${'.'.repeat(WIDTH - 2)}#`, WALL];
export const TWO_FLOORS = [HALL, [WALL, `#@${'.'.repeat(WIDTH - 3)}#`, `#.<${'.'.repeat(WIDTH - 4)}#`, WALL]];

const AEGIS_BASE: Record<string, number> = {
  [TALENT_RUNEWARD_BECKONING_SIGIL.id]: 1,
  [TALENT_RUNEWARD_LAYERED_CHALK.id]: 3,
  [TALENT_RUNEWARD_WARDED_FLESH.id]: 3,
  [TALENT_RUNEWARD_INTERPOSE_WARD.id]: 1,
  [TALENT_RUNEWARD_ENDURING_SHELL.id]: 3,
  [TALENT_RUNEWARD_DAMPENING_RUNE.id]: 1,
  [TALENT_RUNEWARD_DEEP_RESERVOIR.id]: 3,
  [TALENT_RUNEWARD_SANCTUARY_SHELL.id]: 1,
  [TALENT_RUNEWARD_STEADY_MIND.id]: 3,
  [TALENT_RUNEWARD_WIDE_BECKON.id]: 2,
  [TALENT_RUNEWARD_THICKENED_SHELL.id]: 2,
  [TALENT_RUNEWARD_THRIFTY_WARDS.id]: 2,
  [TALENT_RUNEWARD_DOME_OF_CHALK.id]: 1,
};

export const AEGIS_VOW_BUILD: Record<string, number> = { ...AEGIS_BASE, [TALENT_RUNEWARD_AEGIS_VOW.id]: 1 };
export const AEGIS_BREATH_BUILD: Record<string, number> = { ...AEGIS_BASE, [TALENT_RUNEWARD_WARD_OF_LAST_BREATH.id]: 1 };

export const SIGILCRAFT_BUILD: Record<string, number> = {
  [TALENT_RUNEWARD_SNARE_GLYPH.id]: 1,
  [TALENT_RUNEWARD_DEEP_WELL.id]: 3,
  [TALENT_RUNEWARD_STEADY_HAND.id]: 3,
  [TALENT_RUNEWARD_NULL_CIRCLE.id]: 1,
  [TALENT_RUNEWARD_TIGHTENED_SNARE.id]: 3,
  [TALENT_RUNEWARD_WARDING_CHALK.id]: 2,
  [TALENT_RUNEWARD_SIPHONING_LINES.id]: 2,
  [TALENT_RUNEWARD_MIRE_RUNE.id]: 1,
  [TALENT_RUNEWARD_RUNE_SENSE.id]: 3,
  [TALENT_RUNEWARD_WIDE_CIRCLES.id]: 1,
  [TALENT_RUNEWARD_HUSHING_INK.id]: 2,
  [TALENT_RUNEWARD_EXPLOIT_BINDINGS.id]: 2,
  [TALENT_RUNEWARD_SWIFT_SCRIBE.id]: 2,
  [TALENT_RUNEWARD_SEAL_OF_REPULSION.id]: 1,
};

const SPELLBLADE_BASE: Record<string, number> = {
  [TALENT_RUNEWARD_RUNE_STRIKE.id]: 1,
  [TALENT_RUNEWARD_CARVED_STAVE.id]: 3,
  [TALENT_RUNEWARD_SHARP_SIGHT.id]: 3,
  [TALENT_RUNEWARD_ARCANE_LASH.id]: 1,
  [TALENT_RUNEWARD_HONED_RUNES.id]: 3,
  [TALENT_RUNEWARD_BATTLE_TEMPER.id]: 3,
  [TALENT_RUNEWARD_SHATTERING_SWEEP.id]: 1,
  [TALENT_RUNEWARD_EMBER_ETCHING.id]: 3,
  [TALENT_RUNEWARD_SPELLBLADES_TEMPO.id]: 2,
  [TALENT_RUNEWARD_CRACKLING_FOLLOW_UP.id]: 2,
  [TALENT_RUNEWARD_WIDE_SWEEP.id]: 2,
  [TALENT_RUNEWARD_SUNDER_THE_WARD.id]: 1,
};

export const SPELLBLADE_THORNS_BUILD: Record<string, number> = { ...SPELLBLADE_BASE, [TALENT_RUNEWARD_THORNS_OF_CHALK.id]: 1 };
export const SPELLBLADE_SIPHON_BUILD: Record<string, number> = { ...SPELLBLADE_BASE, [TALENT_RUNEWARD_SIPHONING_EDGE.id]: 1 };

export const RUNEWARD_CFG = (name = 'Mira', talents: Record<string, number> = {}): AdventurerConfig => ({
  name,
  classId: 'class.runeward',
  raceId: 'race.human',
  talents,
});

export function setupRunewardRun(
  party: AdventurerConfig[] = [RUNEWARD_CFG()],
  seed = 1,
  floorTexts: string[][] = [HALL],
): { state: RunState; actors: AiActor[] } {
  const state = createRun({ party, depth: 1, floorTexts, monsters: false }, seed);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const actors = state.party.map((id) => getEntity(state, id as EntityId) as AiActor);
  return { state, actors };
}

export const foe = (state: RunState, def: string, x: number, y: number): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
export const hasStatus = (e: ActorEntity, statusId: string) => e.stats?.statuses.some((s) => s.status === statusId) === true;
export const getStatus = (e: ActorEntity, statusId: string) => e.stats?.statuses.find((s) => s.status === statusId);

export function castNow(state: RunState, caster: AiActor, abilityId: string, target?: ActorEntity, pos?: { x: number; y: number }): SimEvent[] {
  return step(state, [], {
    decide: ({ actor }) =>
      actor.id === caster.id
        ? { id: 'cast', ability: abilityId, ...(target === undefined ? {} : { target: target.id }), ...(pos === undefined ? {} : { pos }) }
        : { id: 'wait' },
  });
}

export function landStrike(
  state: RunState,
  attacker: AiActor,
  req: ActionRequest,
  emit: (e: SimEventBody) => void,
  events: SimEventBody[],
): void {
  for (let i = 0; i < 20; i++) {
    events.length = 0;
    performAction(state, attacker, req, emit);
    if (events.some((e) => e.type === 'attacked')) return;
  }
  throw new Error('Expected attack to land within 20 swings');
}
