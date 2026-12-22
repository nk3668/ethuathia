/** Codex view of contracts (main quests, ETH-024): what is asked and what it pays. */
import { BUILDINGS, CONTRACTS, DUNGEONS, opensBuilding, opensTier, tierBand } from '../../../content';
import type { ContractDef } from '../../../content';
import { isAvailable } from '../../../meta';
import type { Profile } from '../../../meta';
import { contractDepthBonus, describeObjective, relicFragments } from '../../../sim';
import { contractRewardText } from '../../shell/logText/quests';
import { defineCodexRenderer } from '../types';

/**
 * The reward with its depth rule, shown only once the profile can enter a dungeon deep enough for
 * it: its own dungeon for a contract tied to one, else any open dungeon. It names none of them.
 */
function paysText(def: ContractDef, profile: Profile | undefined): string {
  const open = def.dungeon !== undefined && DUNGEONS.has(def.dungeon) ? [DUNGEONS.get(def.dungeon)] : DUNGEONS.all().filter((d) => profile !== undefined && isAvailable(profile, d.id));
  const maxDepth = Math.max(0, ...open.map((d) => d.depth.max));
  const pays = contractRewardText(def.reward, contractDepthBonus(def.id, maxDepth));
  // The relic's Chart Fragments (ETH-300), once a dungeon that pays them is open. It names no dungeon either.
  const fragments = Math.max(0, ...open.map((d) => relicFragments(def.id, d.id)));
  return fragments === 0 ? pays : `${pays}; a far deeper relic also pays ${fragments} Chart Fragments`;
}

/** What a building quest opens: "Smithy", or for a tier quest "Smithy, tier 2". */
function opensText(def: ContractDef): string {
  const id = opensBuilding(def) ?? '';
  if (!BUILDINGS.has(id)) return id;
  const building = BUILDINGS.get(id);
  const tier = opensTier(def);
  return tier === undefined ? building.name : `${building.name}, tier ${tierBand(building, tier)}`;
}

export default defineCodexRenderer({
  registry: CONTRACTS,
  label: 'Contracts',
  order: 100,
  // Contracts are known once their dungeon is available, as in Prepare.
  alwaysKnown: true,
  visible: (def, profile) => def.dungeon === undefined || isAvailable(profile, def.dungeon),
  fields: (def, profile) => [
    // The objective engine words every objective kind (ETH-114).
    { label: 'Objective', value: describeObjective(def.objective), hint: 'What completes the contract.', key: true },
    ...(def.opens === undefined
      ? []
      : [
          {
            label: 'Opens',
            value: opensText(def),
            hint: 'A building quest: completing it and walking out of the dungeon opens this Town building, or the next tier of its upgrades. Only one building quest can be taken per run.',
            key: true,
          },
        ]),
    ...(def.dungeon === undefined || !DUNGEONS.has(def.dungeon)
      ? []
      : [
          {
            label: 'Offered in',
            value: DUNGEONS.get(def.dungeon).name,
            hint: 'This contract can only be taken into that dungeon, once it is open. Pick the dungeon on the Prepare screen; a run into any other dungeon drops it.',
          },
        ]),
    {
      label: 'Reward',
      value: paysText(def, profile),
      hint: 'Paid into the run’s at-risk total when the contract is complete. A wipe loses a share of it.',
      key: true,
    },
  ],
});
