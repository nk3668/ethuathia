/**
 * Codex view of named artifacts (ETH-045): the base item, the fixed properties and where one can
 * be found. Only one of each exists per run.
 */
import { AFFIXES, ARTIFACTS, DUNGEONS, ENCHANTMENTS, isWeaponOrArmor, ITEMS } from '../../../content';
import type { ArtifactDef } from '../../../content';
import { bargainFields, bundleEffectText } from '../bundleText';
import type { CodexField } from '../types';
import { defineCodexRenderer } from '../types';

function depthText(def: ArtifactDef): string {
  return def.maxDepth === undefined ? `floor ${def.minDepth} or deeper` : `floors ${def.minDepth} to ${def.maxDepth}`;
}

/**
 * Where an artifact is found. An exclusive (ETH-294) names its dungeon and the floor it first drops on, and the window's end
 * only when it lies above the dungeon's shallowest possible bottom floor (so it cannot show how deep the dungeon is), never the total depth.
 */
function foundText(def: ArtifactDef): string {
  // The Treasure Vault's chest (ETH-304), in words that don't name a section the player may not have seen.
  const chest = def.curseBargain === undefined && ITEMS.has(def.base) && isWeaponOrArmor(ITEMS.get(def.base));
  if (def.dungeon === undefined) {
    // Weight 0 is a rare unique's own drop: no cache, other monster or chest gives it.
    if (def.weight === 0) return `${depthText(def)}, carried by one rare foe only`;
    return `${depthText(def)}, in a guarded cache, on an elite or stratum mini-boss${chest ? ', or in the chest of a guarded strongroom' : ''}`;
  }
  const home = DUNGEONS.has(def.dungeon) ? DUNGEONS.get(def.dungeon) : undefined;
  const dungeon = home?.name ?? def.dungeon;
  // A closed window is shown when it ends above the dungeon's shallowest possible bottom, so it says nothing about the hidden depth.
  const closed = def.maxDepth !== undefined && home !== undefined && def.maxDepth < home.depth.min;
  return `${dungeon}, from ${chest ? 'stratum mini-bosses, elites and guarded strongroom chests' : 'stratum mini-bosses and elites'} on ${closed ? `floors ${def.minDepth} to ${def.maxDepth}` : `floor ${def.minDepth} or deeper`}`;
}

function foundHint(def: ArtifactDef, chest: boolean): string {
  if (def.dungeon !== undefined) {
    return (
      `Exclusive to one dungeon: at most one exists per run, and it never drops in any other dungeon. ` +
      `Rolled separately from ordinary loot for eligible elites and stratum mini-bosses${chest ? ', plus guarded strongroom chests' : ''}; ` +
      'it replaces that gear slot (or any shared artifact) and can appear even if an elite misses its ordinary carry roll. ' +
      'Never drops from contract foes, return-trip surges, respawn waves, or reinforcing groups.'
    );
  }
  if (def.weight === 0) {
    return 'At most one exists per run, and not every run has one. Never in a cache, chest, or ordinary drop.';
  }
  return (
    `At most one of each exists per run, and not every run has one. Enemy drops come only from tier 2+ elites, contract foes, and stratum mini-bosses${chest ? ', plus guarded strongroom chests' : ''} — ` +
    `never tier 1 elites, return-trip surges, respawn waves, or reinforcing groups. On eligible carriers${chest ? ' and chests' : ''}, a separate dungeon-exclusive roll can replace it.`
  );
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
  hint: 'Identify a named artifact.',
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
      ...(def.curseBargain === undefined ? [{
        label: 'Its own effect',
        value: effect.length > 0 ? effect.join('; ') : 'None',
        hint: 'What the artifact adds, on top of its base item.',
        key: true,
      }] : bargainFields(def.bundle, def.curseBargain.cleansed)),
      ...(def.legendary === undefined
        ? []
        : [{ label: 'Unique effect', value: def.legendary.text, hint: 'What no other item does. It works while the item is worn.', key: true } satisfies CodexField]),
      ...(fixed === '' ? [] : [{ label: 'Also carries', value: fixed, hint: 'Fixed enchantments and affixes it always has.' } satisfies CodexField]),
      {
        label: 'Found',
        value: foundText(def),
        hint: foundHint(def, def.curseBargain === undefined && ITEMS.has(def.base) && isWeaponOrArmor(ITEMS.get(def.base))),
      },
      { label: 'Worth', value: `+${def.value}`, hint: 'Added to the base item’s worth once it is identified.' },
    ];
  },
});
