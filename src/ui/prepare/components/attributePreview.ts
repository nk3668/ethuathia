/**
 * Text and stat chips for the Prepare screen's party rows (ETH-077, ETH-384). The starting stats
 * themselves come from the sim through meta's `previewParty` (ETH-397); nothing is computed here.
 */
import { attributeDefId, ATTRIBUTES, ATTRIBUTE_IDS } from '../../../content';
import type { ClassDef, RaceDef } from '../../../content';
import type { HeroPreview, PreviewStat, StatRange } from '../../../meta';
import { attributeLine } from '../../codex/attributeText';

/** Class `<option>` label: `Vanguard · Mastery 3 (BRN 11 · FIN 9 · WIT 4 · GRT 13)`. */
export function classOptionLabel(cls: ClassDef, masteryLevel?: number): string {
  const mastery = masteryLevel === undefined ? '' : ` · Mastery ${masteryLevel}`;
  return `${cls.name}${mastery} (${attributeLine(cls.attributes)})`;
}

/** Race `<option>` label: `Human (BRN +1 · FIN +1 · WIT +1 · GRT +1)`, or just the name if all modifiers are 0. */
export function raceOptionLabel(race: RaceDef): string {
  const changes = ATTRIBUTE_IDS.some((id) => (race.attributes[id] ?? 0) !== 0);
  return changes ? `${race.name} (${attributeLine(race.attributes, true)})` : race.name;
}

export interface SlotStatChip {
  readonly abbr: string;
  readonly value: string;
  readonly hint: string;
  readonly tone?: 'hp' | 'mp';
}

/** "12", or "12–14" where the recruit's random class or race decides. */
export function rangeText({ min, max }: StatRange): string {
  return min === max ? String(min) : `${min}–${max}`;
}

const STARTS_WITH = 'Counts race, gear, Town upgrades, talents and Omens, as the run starts.';

/** One chip per attribute, then HP and MP. */
export function statChips(stats: NonNullable<HeroPreview['stats']>): SlotStatChip[] {
  const chip = (id: PreviewStat, abbr: string, hint: string, tone?: 'hp' | 'mp'): SlotStatChip => ({
    abbr,
    value: rangeText(stats[id]),
    hint: `${hint} ${STARTS_WITH}`,
    ...(tone === undefined ? {} : { tone }),
  });
  return [
    ...ATTRIBUTE_IDS.map((id) => {
      const def = ATTRIBUTES.get(attributeDefId(id));
      return chip(id, def.abbr, `${def.name}: ${def.description}`);
    }),
    chip('hp', 'HP', 'Max Health: how much damage this adventurer can take before falling.', 'hp'),
    chip('mp', 'MP', 'Max Mana: spent to cast active class abilities.', 'mp'),
  ];
}
