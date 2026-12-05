/**
 * Attribute and derived HP/MP previews for the Prepare screen's party slots (ETH-077).
 */
import { ATTRIBUTE_IDS, RACE_TRAIT_INFO } from '../../../content';
import type { Attributes, ClassDef, RaceDef } from '../../../content';
import { ATTRIBUTE_FORMULAS, combatValue, formulaValue, STAT_INFO } from '../../../sim';
import type { StatId } from '../../../sim';
import { attributeLine, kitLine } from '../../codex/attributeText';

function deriveStat(stat: StatId, attrs: Attributes): number {
  let add = STAT_INFO[stat].base;
  for (const f of ATTRIBUTE_FORMULAS) {
    if (f.stat === stat) add += formulaValue(f, attrs[f.attribute]);
  }
  // The same rounding the sim ends every stat with (ETH-181), so the preview can't drift from it.
  return combatValue(stat, add);
}

function combineAttributes(cls: ClassDef, race: RaceDef): Attributes {
  return Object.fromEntries(
    ATTRIBUTE_IDS.map((id) => [id, cls.attributes[id] + (race.attributes[id] ?? 0)]),
  ) as Attributes;
}

function raceModifiersText(race: RaceDef): string {
  return ATTRIBUTE_IDS.some((id) => (race.attributes[id] ?? 0) !== 0) ? attributeLine(race.attributes, true) : '';
}

function formatDerivedLine(attrs: Attributes, cls?: ClassDef, kitText?: string): string {
  const itemsText = kitText ?? (cls?.kit === undefined ? '' : kitLine(cls.kit));
  const kit = itemsText === '' ? '' : ` · Kit: ${itemsText}`;
  const supplies = cls?.supplies === undefined ? '' : ` · Supplies: ${kitLine(cls.supplies)}`;
  return `${attributeLine(attrs)} · HP ${deriveStat('hp', attrs)} · MP ${deriveStat('mp', attrs)}${kit}${supplies}`;
}

/** Class `<option>` label: `Vanguard (BRN 11 · FIN 9 · WIT 4 · GRT 13)`. */
export function classOptionLabel(cls: ClassDef): string {
  return `${cls.name} (${attributeLine(cls.attributes)})`;
}

/** Race `<option>` label: `Human (BRN +1 · FIN +1 · WIT +1 · GRT +1)`, or just the name if all modifiers are 0. */
export function raceOptionLabel(race: RaceDef): string {
  const mod = raceModifiersText(race);
  return mod ? `${race.name} (${mod})` : race.name;
}

export interface SlotPreview {
  readonly text: string;
  readonly resolved: boolean;
}

function raceTraitsText(race: RaceDef | undefined): string {
  if (race?.traits === undefined || race.traits.length === 0) return '';
  return ` · ${race.traits.map((t) => RACE_TRAIT_INFO[t].shortLabel).join(' · ')}`;
}

/**
 * Preview line for an unlocked party slot from the selected class and/or race.
 * Shows base class + race attributes and derived HP/MP without town upgrades.
 */
export function slotAttributePreview(cls: ClassDef | undefined, race: RaceDef | undefined, kitText?: string): SlotPreview {
  const traits = raceTraitsText(race);
  if (cls && race) {
    return { text: `${formatDerivedLine(combineAttributes(cls, race), cls, kitText)}${traits}`, resolved: true };
  }
  if (cls) {
    return { text: `${formatDerivedLine(cls.attributes, cls, kitText)} (before race)`, resolved: true };
  }
  if (race) {
    const mod = raceModifiersText(race);
    return { text: `${mod || 'No attribute modifiers'}${traits} (before class)`, resolved: true };
  }
  return { text: 'Attributes rolled on descent', resolved: false };
}
