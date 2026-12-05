/**
 * The `cast` action (ETH-037): an adventurer uses one of its abilities. It is an ordinary action
 * (the AI, tactic rows and a possessed player all make the same request) and costs one turn.
 *
 * What a cast does, in order: say so (`abilityUsed`), spend MP and start the cooldown, make the
 * weapon blow if the ability has one, then run each effect on every member of the affected set
 * (an effect aimed at the caster runs once), then credit any kill to the caster, as a blow would.
 */
import { ABILITIES, STATUSES } from '../../content';
import type { AbilityDef } from '../../content';
import type { ActionDef } from '../actions';
import type { Emit } from '../events';
import { killActor, reapDead } from '../combat/death';
import { alertMonsterOnDamage } from '../combat/groupAi';
import { distance, isHostile } from '../combat/rules';
import type { ActorEntity, EntityId, RunState } from '../state';
import { runEffect } from '../stats/effects';
import { namesOf } from '../combat/overlay';
import { rolledEffect } from './numbers';
import { silencedBy, strikeBlow } from './neighbours';
import { abilitiesOf, cooldownLeft, resolveAbility, startCooldown, strikeModifiers } from './state';
import type { ResolvedAbility } from './state';
import { affectedSet, isValidTarget, takesTarget } from './targets';

/** Use the ability `ability`, on `target` for the kinds that take one (an ally, one foe). */
export interface CastRequest {
  id: 'cast';
  ability: string;
  target?: EntityId;
}

/** Why `caster` can't use `def` now (everything but the target), or `null`. */
export function castBlocker(caster: ActorEntity, def: AbilityDef, res: ResolvedAbility): string | null {
  if (!abilitiesOf(caster).some((a) => a.id === def.id)) return `${caster.adventurer?.name ?? 'This creature'} doesn't have ${def.name}`;
  if (def.trigger !== undefined) return `${def.name} works by itself and can't be cast`;
  const silenced = silencedBy(caster);
  if (silenced !== null) return `${STATUSES.has(silenced) ? STATUSES.get(silenced).name : 'Silenced'}: cannot use abilities`;
  const left = cooldownLeft(caster, def.id);
  if (left > 0) return `${def.name} is recovering: ${left} ${left === 1 ? 'turn' : 'turns'}`;
  if (caster.actor.mp < res.mp) return `${def.name} needs ${res.mp} MP, has ${caster.actor.mp}`;
  if (def.strike?.weapon === 'ranged' && res.range < 1) return `${def.name} needs a ranged weapon in hand`;
  return null;
}

/** Why the request can't be done now, or `null`. Changes nothing. */
export function castProblem(state: RunState, caster: ActorEntity, request: CastRequest): string | null {
  if (!ABILITIES.has(request.ability)) return `There is no ability "${request.ability}"`;
  const def = ABILITIES.get(request.ability);
  const res = resolveAbility(state, caster, def);
  const blocked = castBlocker(caster, def, res);
  if (blocked !== null) return blocked;
  let primary: ActorEntity | undefined;
  if (takesTarget(def)) {
    if (request.target === undefined) return `${def.name} needs a target`;
    const t = state.entities[request.target];
    if (t === undefined || !isValidTarget(state, caster, def, res, t)) return def.target === 'ally' ? 'There is no ally there in reach' : 'There is no enemy there in reach';
    primary = t as ActorEntity;
  } else if (request.target !== undefined) return `${def.name} takes no target`;
  if (affectedSet(state, caster, def, res, primary).length === 0) return `${def.name} has nothing to affect`;
  return null;
}

/** Runs a cast already validated. Exported for the AI and tests. */
export function runCast(state: RunState, caster: ActorEntity, def: AbilityDef, primary: ActorEntity | undefined, emit: Emit): void {
  const res = resolveAbility(state, caster, def);
  const affected = affectedSet(state, caster, def, res, primary);
  emit({
    type: 'abilityUsed',
    actor: caster.id,
    actorDef: caster.def,
    ability: def.id,
    targets: affected.map((e) => e.id),
    ...(affected.length === 1 && affected[0]?.id !== caster.id ? { targetDef: (affected[0] as ActorEntity).def } : {}),
    floor: caster.floor,
    pos: { x: caster.pos.x, y: caster.pos.y },
    ...namesOf(caster, ...affected),
  });
  caster.actor.mp -= res.mp;
  startCooldown(caster, def, res.cooldown);
  let outcome: 'hit' | 'miss' | undefined;
  if (def.strike !== undefined && primary !== undefined) {
    const strike = strikeModifiers(state, caster, def, res);
    outcome = strikeBlow(state, caster, primary, emit, {
      ranged: def.strike.weapon === 'ranged',
      accuracy: strike.accuracy,
      damage: strike.damage,
    });
  }
  // Foes hurt, controlled or shoved (ETH-037 spec) wake their group.
  const stirred = new Set<EntityId>();
  for (const entry of def.effects) {
    if (entry.when === 'hit' && outcome !== 'hit') continue;
    const effect = rolledEffect(state, caster, entry, res);
    const members = effect.to === 'other' ? affected : [primary ?? affected[0] ?? caster];
    for (const member of members) {
      if (state.entities[member.id] === undefined) continue;
      runEffect({ state, emit, self: caster.id, other: member.id, source: def.id, potency: 1 }, effect);
      if ((effect.kind === 'damage' || effect.kind === 'applyStatus' || effect.kind === 'pushBack') && effect.to === 'other') stirred.add(member.id);
    }
  }
  // Foes the ability hurt wake their group and, if it dropped one, the caster gets the kill (XP, Trophies, log).
  for (const member of affected) {
    const e = state.entities[member.id] as ActorEntity | undefined;
    if (e?.actor === undefined || !isHostile(caster, e)) continue;
    if (e.actor.hp > 0) {
      if (stirred.has(e.id)) alertMonsterOnDamage(state, e, caster);
    } else killActor(state, e, emit, { cause: caster.def, killer: caster, ranged: distance(e.pos, caster.pos) > 1 });
  }
  reapDead(state, caster.floor, emit);
}

export const CAST_ACTION: ActionDef<CastRequest> = {
  id: 'cast',
  name: 'Cast',
  description:
    'Use one of your class abilities: a spell or a skill that heals, helps, hinders or hurts. It must be off cooldown and, for a spell, ' +
    'paid for in MP. It takes a turn; it is refused if you are Silenced or the target is out of sight or reach.',
  tags: [],
  cost: 100,
  parse: (raw) => {
    if (typeof raw.ability !== 'string' || raw.ability === '') return 'The ability must be an ability id';
    if (raw.target === undefined) return { id: 'cast', ability: raw.ability };
    return typeof raw.target === 'number' && Number.isSafeInteger(raw.target) && raw.target > 0
      ? { id: 'cast', ability: raw.ability, target: raw.target }
      : 'The target must be an entity id';
  },
  validate: ({ state, actor }, request) => castProblem(state, actor, request),
  execute: ({ state, actor, emit }, request) => {
    const t = request.target === undefined ? undefined : (state.entities[request.target] as ActorEntity | undefined);
    runCast(state, actor, ABILITIES.get(request.ability), t, emit);
  },
};
