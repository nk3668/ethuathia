/**
 * Elites (ETH-052): a monster carrying at least one template (ETH-117) other than an Omen's is an
 * elite, and its tier is the loot tier its traits earn. Pure reads; nothing here draws an RNG.
 */
import { eliteTierOfTemplates, MONSTERS } from '../../content';
import type { Entity } from '../state';
import { defineChronicleKind } from '../run/chronicle';
import { overlayOf } from './overlay';

/** An elite's tier (0 for a monster that is not one): the highest `lootTier` of its non-Omen templates, or the overlay's own (a mini-boss is 3). */
export function eliteTier(entity: Entity): number {
  const overlay = overlayOf(entity);
  return Math.max(eliteTierOfTemplates(overlay?.templates), overlay?.lootTier ?? 0);
}

/** Highlight and chronicle ids for meeting and slaying elites and mini-bosses. */
export const HIGHLIGHT_ELITE_SIGHTED_ID = 'eliteSighted';
export const HIGHLIGHT_ELITE_SLAIN_ID = 'eliteSlain';
export const HIGHLIGHT_BOSS_SLAIN_ID = 'bossSlain';

/** Run chronicle moments (ETH-052): an elite is spotted, an elite falls, a stratum's mini-boss falls. */
export const CHRONICLE_ELITE_SIGHTED = defineChronicleKind({ id: HIGHLIGHT_ELITE_SIGHTED_ID, priority: 30 });
export const CHRONICLE_ELITE_SLAIN = defineChronicleKind({ id: HIGHLIGHT_ELITE_SLAIN_ID, priority: 32 });
export const CHRONICLE_BOSS_SLAIN = defineChronicleKind({ id: HIGHLIGHT_BOSS_SLAIN_ID, priority: 45 });

/** True for a mini-boss (a unique that is not a rare one such as Ethan). */
export function isMiniBossDef(defId: string): boolean {
  return MONSTERS.has(defId) && MONSTERS.get(defId).unique === true && MONSTERS.get(defId).rare === undefined;
}
