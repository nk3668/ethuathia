/**
 * Codex view of affixes (ETH-045): the prefixes and suffixes that make a piece of gear magic, with
 * what each does per point, which gear carries it and the roll range at each depth.
 */
import { AFFIXES } from '../../../content';
import type { AffixDef } from '../../../content';
import { bundleEffectText, targetLabel } from '../bundleText';
import type { CodexField } from '../types';
import { defineCodexRenderer } from '../types';

function tiersText(def: AffixDef): string {
  return def.tiers
    .map((t) => `floor ${t.minDepth}+: ${t.min === t.max ? t.min : `${t.min} to ${t.max}`}`)
    .join('; ');
}

export default defineCodexRenderer({
  registry: AFFIXES,
  label: 'Affixes',
  order: 43,
  hint: 'Identify or equip magic gear found in the dungeon.',
  group: (def) => (def.slot === 'prefix' ? 'Prefixes' : 'Suffixes'),
  fields: (def): readonly CodexField[] => {
    const effect = bundleEffectText(def.bundle);
    return [
      {
        label: 'Applies to',
        value: def.appliesTo.map(targetLabel).join(', '),
        hint: 'Gear categories or types that can carry this affix.',
        key: true,
      },
      {
        label: 'Per point',
        value: effect.length > 0 ? effect.join('; ') : 'None',
        hint: 'Stats or triggers added for each point of the roll.',
        key: true,
      },
      {
        label: 'Roll',
        value: tiersText(def),
        hint: 'The points loot can roll, by the depth of the floor the item was found on.',
      },
      {
        label: 'Value / point',
        value: `+${def.valuePerPoint}`,
        hint: 'Added to the item’s worth for each point, once it is identified.',
      },
      {
        label: 'Name',
        value: def.slot === 'prefix' ? `${def.word} (before the item’s name)` : `${def.word} (after the item’s name)`,
        hint: 'A magic item may carry one prefix and one suffix, and shows them once identified.',
      },
    ];
  },
});
