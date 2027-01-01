/**
 * The `cast` action (ETH-037): an adventurer uses one of its abilities. It is an ordinary action
 * (the AI, tactic rows and a possessed player all make the same request) and costs one turn.
 *
 * What a cast does, in order: say so (`abilityUsed`), spend MP and start the cooldown, make the
 * weapon blow if the ability has one, then run each effect on every member of the affected set
 * (an effect aimed at the caster runs once), then credit any kill to the caster, as a blow would.
 */
import type { Pos } from '../../core';
import { ABILITIES, ITEMS, MAX_ZONE_RADIUS, STATUSES } from '../../content';
import type { AbilityDef } from '../../content';
import type { ActionDef } from '../actions';
import type { Emit } from '../events';
import { killActor, reapDead, TRIGGER_ABILITY_HEAL } from '../combat/death';
import { conditionalEffect } from '../combat/conditional';
import { alertMonsterOnDamage } from '../combat/groupAi';
import { makeNoise } from '../combat/sleep';
import { visibleAllies } from '../combat/roles';
import { distance, isHostile } from '../combat/rules';
import type { ActorEntity, EntityId, RunState } from '../state';
import { fireTrigger, runEffect } from '../stats/effects';
import { namesOf } from '../combat/overlay';
import { partyVisible } from '../perception';
import { rolledEffect } from './numbers';
import { hatchBlocker } from './hatch';
import { silencedBy, strikeBlow } from './neighbours';
import { consumeReagent, findReagentHolder } from './reagent';
import { noteSpent } from './spent';
import { findReviveSpot } from './reviveEffects';
import { abilitiesOf, cooldownLeft, markFloorUse, resolveAbility, startCooldown, strikeModifiers, usedOnThisFloor } from './state';
import type { ResolvedAbility } from './state';
import { affectedAtTile, affectedSet, hostilesInArea, isValidTarget, isValidTileTarget, takesTarget, takesTile, visibleZoneTargets } from './targets';

/** Use the ability `ability`, on `target` (ally/enemy) or `pos` (tile). */
export interface CastRequest {
  id: 'cast';
  ability: string;
  target?: EntityId;
  pos?: Pos;
}

/** Why `caster` can't use `def` now (everything but the target), or `null`. */
export function castBlocker(caster: ActorEntity, def: AbilityDef, res: ResolvedAbility, state: RunState): string | null {
  if (!abilitiesOf(caster).some((a) => a.id === def.id)) return `${caster.adventurer?.name ?? 'This creature'} doesn't have ${def.name}`;
  if (def.trigger !== undefined) return `${def.name} works by itself and can't be cast`;
  if (def.oncePerFloor === true && usedOnThisFloor(caster, def.id)) return `${def.name} has already been used on this floor`;
  const silenced = silencedBy(caster);
  if (silenced !== null) return `${STATUSES.has(silenced) ? STATUSES.get(silenced).name : 'Silenced'}: cannot use abilities`;
  const left = cooldownLeft(caster, def.id);
  if (left > 0) return `${def.name} is recovering: ${left} ${left === 1 ? 'turn' : 'turns'}`;
  if (caster.actor.mp < res.mp) return `${def.name} needs ${res.mp} MP, has ${caster.actor.mp}`;
  if (def.reagent !== undefined && findReagentHolder(state, caster, def.reagent) === null) {
    return `${def.name} needs ${ITEMS.has(def.reagent) ? ITEMS.get(def.reagent).name : def.reagent}`;
  }
  if (def.strike?.weapon === 'ranged' && res.range < 1) return `${def.name} needs a ranged weapon in hand`;
  return hatchBlocker(state, caster, def);
}

/** Why the request can't be done now, or `null`. Changes nothing. */
export function castProblem(state: RunState, caster: ActorEntity, request: CastRequest): string | null {
  if (!ABILITIES.has(request.ability)) return `There is no ability "${request.ability}"`;
  const def = ABILITIES.get(request.ability);
  const res = resolveAbility(state, caster, def);
  const blocked = castBlocker(caster, def, res, state);
  if (blocked !== null) return blocked;
  let primary: ActorEntity | undefined;
  if (takesTile(def)) {
    if (request.target !== undefined) return `${def.name} targets a tile, not an actor`;
    if (request.pos === undefined) return `${def.name} needs a tile`;
    if (!isValidTileTarget(state, caster, res, request.pos)) return 'That tile is not in sight or reach';
    return null;
  }
  if (request.pos !== undefined) return `${def.name} takes no tile`;
  if (takesTarget(def)) {
    if (request.target === undefined) return `${def.name} needs a target`;
    const t = state.entities[request.target];
    if (t === undefined || !isValidTarget(state, caster, def, res, t)) {
      return def.target === 'fallenAlly'
        ? 'There is no fallen ally there in reach'
        : def.target === 'ally'
          ? 'There is no ally there in reach'
          : 'There is no enemy there in reach';
    }
    primary = t as ActorEntity;
  } else if (request.target !== undefined) return `${def.name} takes no target`;
  if (def.target === 'fallenAlly' && primary !== undefined && findReviveSpot(state, caster, primary) === null) {
    return 'There is no free space to revive them';
  }
  if (affectedSet(state, caster, def, res, primary).length === 0) return `${def.name} has nothing to affect`;
  return null;
}

/** Runs a cast already validated. Exported for the AI and tests. */
export function runCast(state: RunState, caster: ActorEntity, def: AbilityDef, primary: ActorEntity | undefined, emit: Emit, targetPos?: Pos): void {
  const res = resolveAbility(state, caster, def);
  // Capture the impact before effects move anyone. Untargeted areas and self casts center on the caster.
  const origin = { ...(targetPos ?? primary?.pos ?? caster.pos) };
  const tile = takesTile(def) ? targetPos : undefined;
  const affected = tile === undefined ? affectedSet(state, caster, def, res, primary) : affectedAtTile(state, caster, def, res, tile);
  // The party's zone preview lists all occupants it can see in the pulse footprint, including sleepers.
  const reported = tile !== undefined && caster.actor.faction === 'party' && def.effects.some(({ effect }) => effect.kind === 'createZone')
    ? visibleZoneTargets(state, caster, def, res, tile)
    : affected;
  const singleTarget = reported.length === 1 && reported[0]?.id !== caster.id ? reported[0] : undefined;
  // Option A (ETH-422): gate on caster sight so unseen casts leak neither identity nor Codex `Used by:` entries.
  const seen = state.party.includes(caster.id) || partyVisible(state, caster.floor).get(caster.pos.x, caster.pos.y) === 1;
  emit({
    type: 'abilityUsed',
    actor: caster.id,
    actorDef: caster.def,
    ability: def.id,
    targets: reported.map((e) => e.id),
    ...(singleTarget === undefined ? {} : { targetDef: singleTarget.def }),
    floor: caster.floor,
    pos: { x: caster.pos.x, y: caster.pos.y },
    ...namesOf(caster, ...reported),
    ...(seen ? {} : { visible: false as const }),
  });
  caster.actor.mp -= res.mp;
  if (seen) noteSpent(state, caster, res.mp, emit);
  if (def.reagent !== undefined) consumeReagent(state, caster, def.reagent);
  if (def.oncePerFloor === true) markFloorUse(caster, def.id);
  if (res.cooldown > 0) startCooldown(caster, def, res.cooldown);
  const effectOrigin = { kind: 'ability' as const, actor: caster.id };
  let outcome: 'hit' | 'miss' | undefined;
  if (def.strike !== undefined && primary !== undefined) {
    const strike = strikeModifiers(state, caster, def, res);
    outcome = strikeBlow(state, caster, primary, emit, {
      ranged: def.strike.weapon !== 'melee',
      ...(def.strike.weapon === 'natural' ? { natural: true as const } : {}),
      ...(def.strike.ignoreArmor === true ? { ignoreArmor: true } : {}),
      accuracy: strike.accuracy,
      damage: strike.damage,
      ability: def.id,
    });
  }
  // Foes hurt, controlled or shoved (ETH-037 spec) wake their group.
  const stirred = new Set<EntityId>();
  const downed = new Set<EntityId>();
  const extraAffected: ActorEntity[] = [];
  const healed = new Set<EntityId>();
  const baseRadius = typeof def.radius === 'number' ? def.radius : 0;
  const radiusDelta = Math.max(0, res.radius - baseRadius);
  for (const entry of [...def.effects, ...res.extraEffects]) {
    if (entry.when === 'hit' && outcome !== 'hit') continue;
    const entryRes = entry.fromAbility !== undefined && ABILITIES.has(entry.fromAbility) ? resolveAbility(state, caster, ABILITIES.get(entry.fromAbility)) : res;
    let effect = rolledEffect(state, caster, entry, entryRes);
    if (effect.kind === 'createZone') {
      if (radiusDelta > 0) effect = { ...effect, radius: Math.min(MAX_ZONE_RADIUS, effect.radius + radiusDelta) };
      const zoneCenter = targetPos ?? (effect.to === 'other' ? primary?.pos : undefined) ?? caster.pos;
      runEffect(
        {
          state,
          emit,
          self: caster.id,
          ...(primary === undefined ? {} : { other: primary.id }),
          source: def.id,
          potency: 1,
          pos: zoneCenter,
        },
        { ...effect, to: 'self' },
      );
      continue;
    }
    const members =
      entry.aroundSelf !== undefined && effect.to === 'other'
        ? hostilesInArea(state, caster, caster.pos, entry.aroundSelf)
        : effect.to === 'other'
          ? entry.splashOnly === true
            ? affected.filter((m) => m.id !== primary?.id)
            : affected
          : [primary ?? affected[0] ?? caster];
    if (entry.aroundSelf !== undefined && effect.to === 'other') {
      for (const m of members) {
        if (!affected.some((a) => a.id === m.id) && !extraAffected.some((a) => a.id === m.id)) extraAffected.push(m);
      }
    }
    for (const member of members) {
      // A self effect lands on the caster even when the stand-in target just died (a strike that killed the only foe).
      if (effect.to !== 'other') {
        if (state.entities[caster.id] === undefined || caster.actor.hp <= 0) continue;
      } else if (state.entities[member.id] === undefined || (member.actor.hp <= 0 && effect.kind !== 'revive')) continue;
      const beforeHp = member.actor.hp;
      const recipient = effect.to === 'other' ? member : caster;
      const recipientHp = recipient.actor.hp;
      const applied = conditionalEffect(state, caster, effect.to === 'other' ? member : caster, def.id, effect, emit);
      runEffect({ state, emit, self: caster.id, other: member.id, source: def.id, potency: 1, origin: effectOrigin }, applied);
      if (applied.kind === 'heal' && recipient.actor.hp > recipientHp) healed.add(recipient.id);
      if (applied.kind === 'heal' && (effect.to ?? 'self') === 'self' && res.allySplashRadius > 0 && res.allySplashPct > 0) {
        // A share of the plain heal, so that a conditional healing bonus looks at each ally's own HP (ETH-461).
        const splashAmount = effect.kind === 'heal' ? Math.max(1, Math.round(effect.amount * (res.allySplashPct / 100))) : 1;
        for (const ally of visibleAllies(state, caster)) {
          if (distance(ally.pos, caster.pos) <= res.allySplashRadius) {
            const before = ally.actor.hp;
            const splash = conditionalEffect(state, caster, ally, def.id, { kind: 'heal', amount: splashAmount, to: 'other' }, emit);
            runEffect({ state, emit, self: caster.id, other: ally.id, source: def.id, potency: 1, origin: effectOrigin }, splash);
            if (ally.actor.hp > before) healed.add(ally.id);
          }
        }
      }
      if (member.actor.hp <= 0 && beforeHp > 0) downed.add(member.id);
      if (
        effect.to === 'other' &&
        (effect.kind === 'damage' ||
          effect.kind === 'applyStatus' ||
          effect.kind === 'pushBack' ||
          effect.kind === 'pull' ||
          (effect.kind === 'removeStatus' &&
            (effect.which === 'helpful' || (effect.statuses?.some((id) => STATUSES.has(id) && !STATUSES.get(id).harmful) === true))))
      ) {
        stirred.add(member.id);
      }
    }
  }
  for (const id of healed) {
    if (state.entities[caster.id] !== undefined && caster.actor.hp > 0) fireTrigger(state, caster, TRIGGER_ABILITY_HEAL.id, emit, id);
  }
  // Foes the ability hurt wake their group and, if it dropped one, the caster gets the kill (XP, Trophies, log).
  const allAffected = extraAffected.length > 0 ? [...affected, ...extraAffected] : affected;
  for (const member of allAffected) {
    const e = state.entities[member.id] as ActorEntity | undefined;
    if (e?.actor === undefined || !isHostile(caster, e)) continue;
    if (stirred.has(e.id) && (e.actor.hp > 0 || downed.has(e.id))) alertMonsterOnDamage(state, e, caster, emit);
    if (e.actor.hp <= 0 && downed.has(e.id)) {
      killActor(state, e, emit, { cause: caster.def, killer: caster, ranged: distance(e.pos, caster.pos) > 1 });
    }
  }
  reapDead(state, caster.floor, emit);
  // A weapon blow already made noise at the struck tile, hit or miss.
  if (outcome === undefined) makeNoise(state, caster.floor, origin, emit, caster);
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
    if (raw.target !== undefined && (!Number.isSafeInteger(raw.target) || (raw.target as number) <= 0)) {
      return 'The target must be an entity id';
    }
    let pos: Pos | undefined;
    if (raw.pos !== undefined) {
      const p = raw.pos as Partial<Pos>;
      if (typeof p !== 'object' || p === null || !Number.isSafeInteger(p.x) || !Number.isSafeInteger(p.y)) {
        return 'The tile must be { x, y } integer coordinates';
      }
      pos = { x: p.x as number, y: p.y as number };
    }
    return {
      id: 'cast',
      ability: raw.ability,
      ...(raw.target === undefined ? {} : { target: raw.target as EntityId }),
      ...(pos === undefined ? {} : { pos }),
    };
  },
  validate: ({ state, actor }, request) => castProblem(state, actor, request),
  execute: ({ state, actor, emit }, request) => {
    const t = request.target === undefined ? undefined : (state.entities[request.target] as ActorEntity | undefined);
    runCast(state, actor, ABILITIES.get(request.ability), t, emit, request.pos);
  },
};
