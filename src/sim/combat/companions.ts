/** Temporary combat allies with their own turns and a party member to follow. */
import { MONSTERS, monsterRules } from '../../content';
import { clonePlain, Grid } from '../../core';
import type { Pos } from '../../core';
import { followMap, nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, newAiPart, noParams } from '../ai/types';
import type { AiCtx, Rule } from '../ai/types';
import { addEntity, blockerAt, getFloor, removeEntity } from '../entities';
import type { Emit } from '../events';
import { buildGoalMap } from '../goalMap';
import { canStandOn } from '../state';
import type { ActorEntity, Entity, EntityId, FloorId, RunState } from '../state';
import { fillVitals, statValue } from '../stats/getStat';
import { newMonster } from './monsters';
import { companionName, overlayProblems, templatesOf } from './overlay';
import type { MonsterOverlay } from './overlay';
import { isCompanion, livingCompanions } from './companionParts';
import type { CompanionEntity, CompanionPart } from './companionParts';
import { ACT_CAST_BOLT } from './roles';
import { distance, pathGridFor, visibleEnemies } from './rules';

export interface CompanionView {
  id: EntityId;
  def: string;
  name: string;
  kind: CompanionPart['kind'];
  leader: EntityId | null;
  floor: FloorId;
  pos: Pos;
  hp: number;
  maxHp: number;
  expires?: number;
}

export type CompanionEvent =
  { [K in 'companionJoined' | 'companionLeft']: { type: K; companion: EntityId; def: string; kind: CompanionPart['kind']; leader: EntityId | null; name: string; floor: FloorId; pos: Pos } }['companionJoined' | 'companionLeft'];

export const FOLLOW_RADIUS = 2;

export function companionsSnapshot(state: RunState): CompanionView[] {
  return livingCompanions(state).map((e) => ({
    id: e.id, def: e.def, name: companionName(state, e).name, kind: e.companion.kind, leader: e.companion.leader,
    floor: e.floor, pos: { ...e.pos }, hp: e.actor.hp, maxHp: statValue(state, e, 'hp'),
    ...(e.companion.expires === undefined ? {} : { expires: e.companion.expires }),
  }));
}

const rule = (condition: string, action: string): Rule => ({ condition: { id: condition }, action: { id: action }, enabled: true });

export const COMPANION_RULES: readonly Rule[] = [
  rule('cond.enemy_adjacent', 'act.attack_adjacent'),
  rule('cond.enemy_visible', 'act.companion_engage'),
  rule('cond.companion_far', 'act.follow_leader'),
  rule('cond.always', 'act.wait'),
];

/** Spawn a companion at a free tile, with a private copy of its part and optional overlay. */
export function spawnCompanion(
  state: RunState, defId: string, floor: FloorId, pos: Pos, companion: CompanionPart, overlay?: MonsterOverlay, emit?: Emit,
): CompanionEntity {
  const def = MONSTERS.get(defId);
  const problems = overlay === undefined ? [] : overlayProblems(overlay, defId);
  if (problems.length > 0) throw new RangeError(`Bad companion overlay for ${def.name}: ${problems.join('; ')}`);
  if (companion.leader !== null && !state.party.includes(companion.leader)) throw new RangeError('A companion leader must be a party member');
  if (companion.expires !== undefined && (!Number.isInteger(companion.expires) || companion.expires <= state.turn)) {
    throw new RangeError('A companion must expire on a future turn');
  }
  const terrain = Grid.wrap(getFloor(state, floor).terrain);
  if (!terrain.inBounds(pos.x, pos.y) || !canStandOn(def, terrain.get(pos.x, pos.y))) {
    throw new RangeError(`A ${def.name} cannot stand at (${pos.x}, ${pos.y})`);
  }
  const template = { ...newMonster(def, pos, overlay), floor };
  const probe = { ...template, id: 0 } as ActorEntity;
  probe.actor.faction = 'party';
  if (blockerAt(state, probe, floor, pos) !== undefined) throw new RangeError('The companion tile is occupied');
  if (template.monster === undefined) throw new Error('Missing monster part for companion');
  template.monster.sighted = true;
  const powers = monsterRules(def, templatesOf(template as Entity)).filter((r) => r.action.id === 'act.mend_ally' || r.action.id === 'act.bolster_ally');
  const ai = newAiPart(clonePlain([COMPANION_RULES[0] as Rule, ...powers.map((r) => ({ ...r, enabled: true })), ...COMPANION_RULES.slice(1)]));
  const entity = addEntity(state, { ...template, ai, companion: { ...companion } }) as CompanionEntity;
  fillVitals(state, entity);
  emitCompanion(state, entity, 'companionJoined', emit);
  return entity;
}

function emitCompanion(state: RunState, entity: CompanionEntity, type: CompanionEvent['type'], emit?: Emit): void {
  emit?.({ type, companion: entity.id, def: entity.def, kind: entity.companion.kind, leader: entity.companion.leader,
    name: companionName(state, entity).name, floor: entity.floor, pos: { ...entity.pos } });
}

function removeCompanion(state: RunState, entity: CompanionEntity, emit: Emit): void {
  emitCompanion(state, entity, 'companionLeft', emit);
  removeEntity(state, entity.id);
}

export function dismissCompanions(state: RunState, emit: Emit): void {
  for (const entity of livingCompanions(state)) removeCompanion(state, entity, emit);
}

export function updateCompanions(state: RunState, emit: Emit): void {
  for (const entity of livingCompanions(state)) {
    const part = entity.companion;
    if (part.expires !== undefined && part.expires <= state.turn) {
      removeCompanion(state, entity, emit);
      continue;
    }
    if (part.leader === null || (state.entities[part.leader]?.actor?.hp ?? 0) > 0) continue;
    const nearest = state.party.map((id) => state.entities[id])
      .filter((member): member is ActorEntity => member?.actor !== undefined && member.actor.hp > 0 && member.floor === entity.floor)
      .sort((a, b) => distance(a.pos, entity.pos) - distance(b.pos, entity.pos) || a.id - b.id)[0];
    part.leader = nearest?.id ?? null;
  }
}

function localLeader({ state, actor }: AiCtx): ActorEntity | undefined {
  if (!isCompanion(actor) || actor.companion.leader === null) return undefined;
  const leader = state.entities[actor.companion.leader];
  return leader?.actor !== undefined && leader.actor.hp > 0 && leader.floor === actor.floor ? leader as ActorEntity : undefined;
}

export const COND_COMPANION_FAR = defineCondition({
  id: 'cond.companion_far',
  name: 'Far from leader',
  description: 'A following companion is more than two tiles from its leader on this floor.',
  parse: noParams,
  evaluate(ctx) {
    const leader = localLeader(ctx);
    return { ok: leader !== undefined && ctx.actor.companion?.follows === true && distance(leader.pos, ctx.actor.pos) > FOLLOW_RADIUS, detail: 'leader is too far away' };
  },
  describe: () => 'my leader is more than two tiles away',
});

export const ACT_FOLLOW_LEADER = defineRuleAction({
  id: 'act.follow_leader',
  name: 'Follow leader',
  description: 'Walk back to within two tiles of the companion’s leader.',
  idle: true,
  parse: noParams,
  resolve(ctx) {
    const leader = localLeader(ctx);
    if (leader === undefined) return null;
    const paths = pathGridFor(ctx);
    return followMap(ctx, paths, buildGoalMap(paths, [leader.pos]), `following ${nameOf(leader)}`);
  },
  describe: () => 'follow my leader',
});

export const ACT_COMPANION_ENGAGE = defineRuleAction({
  id: 'act.companion_engage',
  name: 'Defend leader',
  description: 'Close on a visible enemy near the companion’s leader, using a ranged power when available.',
  parse: noParams,
  resolve(ctx) {
    const leader = localLeader(ctx);
    if (leader === undefined || distance(leader.pos, ctx.actor.pos) > FOLLOW_RADIUS) return null;
    const nearby = visibleEnemies(ctx.state, ctx.actor).filter((foe) => distance(leader.pos, foe.pos) <= FOLLOW_RADIUS);
    const target = nearby[0];
    if (target === undefined) return null;
    const cast = ACT_CAST_BOLT.resolve(ctx, null);
    const request = cast !== null && 'request' in cast ? cast.request : undefined;
    if (request?.id === 'cast' && nearby.some((foe) => foe.id === request.target)) return { request, detail: 'defending my leader' };
    const paths = pathGridFor(ctx);
    const move = followMap(ctx, paths, buildGoalMap(paths, [target.pos]), `closing in on ${nameOf(target)}`);
    if (move?.request.id === 'move' || move?.request.id === 'swap' || move?.request.id === 'openDoor') {
      const { dir } = move.request;
      if (distance(leader.pos, { x: ctx.actor.pos.x + dir.x, y: ctx.actor.pos.y + dir.y }) <= FOLLOW_RADIUS) return move;
    }
    return null;
  },
  describe: () => 'defend my leader against an enemy in sight',
});
