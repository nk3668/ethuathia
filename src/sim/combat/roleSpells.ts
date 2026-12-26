/**
 * The spell-like monster rule actions (ETH-042): hex a foe, blast an area, ward an ally, and keep
 * a distance while the spell recovers. Like `act.cast_bolt` they pick the best ready ability of a
 * kind through the ability engine (MP, cooldown, silence, range, line of sight and use-when all
 * come from it) and make a `cast` request, and they return `null` for a monster with no such
 * ability so the next rule applies.
 *
 * - `act.blast_area`: a `damage` + `area` ability at a foe in reach; it also hurts the foes around.
 * - `act.hex_foe`: a `debuff` or `control` ability that puts a status on a foe (slow, blind, an
 *   accuracy loss); never on one that already has it.
 * - `act.ward_ally`: a `buff` ability with a `ward` effect, on an ally in a fight that has no ward.
 * - `act.lay_zone`: a `control` ability that lays a cloud on a tile in sight, on the foes standing in or near it
 *   (ETH-140); it does nothing for a monster without one, so it can sit in a shared rule list.
 * - `act.hatch`: a `hatch` ability (ETH-416), which brings out another monster beside the user.
 * - `act.keep_distance`: a hexer or blaster whose spell is recovering holds its distance like a
 *   kiter instead of walking into melee.
 */
import { DIRS_8 } from '../../core';
import { isBlastAbility, isBoltAbility, isCleanseAbility, isHatchAbility, isHexAbility, isWardAbility, isZoneAbility } from '../../content';
import type { AbilityDef } from '../../content';
import { castBlocker } from '../abilities/cast';
import type { Candidate } from '../abilities/candidates';
import { resolveAbility } from '../abilities/state';
import { nameOf } from '../ai/navigate';
import { defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, ResolveResult, Resolved, RuleActionDef } from '../ai/types';
import { stepBlocker } from '../coreActions';
import { blockerAt } from '../entities';
import { blockedReason, castOf, readyAbility } from './roleAbilities';
import { casterZones, offenceAbilities, offenceReach } from './monsterPowers';
import { adjacentEnemies, distance, visibleEnemies } from './rules';
import { shunsStep } from '../vents';

/** The ability's name as it reads in a trace: lower-cased at the start ("dazzling spore-flash"). */
const spellName = (def: AbilityDef): string => def.name.charAt(0).toLowerCase() + def.name.slice(1);

/** The best ready hex: a slow or an accuracy loss (`debuff`), else a blind (`control`). */
function readyHex(ctx: AiCtx): Candidate | null {
  return readyAbility(ctx, 'debuff', isHexAbility) ?? readyAbility(ctx, 'control', isHexAbility);
}

/** Why no hex can be used now, from whichever tag has one. */
function hexBlockedReason(ctx: AiCtx): string | null {
  return blockedReason(ctx, 'debuff', isHexAbility) ?? blockedReason(ctx, 'control', isHexAbility);
}

/** Hex the foe the ability picks: most take the nearest without the status, Meat-hook the farthest. */
export const ACT_HEX_FOE = defineRuleAction({
  id: 'act.hex_foe',
  name: 'Hex a foe',
  description:
    'Use a hex on an enemy in sight within reach: a slow, a blindness, a loss of accuracy or a hook that drags. ' +
    'It does no damage, and the hex decides which enemy. Only creatures with such an ability can do this, and only while it is ready.',
  parse: noParams,
  resolve(ctx): ResolveResult {
    const best = readyHex(ctx);
    const target = best?.primary;
    if (best === null || target === undefined) {
      const why = best === null ? hexBlockedReason(ctx) : null;
      return why === null ? null : { skipped: `no hex now: ${why}` };
    }
    return {
      request: castOf(best),
      detail: `hexing ${nameOf(target)} with ${spellName(best.def)}`,
      goal: { x: target.pos.x, y: target.pos.y },
    };
  },
  describe: () => 'hex an enemy in reach',
});

/** Blast the foe the blast hurts most (it also hits the foes around it). */
export const ACT_BLAST_AREA = defineRuleAction({
  id: 'act.blast_area',
  name: 'Blast an area',
  description:
    'Hurt an enemy in sight within reach and every enemy around it with one blast. Only creatures with an area ' +
    'attack can do this, and only while it is ready; it costs MP and then needs time before it can be used again.',
  parse: noParams,
  resolve(ctx): ResolveResult {
    const best = readyAbility(ctx, 'damage', isBlastAbility);
    const target = best?.primary;
    if (best === null || target === undefined) {
      const why = best === null ? blockedReason(ctx, 'damage', isBlastAbility) : null;
      return why === null ? null : { skipped: `no blast now: ${why}` };
    }
    const hits = best.affected.length;
    return {
      request: castOf(best),
      detail: `throwing ${spellName(best.def)} at ${nameOf(target)} (hits ${hits})`,
      goal: { x: target.pos.x, y: target.pos.y },
    };
  },
  describe: () => 'blast enemies in an area',
});

/** Ward an ally that is in a fight and has no ward. */
export const ACT_WARD_ALLY = defineRuleAction({
  id: 'act.ward_ally',
  name: 'Ward an ally',
  description:
    'Put a shield on an ally in sight within reach who is fighting an enemy and has no ward. Only creatures with a ' +
    'warding ability can do this, and only while it is ready.',
  parse: noParams,
  resolve(ctx): ResolveResult {
    const best = readyAbility(ctx, 'buff', isWardAbility);
    const target = best?.primary;
    if (best === null || target === undefined) {
      const why = best === null ? blockedReason(ctx, 'buff', isWardAbility) : null;
      return why === null ? null : { skipped: `no ward now: ${why}` };
    }
    return {
      request: castOf(best),
      detail: `warding ${nameOf(target)} with ${spellName(best.def)}`,
      goal: { x: target.pos.x, y: target.pos.y },
    };
  },
  describe: () => 'put a ward on an ally in a fight',
});

/** Cleanse an ally of its harmful statuses (ETH-253). */
export const ACT_ABSOLVE_ALLY = defineRuleAction({
  id: 'act.absolve_ally',
  name: 'Absolve an ally',
  description:
    'Strip every harmful status (a stun, a slow, a fear) from an ally in sight within reach that has one. Only creatures ' +
    'with a cleansing ability can do this, and only while it is ready; it costs MP and then needs time before it can be used again.',
  parse: noParams,
  resolve(ctx): ResolveResult {
    const best = readyAbility(ctx, 'buff', isCleanseAbility);
    const target = best?.primary;
    if (best === null || target === undefined) {
      const why = best === null ? blockedReason(ctx, 'buff', isCleanseAbility) : null;
      return why === null ? null : { skipped: `no cleanse now: ${why}` };
    }
    return {
      request: castOf(best),
      detail: `absolving ${nameOf(target)} with ${spellName(best.def)}`,
      goal: { x: target.pos.x, y: target.pos.y },
    };
  },
  describe: () => 'strip the harmful statuses off an ally',
});

/** Lay a zone (a cloud or a patch) on the tile that catches the most adventurers (the engine's pick). */
export const ACT_LAY_ZONE = defineRuleAction({
  id: 'act.lay_zone',
  name: 'Lay a zone',
  description:
    'Lay a lasting zone (a cloud, a patch of thorns) on a spot in sight within reach that catches the enemies standing there. Only creatures with such an ' +
    'ability can do this, and only while it is ready; it costs MP and then needs time before it can be used again.',
  parse: noParams,
  resolve(ctx): ResolveResult {
    const best = readyAbility(ctx, 'control', isZoneAbility);
    const pos = best?.pos;
    if (best === null || pos === undefined) {
      const why = best === null ? blockedReason(ctx, 'control', isZoneAbility) : null;
      return why === null ? null : { skipped: `no zone now: ${why}` };
    }
    return {
      request: { id: 'cast', ability: best.def.id, pos: { x: pos.x, y: pos.y } },
      detail: `laying ${spellName(best.def)} at (${pos.x}, ${pos.y}) (catches ${best.affected.length})`,
      goal: { x: pos.x, y: pos.y },
    };
  },
  describe: () => 'lay a lasting zone over enemies',
});

/** Bring out another monster (ETH-416). The ability itself says when there is room and how often. */
export const ACT_HATCH = defineRuleAction({
  id: 'act.hatch',
  name: 'Hatch',
  description:
    'Bring out another monster on a free tile beside you. Only creatures with a hatching ability can do this, and only ' +
    'while it is ready; it costs MP and then needs time before it can be used again.',
  parse: noParams,
  resolve(ctx): ResolveResult {
    const best = readyAbility(ctx, 'utility', isHatchAbility);
    if (best === null) {
      const why = blockedReason(ctx, 'utility', isHatchAbility);
      return why === null ? null : { skipped: `no hatching now: ${why}` };
    }
    return { request: { id: 'cast', ability: best.def.id }, detail: `using ${spellName(best.def)}` };
  },
  describe: () => 'bring out another monster',
});

/** True when `def` is a spell that a kiter holds its distance for: a blast or a hex. */
const isKitedSpell = (def: AbilityDef): boolean => (isBlastAbility(def) || isHexAbility(def)) && !isBoltAbility(def);

/**
 * True when the actor has a blast or hex that is waiting out its cooldown and that it can pay for
 * once it is over. A spell that is ready but has no target (every foe in reach already has the
 * status), one it has no MP for and one it is silenced from don't count, so its owner stops holding
 * back and fights instead of standing off for good.
 */
function spellComingBack(ctx: AiCtx): boolean {
  const comingBack = (def: AbilityDef): boolean => {
    const res = resolveAbility(ctx.state, ctx.actor, def);
    const why = castBlocker(ctx.actor, def, res, ctx.state);
    return why !== null && why.includes('is recovering') && ctx.actor.actor.mp >= res.mp;
  };
  if (offenceAbilities(ctx.actor).filter(isKitedSpell).some(comingBack)) return true;
  // A caster's patch or cloud (ETH-251): held for while it recovers and it can pay for another. Monster MP never regenerates
  // (only a restoreMp effect gives it back), so with too little it fights instead of standing off for good.
  return casterZones(ctx.actor).some(comingBack);
}
/**
 * While its blast or hex recovers, stay out of the fight at range: when the nearest foe is within
 * 2 tiles step to the free tile that puts the most distance between them and still within reach,
 * otherwise wait. Never for a monster with only a bolt, or when no foe is within reach (then it
 * closes in), or when it can no longer cast (no MP, silenced).
 */
export const ACT_KEEP_DISTANCE = defineRuleAction({
  id: 'act.keep_distance',
  name: 'Keep distance',
  description:
    'Hold your distance while your spell recovers: back off if an enemy is within 2 tiles, otherwise wait where you ' +
    'are. Only for a creature with a blast or hex that is within reach of an enemy.',
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const zones = casterZones(actor);
    const reach = offenceReach(actor) ?? (zones.length === 0 ? undefined : Math.max(...zones.map((z) => z.range as number)));
    if (reach === undefined || !(offenceAbilities(actor).some(isKitedSpell) || zones.length > 0)) return null;
    if (adjacentEnemies(state, actor).length > 0) return null;
    const enemies = visibleEnemies(state, actor);
    const nearest = enemies[0];
    if (nearest === undefined) return null;
    const gap = distance(nearest.pos, actor.pos);
    if (gap > reach || !spellComingBack(ctx)) return null;
    const why = hexBlockedReason(ctx) ?? blockedReason(ctx, 'damage', isBlastAbility) ?? blockedReason(ctx, 'control', isZoneAbility) ?? 'no foe left to hex';
    if (gap <= 2) {
      let best: { dir: { x: number; y: number }; gap: number } | null = null;
      for (const dir of DIRS_8) {
        if (stepBlocker(state, actor.floor, actor.pos, dir) !== null) continue;
        const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
        if (shunsStep(state, actor, to)) continue;
        if (blockerAt(state, actor, actor.floor, to) !== undefined) continue;
        const away = Math.min(...enemies.map((e) => distance(e.pos, to)));
        if (away > gap && away <= reach && (best === null || away > best.gap)) best = { dir, gap: away };
      }
      if (best !== null) {
        const to = { x: actor.pos.x + best.dir.x, y: actor.pos.y + best.dir.y };
        return { request: { id: 'move', dir: best.dir }, detail: `backing away from ${nameOf(nearest)} (${why})`, goal: to };
      }
    }
    return { request: { id: 'wait' }, detail: `keeping its distance from ${nameOf(nearest)} (${why})` };
  },
  describe: () => 'hold my distance while my spell recovers',
});

/** The spell rule actions, in registration order. */
export const ROLE_SPELL_ACTIONS: readonly RuleActionDef[] = [ACT_HEX_FOE, ACT_BLAST_AREA, ACT_WARD_ALLY, ACT_ABSOLVE_ALLY, ACT_LAY_ZONE, ACT_KEEP_DISTANCE, ACT_HATCH];
