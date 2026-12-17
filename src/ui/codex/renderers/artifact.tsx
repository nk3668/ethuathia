/**
 * Codex view of named artifacts (ETH-045): the base item, the fixed properties and where one can
 * lie. Only one of each exists per run, in a guarded cache.
 */
import { AFFIXES, ARTIFACTS, DUNGEONS, ENCHANTMENTS, ITEMS } from '../../../content';
import type { ArtifactDef } from '../../../content';
import { bundleEffectText } from '../bundleText';
import type { CodexField } from '../types';
import { defineCodexRenderer } from '../types';

function depthText(def: ArtifactDef): string {
  return def.maxDepth === undefined ? `floor ${def.minDepth} or deeper` : `floors ${def.minDepth} to ${def.maxDepth}`;
}

/**
 * Where an artifact is found. An exclusive (ETH-294) names its dungeon and the floor it first drops on, never the
 * def's `maxDepth` (that could show how deep the dungeon is) and never the dungeon's total depth.
 */
function foundText(def: ArtifactDef): string {
  if (def.dungeon === undefined) return `${depthText(def)}, in a guarded cache`;
  const dungeon = DUNGEONS.has(def.dungeon) ? DUNGEONS.get(def.dungeon).name : def.dungeon;
  return `${dungeon}, from stratum mini-bosses and elites on floor ${def.minDepth} or deeper`;
}

function fixedText(def: ArtifactDef): string {
  const parts = [
    ...(def.enchant === undefined ? [] : [`+${def.enchant} enchantment`]),
    ...(def.affixes ?? []).map((a) => `${AFFIXES.has(a.id) ? AFFIXES.get(a.id).name : a.id} ${a.roll}`),
    ...(def.enchantments ?? []).map((e) => `${ENCHANTMENTS.has(e.id) ? ENCHANTMENTS.get(e.id).name : e.id} ${e.level}`),
  ];
  return parts.join(', ');
}

export default defineCodexRenderer({
  registry: ARTIFACTS,
  label: 'Artifacts',
  order: 44,
  hint: 'Identify a named artifact from a guarded cache.',
  glyph: (def) => (ITEMS.has(def.base) ? ITEMS.get(def.base).glyph : undefined),
  fields: (def): readonly CodexField[] => {
    const effect = bundleEffectText(def.bundle);
    const fixed = fixedText(def);
    return [
      {
        label: 'Made on',
        value: ITEMS.has(def.base) ? ITEMS.get(def.base).name : def.base,
        hint: 'The ordinary item an artifact looks like until it is identified.',
        key: true,
      },
      {
        label: 'Its own effect',
        value: effect.length > 0 ? effect.join('; ') : 'None',
        hint: 'What the artifact adds, on top of its base item.',
        key: true,
      },
      ...(fixed === '' ? [] : [{ label: 'Also carries', value: fixed, hint: 'Fixed enchantments and affixes it always has.' } satisfies CodexField]),
      {
        label: 'Found',
        value: foundText(def),
        hint: def.dungeon === undefined ? 'At most one of each artifact exists per run, and not every run has one.' : 'Exclusive to one dungeon: at most one exists per run, and it never drops in any other dungeon.',
      },
      { label: 'Worth', value: `+${def.value}`, hint: 'Added to the base item’s worth once it is identified.' },
    ];
  },
});
