/**
 * `--legacy-casters` (ETH-042): puts the Lantern cap and the Shroudweaver back to the plain
 * ranged bolts they had before they were re-themed (a dazzler and a slower), with the same
 * numbers, so a run's per-seed metrics (turns, depth, kills, items, currencies, outcomes) can be compared with a build from before ETH-042. The final state hashes will still differ: monster rule lists are part of the saved state and gained rules, so compare the numbers, not the hashes. A tools-only,
 * in-memory change: nothing is saved and no content file changes. `tools/sim.ts` sets
 * `ETH_LEGACY_CASTERS=1` for the run and its worker threads, and `runSeed` calls this first.
 */
import { boltAbility, MONSTERS } from '../src/content';

let applied = false;

/** Swaps the two re-themed casters back to their old bolts. Safe to call more than once. */
export function applyLegacyCasters(): void {
  if (applied) return;
  applied = true;
  boltAbility('ability.m_legacy_spore_flash', 'Glimmering spore-flash', 4, 'A pale glow, then a stinging flare.');
  boltAbility('ability.m_legacy_grave_chill', 'Lance of grave-chill', 5, 'A silver thread of cold across the chamber.');
  for (const [id, ability] of [
    ['monster.lantern_cap', 'ability.m_legacy_spore_flash'],
    ['monster.shroudweaver', 'ability.m_legacy_grave_chill'],
  ] as const) {
    const def = MONSTERS.get(id) as { abilities?: readonly string[]; stats: { mp?: number } };
    def.abilities = [ability];
    delete def.stats.mp;
  }
}

/** Applies the swap when the run asked for it. */
export function applyLegacyCastersIfRequested(): void {
  if (process.env.ETH_LEGACY_CASTERS === '1') applyLegacyCasters();
}
