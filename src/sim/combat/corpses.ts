/**
 * Corpses (ETH-179): slain living monsters leave bodies when the party includes an adventurer who
 * consumes the fallen (`consumes_corpses`). Bodies sit in `CombatState.corpses`, decay on active
 * floors after `CORPSE_DECAY_TURNS`, and can be consumed from the same or an adjacent tile.
 *
 * Kept out of `Entity.feature` (which assumes one feature per tile in `FloorMemory.features`) and
 * `Entity.item` (`death.ts`: a corpse is not an item), and never created for parties without a
 * consumer so non-Briarfolk runs keep an identical state hash.
 */
import type { Pos } from '../../core';
import { MONSTERS, monsterLeavesCorpse } from '../../content';
import type { ActionRecord } from '../actions';
import { aiPathGrid, followMap } from '../ai/navigate';
import { defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, Resolved, RuleActionDef } from '../ai/types';
import { getFloor } from '../entities';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import { actorHasRaceTrait } from '../items/restrictions';
import { getMemory } from '../perception';
import type { ActorEntity, Entity, FloorId, RunState } from '../state';
import { Terrain } from '../state';
import { statValue } from '../stats/getStat';
import { actorName } from './death';
import { distance } from './rules';

/** Active-floor party steps before a corpse rots away. */
export const CORPSE_DECAY_TURNS = 25;
/** Fraction of victim max HP restored by consuming its corpse. */
export const CORPSE_HEAL_RATIO = 0.45;
export const CORPSE_HEAL_MIN = 4;
export const CORPSE_HEAL_MAX = 18;
/** Maximum pathing steps for calm post-fight corpse seeking. */
export const CORPSE_SEEK_RANGE = 8;
/** Calm recovery HP threshold (%) below which the baseline seeks a nearby corpse before rations. */
export const CORPSE_CALM_HEAL_PERCENT = 85;

/** One corpse lying on a floor tile (`CombatState.corpses`, ETH-179). */
export interface CorpseRecord {
  readonly floor: FloorId;
  readonly pos: Pos;
  readonly monsterDef: string;
  readonly name: string;
  readonly heal: number;
  turnsLeft: number;
}

/** Visible corpse data exposed in `CombatSnapshot` (ETH-179). */
export interface CorpseView {
  readonly pos: Pos;
  readonly monsterDef: string;
  readonly name: string;
  readonly heal: number;
  readonly turnsLeft: number;
}

/** Action request to consume a corpse on the actor's tile or an adjacent tile. */
export interface ConsumeCorpseRequest {
  readonly id: 'consumeCorpse';
}

/** True when at least one standing party member carries the `consumes_corpses` trait. */
export function partyCanConsumeCorpses(state: RunState): boolean {
  return state.party.some((id) => {
    const e = state.entities[id];
    return e?.actor !== undefined && e.actor.hp > 0 && actorHasRaceTrait(e, 'consumes_corpses');
  });
}

/** HP restored by consuming a monster whose max HP was `maxHp`. */
export function corpseHealFor(maxHp: number): number {
  return Math.max(CORPSE_HEAL_MIN, Math.min(CORPSE_HEAL_MAX, Math.round(maxHp * CORPSE_HEAL_RATIO)));
}

/**
 * Leaves a corpse where `victim` fell when the party has a corpse consumer and the monster's def
 * leaves a body. Called from `killActor` right before `removeEntity`.
 */
export function leaveCorpse(state: RunState, victim: ActorEntity): void {
  if (!partyCanConsumeCorpses(state)) return;
  if (!MONSTERS.has(victim.def)) return;
  if (!monsterLeavesCorpse(MONSTERS.get(victim.def))) return;
  const maxHp = statValue(state, victim, 'hp');
  const record: CorpseRecord = {
    floor: victim.floor,
    pos: { x: victim.pos.x, y: victim.pos.y },
    monsterDef: victim.def,
    name: actorName(victim),
    heal: corpseHealFor(maxHp),
    turnsLeft: CORPSE_DECAY_TURNS,
  };
  const list = state.domains.combat.corpses;
  if (list === undefined) state.domains.combat.corpses = [record];
  else list.push(record);
}

/**
 * Ticks decay on corpses lying on floors currently occupied by at least one living party member;
 * corpses on vacated floors stay frozen. Removes expired corpses and omits the array when empty.
 */
export function decayCorpses(state: RunState): void {
  const list = state.domains.combat.corpses;
  if (list === undefined) return;
  const activeFloors = new Set<FloorId>();
  for (const id of state.party) {
    const e = state.entities[id];
    if (e?.actor !== undefined && e.actor.hp > 0) activeFloors.add(e.floor);
  }
  const kept: CorpseRecord[] = [];
  for (const c of list) {
    if (activeFloors.has(c.floor)) c.turnsLeft -= 1;
    if (c.turnsLeft > 0) kept.push(c);
  }
  if (kept.length === 0) delete state.domains.combat.corpses;
  else state.domains.combat.corpses = kept;
}

/** Every corpse currently lying on `floorId`. */
export function corpsesOnFloor(state: RunState, floorId: FloorId): readonly CorpseRecord[] {
  const list = state.domains.combat.corpses;
  return list === undefined ? [] : list.filter((c) => c.floor === floorId);
}

/**
 * Best corpse within reach (`distance <= 1`) of `actor`: own tile before adjacent, then highest
 * heal, then fewest turns left.
 */
export function bestCorpseInReach(state: RunState, actor: Entity): { index: number; corpse: CorpseRecord } | null {
  const list = state.domains.combat.corpses;
  if (list === undefined) return null;
  let best: { index: number; corpse: CorpseRecord; dist: number } | null = null;
  for (let i = 0; i < list.length; i++) {
    const c = list[i] as CorpseRecord;
    if (c.floor !== actor.floor) continue;
    const dist = distance(c.pos, actor.pos);
    if (dist > 1) continue;
    if (
      best === null ||
      dist < best.dist ||
      (dist === best.dist && (c.heal > best.corpse.heal || (c.heal === best.corpse.heal && c.turnsLeft < best.corpse.turnsLeft)))
    ) {
      best = { index: i, corpse: c, dist };
    }
  }
  return best === null ? null : { index: best.index, corpse: best.corpse };
}

/** True when `actor` can consume a corpse, has one within reach, and is below max HP. */
export function corpseInReach(state: RunState, actor: ActorEntity): boolean {
  return actorHasRaceTrait(actor, 'consumes_corpses') && actor.actor.hp < statValue(state, actor, 'hp') && bestCorpseInReach(state, actor) !== null;
}

/** Invariant check for `state.domains.combat.corpses`. */
export function corpseInvariantProblems(state: RunState): string[] {
  const list = state.domains.combat.corpses;
  if (list === undefined) return [];
  if (list.length === 0) return ['combat.corpses must be omitted when empty'];
  const problems: string[] = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i] as CorpseRecord;
    const floor = state.floors[c.floor];
    if (floor === undefined) {
      problems.push(`corpse ${i} lies on unbuilt floor "${c.floor}"`);
      continue;
    }
    const { width, height } = floor.terrain;
    if (!Number.isInteger(c.pos.x) || !Number.isInteger(c.pos.y) || c.pos.x < 0 || c.pos.y < 0 || c.pos.x >= width || c.pos.y >= height) {
      problems.push(`corpse ${i} at (${c.pos.x},${c.pos.y}) is outside floor "${c.floor}"`);
    } else if (floor.terrain.get(c.pos.x, c.pos.y) === Terrain.Wall) {
      problems.push(`corpse ${i} at (${c.pos.x},${c.pos.y}) on "${c.floor}" sits inside a wall`);
    }
    if (!MONSTERS.has(c.monsterDef)) problems.push(`corpse ${i} names unknown monster "${c.monsterDef}"`);
    if (!Number.isInteger(c.heal) || c.heal < 1) problems.push(`corpse ${i} has invalid heal ${c.heal}`);
    if (!Number.isInteger(c.turnsLeft) || c.turnsLeft < 1) problems.push(`corpse ${i} has invalid turnsLeft ${c.turnsLeft}`);
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Action & AI rules

export const CONSUME_CORPSE_ACTION: ActionRecord<{ consumeCorpse: ConsumeCorpseRequest }>['consumeCorpse'] = {
  id: 'consumeCorpse',
  name: 'Consume corpse',
  description: 'Consume the fresh remains of a slain foe on your tile or a neighboring tile to mend your wounds. Spends the turn.',
  tags: [],
  cost: 100,
  parse: () => ({ id: 'consumeCorpse' }),
  validate: ({ state, actor }) => {
    if (!actorHasRaceTrait(actor, 'consumes_corpses')) return 'Only folk who consume the fallen can do that';
    if (bestCorpseInReach(state, actor) === null) return 'There is no fresh body within reach';
    if (actor.actor.hp >= statValue(state, actor, 'hp')) return 'Already at full health';
    return null;
  },
  execute: ({ state, actor, emit }) => {
    const picked = bestCorpseInReach(state, actor);
    const list = state.domains.combat.corpses;
    if (picked === null || list === undefined) return;
    const { index, corpse } = picked;
    list.splice(index, 1);
    if (list.length === 0) delete state.domains.combat.corpses;
    const maxHp = statValue(state, actor, 'hp');
    const before = actor.actor.hp;
    const after = Math.min(maxHp, before + corpse.heal);
    const healed = after - before;
    actor.actor.hp = after;
    emit({
      type: 'corpseConsumed',
      actor: actor.id,
      monsterDef: corpse.monsterDef,
      monsterName: corpse.name,
      healed,
      hp: after,
      maxHp,
      floor: actor.floor,
      pos: { x: corpse.pos.x, y: corpse.pos.y },
    });
  },
};

function consumeResolved(actor: ActorEntity, maxHp: number, corpse: CorpseRecord): Resolved {
  const gain = Math.min(corpse.heal, maxHp - actor.actor.hp);
  return {
    request: { id: 'consumeCorpse' },
    detail: `consuming ${corpse.name} corpse (+${gain} HP)`,
  };
}

/** Consume a corpse already within reach (`distance <= 1`) when hurt. */
export const ACT_CONSUME_CORPSE = defineRuleAction({
  id: 'act.consume_corpse',
  name: 'Consume corpse',
  description: 'Consume a nearby fresh corpse (on your tile or next to you) to mend wounds. Can’t be done without one or at full HP.',
  parse: noParams,
  resolve({ state, actor }): Resolved | null {
    if (!actorHasRaceTrait(actor, 'consumes_corpses')) return null;
    const maxHp = statValue(state, actor, 'hp');
    if (actor.actor.hp <= 0 || actor.actor.hp >= maxHp) return null;
    const picked = bestCorpseInReach(state, actor);
    return picked === null ? null : consumeResolved(actor, maxHp, picked.corpse);
  },
  describe: () => 'consume a nearby corpse',
});

/** Walk toward a remembered fresh corpse up to `CORPSE_SEEK_RANGE` steps away and consume it. */
export const ACT_SEEK_CORPSE = defineRuleAction({
  id: 'act.seek_corpse',
  name: 'Seek a corpse',
  description:
    'Walk to the nearest remembered fresh corpse up to 8 steps away (that will still be fresh on arrival) and consume it to mend wounds.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    if (!actorHasRaceTrait(actor, 'consumes_corpses')) return null;
    const maxHp = statValue(state, actor, 'hp');
    if (actor.actor.hp <= 0 || actor.actor.hp >= maxHp) return null;

    const inReach = bestCorpseInReach(state, actor);
    if (inReach !== null) return consumeResolved(actor, maxHp, inReach.corpse);

    const floor = getFloor(state, actor.floor);
    const { width, height } = floor.terrain;
    const remembered = getMemory(state, actor.floor).terrain;
    const candidates = corpsesOnFloor(state, actor.floor).filter((c) => remembered.get(c.pos.x, c.pos.y) !== 0);
    if (candidates.length === 0) return null;

    const paths = aiPathGrid(ctx);
    let best: { corpse: CorpseRecord; steps: number; map: ReturnType<typeof buildGoalMap> } | null = null;
    for (const c of candidates) {
      const goals: Pos[] = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = c.pos.x + dx;
          const y = c.pos.y + dy;
          if (x < 0 || y < 0 || x >= width || y >= height) continue;
          if ((paths.cost[y * width + x] as number) > 0) goals.push({ x, y });
        }
      }
      if (goals.length === 0) continue;
      const map = buildGoalMap(paths, goals);
      const steps = map.get(actor.pos.x, actor.pos.y);
      if (steps === UNREACHABLE || steps > CORPSE_SEEK_RANGE || c.turnsLeft <= steps) continue;
      if (
        best === null ||
        steps < best.steps ||
        (steps === best.steps && (c.heal > best.corpse.heal || (c.heal === best.corpse.heal && c.turnsLeft < best.corpse.turnsLeft)))
      ) {
        best = { corpse: c, steps, map };
      }
    }
    if (best === null) return null;
    const gain = Math.min(best.corpse.heal, maxHp - actor.actor.hp);
    const stepText = `${best.steps} ${best.steps === 1 ? 'turn' : 'turns'} away`;
    return followMap(ctx, paths, best.map, `heading for ${best.corpse.name} corpse (+${gain} HP), ${stepText}`);
  },
  describe: () => 'seek and consume a nearby corpse',
});

export const CORPSE_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_CONSUME_CORPSE, ACT_SEEK_CORPSE];
