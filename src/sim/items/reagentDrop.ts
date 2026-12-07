/**
 * Rare dungeon & monster drops for reagents (ETH-173): places Calling salt rarely on floor 3+
 * tiles and on templated / out-of-depth monsters' `carries` using a dedicated seeded RNG stream,
 * gated on at least one party member knowing an ability that uses a reagent (so T0 runs without
 * Call Back never shift).
 */
import { Rng, seedState } from '../../core';
import type { Pos } from '../../core';
import { ABILITIES, CLASSES, ITEM_CALLING_SALT, TALENTS } from '../../content';
import type { FloorPlanHook } from '../domain';
import { floorNode } from '../floors/dungeon';
import { Terrain } from '../state';
import type { AdventurerConfig, RunConfig, RunState } from '../state';
import { newItem } from './instance';

/** True if any party member (from entities, or config during floor-1 creation) knows an ability requiring a reagent. */
export function partyHasReagentAbility(state: RunState): boolean {
  if (state.party.length > 0) {
    return state.party.some((id) => {
      const e = state.entities[id];
      return e !== undefined && (e.adventurer?.abilities ?? []).some((abId) => ABILITIES.has(abId) && ABILITIES.get(abId).reagent !== undefined);
    });
  }
  return configHasReagentAbility(state.config);
}

function memberAbilityIds(member: AdventurerConfig): string[] {
  const ids = [...(CLASSES.has(member.classId) ? (CLASSES.get(member.classId).abilities ?? []) : []), ...(member.abilities ?? [])];
  for (const [id, rank] of Object.entries(member.talents ?? {})) {
    if (rank <= 0 || !TALENTS.has(id)) continue;
    for (const grant of TALENTS.get(id).grants) {
      if (grant.kind === 'ability') ids.push(grant.ability);
    }
  }
  return ids;
}

/** True if `config.party` names any ability requiring a reagent (via class, explicit abilities, or talents). */
export function configHasReagentAbility(config: RunConfig): boolean {
  return config.party.some((member) => memberAbilityIds(member).some((id) => ABILITIES.has(id) && ABILITIES.get(id).reagent !== undefined));
}

export const REAGENT_FLOOR_CHANCE = 0.12;
export const REAGENT_MONSTER_CHANCE = 0.1;
export const REAGENT_MIN_DEPTH = 3;

function openFloorTiles(plan: Parameters<FloorPlanHook['apply']>[2]): Pos[] {
  const { terrain } = plan;
  const taken = new Set<number>();
  for (const f of plan.features) taken.add(f.pos.y * terrain.width + f.pos.x);
  for (const s of plan.starts) taken.add(s.y * terrain.width + s.x);
  for (const it of plan.items ?? []) taken.add(it.pos.y * terrain.width + it.pos.x);
  const out: Pos[] = [];
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      if (terrain.get(x, y) === Terrain.Floor && !taken.has(y * terrain.width + x)) out.push({ x, y });
    }
  }
  return out;
}

export const REAGENT_PLAN_HOOK: FloorPlanHook = {
  id: 'items.reagent',
  apply(state, floorId, plan) {
    if (!partyHasReagentAbility(state)) return;
    const depth = floorNode(state, floorId).depth;
    if (depth < REAGENT_MIN_DEPTH) return;
    const rng = new Rng(seedState(state.seed, `reagent/${floorId}`));

    if (rng.chance(REAGENT_FLOOR_CHANCE)) {
      const tiles = openFloorTiles(plan);
      if (tiles.length > 0) {
        const pos = tiles[rng.int(0, tiles.length - 1)] as Pos;
        (plan.items ??= []).push({ pos, item: newItem(ITEM_CALLING_SALT.id, 1) });
      }
    }

    for (const spawn of plan.spawns ?? []) {
      const monster = spawn.monster;
      if (monster === undefined) continue;
      const isRare = (monster.overlay?.templates?.length ?? 0) > 0 || monster.ood === true;
      if (!isRare) continue;
      if (rng.chance(REAGENT_MONSTER_CHANCE)) {
        const overlay = (monster.overlay ??= {});
        (overlay.carries ??= []).push(newItem(ITEM_CALLING_SALT.id, 1));
      }
    }
  },
};
