/**
 * The abilities an adventurer could use right now, and which to use (ETH-037). A candidate is an
 * ability aimed at one target (or none) that is off cooldown, affordable, not Silenced, in reach,
 * and whose use-when holds. Nothing here knows an ability by name: tags, targeting and the
 * use-when conditions in the data decide, and `chooseBest` ranks what is left.
 *
 * Ranking: for a tag the AI was asked about, the ability with the most power (HP restored, damage
 * done, or members affected), then the cheaper in MP, then the shorter cooldown, then by id. With
 * no tag (the baseline), the tag order `heal, buff, control, debuff, damage, rest` comes first.
 */
import type { Pos } from '../../core';
import { abilityTagsText, STATUSES } from '../../content';
import type { AbilityDef, AbilityEffect, AbilityPreference, AbilityTag } from '../../content';
import type { AiCtx, DecisionCache } from '../ai/types';
import { chooseTarget, enemyHits, enemyKind, isHittingAlly } from '../combat/focus';
import { distance, hpPercent, isHostile, visibleEnemies } from '../combat/rules';
import { cachedZoneTileKeys, zoneEffectsPolarity, zoneHarmfulFor, zonesOnFloor } from '../combat/zones';
import { getFloor } from '../entities';
import type { ActorEntity, Entity } from '../state';
import { statValue } from '../stats/getStat';
import { castBlocker } from './cast';
import { scaledEffect } from './numbers';
import { findReviveSpot } from './reviveEffects';
import { abilitiesOf, resolveAbility, strikeModifiers } from './state';
import type { ResolvedAbility } from './state';
import { affectedSet, tileActorPool, tileCandidatesWithAffected, validTargets } from './targets';
import { canEverPassUseWhen, judgeUseWhen } from './useWhen';

/** The order the baseline weighs tags in when several abilities qualify at once. */
export const BASELINE_TAG_ORDER: readonly AbilityTag[] = ['heal', 'buff', 'control', 'debuff', 'damage'];

export interface Candidate {
  def: AbilityDef;
  res: ResolvedAbility;
  /** The target of an `ally` or `enemy` ability. */
  primary?: ActorEntity;
  /** The target tile of a `tile` ability (`ETH-209`). */
  pos?: Pos;
  affected: ActorEntity[];
  /** What the tag is worth here: HP restored for `heal`, damage for `damage`, else members affected. */
  power: number;
  /** Why the use-when holds, for the trace. */
  why: string;
}

/** The tag that decides how an ability's power is measured: the one asked for, else the earliest in the baseline order. */
function measuredTag(def: AbilityDef, tag?: AbilityTag): AbilityTag {
  if (tag !== undefined) return tag;
  return BASELINE_TAG_ORDER.find((t) => def.abilityTags.includes(t)) ?? (def.abilityTags[0] as AbilityTag);
}

interface ZonePolarity {
  hasZone: boolean;
  affectsBoth: boolean;
  helpful: boolean;
  harmful: boolean;
}

function zonePolarityOf(def: AbilityDef, res?: ResolvedAbility): ZonePolarity {
  let hasZone = false;
  let affectsBoth = false;
  let helpful = false;
  let harmful = false;
  const extra = res?.extraZoneEffects ?? [];
  for (const entry of def.effects) {
    if (entry.effect.kind !== 'createZone') continue;
    hasZone = true;
    if (entry.effect.affects === 'both') affectsBoth = true;
    const pol = zoneEffectsPolarity(extra.length > 0 ? [...entry.effect.effects, ...extra] : entry.effect.effects);
    if (pol.helpful) helpful = true;
    if (pol.harmful) harmful = true;
  }
  return { hasZone, affectsBoth, helpful, harmful };
}

function harmfulToCaster(actor: ActorEntity, def: AbilityDef, res?: ResolvedAbility): boolean {
  const extra = res?.extraZoneEffects ?? [];
  for (const entry of def.effects) {
    if (entry.effect.kind !== 'createZone') continue;
    const effects = extra.length > 0 ? [...entry.effect.effects, ...extra] : entry.effect.effects;
    if (zoneHarmfulFor({ faction: actor.actor.faction, affects: entry.effect.affects, effects }, actor)) {
      return true;
    }
  }
  return false;
}

/** What `def` is worth against `affected` for `tag`. */
/** HP a status heals each turn at potency 1, from its turn-start and turn-end `heal` triggers. */
function healPerTurn(status: string): number {
  if (!STATUSES.has(status)) return 0;
  let total = 0;
  for (const t of STATUSES.get(status).bundle.triggers ?? []) {
    if (t.on !== 'trigger.turn_start' && t.on !== 'trigger.turn_end') continue;
    for (const e of t.effects) if (e.kind === 'heal') total += e.amount;
  }
  return total;
}

/** The members an effect reaches: a `splashOnly` one skips the primary target (ETH-202). */
function reached(affected: readonly ActorEntity[], entry: AbilityEffect, primary?: ActorEntity): readonly ActorEntity[] {
  return entry.splashOnly === true ? affected.filter((m) => m.id !== primary?.id) : affected;
}

export function powerOf(ctx: AiCtx, def: AbilityDef, affected: readonly ActorEntity[], tag?: AbilityTag, res?: ResolvedAbility, primary?: ActorEntity): number {
  const { state, actor } = ctx;
  const resolved = res ?? resolveAbility(state, actor, def);
  const measure = measuredTag(def, tag);
  if (measure !== 'heal' && measure !== 'damage') {
    const zpol = zonePolarityOf(def, resolved);
    if (!zpol.affectsBoth) return affected.length;
    if (measure === 'buff') return affected.filter((m) => m.actor.faction === actor.actor.faction).length;
    if (measure === 'control' || measure === 'debuff') return affected.filter((m) => isHostile(actor, m)).length;
    if (zpol.harmful && !zpol.helpful) return affected.filter((m) => isHostile(actor, m)).length;
    if (zpol.helpful && !zpol.harmful) return affected.filter((m) => m.actor.faction === actor.actor.faction).length;
    return affected.length;
  }
  let total = 0;
  for (const entry of [...def.effects, ...resolved.extraEffects]) {
    const scaled = scaledEffect(state, actor, entry, 0, resolved);
    if (scaled.kind === measure) {
      const amount = (scaled as { amount: number }).amount;
      const members = scaled.to === 'other' ? reached(affected, entry, primary) : [actor];
      for (const m of members) {
        total += measure === 'heal' ? Math.max(0, Math.min(amount, statValue(state, m, 'hp') - m.actor.hp)) : Math.min(amount, m.actor.hp);
      }
    } else if (measure === 'heal' && scaled.kind === 'applyStatus' && healPerTurn(scaled.status) > 0) {
      // A heal over time is worth what it will restore (ETH-203), so it ranks against a direct heal.
      const total1 = healPerTurn(scaled.status) * Math.max(1, Math.round(scaled.potency ?? 1)) * scaled.turns;
      const members = scaled.to === 'other' ? reached(affected, entry, primary) : [actor];
      for (const m of members) total += Math.max(0, Math.min(total1, statValue(state, m, 'hp') - m.actor.hp));
    } else if (measure === 'heal' && scaled.kind === 'revive') {
      // Revival outranks ordinary heals when an ally can be called back (ETH-173).
      const members = scaled.to === 'other' ? affected : [actor];
      for (const m of members) total += 1000 + Math.max(1, Math.floor(statValue(state, m, 'hp') * scaled.hpShare));
    } else if (scaled.kind === 'createZone') {
      const affectsBoth = scaled.affects === 'both';
      for (const sub of scaled.effects) {
        if (sub.kind !== measure) continue;
        const amount = (sub as { amount: number }).amount;
        for (const m of affected) {
          if (affectsBoth) {
            if (measure === 'damage' && !isHostile(actor, m)) continue;
            if (measure === 'heal' && m.actor.faction !== actor.actor.faction) continue;
          }
          total += measure === 'heal' ? Math.max(0, Math.min(amount, statValue(state, m, 'hp') - m.actor.hp)) : Math.min(amount, m.actor.hp);
        }
      }
    }
  }
  if (measure === 'damage' && def.strike !== undefined) {
    total += Math.max(1, statValue(state, actor, 'damage') + strikeModifiers(state, actor, def, resolved).damage + 2);
  }
  return total;
}

/**
 * Every candidate of `actor`, tag-filtered if `tag` is given. `scope` narrows to those that would
 * affect that entity: for an ally or foe the one the ability is aimed at, or any member of an area;
 * for the actor itself, abilities that affect it (a self-heal, a circle around it). A `heal` asked
 * for the actor also takes an ability aimed at a foe whose own effects heal the caster (ETH-356).
 */
export function candidatesOf(ctx: AiCtx, tag?: AbilityTag, scope?: Entity): Candidate[] {
  const { state, actor } = ctx;
  const cache: DecisionCache = ctx.cache ?? { floor: actor.floor };
  const floorWidth = getFloor(state, actor.floor).terrain.width;
  const out: Candidate[] = [];
  for (const def of abilitiesOf(actor)) {
    if (def.trigger !== undefined || (tag !== undefined && !def.abilityTags.includes(tag))) continue;
    const res = resolveAbility(state, actor, def);
    if (castBlocker(actor, def, res, state) !== null) continue;
    if (def.target === 'tile') {
      const pool = tileActorPool(state, actor, def, cache);
      if (pool.length === 0 || (scope !== undefined && !pool.some((m) => m.id === scope.id))) continue;

      const zpol = zonePolarityOf(def, res);
      const harmfulBothOnly = zpol.affectsBoth && zpol.harmful && !zpol.helpful;
      const helpfulBothOnly = zpol.affectsBoth && zpol.helpful && !zpol.harmful;
      const filterIntended = (list: readonly ActorEntity[]): ActorEntity[] =>
        harmfulBothOnly
          ? list.filter((m) => isHostile(actor, m))
          : helpfulBothOnly
            ? list.filter((m) => m.actor.faction === actor.actor.faction)
            : [...list];

      const intendedPool = filterIntended(pool);
      if (intendedPool.length === 0 || (scope !== undefined && !intendedPool.some((m) => m.id === scope.id))) continue;
      if (!canEverPassUseWhen({ state, caster: actor, def, res, cache }, intendedPool)) continue;

      const activeSame = zpol.hasZone
        ? zonesOnFloor(state, actor.floor).filter((z) => z.source === def.id && z.faction === actor.actor.faction && z.turnsLeft >= 2)
        : [];
      let activeSameCovered: Set<number> | null = null;
      if (activeSame.length > 0) {
        const covered = new Set<number>();
        for (const z of activeSame) {
          for (const k of cachedZoneTileKeys(state, actor.floor, z.pos, z.radius, cache)) covered.add(k);
        }
        if (intendedPool.every((m) => covered.has(m.pos.y * floorWidth + m.pos.x))) continue;
        activeSameCovered = covered;
      }

      const requiredIds =
        scope !== undefined
          ? new Set([scope.id])
          : harmfulBothOnly || helpfulBothOnly
            ? new Set(intendedPool.map((m) => m.id))
            : undefined;
      for (const { pos, affected } of tileCandidatesWithAffected(state, actor, res, pool, cache, requiredIds)) {
        const useWhenAffected = harmfulBothOnly || helpfulBothOnly ? filterIntended(affected) : affected;
        if (useWhenAffected.length === 0 || (scope !== undefined && !useWhenAffected.some((m) => m.id === scope.id))) continue;
        // Avoid recasting the same zone on actors already standing inside an active one.
        if (activeSameCovered !== null && useWhenAffected.every((m) => activeSameCovered.has(m.pos.y * floorWidth + m.pos.x))) continue;
        const judged = judgeUseWhen({ state, caster: actor, def, res, affected: useWhenAffected, cache });
        if (!judged.ok) continue;
        out.push({ def, res, pos, affected, power: powerOf(ctx, def, affected, tag, res), why: judged.detail });
      }
      continue;
    }
    // A drain heals the caster though the foe is all it affects, so the scope can't filter by target.
    const drainHeal =
      tag === 'heal' &&
      scope?.id === actor.id &&
      def.target === 'enemy' &&
      def.effects.some((e) => e.effect.kind === 'heal' && e.effect.to === 'self');
    let primaries: (ActorEntity | undefined)[] = [undefined];
    if (def.target === 'ally' || def.target === 'fallenAlly' || def.target === 'enemy') {
      primaries = validTargets(state, actor, def, res).filter((t) => scope === undefined || drainHeal || t.id === scope.id);
    }
    for (const primary of primaries) {
      if (def.target === 'fallenAlly' && primary !== undefined && findReviveSpot(state, actor, primary) === null) continue;
      const affected = affectedSet(state, actor, def, res, primary, 'ai');
      if (affected.length === 0 || (scope !== undefined && !drainHeal && !affected.some((m) => m.id === scope.id))) continue;
      const judged = judgeUseWhen({ state, caster: actor, def, res, affected, cache, ...(primary === undefined ? {} : { primary }) });
      if (!judged.ok) continue;
      out.push({ def, res, ...(primary === undefined ? {} : { primary }), affected, power: powerOf(ctx, def, affected, tag, res, primary), why: judged.detail });
    }
  }
  return out;
}

/** How each preference scores a target, lower being better: 0 or 1 for a yes-or-no one, else a measure. */
const PREFERRED: Record<AbilityPreference, (ctx: AiCtx, e: ActorEntity) => number> = {
  lowestHp: (ctx, e) => hpPercent(ctx.state, e),
  caster: (_ctx, e) => (enemyKind(e).caster ? 0 : 1),
  hitsAlly: (ctx, e) => (isHittingAlly(ctx.state, ctx.actor, e) ? 0 : 1),
  // The most HP left, as the Strongest focus reads it (`focus.ts`).
  strongest: (_ctx, e) => -e.actor.hp,
  nearest: (ctx, e) => distance(e.pos, ctx.actor.pos),
  farthest: (ctx, e) => -distance(e.pos, ctx.actor.pos),
  // The lowest entity id: a stable tie-break between equals (monster supports, ETH-228).
  earliest: (_ctx, e) => e.id,
  // Being hit: a foe next to it or that just struck its tile (ETH-203).
  engaged: (ctx, e) => (visibleEnemies(ctx.state, ctx.actor, ctx.cache).some((foe) => enemyHits(foe, e)) ? 0 : 1),
};

/** Of the candidates for one ability, the one aimed at the best target: its `prefer` list, then the actor's focus (foes) or the lowest HP share (allies). */
export function pickTarget(ctx: AiCtx, def: AbilityDef, list: Candidate[]): Candidate {
  const first = list[0] as Candidate;
  if (list.length === 1) return first;
  if (first.pos !== undefined) {
    const { actor } = ctx;
    const avoidsFriendlyFire = harmfulToCaster(actor, def, first.res);
    const friendlyHits = (c: Candidate): number =>
      avoidsFriendlyFire ? c.affected.filter((m) => m.actor.faction === actor.actor.faction).length : 0;
    const relevantCount = (c: Candidate): number =>
      avoidsFriendlyFire ? c.affected.filter((m) => isHostile(actor, m)).length : c.affected.length;
    return [...list].sort(
      (a, b) =>
        friendlyHits(a) - friendlyHits(b) ||
        b.power - a.power ||
        relevantCount(b) - relevantCount(a) ||
        distance(a.pos as Pos, actor.pos) - distance(b.pos as Pos, actor.pos) ||
        (a.pos as Pos).y - (b.pos as Pos).y ||
        (a.pos as Pos).x - (b.pos as Pos).x,
    )[0] as Candidate;
  }
  if (first.primary === undefined) return first;
  const keys = def.prefer ?? [];
  const vector = (c: Candidate): number[] => keys.map((k) => PREFERRED[k](ctx, c.primary as ActorEntity));
  const less = (a: number[], b: number[]): boolean => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return (a[i] as number) < (b[i] as number);
    return false;
  };
  let best = [first];
  let bestVec = vector(first);
  for (const c of list.slice(1)) {
    const v = vector(c);
    if (less(v, bestVec)) {
      best = [c];
      bestVec = v;
    } else if (!less(bestVec, v)) best.push(c);
  }
  if (def.target === 'enemy') {
    const chosen = chooseTarget(ctx, best.map((c) => c.primary as ActorEntity), 'strike');
    return best.find((c) => c.primary?.id === chosen?.target.id) ?? (best[0] as Candidate);
  }
  const { state, actor } = ctx;
  return [...best].sort(
    (a, b) =>
      hpPercent(state, a.primary as ActorEntity) - hpPercent(state, b.primary as ActorEntity) ||
      distance((a.primary as ActorEntity).pos, actor.pos) - distance((b.primary as ActorEntity).pos, actor.pos) ||
      (a.primary as ActorEntity).id - (b.primary as ActorEntity).id,
  )[0] as Candidate;
}

/** The best candidate of the list, or `null`. `byTag`: rank by the baseline tag order first (no tag was asked for). */
export function chooseBest(ctx: AiCtx, candidates: readonly Candidate[], byTag: boolean): Candidate | null {
  const perAbility = new Map<string, Candidate[]>();
  for (const c of candidates) perAbility.set(c.def.id, [...(perAbility.get(c.def.id) ?? []), c]);
  const picks = [...perAbility.values()].map((list) => pickTarget(ctx, (list[0] as Candidate).def, list));
  const rank = (c: Candidate): number => {
    const i = BASELINE_TAG_ORDER.findIndex((t) => c.def.abilityTags.includes(t));
    return i < 0 ? BASELINE_TAG_ORDER.length : i;
  };
  picks.sort(
    (a, b) =>
      (byTag ? rank(a) - rank(b) : 0) ||
      b.power - a.power ||
      a.res.mp - b.res.mp ||
      a.res.cooldown - b.res.cooldown ||
      (a.def.id < b.def.id ? -1 : a.def.id > b.def.id ? 1 : 0),
  );
  return picks[0] ?? null;
}

/** One candidate in words for the trace: "Mending Circle (Healing, Area): 3 below 70% HP, heals 14". */
export function candidateText(c: Candidate, tag?: AbilityTag): string {
  const how = tag === 'heal' && c.power > 0 ? `, heals ${c.power}` : tag === 'damage' && c.power > 0 ? `, about ${c.power} damage` : '';
  return `${c.def.name} (${abilityTagsText(c.def.abilityTags)}): ${c.why}${how}`;
}
