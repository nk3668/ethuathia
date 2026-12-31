/**
 * Attributes in words (ETH-033), for the Codex renderers and the party card: what each one
 * raises, read from the sim's formula table so the text never drifts from the numbers.
 */
import { ATTRIBUTE_IDS, attributeDef, expectedGrowth, GEAR_FAMILIES, GEAR_FAMILY_INFO, ITEMS, RACE_TRAIT_INFO } from '../../content';
import type { AttributeGrowth, AttributeId, GearFamily, RaceTrait } from '../../content';
import type { AttributeFormula } from '../../sim';
import { attributeForPoints, formulasFor, KILL_SHARE_RADIUS, STAT_INFO, XP_PER_DEPTH, XP_PER_THREAT } from '../../sim';
/** For a floored fractional row, how it rounds in combat: " (rounded in combat: 1 at 18, 2 at 26)". */
function stepText(f: AttributeFormula): string {
  if (f.min !== 0 || Number.isInteger(f.perPoint)) return '';
  return ` (rounded in combat: 1 at ${attributeForPoints(f, 1)}, 2 at ${attributeForPoints(f, 2)})`;
}

/** "Max HP +1 per point; Damage +0.5 per point above 10", for the core stats (`skills` false) or the skills. */
function formulaText(attribute: AttributeId, skills: boolean): string {
  return formulasFor(attribute)
    .filter((f) => (STAT_INFO[f.stat].percent === true) === skills)
    .map((f) => `${STAT_INFO[f.stat].label} +${f.perPoint}${skills ? '%' : ''} per point${f.from > 0 ? ` above ${f.from}` : ''}${stepText(f)}`)
    .join('; ');
}

/** Every stat an attribute raises, core stats then skills: "Max HP +1 per point; …; Status resistance +2% per point". */
export function attributeEffectText(attribute: AttributeId): string {
  return [formulaText(attribute, false), formulaText(attribute, true)].filter((t) => t !== '').join('; ');
}

/** The attribute's second job (ETH-081), the skill chances it raises: "Identify +3% per point; Trap spotting +3% per point". */
export function attributeSkillText(attribute: AttributeId): string {
  return formulaText(attribute, true);
}

/**
 * What each skill an attribute raises does, for the Codex: "Identify (base 0%): Chance to work
 * out …". Read from `STAT_INFO`, so it never drifts from the numbers.
 */
export function attributeSkillDetails(attribute: AttributeId): string {
  const stats = [...new Set(formulasFor(attribute).map((f) => f.stat))].filter((s) => STAT_INFO[s].percent === true);
  return stats.map((s) => `${STAT_INFO[s].label} (base ${STAT_INFO[s].base}%, at most ${STAT_INFO[s].max ?? 100}%): ${STAT_INFO[s].description}`).join(' ');
}

/** An attribute's tooltip: its description, then what it raises. */
export function attributeHint(attribute: AttributeId): string {
  return `${attributeDef(attribute).description} ${attributeEffectText(attribute)}.`;
}

/**
 * A class's level-up rolls, compact (ETH-110): "BRN 0–2 · FIN 0–1 · WIT 1 (25%) · GRT 1–2".
 * Attributes that never grow are left out.
 */
export function growthLine(growth: AttributeGrowth): string {
  const parts = ATTRIBUTE_IDS.flatMap((a) => {
    const roll = growth[a];
    if (roll === undefined || expectedGrowth(roll) === 0) return [];
    const range = roll.min === roll.max ? `${roll.min}` : `${roll.min}–${roll.max}`;
    const chance = roll.chance === undefined || roll.chance === 1 ? '' : ` (${Math.round(roll.chance * 100)}%)`;
    return [`${attributeDef(a).abbr} ${range}${chance}`];
  });
  return parts.length > 0 ? parts.join(' · ') : 'None';
}

/** Where XP comes from and how levels grow, in one paragraph for tooltips (ETH-034, ETH-110). */
export function xpSourcesText(): string {
  return (
    `XP comes from kills (${XP_PER_THREAT} per point of the foe's threat, shared by every party member within ` +
    `${KILL_SHARE_RADIUS} tiles of the fight, with a bonus for fighting together) and from each new depth ` +
    `(${XP_PER_DEPTH} per floor of depth, to every living member). Levels have no cap; each one rolls the class's growth.`
  );
}

/** Compact attribute values, "BRN 11 · FIN 9 · WIT 4 · GRT 13"; `signed` writes "+1", for adjustments. */
export function attributeLine(values: Readonly<Partial<Record<AttributeId, number>>>, signed = false): string {
  const parts = ATTRIBUTE_IDS.filter((a) => !signed || (values[a] ?? 0) !== 0).map((a) => {
    const v = values[a] ?? 0;
    return `${attributeDef(a).abbr} ${signed && v > 0 ? '+' : ''}${signed && v < 0 ? '−' : ''}${signed ? Math.abs(v) : v}`;
  });
  return parts.length > 0 ? parts.join(' · ') : 'None';
}

/** What a class's starting kit is, for its Codex entry's tooltip (ETH-176). */
export const KIT_HINT =
  'Gear every adventurer of the class wears from the first turn of each run, identified. It can be dropped or swapped for ' +
  'an upgrade like any other gear, but it is issued, not found, so it is never sold for Trophies.';

/** What a class's supplies are, for its Codex entry's tooltip (ETH-195). */
export const SUPPLIES_HINT =
  'Consumables every adventurer of the class carries from the start, one of each. They are known on sight and never sold, ' +
  'and are used up when thrown or used.';

/** A class kit as a list: "Oak cudgel, Round shield". Unknown ids show as their id. */
export function kitLine(kit: readonly string[]): string {
  return kit.map((id) => (ITEMS.has(id) ? ITEMS.get(id).name : id)).join(', ');
}

/** A number as a signed contribution: "+6", "−1", "+0.5". */
export function signed(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return `${rounded < 0 ? '−' : '+'}${Math.abs(rounded)}`;
}

/** What the training ladder means, for the tooltips of the class and race Codex fields (ETH-035). */
export const TRAINING_HINT =
  'Gear of a family a class is not trained with gives half of each bonus (flat ones rounded down; drawbacks stay in full). ' +
  'A race can make a family harder (poor) or easier (gifted) by one step: Gifted gives full bonuses and +1 Accuracy (weapons) or +1 Evasion (armor), ' +
  'Trained full bonuses, Untrained half, Unfit none.';

/** "Blades, Blunt weapons, Shields": gear families as a list. */
export function familyList(families: readonly GearFamily[]): string {
  return families.map((f) => GEAR_FAMILY_INFO[f].label).join(', ');
}

/** "Gifted: Heavy armor. Poor: Bows.", or "None" for a race with no aptitudes. */
export function aptitudeLine(aptitudes: Readonly<Partial<Record<GearFamily, 1 | -1>>> | undefined): string {
  const list = (want: number) => GEAR_FAMILIES.filter((f) => aptitudes?.[f] === want).map((f) => GEAR_FAMILY_INFO[f].label);
  const gifted = list(1);
  const poor = list(-1);
  const parts = [...(gifted.length > 0 ? [`Gifted: ${gifted.join(', ')}.`] : []), ...(poor.length > 0 ? [`Poor: ${poor.join(', ')}.`] : [])];
  return parts.length === 0 ? 'None' : parts.join(' ');
}

/** Tooltip hint for race traits when a race has none (ETH-179). */
export const TRAITS_HINT = 'Rule-changing traits carried by this race, beyond attributes, speed and gear aptitudes.';

/** "Refuses healing potions · Consumes the fallen", or "None". */
export function traitLine(traits: readonly RaceTrait[] | undefined): string {
  if (traits === undefined || traits.length === 0) return 'None';
  return traits.map((t) => RACE_TRAIT_INFO[t].name).join(' · ');
}

/** Each trait's name and rule text joined for a tooltip (ETH-179). */
export function traitDetails(traits: readonly RaceTrait[] | undefined): string {
  if (traits === undefined || traits.length === 0) return TRAITS_HINT;
  return traits.map((t) => `${RACE_TRAIT_INFO[t].name}: ${RACE_TRAIT_INFO[t].description}`).join(' ');
}
