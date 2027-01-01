/**
 * Codex view of enchantments (ETH-044): base numeric `+N`/`-N` enhancements and special
 * named/effect enchantments, with their target gear, per-rank effects, and state explanations.
 */
import { ENCHANTMENTS, ITEM_STATE_INFO } from '../../../content';
import type { EnchantmentDef } from '../../../content';
import type { CodexField } from '../types';
import { defineCodexRenderer } from '../types';
import { bargainFields, bundleEffectText, targetLabel } from '../bundleText';

function rankText(def: EnchantmentDef): string {
  const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  return def.kind === 'base' ? `${fmt(def.minLevel)} to ${fmt(def.maxLevel)}` : `${def.minLevel} to ${def.maxLevel}`;
}

export default defineCodexRenderer({
  registry: ENCHANTMENTS,
  label: 'Enchantments',
  order: 42,
  hint: 'Identify or equip enchanted gear in the dungeon.',
  group: (def) => (def.kind === 'base' ? 'Enhancements (+N / −N)' : 'Special enchantments'),
  fields: (def): readonly CodexField[] => {
    const effectParts = bundleEffectText(def.bundle);
    const targets = {
      label: 'Applies to',
      value: def.appliesTo.map(targetLabel).join(', '),
      hint: 'Gear categories or types that can carry this enchantment.',
      key: true,
    };
    if (def.curseBargain !== undefined) {
      return [
        targets,
        ...bargainFields(def.bundle, def.curseBargain.cleansed),
        { label: 'Found', value: `From floor ${def.minDepth} in either dungeon`,
          hint: 'Can appear on cursed gear lying on the floor.' },
      ];
    }
    return [
      targets,
      {
        label: 'Per rank',
        value: effectParts.length > 0 ? effectParts.join('; ') : 'None',
        hint: 'Stats or triggers added for each rank of this enchantment.',
        key: true,
      },
      {
        label: 'Ranks',
        value: rankText(def),
        hint: 'The lowest and highest rank loot can roll.',
      },
      {
        label: 'Value / rank',
        value: `+${def.valuePerLevel}`,
        hint: 'Added to the item’s worth for each rank.',
      },
      {
        label: 'Beatitude',
        value: 'Blessed / Cursed',
        hint: `${ITEM_STATE_INFO.blessed} ${ITEM_STATE_INFO.cursed}`,
      },
    ];
  },
});
