/**
 * The item a `loot` outcome gives (ETH-304): rolled when the floor is built and kept in the encounter
 * part's secret `data`, so a reload never changes it. The builder that places the encounter calls
 * `lootData`; the handler in `encounterOutcomes.ts` hands it over once. Its invariant covers parts on
 * a floor and parts still stored in a section.
 */
import { ENCOUNTERS, ITEMS, lootOutcomes } from '../../content';
import type { EncounterDef } from '../../content';
import type { Rng } from '../../core';
import { rollTierGear } from '../combat/eliteLoot';
import type { EliteLootSite } from '../combat/eliteLoot';
import { registerInvariant } from '../invariants';
import type { ItemInstance } from '../items/instance';
import { propertyProblems } from '../items/properties';
import type { RunState } from '../state';
import { choicesOf } from './encounters';
import type { EncounterPart } from './encounters';

/** The first loot tier any choice of `def` rolls, or `undefined` if none has a loot outcome. */
function lootTierOf(def: EncounterDef): number | undefined {
  return choicesOf(def).flatMap((c) => lootOutcomes(c.outcome))[0]?.tier;
}

/** The `data` for a new part of `def` built at `site`: its rolled item, or `undefined` if `def` gives none. */
export function lootData(def: EncounterDef, rng: Rng, site: EliteLootSite): { loot: ItemInstance } | undefined {
  const tier = lootTierOf(def);
  if (tier === undefined) return undefined;
  const loot = rollTierGear(tier, rng, site);
  if (loot === undefined) throw new Error(`Encounter "${def.id}" has no gear to roll at depth ${site.depth}`);
  return { loot };
}

/** The item `part` still holds. */
export function storedLoot(part: EncounterPart): ItemInstance | undefined {
  return part.data?.loot as ItemInstance | undefined;
}

/** Why a part that should hold an item doesn't hold a good one, as problem lines. */
export function storedLootProblems(part: EncounterPart): string[] {
  if (!ENCOUNTERS.has(part.encounter) || lootTierOf(ENCOUNTERS.get(part.encounter)) === undefined) return [];
  const item = storedLoot(part);
  if (part.usesLeft === 0) return item === undefined ? [] : ['is used up but still holds an item'];
  if (item === undefined) return ['holds no item'];
  if (!ITEMS.has(item.def)) return [`holds unknown item "${item.def}"`];
  const problems = propertyProblems(item).map((p) => `holds a bad item: ${p}`);
  const { category } = ITEMS.get(item.def);
  if (category !== 'weapon' && category !== 'armor') problems.push(`holds "${item.def}", not a weapon or armor`);
  if (item.qty !== 1) problems.push(`holds ${String(item.qty)} of "${item.def}"`);
  if (item.blessing === 'cursed') problems.push(`holds a cursed "${item.def}"`);
  if (item.identified !== false) problems.push(`holds "${item.def}" already identified`);
  return problems;
}

registerInvariant('floors.encounterLoot', (state: RunState) => {
  const parts = [
    ...Object.values(state.entities).map((e) => ({ label: `encounter ${e.id}`, part: e.feature })),
    ...Object.values(state.floors).flatMap((f) => (f.section?.stored?.features ?? []).map((s) => ({ label: `stored encounter on "${f.id}"`, part: s.feature }))),
  ];
  return parts.flatMap(({ label, part }) => (part?.kind === 'encounter' ? storedLootProblems(part).map((p) => `${label} ${p}`) : []));
});
