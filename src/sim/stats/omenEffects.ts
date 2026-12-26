/**
 * What the town-tree Omens do, per rank (ETH-186, ETH-163). The Omen defs (`src/content/townOmens.ts`)
 * switch on one flag per rank (`omen.deep_surge.2`); this file turns the highest rank flag in the
 * run into numbers, and the text on the defs says the same thing in words. Keep them in step.
 *
 * Nothing here draws from an RNG or changes state. With no Omen on, every function returns
 * `undefined` or a no-op, so a run without Omens replays exactly as before. `floorRisk` also
 * carries the town's floor bonuses (`eliteBonus`, `lootMagic`), left out the same way when unset.
 */
import { configEliteBonus, configLootMagic, lootMagicBonus, OMEN_ARMED_WARBANDS, OMEN_CURSED_HOARDS, OMEN_DEEP_SURGE, OMEN_DRY_WELLS, OMEN_RAVENOUS, OMEN_SHORT_LEASH, OMEN_STALKERS_LEDGER, OMEN_TEEMING_DARK, OMEN_THRIVING_DARK, OMEN_UNQUIET_HALLS } from '../../content';
import type { FloorRisk } from '../gen/types';
import type { RunState } from '../state';
import { runModifiers } from './runModifiers';

/** The highest rank of Omen `id` switched on in the run (0 when it is off). */
export function omenRankOn(state: RunState, id: string): number {
  let best = 0;
  for (const m of runModifiers(state)) {
    for (const flag of m.flags ?? []) {
      if (!flag.startsWith(`${id}.`)) continue;
      const rank = Number(flag.slice(id.length + 1));
      if (Number.isInteger(rank) && rank > best) best = rank;
    }
  }
  return best;
}

/** What Stalker's Ledger does at a rank (index 0 is rank 1). */
export const STALKER_RANKS = [
  { shift: 1, oodBonus: 0.08, carry: 0.1, findDepth: 1 },
  { shift: 2, oodBonus: 0.2, carry: 0.1, findDepth: 1 },
  { shift: 2, oodBonus: 0.3, carry: 0.1, findDepth: 1 },
] as const;

/** What Deep Surge does at a rank. */
export const SURGE_RANKS = [
  { countMul: 1.25, templateBonus: 0.1, patrols: 1, carry: 0.3, findDepth: 1 },
  { countMul: 1.5, templateBonus: 0.2, patrols: 2, carry: 0.5, findDepth: 2 },
  { countMul: 2, templateBonus: 0.3, patrols: 3, carry: 0.7, findDepth: 3 },
] as const;

/** What Cursed Hoards does at a rank. */
export const HOARD_RANKS = [
  { curse: 0.35, lootCut: 1, consumableCurse: 0.15, enchant: 0, enchantCap: 0 },
  { curse: 0.4, lootCut: 2, consumableCurse: 0.2, enchant: 0, enchantCap: 0 },
  { curse: 0.5, lootCut: 3, consumableCurse: 0.25, enchant: 0, enchantCap: 0 },
] as const;

/** What Armed Warbands does at a rank. `armor` is on top of the Armed template's own +1; `damage` is added to its attacks. */
export const WARBAND_RANKS = [
  { chance: 0.2, armor: 0, damage: 1, enchant: 0 },
  { chance: 0.35, armor: 0, damage: 1, enchant: 0 },
  { chance: 0.55, armor: 0, damage: 1, enchant: 0 },
] as const;

/** What Teeming Dark does at a rank: multiplies room encounter budget and adds corridor patrols. */
export const TEEMING_RANKS = [
  { budgetMul: 1.25, extraPatrols: 1 },
  { budgetMul: 1.5, extraPatrols: 2 },
  { budgetMul: 1.75, extraPatrols: 3 },
] as const;

/** What Thriving Dark does at a rank: every monster heals `percent` of max HP (at least 1) each `every` game turns. */
export const THRIVING_RANKS = [
  { every: 6, percent: 4 },
  { every: 4, percent: 4 },
  { every: 3, percent: 4 },
] as const;

/** What Dry Wells does at a rank: the most fountains a floor may hold. */
export const DRY_WELLS_RANKS = [{ maxFountains: 1 }, { maxFountains: 0 }] as const;

/** What Ravenous does at a rank: the share of a meal's turns and healing that is left, and the most strength a meal's status may have. */
export const RAVENOUS_RANKS: readonly { readonly scale: number; readonly maxPotency?: number }[] = [{ scale: 0.5 }, { scale: 0.25, maxPotency: 1 }];

/** What Short Leash does at a rank: turns on a floor of the usual size before the first pack, and between packs. */
export const LEASH_RANKS = [
  { limit: 500, every: 100 },
  { limit: 400, every: 80 },
  { limit: 300, every: 60 },
] as const;

/** What Unquiet Halls does at a rank: groups that can arrive on a visit to a floor, and turns before each. */
export const UNQUIET_RANKS = [
  { groups: 1, every: 200 },
  { groups: 2, every: 150 },
  { groups: 3, every: 100 },
] as const;

/** The monsters this tough (`MonsterDef.threat`) can be armed by Armed Warbands. */
export const WARBAND_MIN_THREAT = 3;

/** The id of the template Armed Warbands puts on a monster (`monsterTemplates.ts`). */
export const ARMED_TEMPLATE_ID = 'template.armed';

function at<T>(table: readonly T[], rank: number): T | undefined {
  return rank >= 1 ? table[Math.min(rank, table.length) - 1] : undefined;
}

/** The run's Stalker's Ledger effect, or `undefined` when it is off. */
export function stalkerEffect(state: RunState): (typeof STALKER_RANKS)[number] | undefined {
  return at(STALKER_RANKS, omenRankOn(state, OMEN_STALKERS_LEDGER.id));
}

/** The run's Deep Surge effect, or `undefined` when it is off. */
export function surgeEffect(state: RunState): (typeof SURGE_RANKS)[number] | undefined {
  return at(SURGE_RANKS, omenRankOn(state, OMEN_DEEP_SURGE.id));
}

/** The run's Cursed Hoards effect, or `undefined` when it is off. */
export function hoardEffect(state: RunState): (typeof HOARD_RANKS)[number] | undefined {
  return at(HOARD_RANKS, omenRankOn(state, OMEN_CURSED_HOARDS.id));
}

/** The run's Armed Warbands effect and rank, or `undefined` when it is off. */
export function warbandEffect(state: RunState): { rank: number; effect: (typeof WARBAND_RANKS)[number] } | undefined {
  const rank = omenRankOn(state, OMEN_ARMED_WARBANDS.id);
  const effect = at(WARBAND_RANKS, rank);
  return effect === undefined ? undefined : { rank: Math.min(rank, WARBAND_RANKS.length), effect };
}

/** The run's Teeming Dark effect, or `undefined` when it is off. */
export function teemingEffect(state: RunState): (typeof TEEMING_RANKS)[number] | undefined {
  return at(TEEMING_RANKS, omenRankOn(state, OMEN_TEEMING_DARK.id));
}

/** The run's Thriving Dark effect, or `undefined` when it is off. */
export function thrivingEffect(state: RunState): (typeof THRIVING_RANKS)[number] | undefined {
  return at(THRIVING_RANKS, omenRankOn(state, OMEN_THRIVING_DARK.id));
}

/** The run's Dry Wells effect, or `undefined` when it is off. */
export function dryWellsEffect(state: RunState): (typeof DRY_WELLS_RANKS)[number] | undefined {
  return at(DRY_WELLS_RANKS, omenRankOn(state, OMEN_DRY_WELLS.id));
}

/** The run's Ravenous effect, or `undefined` when it is off. */
export function ravenousEffect(state: RunState): (typeof RAVENOUS_RANKS)[number] | undefined {
  return at(RAVENOUS_RANKS, omenRankOn(state, OMEN_RAVENOUS.id));
}

/** The run's Short Leash effect, or `undefined` when it is off. */
export function leashEffect(state: RunState): (typeof LEASH_RANKS)[number] | undefined {
  return at(LEASH_RANKS, omenRankOn(state, OMEN_SHORT_LEASH.id));
}

/** The run's Unquiet Halls effect, or `undefined` when it is off. */
export function unquietEffect(state: RunState): (typeof UNQUIET_RANKS)[number] | undefined {
  return at(UNQUIET_RANKS, omenRankOn(state, OMEN_UNQUIET_HALLS.id));
}

/**
 * What floor generation reads (`FloorDraft.risk`): the parts of the Omens that change how a floor
 * is built, plus the config's elite and loot bonuses, or `undefined` when none of them is on, so
 * generation takes the path it always did.
 */
export function floorRisk(state: RunState): FloorRisk | undefined {
  const stalker = stalkerEffect(state);
  const hoard = hoardEffect(state);
  const teeming = teemingEffect(state);
  const elite = configEliteBonus(state.config.eliteBonus);
  const ranks = configLootMagic(state.config.lootMagic);
  if (stalker === undefined && hoard === undefined && teeming === undefined && elite <= 0 && ranks <= 0) return undefined;
  const magic = lootMagicBonus(ranks);
  return {
    ...(elite > 0 ? { eliteBonus: elite } : {}),
    ...(stalker === undefined ? {} : { templateShift: stalker.shift, oodBonus: stalker.oodBonus }),
    ...(hoard === undefined
      ? {}
      : { curseBonus: hoard.curse, lootCut: hoard.lootCut, consumableCurseBonus: hoard.consumableCurse, enchantBonus: hoard.enchant, enchantCapBonus: hoard.enchantCap }),
    // After the Omens, so the enchant bonus adds to Cursed Hoards' instead of being replaced by it.
    ...(ranks <= 0 ? {} : { enchantBonus: (hoard?.enchant ?? 0) + magic.enchant, affixBonus: magic.affix, specialBonus: magic.special }),
    ...(teeming === undefined ? {} : { budgetMul: teeming.budgetMul, extraPatrols: teeming.extraPatrols }),
  };
}
