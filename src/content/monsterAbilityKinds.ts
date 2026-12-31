/**
 * The kinds of thing a monster's ability can be (ETH-042), told apart by its tags and effects so no
 * new ability tag is needed. The role rule actions (`act.cast_bolt`, `act.blast_area`,
 * `act.hex_foe`, `act.mend_ally`, `act.bolster_ally`, `act.ward_ally`, `act.absolve_ally`) and content validation both ask here, so each
 * ability belongs to exactly one of them.
 *
 * - bolt: `damage` + `ranged`, not `area`: a ranged blow.
 * - blast: `damage` + `area`: hurts everything around its target.
 * - hex: `debuff` or `control`, no damage: a status on a foe (slow, blind, a lost accuracy).
 * - heal: `heal`: mends an ally (`act.mend_ally`).
 * - ward: a `ward` effect: a shield on an ally.
 * - cleanse: a `removeStatus` on an ally (ETH-253): `act.absolve_ally`.
 * - spur: `buff` without a ward or a cleanse: a status on an ally.
 * - zone: a tile ability whose cloud acts on foes (`act.lay_zone`).
 * - hatch: a `hatch` effect (ETH-416): brings out another monster (`act.hatch`).
 */
import type { AbilityDef } from './abilities';

const reaches = (a: AbilityDef): boolean => typeof a.range === 'number';
const hasTag = (a: AbilityDef, tag: AbilityDef['abilityTags'][number]): boolean => a.abilityTags.includes(tag);

/** True when the ability puts a shield on someone. */
export const isWardAbility = (a: AbilityDef): boolean => a.effects.some((e) => e.effect.kind === 'ward');

/** True when the ability mends HP. */
export const isHealAbility = (a: AbilityDef): boolean => hasTag(a, 'heal');

/** A ranged blow at one foe. */
export const isBoltAbility = (a: AbilityDef): boolean => hasTag(a, 'damage') && hasTag(a, 'ranged') && !hasTag(a, 'area') && reaches(a);

/** Damage to a foe and the foes around it. */
export const isBlastAbility = (a: AbilityDef): boolean => hasTag(a, 'damage') && hasTag(a, 'area') && a.target === 'enemy' && reaches(a);

/** A status on a foe with no damage: slow, blind, an accuracy loss. */
export const isHexAbility = (a: AbilityDef): boolean =>
  (hasTag(a, 'debuff') || hasTag(a, 'control')) &&
  !hasTag(a, 'damage') &&
  !hasTag(a, 'area') &&
  a.target === 'enemy' &&
  reaches(a) &&
  a.effects.some((e) => e.effect.kind === 'applyStatus');

/** True when the ability strips harmful statuses from an ally (a cleanse, ETH-253). */
export const isCleanseAbility = (a: AbilityDef): boolean => a.target === 'ally' && a.effects.some((e) => e.effect.kind === 'removeStatus' && e.effect.which === 'harmful');

/** A status on an ally (not a ward or a cleanse). */
export const isSpurAbility = (a: AbilityDef): boolean => hasTag(a, 'buff') && !isWardAbility(a) && !isCleanseAbility(a);

/** True for an ability a caster uses against the party: a bolt, a blast or a hex. */
export const isOffenceAbility = (a: AbilityDef): boolean => isBoltAbility(a) || isBlastAbility(a) || isHexAbility(a);

/** A cloud laid on a tile: a ground zone that acts on foes (ETH-140). */
export const isZoneAbility = (a: AbilityDef): boolean =>
  a.target === 'tile' && a.effects.some((e) => e.effect.kind === 'createZone' && e.effect.affects === 'foes');

/** Brings another monster out beside its user (ETH-416). */
export const isHatchAbility = (a: AbilityDef): boolean => a.effects.some((e) => e.effect.kind === 'hatch');

/**
 * The rule actions that cast a support spell, and the ability kind each one casts. A monster whose role changes
 * keeps these rows of its old rules (`monsterRules`).
 */
export const SUPPORT_SPELL_ACTIONS: ReadonlyMap<string, (a: AbilityDef) => boolean> = new Map([
  ['act.mend_ally', isHealAbility],
  ['act.bolster_ally', isSpurAbility],
  ['act.ward_ally', isWardAbility],
  ['act.absolve_ally', isCleanseAbility],
  ['act.lay_zone', isZoneAbility],
  ['act.hatch', isHatchAbility],
]);
