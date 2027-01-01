/**
 * The effect interpreter and triggers (docs/ARCHITECTURE.md §2.2).
 *
 * `runEffect` is the one place an effect kind is carried out: a new kind is one case in its
 * switch (and one member of `Effect` and its schema in `src/content/bundles.ts`). Items, spells,
 * traps, altars and triggers all run effects through it.
 *
 * `fireTrigger(state, entity, kind, emit, other?)` runs every trigger of kind `kind` in the
 * bundles active on `entity`. The domain that owns a moment fires it: the stats domain fires
 * `trigger.turn_start` and `trigger.turn_end` from its turn hooks; combat would fire, say,
 * `trigger.hit` after an attack lands, with the target as `other`.
 */
import { ARTIFACTS, MONSTER_TEMPLATES, MONSTERS, STATUSES } from '../../content';
import type { Bundle, Effect, Trigger } from '../../content';
import { getFloor } from '../entities';
import { namesOf } from '../combat/overlay';
import { wakeDormant } from '../combat/wake';
import { clearPossession } from '../ai/types';
import type { Emit } from '../events';
import { DAMAGE_INTERCEPTORS, EFFECT_HANDLERS } from '../registries';
import type { ActorEntity, Entity, EntityId, RunState } from '../state';
import { bundleOf, clampPartyVitals, forEachBundle, statValue } from './getStat';
import { gateHolds, runBundleOf, runModifiers, runScopeIncludes } from './runModifiers';
import { absorbShield, applyStatus, inSight, isUnseenNonParty, monsterActorFields, removeStatusesWhere } from './statuses';
import { blocksKeeperHarm } from '../floors/keeperSafety';
import type { EffectCtx, EffectOrigin, StatusAttribution } from './types';

/** Triggers nested deeper than this (a trigger whose effect fires another trigger…) are dropped. */
export const MAX_TRIGGER_DEPTH = 4;

let depth = 0;

/** An effect's amount at `potency`, rounded, never below 1. */
export function scaledAmount(amount: number, potency: number): number {
  return Math.max(1, Math.round(amount * potency));
}

/**
 * The HP a blow of `lost` on `victim` really takes once whatever can step in has (ETH-037: a
 * Last Bastion keeps an ally standing). Called at each HP-drop point after the Ward.
 */
export function interceptDamage(state: RunState, victim: ActorEntity, lost: number, emit: Emit): number {
  let kept = lost;
  for (const interceptor of DAMAGE_INTERCEPTORS) kept = interceptor(state, victim, kept, emit);
  return kept;
}

/** The actor an effect lands on (`revive` requires a fallen actor, all others require a living one), or `undefined`. */
function targetOf(ctx: EffectCtx, effect: Effect): Entity | undefined {
  const id = (effect.to ?? 'self') === 'self' ? ctx.self : ctx.other;
  if (id === undefined) return undefined;
  const entity = ctx.state.entities[id];
  if (entity?.actor === undefined) return undefined;
  return effect.kind === 'revive' ? (entity.actor.hp <= 0 ? entity : undefined) : entity.actor.hp > 0 ? entity : undefined;
}

/** `center` and every living actor of its faction within `tiles` of it on its floor, in id order. Walls don’t matter. */
function alliesAround(state: RunState, center: ActorEntity, tiles: number): Entity[] {
  return getFloor(state, center.floor)
    .entities.map((id) => state.entities[id])
    .filter(
      (e): e is Entity =>
        e?.actor !== undefined && e.actor.hp > 0 && e.actor.faction === center.actor.faction &&
        Math.max(Math.abs(e.pos.x - center.pos.x), Math.abs(e.pos.y - center.pos.y)) <= tiles,
    )
    .sort((a, b) => a.id - b.id);
}

/** Carries out one effect, returning the application result for applyStatus. */
export function runEffect(ctx: EffectCtx, effect: Effect): boolean | undefined {
  const target = targetOf(ctx, effect);
  if (target?.actor === undefined || blocksKeeperHarm(ctx, target, effect)) return;
  const actor = target.actor;
  switch (effect.kind) {
    case 'heal': {
      const full = scaledAmount(effect.amount, ctx.potency) + statValue(ctx.state, target, 'healingReceived');
      // Salted (ETH-140) shrinks the share that lands, rounding up so a heal always restores at least 1; at 100% nothing changes.
      const pct = statValue(ctx.state, target, 'healingPercent');
      const amount = pct === 100 || full <= 0 ? full : Math.max(1, Math.ceil((full * pct) / 100));
      const gained = Math.min(amount, statValue(ctx.state, target, 'hp') - actor.hp);
      if (gained <= 0) return;
      actor.hp += gained;
      // Only the trigger's holder collects: a heal it sends elsewhere is an ordinary one.
      const owed = ctx.owedBy === undefined || target.id !== ctx.self ? undefined : ctx.state.entities[ctx.owedBy];
      const unseenHeal = ctx.visible === false || (!ctx.state.party.includes(target.id) && !inSight(ctx.state, target));
      ctx.emit({
        type: 'healed', actor: target.id, amount: gained, source: ctx.source,
        ...(unseenHeal ? { visible: false as const } : monsterActorFields(ctx.state, target)),
        ...(owed === undefined ? {} : { collected: { actorDef: target.def, from: owed.id, fromDef: owed.def, ...namesOf(target, owed) } }),
        ...(ctx.origin === undefined ? {} : { origin: ctx.origin }),
        ...(ctx.status === undefined ? {} : { status: ctx.status }),
      });
      return;
    }
    case 'damage': {
      const incoming = scaledAmount(effect.amount, ctx.potency);
      // A status can keep hurting a creature after it leaves sight, and a ward can still absorb it.
      const unseen = ctx.visible === false || (ctx.status !== undefined && isUnseenNonParty(ctx.state, target));
      const actorFields = monsterActorFields(ctx.state, target, unseen);
      const absorbed = absorbShield(target, incoming, ctx.emit, ctx.source, unseen, actorFields);
      const lost = interceptDamage(ctx.state, target as ActorEntity, Math.min(incoming - absorbed, actor.hp), ctx.emit);
      if (lost <= 0) return;
      actor.hp -= lost;
      // The dead don't act, so a queued action would be stale (invariant core.actors).
      if (actor.hp <= 0) {
        delete actor.queued;
        clearPossession(target);
        if (ctx.state.party.includes(target.id)) clampPartyVitals(ctx.state);
      }
      ctx.emit({
        type: 'damaged', actor: target.id, amount: lost, source: ctx.source,
        ...(ctx.origin === undefined ? {} : { origin: ctx.origin }),
        ...(ctx.status === undefined ? {} : { status: ctx.status }),
        ...(actor.hp <= 0 ? { lethal: true as const } : {}),
        ...(unseen ? { visible: false as const } : actorFields),
      });
      checkBelowHalf(ctx.state, target, ctx.emit);
      // A ground zone's damage wakes it in `zones.ts` instead, which knows the zone's name.
      if (ctx.origin?.kind !== 'zone') {
        const by = ctx.origin?.actor;
        wakeDormant(ctx.state, target, 'damage', ctx.emit, by === undefined || by === null ? undefined : ctx.state.entities[by]);
      }
      return;
    }
    case 'ward': {
      const amount = scaledAmount(effect.amount, ctx.potency);
      const near = effect.alliesWithin;
      for (const warded of near === undefined ? [target] : alliesAround(ctx.state, target as ActorEntity, near)) {
        applyStatus(ctx.state, warded, 'status.warded', effect.turns, ctx.emit, 1, false, ctx.state.entities[ctx.self], amount);
      }
      return;
    }
    case 'removeStatus': {
      const listed = effect.statuses;
      const pick = listed !== undefined ? (id: string) => listed.includes(id) : (id: string) => STATUSES.get(id).harmful === (effect.which === 'harmful');
      removeStatusesWhere(ctx.state, target, pick, effect.max, ctx.emit, ctx.source);
      return;
    }
    case 'applyStatus':
      // The bundle's holder inflicts it on someone else (a venomous bite's `to: 'other'`).
      // `ctx.potency` scales the status duration (e.g. blessed/cursed status consumables at 1.5×/0.5×,
      // or ranked on-hit enchantments like Venomous II).
      return applyStatus(
        ctx.state,
        target,
        effect.status,
        scaledAmount(effect.turns, ctx.potency),
        ctx.emit,
        effect.potency ?? 1,
        true,
        ctx.ground ?? (ctx.origin?.actor === null && ctx.status === undefined ? undefined : ctx.state.entities[ctx.self]),
        undefined,
        ctx.fromTurnTrigger === true && target.id === ctx.self && ctx.status === undefined,
        ctx.visible === false,
      );
    default: {
      const handler = EFFECT_HANDLERS.get(effect.kind);
      handler?.run(ctx, target, effect as never);
      return;
    }
  }
}

/**
 * The log line of a legendary's trigger (ETH-351), before its effects. An `arc` announces itself, with the foe it
 * picked; a legendary with no `line` is named by its effects' own lines.
 */
function announceLegendary(state: RunState, entity: Entity, source: string, trigger: Trigger, emit: Emit): void {
  const legendary = ARTIFACTS.has(source) && state.config.legendaries === true ? ARTIFACTS.get(source).legendary : undefined;
  if (legendary?.line === undefined || legendary.bundle?.triggers?.includes(trigger) !== true || trigger.effects.some((e) => e.kind === 'arc')) return;
  emit({ type: 'legendaryFired', actor: entity.id, actorDef: entity.def, artifact: source, floor: entity.floor, pos: { x: entity.pos.x, y: entity.pos.y }, ...namesOf(entity) });
}

/** Runs `effects` in order. */
export function runEffects(ctx: EffectCtx, effects: readonly Effect[]): void {
  for (const effect of effects) runEffect(ctx, effect);
}

/** True if `other` is an entity on the same floor within one tile of `entity` (`Trigger.adjacentOnly`). */
function isAdjacent(state: RunState, entity: Entity, other: EntityId | undefined): boolean {
  const o = other === undefined ? undefined : state.entities[other];
  return o !== undefined && o.floor === entity.floor && Math.max(Math.abs(o.pos.x - entity.pos.x), Math.abs(o.pos.y - entity.pos.y)) <= 1;
}

/** True when a living monster of one of `defs` shares `entity`'s group and floor (`Trigger.whileGroupAlive`). */
function groupMateAlive(state: RunState, entity: Entity, defs: readonly string[]): boolean {
  const group = entity.monster?.groupId;
  if (group === undefined) return false;
  return getFloor(state, entity.floor).entities.some((id) => {
    const e = state.entities[id];
    return e?.monster?.groupId === group && e.actor !== undefined && e.actor.faction === entity.actor?.faction && e.actor.hp > 0 && defs.includes(e.def);
  });
}

/** True if `other` is an entity with one of `statuses` on it (`Trigger.otherStatus`). */
function hasAnyStatus(state: RunState, other: EntityId | undefined, statuses: readonly string[]): boolean {
  const o = other === undefined ? undefined : state.entities[other];
  return (o?.stats?.statuses ?? []).some((s) => statuses.includes(s.status));
}

/**
 * Runs the effects of every trigger of kind `kind` (`trigger.*`) in the bundles active on
 * `entity`, in bundle-source order. The matching triggers are collected first, so effects that
 * add or remove statuses don't change which triggers run this time. `other` is the other party
 * to the event, for effects with `to: 'other'`. Returns how many triggers ran.
 */
export function fireTrigger(state: RunState, entity: Entity, kind: string, emit: Emit, other?: EntityId): number {
  if (depth >= MAX_TRIGGER_DEPTH) return 0;
  const matches: { trigger: Trigger; source: string; potency: number; origin: EffectOrigin; status?: StatusAttribution }[] = [];
  forEachBundle(state, entity, (bundle, source, potency, _label, activeStatus, equipped) => {
    for (const trigger of bundle.triggers ?? []) {
      if (trigger.on !== kind) continue;
      if (trigger.adjacentOnly === true && !isAdjacent(state, entity, other)) continue;
      if (trigger.whileGroupAlive !== undefined && !groupMateAlive(state, entity, trigger.whileGroupAlive)) continue;
      if (trigger.belowHpPct !== undefined && (entity.actor?.hp ?? 0) * 100 >= statValue(state, entity, 'hp') * trigger.belowHpPct) continue;
      if (trigger.otherStatus !== undefined && !hasAnyStatus(state, other, trigger.otherStatus)) continue;
      const held = trigger.unlessStatus?.find((id) => (entity.stats?.statuses ?? []).some((s) => s.status === id));
      if (held !== undefined) {
        if (trigger.effects.some((e) => e.kind === 'heal')) {
          const unseen = !state.party.includes(entity.id) && !inSight(state, entity);
          emit({
            type: 'regrowthHeld',
            actor: entity.id,
            status: held,
            ...(unseen ? { visible: false as const } : monsterActorFields(state, entity)),
          });
        }
        continue;
      }
      const status = activeStatus === undefined ? undefined : {
        id: activeStatus.status,
        ...(activeStatus.by === undefined ? {} : { by: { ...activeStatus.by } }),
      };
      const origin: EffectOrigin = activeStatus === undefined
        ? { kind: equipped === true ? 'equipment' : 'direct', actor: entity.id }
        : { kind: 'status', actor: activeStatus.by?.id ?? (activeStatus.selfApplied === true ? entity.id : null) };
      matches.push({ trigger, source, potency, origin, status });
    }
  });
  // A kill's victim is past targeting, but ground the kill leaves needs to know where it fell (ETH-461).
  const victim = kind === 'trigger.kill' && other !== undefined ? state.entities[other] : undefined;
  const fallen = victim === undefined ? undefined : { floor: victim.floor, pos: { x: victim.pos.x, y: victim.pos.y } };
  depth++;
  try {
    for (const { trigger, source, potency, origin, status } of matches) {
      const ctx: EffectCtx = {
        state, emit, self: entity.id, other, source, potency, origin, status,
        ...(trigger.on === 'trigger.turn_start' || trigger.on === 'trigger.turn_end' ? { fromTurnTrigger: true } : {}),
        ...(trigger.otherStatus === undefined || other === undefined ? {} : { owedBy: other }),
        ...(fallen === undefined ? {} : { fallen }),
      };
      announceLegendary(state, entity, source, trigger, emit);
      runEffects(ctx, trigger.effects);
    }
  } finally {
    depth--;
  }
  return matches.length;
}

// ---------------------------------------------------------------------------------------------
// Triggers that fire at most once for each monster (ETH-311). Their kinds are in `combat/strike.ts`.

export const TRIGGER_FIRST_BLOW = 'trigger.first_blow';
export const TRIGGER_BELOW_HALF = 'trigger.below_half';

/** True if anything on the monster `entity` (including active run modifiers) has a trigger of `kind`. Cheap when none do. */
function holdsTrigger(state: RunState, entity: Entity, kind: string): boolean {
  const has = (bundle: Bundle | undefined): boolean => bundle?.triggers?.some((t) => t.on === kind) === true;
  const overlay = entity.monster?.overlay;
  return (
    (MONSTERS.has(entity.def) && has(MONSTERS.get(entity.def).bundle)) ||
    (overlay?.templates ?? []).some((id) => MONSTER_TEMPLATES.has(id) && has(MONSTER_TEMPLATES.get(id).bundle)) ||
    (overlay?.bundles ?? []).some((id) => has(bundleOf(id))) ||
    (entity.stats?.statuses ?? []).some((s) => has(STATUSES.get(s.status).bundle)) ||
    runModifiers(state).some(
      (m) => m.bundle !== undefined && runScopeIncludes(m.scope, entity) && (m.when === undefined || gateHolds(state, entity, m.when)) && has(runBundleOf(m.bundle)),
    )
  );
}

/** Fires `kind` on a living monster that has not had it yet, and remembers that it has. */
export function fireOnce(state: RunState, entity: Entity, kind: string, emit: Emit, other?: EntityId): void {
  const part = entity.monster;
  if (part === undefined || entity.actor === undefined || entity.actor.hp <= 0 || state.entities[entity.id] === undefined) return;
  if (part.fired?.includes(kind) === true || !holdsTrigger(state, entity, kind)) return;
  (part.fired ??= []).push(kind);
  fireTrigger(state, entity, kind, emit, other);
}

/** `trigger.below_half` for a monster that damage has just left under half its HP. */
export function checkBelowHalf(state: RunState, entity: Entity, emit: Emit): void {
  if (entity.monster === undefined || entity.actor === undefined || !holdsTrigger(state, entity, TRIGGER_BELOW_HALF)) return;
  if (entity.actor.hp * 2 < statValue(state, entity, 'hp')) fireOnce(state, entity, TRIGGER_BELOW_HALF, emit);
}
