/**
 * Attribute and derived HP/MP previews for the Prepare screen's party slots (ETH-077, ETH-384).
 */
import { attributeDefId, ATTRIBUTES, ATTRIBUTE_IDS, RACE_TRAIT_INFO } from '../../../content';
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

/** Class `<option>` label: `Vanguard · Mastery 3 (BRN 11 · FIN 9 · WIT 4 · GRT 13)`. */
export function classOptionLabel(cls: ClassDef, masteryLevel?: number): string {
  const mastery = masteryLevel === undefined ? '' : ` · Mastery ${masteryLevel}`;
  return `${cls.name}${mastery} (${attributeLine(cls.attributes)})`;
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

export interface SlotStatChip {
  readonly abbr: string;
  readonly value: string;
  readonly hint: string;
  readonly tone?: 'hp' | 'mp';
}

export interface SlotPreviewParts {
  readonly stats: readonly SlotStatChip[];
  readonly kit: string | null;
  readonly supplies: string | null;
  readonly traits: readonly string[];
  readonly qualifier: string | null;
  readonly resolved: boolean;
}

function statChipsFor(attrs: Attributes, withVitals: boolean, signed: boolean): SlotStatChip[] {
  const attrChips: SlotStatChip[] = [];
  for (const id of ATTRIBUTE_IDS) {
    const n = attrs[id];
    if (signed && n === 0) continue;
    const def = ATTRIBUTES.get(attributeDefId(id));
    attrChips.push({
      abbr: def.abbr,
      value: signed && n > 0 ? `+${n}` : String(n),
      hint: `${def.name}: ${def.description}`,
    });
  }
  if (!withVitals) return attrChips;
  return [
    ...attrChips,
    {
      abbr: 'HP',
      value: String(deriveStat('hp', attrs)),
      hint: 'Max Health: how much damage this adventurer can take before falling.',
      tone: 'hp',
    },
    {
      abbr: 'MP',
      value: String(deriveStat('mp', attrs)),
      hint: 'Max Mana: spent to cast active class abilities.',
      tone: 'mp',
    },
  ];
}

function raceTraitsList(race: RaceDef | undefined): string[] {
  if (race?.traits === undefined || race.traits.length === 0) return [];
  return race.traits.map((t) => RACE_TRAIT_INFO[t].shortLabel);
}

function raceTraitsText(race: RaceDef | undefined): string {
  const list = raceTraitsList(race);
  return list.length === 0 ? '' : ` · ${list.join(' · ')}`;
}

/**
 * Structured preview parts for rendering hero card stat chips and separate kit/trait lines
 * on the Embark tab (ETH-384).
 */
export function slotPreviewParts(cls: ClassDef | undefined, race: RaceDef | undefined, kitText?: string): SlotPreviewParts {
  const traits = raceTraitsList(race);
  if (cls && race) {
    const kit = kitText ?? (cls.kit === undefined ? '' : kitLine(cls.kit));
    const supplies = cls.supplies === undefined ? '' : kitLine(cls.supplies);
    return {
      stats: statChipsFor(combineAttributes(cls, race), true, false),
      kit: kit === '' ? null : kit,
      supplies: supplies === '' ? null : supplies,
      traits,
      qualifier: null,
      resolved: true,
    };
  }
  if (cls) {
    const kit = kitText ?? (cls.kit === undefined ? '' : kitLine(cls.kit));
    const supplies = cls.supplies === undefined ? '' : kitLine(cls.supplies);
    return {
      stats: statChipsFor(cls.attributes, true, false),
      kit: kit === '' ? null : kit,
      supplies: supplies === '' ? null : supplies,
      traits: [],
      qualifier: '(before race)',
      resolved: true,
    };
  }
  if (race) {
    const fullAttrs = Object.fromEntries(ATTRIBUTE_IDS.map((id) => [id, race.attributes[id] ?? 0])) as Attributes;
    return {
      stats: statChipsFor(fullAttrs, false, true),
      kit: null,
      supplies: null,
      traits,
      qualifier: '(before class)',
      resolved: true,
    };
  }
  return { stats: [], kit: null, supplies: null, traits: [], qualifier: null, resolved: false };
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
